package ar.edu.itba.backend.planning;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.net.URI;
import ar.edu.itba.backend.time.EstimatedReadyTimeUtc;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Cliente HTTP para Geoapify Route Planner API (optimizador.md §6.9).
 */
@Component
public class GeoapifyRoutePlannerClient {

    private static final Logger log = LoggerFactory.getLogger(GeoapifyRoutePlannerClient.class);
    private static final int DEFAULT_PICKUP_DURATION_SEC = 120;
    private static final int DEFAULT_DELIVERY_DURATION_SEC = 180;
    private static final int AGENT_HORIZON_SEC = 86_400;

    private final String apiKey;
    private final RestClient http;
    private final ObjectMapper objectMapper;

    public GeoapifyRoutePlannerClient(@Value("${app.geoapify.api-key:}") String apiKey, ObjectMapper objectMapper) {
        this.apiKey = apiKey != null ? apiKey.trim() : "";
        this.objectMapper = objectMapper;
        this.http = RestClient.create();
    }

    public boolean isConfigured() {
        return !apiKey.isEmpty();
    }

    public record RoutePlannerRequest(
        List<PlanningAgentSnapshot> agents,
        List<PlanningShipmentSnapshot> batchShipments,
        Map<Long, List<PlanningActiveLeg>> activePlansByRiderId,
        int maxActiveOrdersPerRider,
        LocalDateTime now,
        PlanningPoliciesSnapshot policies
    ) {}

    public record RoutePlannerAssignments(List<PlanningProposal> proposals, List<Long> agentIndexToRiderId) {}

    public RoutePlannerAssignments solve(RoutePlannerRequest req) throws Exception {
        BuiltRequest built = buildRequestBody(req);
        URI uri = URI.create("https://api.geoapify.com/v1/routeplanner?apiKey=" + apiKey);
        JsonNode root = http.post()
            .uri(uri)
            .contentType(MediaType.APPLICATION_JSON)
            .body(objectMapper.writeValueAsString(built.body()))
            .retrieve()
            .body(JsonNode.class);

        if (root == null) {
            throw new IllegalStateException("Geoapify routeplanner respuesta vacía");
        }
        return parseAssignments(root, req, built.agentIndexToRiderId());
    }

    private record BuiltRequest(ObjectNode body, List<Long> agentIndexToRiderId) {}

    private BuiltRequest buildRequestBody(RoutePlannerRequest req) {
        ObjectNode root = objectMapper.createObjectNode();
        root.put("mode", "drive");

        ArrayNode agentsNode = root.putArray("agents");
        List<Long> agentIndexToRiderId = new ArrayList<>();

        for (PlanningAgentSnapshot agent : req.agents()) {
            if (agent.activeOrderCount() >= req.maxActiveOrdersPerRider()) {
                continue;
            }
            agentIndexToRiderId.add(agent.riderId());
            String cap = capabilityFor(agent.riderId());
            ObjectNode a = agentsNode.addObject();
            a.put("id", cap);
            ArrayNode caps = a.putArray("capabilities");
            caps.add(cap);
            ArrayNode start = a.putArray("start_location");
            start.add(agent.gpsLongitude());
            start.add(agent.gpsLatitude());
            a.put("pickup_capacity", req.maxActiveOrdersPerRider());
            a.put("delivery_capacity", req.maxActiveOrdersPerRider());
            ArrayNode tw = a.putArray("time_windows");
            ArrayNode window = tw.addArray();
            window.add(0);
            window.add(AGENT_HORIZON_SEC);
        }

        ArrayNode shipmentsNode = root.putArray("shipments");

        for (var entry : req.activePlansByRiderId().entrySet()) {
            long riderId = entry.getKey();
            String cap = capabilityFor(riderId);
            int legIdx = 0;
            for (PlanningActiveLeg leg : entry.getValue()) {
                if (leg.deliveryLat() == null || leg.deliveryLon() == null) {
                    continue;
                }
                ObjectNode sh = shipmentsNode.addObject();
                sh.put("id", "active_" + riderId + "_" + legIdx++);
                sh.put("amount", 1);
                sh.put("priority", 100);
                ArrayNode reqs = sh.putArray("requirements");
                reqs.add(cap);
                appendLocation(sh.putObject("pickup"), leg.pickupLon(), leg.pickupLat(), 0, null);
                appendLocation(sh.putObject("delivery"), leg.deliveryLon(), leg.deliveryLat(), DEFAULT_DELIVERY_DURATION_SEC, null);
            }
        }

        for (PlanningShipmentSnapshot s : req.batchShipments()) {
            if (s.destinationLatitude() == null || s.destinationLongitude() == null) {
                continue;
            }
            ObjectNode sh = shipmentsNode.addObject();
            sh.put("id", shipmentIdFor(s.orderId()));
            sh.put("amount", 1);
            sh.put("priority", priorityFor(s, req.now()));
            appendLocation(
                sh.putObject("pickup"),
                s.pickupLongitude(),
                s.pickupLatitude(),
                DEFAULT_PICKUP_DURATION_SEC,
                readyWindow(s, req.now(), req.policies())
            );
            appendLocation(
                sh.putObject("delivery"),
                s.destinationLongitude(),
                s.destinationLatitude(),
                DEFAULT_DELIVERY_DURATION_SEC,
                null
            );
        }

        return new BuiltRequest(root, agentIndexToRiderId);
    }

    RoutePlannerAssignments parseAssignments(
        JsonNode root,
        RoutePlannerRequest req,
        List<Long> agentIndexToRiderId
    ) {
        Set<Long> batchOrderIds = req.batchShipments().stream()
            .map(PlanningShipmentSnapshot::orderId)
            .collect(Collectors.toSet());

        List<PlanningProposal> proposals = new ArrayList<>();
        Set<Long> seenOrders = new java.util.HashSet<>();

        JsonNode features = root.path("features");
        if (!features.isArray()) {
            return new RoutePlannerAssignments(List.of(), agentIndexToRiderId);
        }

        for (JsonNode feature : features) {
            JsonNode props = feature.path("properties");
            int agentIndex = props.path("agent_index").asInt(-1);
            if (agentIndex < 0 || agentIndex >= agentIndexToRiderId.size()) {
                continue;
            }
            long riderId = agentIndexToRiderId.get(agentIndex);
            JsonNode actions = props.path("actions");
            if (!actions.isArray()) {
                continue;
            }
            for (JsonNode action : actions) {
                if (!"pickup".equals(action.path("type").asText())) {
                    continue;
                }
                String sid = action.path("shipment_id").asText(null);
                if (sid == null || !sid.startsWith("order_")) {
                    continue;
                }
                long orderId = Long.parseLong(sid.substring("order_".length()));
                if (!batchOrderIds.contains(orderId) || !seenOrders.add(orderId)) {
                    continue;
                }
                proposals.add(new PlanningProposal(orderId, riderId));
            }
        }

        JsonNode issues = root.path("properties").path("issues");
        if (issues.has("unassigned_shipments") && issues.path("unassigned_shipments").isArray()) {
            int unassigned = issues.path("unassigned_shipments").size();
            if (unassigned > 0) {
                log.info("geoapify_routeplanner unassigned_shipments={}", unassigned);
            }
        }

        return new RoutePlannerAssignments(proposals, agentIndexToRiderId);
    }

    private static String capabilityFor(long riderId) {
        return "rider_" + riderId;
    }

    private static String shipmentIdFor(long orderId) {
        return "order_" + orderId;
    }

    private static int priorityFor(PlanningShipmentSnapshot s, LocalDateTime now) {
        if (s.creationDate() == null) {
            return 1;
        }
        long mins = Math.max(0, Duration.between(s.creationDate(), now).toMinutes());
        return (int) Math.min(100, Math.max(1, mins));
    }

    private static int[][] readyWindow(PlanningShipmentSnapshot s, LocalDateTime now, PlanningPoliciesSnapshot policies) {
        if (!policies.assignRequireReadyWindow() || s.estimatedReadyTime() == null) {
            return null;
        }
        Instant eta = EstimatedReadyTimeUtc.toInstant(s.estimatedReadyTime());
        if (eta == null) {
            return null;
        }
        long start = Duration.between(Instant.now(), eta).getSeconds();
        if (start < 0) {
            start = 0;
        }
        return new int[][] { { (int) start, (int) start + AGENT_HORIZON_SEC } };
    }

    private void appendLocation(ObjectNode node, double lon, double lat, int durationSec, int[][] timeWindows) {
        ArrayNode loc = node.putArray("location");
        loc.add(lon);
        loc.add(lat);
        node.put("duration", durationSec);
        if (timeWindows != null) {
            ArrayNode twOuter = node.putArray("time_windows");
            for (int[] w : timeWindows) {
                ArrayNode wNode = twOuter.addArray();
                wNode.add(w[0]);
                wNode.add(w[1]);
            }
        }
    }
}
