package ar.edu.itba.backend.planning;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Geometría de calle por Geoapify Routing (§7.1 {@link RouteLegGeometryProvider}).
 */
@Component
public class GeoapifyRouteLegGeometryProvider implements RouteLegGeometryProvider {

    private final String apiKey;
    private final RestClient http;

    public GeoapifyRouteLegGeometryProvider(@Value("${app.geoapify.api-key:}") String apiKey) {
        this.apiKey = apiKey != null ? apiKey.trim() : "";
        this.http = RestClient.create();
    }

    public boolean isConfigured() {
        return !apiKey.isEmpty();
    }

    @Override
    public List<double[]> legCoordinates(double fromLat, double fromLon, double toLat, double toLon) {
        if (!isConfigured()) {
            return List.of();
        }
        String wp = fromLat + "," + fromLon + "|" + toLat + "," + toLon;
        URI uri = UriComponentsBuilder
            .fromUriString("https://api.geoapify.com/v1/routing")
            .queryParam("waypoints", wp)
            .queryParam("mode", "drive")
            .queryParam("apiKey", apiKey)
            .encode(StandardCharsets.UTF_8)
            .build()
            .toUri();
        try {
            JsonNode root = http.get().uri(uri).retrieve().body(JsonNode.class);
            if (root == null) {
                return List.of();
            }
            JsonNode features = root.path("features");
            if (!features.isArray() || features.isEmpty()) {
                return List.of();
            }
            JsonNode coords = features.get(0).path("geometry").path("coordinates");
            if (!coords.isArray()) {
                return List.of();
            }
            List<double[]> points = new ArrayList<>();
            for (JsonNode c : coords) {
                if (c.isArray() && c.size() >= 2) {
                    points.add(new double[] { c.get(1).asDouble(), c.get(0).asDouble() });
                }
            }
            return points;
        } catch (Exception e) {
            return List.of();
        }
    }
}
