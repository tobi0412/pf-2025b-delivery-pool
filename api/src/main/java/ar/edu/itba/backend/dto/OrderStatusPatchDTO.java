package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.OrderStatus;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;

public record OrderStatusPatchDTO(
    @JsonProperty("status")
    @NotNull(message = "status es requerido")
    OrderStatus status
) {
}
