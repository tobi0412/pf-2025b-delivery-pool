package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.HonorarioAdjustmentCode;
import ar.edu.itba.backend.model.HonorarioAdjustmentType;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record HonorarioAdjustmentCreateDTO(
    @NotNull @JsonProperty("rider_id") Long riderId,
    @NotNull HonorarioAdjustmentType type,
    @NotNull HonorarioAdjustmentCode code,
    @NotNull @DecimalMin("0.01") BigDecimal amount,
    @JsonProperty("order_id") Long orderId,
    String notes
) {
}
