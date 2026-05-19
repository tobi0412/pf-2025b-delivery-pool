package ar.edu.itba.backend.model;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Snapshot inmutable de honorarios al cerrar liquidación (honorario.md §8.4).
 */
public record HonorarioSnapshot(
    @JsonProperty("pool_id")
    Long poolId,
    @JsonProperty("liquidation_id")
    Long liquidationId,
    @JsonProperty("period_start")
    LocalDateTime periodStart,
    @JsonProperty("period_end")
    LocalDateTime periodEnd,
    @JsonProperty("costo_total_pool")
    BigDecimal costoTotalPool,
    @JsonProperty("equal_share_ratio")
    BigDecimal equalShareRatio,
    @JsonProperty("reconciliation_ok")
    boolean reconciliationOk,
    @JsonProperty("hour_policy")
    String hourPolicy,
    @JsonProperty("dynamic_fallback")
    String dynamicFallback,
    @JsonProperty("riders")
    List<RiderHonorarioLine> riders,
    @JsonProperty("businesses")
    List<BusinessHonorarioLine> businesses,
    @JsonProperty("adjustments")
    List<AdjustmentLine> adjustments
) {

    public record RiderHonorarioLine(
        @JsonProperty("rider_id")
        Long riderId,
        @JsonProperty("rider_name")
        String riderName,
        @JsonProperty("vehicle_type")
        String vehicleType,
        @JsonProperty("hours_billed")
        BigDecimal hoursBilled,
        @JsonProperty("hourly_rate")
        BigDecimal hourlyRate,
        @JsonProperty("gross_honorario")
        BigDecimal grossHonorario,
        @JsonProperty("penalties_total")
        BigDecimal penaltiesTotal,
        @JsonProperty("bonuses_total")
        BigDecimal bonusesTotal,
        @JsonProperty("cash_compensation")
        BigDecimal cashCompensation,
        @JsonProperty("net_honorario")
        BigDecimal netHonorario,
        @JsonProperty("cash_settlement_blocked")
        boolean cashSettlementBlocked,
        @JsonProperty("hours_payment_blocked")
        boolean hoursPaymentBlocked,
        @JsonProperty("slots_completed")
        int slotsCompleted
    ) {
    }

    public record BusinessHonorarioLine(
        @JsonProperty("business_id")
        Long businessId,
        @JsonProperty("business_name")
        String businessName,
        @JsonProperty("deliveries_count")
        long deliveriesCount,
        @JsonProperty("equal_share")
        BigDecimal equalShare,
        @JsonProperty("dynamic_share")
        BigDecimal dynamicShare,
        @JsonProperty("total_cost")
        BigDecimal totalCost
    ) {
    }

    public record AdjustmentLine(
        @JsonProperty("id")
        Long id,
        @JsonProperty("rider_id")
        Long riderId,
        @JsonProperty("type")
        String type,
        @JsonProperty("code")
        String code,
        @JsonProperty("amount")
        BigDecimal amount,
        @JsonProperty("order_id")
        Long orderId,
        @JsonProperty("notes")
        String notes
    ) {
    }
}
