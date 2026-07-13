package ar.edu.itba.backend.model;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Snapshot inmutable de honorarios al cerrar liquidación (honorario.md §8.4).
 */
public record RiderPaySnapshot(
    @JsonProperty("pool_id")
    Long poolId,
    @JsonProperty("liquidation_id")
    Long liquidationId,
    @JsonProperty("period_start")
    LocalDateTime periodStart,
    @JsonProperty("period_end")
    LocalDateTime periodEnd,
    @JsonProperty("fleet_total_cost")
    BigDecimal fleetTotalCost,
    @JsonProperty("platform_fee_period")
    BigDecimal platformFeePeriod,
    @JsonProperty("platform_usage")
    PlatformUsageBreakdown platformUsage,
    @JsonProperty("pool_total_cost")
    @JsonAlias("costo_total_pool")
    BigDecimal poolTotalCost,
    @JsonProperty("equal_share_ratio")
    BigDecimal equalShareRatio,
    @JsonProperty("reconciliation_ok")
    boolean reconciliationOk,
    @JsonProperty("hour_policy")
    String hourPolicy,
    @JsonProperty("dynamic_fallback")
    String dynamicFallback,
    @JsonProperty("riders")
    List<RiderPayLine> riders,
    @JsonProperty("businesses")
    List<BusinessCostLine> businesses,
    @JsonProperty("adjustments")
    List<AdjustmentLine> adjustments
) {

    public record RiderPayLine(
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
        @JsonProperty("gross_honorarium")
        @JsonAlias("gross_honorario")
        BigDecimal grossHonorarium,
        @JsonProperty("penalties_total")
        BigDecimal penaltiesTotal,
        @JsonProperty("bonuses_total")
        BigDecimal bonusesTotal,
        @JsonProperty("cash_compensation")
        BigDecimal cashCompensation,
        @JsonProperty("net_honorarium")
        @JsonAlias("net_honorario")
        BigDecimal netHonorarium,
        @JsonProperty("cash_settlement_blocked")
        boolean cashSettlementBlocked,
        @JsonProperty("hours_payment_blocked")
        boolean hoursPaymentBlocked,
        @JsonProperty("slots_completed")
        int slotsCompleted
    ) {
    }

    public record BusinessCostLine(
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
        @JsonProperty("platform_fee")
        BigDecimal platformFee,
        @JsonProperty("total_cost")
        BigDecimal totalCost
    ) {
    }

    public record PlatformUsageBreakdown(
        @JsonProperty("period_days")
        long periodDays,
        @JsonProperty("deliveries")
        long deliveries,
        @JsonProperty("orders_created")
        long ordersCreated,
        @JsonProperty("planning_runs")
        long planningRuns,
        @JsonProperty("infra_base_component")
        BigDecimal infraBaseComponent,
        @JsonProperty("delivery_component")
        BigDecimal deliveryComponent,
        @JsonProperty("order_component")
        BigDecimal orderComponent,
        @JsonProperty("planning_component")
        BigDecimal planningComponent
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
