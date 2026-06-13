package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;

public record PoolDTO(
    @JsonProperty("id")
    Long id,
    @JsonProperty("name")
    String name,
    @JsonProperty("admin_auth_user_id")
    String adminAuthUserId,
    @JsonProperty("cash_limit_default")
    BigDecimal cashLimitDefault,
    @JsonProperty("operation_radius_meters")
    Integer operationRadiusMeters,
    @JsonProperty("center_latitude")
    Double centerLatitude,
    @JsonProperty("center_longitude")
    Double centerLongitude,
    @JsonProperty("active")
    Boolean active,
    @JsonProperty("hourly_rate")
    BigDecimal hourlyRate,
    @JsonProperty("cost_equal_share_ratio")
    BigDecimal costEqualShareRatio,

    @JsonProperty("settlement_grace_hours")
    Integer settlementGraceHours,

    @JsonProperty("open_for_requests")
    Boolean openForRequests,

    @JsonProperty("max_riders")
    Integer maxRiders,

    @JsonProperty("max_businesses")
    Integer maxBusinesses
) {
}
