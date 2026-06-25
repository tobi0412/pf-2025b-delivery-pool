package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;

public record BusinessFinancialMetricsDTO(
    @JsonProperty("business_id") long businessId,
    @JsonProperty("total_cost") BigDecimal totalCost,
    @JsonProperty("cost_per_delivery") BigDecimal costPerDelivery,
    @JsonProperty("delivered_count") long deliveredCount,
    @JsonProperty("pool_share_pct") Double poolSharePct,
    @JsonProperty("cost_share_pct") Double costSharePct,
    @JsonProperty("previous_cost_per_delivery") BigDecimal previousCostPerDelivery,
    @JsonProperty("fairness_hint") String fairnessHint
) {}
