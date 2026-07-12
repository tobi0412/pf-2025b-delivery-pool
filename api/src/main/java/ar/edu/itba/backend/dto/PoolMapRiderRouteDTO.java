package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/** Motocicleta en turno con sus pedidos activos del pool (recorrido completo). */
public record PoolMapRiderRouteDTO(
    @JsonProperty("rider_id") long riderId,
    @JsonProperty("latitude") double latitude,
    @JsonProperty("longitude") double longitude,
    @JsonProperty("orders") List<PoolMapRiderOrderDTO> orders
) {}
