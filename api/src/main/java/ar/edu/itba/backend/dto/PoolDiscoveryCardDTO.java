package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record PoolDiscoveryCardDTO(
    @JsonProperty("pool_id") Long poolId,
    @JsonProperty("name") String name,
    @JsonProperty("distance_meters") Double distanceMeters,
    @JsonProperty("operation_radius_meters") Integer operationRadiusMeters,
    @JsonProperty("hourly_rate") BigDecimal hourlyRate,
    @JsonProperty("member_counts") MemberCounts memberCounts,
    @JsonProperty("capacity") Capacity capacity,
    @JsonProperty("open_for_requests") Boolean openForRequests,
    @JsonProperty("has_capacity") Boolean hasCapacity,
    @JsonProperty("my_request") MyRequestSummary myRequest
) {
    public record MemberCounts(
        @JsonProperty("riders") long riders,
        @JsonProperty("businesses") long businesses
    ) {}

    public record Capacity(
        @JsonProperty("max_riders") Integer maxRiders,
        @JsonProperty("max_businesses") Integer maxBusinesses,
        @JsonProperty("riders_open") Integer ridersOpen,
        @JsonProperty("businesses_open") Integer businessesOpen
    ) {}

    public record MyRequestSummary(
        @JsonProperty("id") long id,
        @JsonProperty("status") String status,
        @JsonProperty("created_at") LocalDateTime createdAt
    ) {}
}
