package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalTime;

public record CashCompensationConfigPatchDTO(
    @JsonProperty("daily_cash_compensation_enabled")
    Boolean dailyCashCompensationEnabled,
    @JsonProperty("daily_cash_compensation_time")
    LocalTime dailyCashCompensationTime,
    @JsonProperty("daily_cash_compensation_timezone")
    String dailyCashCompensationTimezone,
    @JsonProperty("daily_compensation_grace_hours")
    Integer dailyCompensationGraceHours,
    @JsonProperty("require_all_inbound_before_payout")
    Boolean requireAllInboundBeforePayout
) {
}
