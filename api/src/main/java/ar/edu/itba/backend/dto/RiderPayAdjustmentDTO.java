package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.RiderPayAdjustmentCode;
import ar.edu.itba.backend.model.RiderPayAdjustmentType;
import ar.edu.itba.backend.model.RiderPayAdjustment;
import ar.edu.itba.backend.util.DisplayNames;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record RiderPayAdjustmentDTO(
    Long id,
    @JsonProperty("rider_id") Long riderId,
    @JsonProperty("rider_name") String riderName,
    @JsonProperty("liquidation_id") Long liquidationId,
    @JsonProperty("order_id") Long orderId,
    RiderPayAdjustmentType type,
    RiderPayAdjustmentCode code,
    BigDecimal amount,
    String notes,
    @JsonProperty("created_at") LocalDateTime createdAt
) {

    public static RiderPayAdjustmentDTO from(RiderPayAdjustment a) {
        return new RiderPayAdjustmentDTO(
            a.getId(),
            a.getRider().getId(),
            DisplayNames.rider(a.getRider()),
            a.getLiquidation() != null ? a.getLiquidation().getId() : null,
            a.getOrder() != null ? a.getOrder().getId() : null,
            a.getType(),
            a.getCode(),
            a.getAmount(),
            a.getNotes(),
            a.getCreatedAt()
        );
    }
}
