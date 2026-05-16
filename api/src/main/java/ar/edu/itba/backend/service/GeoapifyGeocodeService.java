package ar.edu.itba.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Optional;

/**
 * Forward geocoding vía Geoapify (opcional: sin API key no llama a red).
 */
@Service
public class GeoapifyGeocodeService {

    private static final Logger log = LoggerFactory.getLogger(GeoapifyGeocodeService.class);

    private final String apiKey;
    private final RestClient http;

    public GeoapifyGeocodeService(@Value("${app.geoapify.api-key:}") String apiKey) {
        this.apiKey = apiKey != null ? apiKey.trim() : "";
        this.http = RestClient.create();
    }

    public boolean isConfigured() {
        return !apiKey.isEmpty();
    }

    /**
     * @return primer resultado como {@code [lat, lon]} o vacío
     */
    public Optional<double[]> geocodeFirstLatLon(String address) {
        if (!isConfigured() || address == null || address.isBlank()) {
            return Optional.empty();
        }
        URI uri = UriComponentsBuilder
            .fromUriString("https://api.geoapify.com/v1/geocode/search")
            .queryParam("text", address.trim())
            .queryParam("limit", 1)
            .queryParam("apiKey", apiKey)
            .encode(StandardCharsets.UTF_8)
            .build()
            .toUri();
        try {
            JsonNode root = http.get().uri(uri).retrieve().body(JsonNode.class);
            if (root == null || !root.path("features").isArray() || root.path("features").isEmpty()) {
                return Optional.empty();
            }
            JsonNode coords = root.path("features").get(0).path("geometry").path("coordinates");
            if (!coords.isArray() || coords.size() < 2) {
                return Optional.empty();
            }
            double lon = coords.get(0).asDouble();
            double lat = coords.get(1).asDouble();
            return Optional.of(new double[] { lat, lon });
        } catch (Exception e) {
            log.warn("Geoapify geocode falló para dirección (primeros 80 chars): {}", truncate(address, 80), e);
            return Optional.empty();
        }
    }

    private static String truncate(String s, int max) {
        if (s.length() <= max) {
            return s;
        }
        return s.substring(0, max) + "…";
    }
}
