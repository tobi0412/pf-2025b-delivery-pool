package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.IncidentCode;
import ar.edu.itba.backend.model.OrderStatus;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDateTime;

public record OrderIncidentDTO(
    @JsonProperty("id")
    Long id,
    @JsonProperty("order_id")
    Long orderId,
    @JsonProperty("rider_id")
    Long riderId,
    @JsonProperty("code")
    IncidentCode code,
    @JsonProperty("code_label")
    String codeLabel,
    @JsonProperty("notes")
    String notes,
    @JsonProperty("created_at")
    LocalDateTime createdAt,
    @JsonProperty("resolved_by")
    String resolvedBy,
    @JsonProperty("outcome")
    String outcome,
    @JsonProperty("order_status_after")
    OrderStatus orderStatusAfter,
    @JsonProperty("requires_return")
    Boolean requiresReturn
) {
}
