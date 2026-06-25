package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record PoolAdminGovernanceDTO(
    @JsonProperty("join_requests_pending") long joinRequestsPending,
    @JsonProperty("join_requests_accepted") long joinRequestsAccepted,
    @JsonProperty("join_requests_rejected") long joinRequestsRejected,
    @JsonProperty("businesses_count") long businessesCount,
    @JsonProperty("riders_count") long ridersCount,
    @JsonProperty("max_businesses") Integer maxBusinesses,
    @JsonProperty("max_riders") Integer maxRiders,
    @JsonProperty("pool_removals_operational") long poolRemovalsOperational,
    @JsonProperty("pool_removals_fraud") long poolRemovalsFraud,
    @JsonProperty("orders_outside_radius_count") long ordersOutsideRadiusCount
) {}
