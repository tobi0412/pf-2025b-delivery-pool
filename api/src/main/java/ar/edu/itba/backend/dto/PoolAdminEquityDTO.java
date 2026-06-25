package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

public record PoolAdminEquityDTO(
    @JsonProperty("businesses") List<BusinessEquityRowDTO> businesses,
    @JsonProperty("top_business_usage_share_pct") Double topBusinessUsageSharePct,
    @JsonProperty("pool_delivered_count") long poolDeliveredCount
) {}
