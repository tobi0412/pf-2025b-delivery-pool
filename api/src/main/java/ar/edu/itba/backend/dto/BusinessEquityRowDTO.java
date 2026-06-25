package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;

public record BusinessEquityRowDTO(
    @JsonProperty("business_id") long businessId,
    @JsonProperty("business_name") String businessName,
    @JsonProperty("delivered_count") long deliveredCount,
    @JsonProperty("usage_share_pct") Double usageSharePct,
    @JsonProperty("total_cost") BigDecimal totalCost,
    @JsonProperty("cost_share_pct") Double costSharePct
) {}
