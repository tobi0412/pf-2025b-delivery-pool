package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDateTime;
import java.time.LocalTime;

public record CashCompensationConfigDTO(
    @JsonProperty("pool_id")
    long poolId,
    @JsonProperty("daily_cash_compensation_enabled")
    boolean dailyCashCompensationEnabled,
    @JsonProperty("daily_cash_compensation_time")
    LocalTime dailyCashCompensationTime,
    @JsonProperty("daily_cash_compensation_timezone")
    String dailyCashCompensationTimezone,
    @JsonProperty("daily_compensation_grace_hours")
    int dailyCompensationGraceHours,
    @JsonProperty("require_all_inbound_before_payout")
    boolean requireAllInboundBeforePayout,
    @JsonProperty("next_cut_at")
    LocalDateTime nextCutAt,
    @JsonProperty("admin_payout_configured")
    boolean adminPayoutConfigured
) {
}
