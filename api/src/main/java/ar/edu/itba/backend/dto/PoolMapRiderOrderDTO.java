package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Pedido activo de un rider en el mapa del pool (para armar recorrido completo). */
public record PoolMapRiderOrderDTO(
    @JsonProperty("order_id") long orderId,
    @JsonProperty("status") String status,
    @JsonProperty("business_id") long businessId,
    @JsonProperty("business_latitude") double businessLatitude,
    @JsonProperty("business_longitude") double businessLongitude,
    @JsonProperty("destination_latitude") double destinationLatitude,
    @JsonProperty("destination_longitude") double destinationLongitude,
    @JsonProperty("is_own") boolean own
) {}
