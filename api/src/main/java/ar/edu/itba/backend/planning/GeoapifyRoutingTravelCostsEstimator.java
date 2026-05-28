package ar.edu.itba.backend.planning;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Optional;

/**
 * Costos de ruta vía Geoapify Routing (opcional sin API key).
 */
@Component
public class GeoapifyRoutingTravelCostsEstimator {

    private static final Logger log = LoggerFactory.getLogger(GeoapifyRoutingTravelCostsEstimator.class);

    private final String apiKey;
    private final RestClient http;

    public GeoapifyRoutingTravelCostsEstimator(@Value("${app.geoapify.api-key:}") String apiKey) {
        this.apiKey = apiKey != null ? apiKey.trim() : "";
        this.http = RestClient.create();
    }

    public boolean isConfigured() {
        return !apiKey.isEmpty();
    }

    public Optional<Double> estimateMeters(double fromLat, double fromLon, double toLat, double toLon) {
        if (!isConfigured()) {
            return Optional.empty();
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
                return Optional.empty();
            }
            JsonNode features = root.path("features");
            if (!features.isArray() || features.isEmpty()) {
                return Optional.empty();
            }
            double meters = features.get(0).path("properties").path("distance").asDouble(Double.NaN);
            if (Double.isNaN(meters) || meters <= 0) {
                return Optional.empty();
            }
            return Optional.of(meters);
        } catch (Exception e) {
            log.warn("Geoapify routing falló ({}→{})", wp, e.toString());
            return Optional.empty();
        }
    }

}
