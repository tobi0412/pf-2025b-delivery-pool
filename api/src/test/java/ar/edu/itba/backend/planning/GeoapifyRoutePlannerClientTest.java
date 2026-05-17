package ar.edu.itba.backend.planning;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GeoapifyRoutePlannerClientTest {

    private final GeoapifyRoutePlannerClient client = new GeoapifyRoutePlannerClient("", new ObjectMapper());

    @Test
    void parseAssignmentsExtractsPickupActionsForBatchOrders() throws Exception {
        String json = """
            {
              "features": [
                {
                  "properties": {
                    "agent_index": 0,
                    "actions": [
                      { "type": "pickup", "shipment_id": "order_10" },
                      { "type": "delivery", "shipment_id": "order_10" },
                      { "type": "pickup", "shipment_id": "order_20" }
                    ]
                  }
                },
                {
                  "properties": {
                    "agent_index": 1,
                    "actions": [
                      { "type": "pickup", "shipment_id": "order_30" }
                    ]
                  }
                }
              ],
              "properties": { "issues": { "unassigned_shipments": [] } }
            }
            """;
        var root = new ObjectMapper().readTree(json);
        var batch = List.of(
            PlanningTestFixtures.shipmentNear(10, 1, -34.601, -58.381, 5),
            PlanningTestFixtures.shipmentNear(20, 1, -34.602, -58.382, 4),
            PlanningTestFixtures.shipmentNear(30, 2, -34.603, -58.383, 3)
        );
        var agents = List.of(
            PlanningTestFixtures.agent(100, -34.6, -58.38, 0, true),
            PlanningTestFixtures.agent(200, -34.61, -58.39, 0, true)
        );
        var req = new GeoapifyRoutePlannerClient.RoutePlannerRequest(
            agents,
            batch,
            Map.of(),
            3,
            PlanningTestFixtures.BASE_TIME,
            PlanningTestFixtures.defaultPolicies()
        );
        List<Long> indexToRider = List.of(100L, 200L);

        var parsed = client.parseAssignments(root, req, indexToRider);

        assertEquals(3, parsed.proposals().size());
        assertTrue(parsed.proposals().stream().anyMatch(p -> p.orderId() == 10 && p.riderId() == 100));
        assertTrue(parsed.proposals().stream().anyMatch(p -> p.orderId() == 20 && p.riderId() == 100));
        assertTrue(parsed.proposals().stream().anyMatch(p -> p.orderId() == 30 && p.riderId() == 200));
    }

    @Test
    void parseAssignmentsIgnoresDuplicateAndNonBatchShipments() throws Exception {
        String json = """
            {
              "features": [{
                "properties": {
                  "agent_index": 0,
                  "actions": [
                    { "type": "pickup", "shipment_id": "order_5" },
                    { "type": "pickup", "shipment_id": "order_5" },
                    { "type": "pickup", "shipment_id": "active_1_0" }
                  ]
                }
              }]
            }
            """;
        var root = new ObjectMapper().readTree(json);
        var batch = List.of(PlanningTestFixtures.shipmentNear(5, 1, -34.601, -58.381, 5));
        var req = new GeoapifyRoutePlannerClient.RoutePlannerRequest(
            List.of(PlanningTestFixtures.agent(1, -34.6, -58.38, 0, true)),
            batch,
            Map.of(),
            3,
            PlanningTestFixtures.BASE_TIME,
            PlanningTestFixtures.defaultPolicies()
        );

        var parsed = client.parseAssignments(root, req, List.of(1L));

        assertEquals(1, parsed.proposals().size());
        assertEquals(5L, parsed.proposals().getFirst().orderId());
    }

    @Test
    void parseAssignmentsReturnsEmptyWhenNoFeatures() throws Exception {
        var root = new ObjectMapper().readTree("{\"features\":[]}");
        var req = new GeoapifyRoutePlannerClient.RoutePlannerRequest(
            List.of(),
            List.of(),
            Map.of(),
            3,
            PlanningTestFixtures.BASE_TIME,
            PlanningTestFixtures.defaultPolicies()
        );
        assertTrue(client.parseAssignments(root, req, List.of()).proposals().isEmpty());
    }

    @Test
    void notConfiguredWhenApiKeyEmpty() {
        assertFalse(client.isConfigured());
    }
}
