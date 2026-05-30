package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.HonorarioAdjustmentCode;
import ar.edu.itba.backend.model.HonorarioAdjustmentType;
import ar.edu.itba.backend.model.RiderHonorarioAdjustment;
import ar.edu.itba.backend.util.DisplayNames;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record HonorarioAdjustmentDTO(
    Long id,
    @JsonProperty("rider_id") Long riderId,
    @JsonProperty("rider_name") String riderName,
    @JsonProperty("liquidation_id") Long liquidationId,
    @JsonProperty("order_id") Long orderId,
    HonorarioAdjustmentType type,
    HonorarioAdjustmentCode code,
    BigDecimal amount,
    String notes,
    @JsonProperty("created_at") LocalDateTime createdAt
) {

    public static HonorarioAdjustmentDTO from(RiderHonorarioAdjustment a) {
        return new HonorarioAdjustmentDTO(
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
