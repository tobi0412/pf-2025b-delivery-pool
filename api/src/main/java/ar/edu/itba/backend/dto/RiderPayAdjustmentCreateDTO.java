package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.RiderPayAdjustmentCode;
import ar.edu.itba.backend.model.RiderPayAdjustmentType;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record RiderPayAdjustmentCreateDTO(
    @NotNull @JsonProperty("rider_id") Long riderId,
    @NotNull RiderPayAdjustmentType type,
    @NotNull RiderPayAdjustmentCode code,
    @NotNull @DecimalMin("0.01") BigDecimal amount,
    @JsonProperty("order_id") Long orderId,
    String notes
) {
}
