package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.VehicleType;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;

public record RiderDTO(
    @JsonProperty("id")
    Long id,
    
    @JsonProperty("first_name")
    String firstName,
    
    @JsonProperty("surname")
    String surname,
    
    @JsonProperty("email")
    String email,
    
    @JsonProperty("phone")
    String phone,
    
    @JsonProperty("identification")
    String identification,
    
    @JsonProperty("type")
    VehicleType type,
    
    @JsonProperty("license_plate")
    String licensePlate,
    
    @JsonProperty("available")
    Boolean available,
    
    @JsonProperty("active")
    Boolean active,
    
    @JsonProperty("latitude")
    Double latitude,
    
    @JsonProperty("longitude")
    Double longitude,

    @JsonProperty("location_updated_at")
    java.time.LocalDateTime locationUpdatedAt,

    @JsonProperty("pool_id")
    Long poolId,

    @JsonProperty("current_cash_amount")
    BigDecimal currentCashAmount,

    @JsonProperty("cash_limit")
    BigDecimal cashLimit,

    @JsonProperty("cash_settlement_blocked")
    Boolean cashSettlementBlocked,

    @JsonProperty("settlement_required")
    Boolean settlementRequired,

    @JsonProperty("settlement_hint_message")
    String settlementHintMessage,

    @JsonProperty("settlement_hint_business_name")
    String settlementHintBusinessName,

    @JsonProperty("settlement_due_business_id")
    Long settlementDueBusinessId,

    @JsonProperty("settlement_due_business_name")
    String settlementDueBusinessName,

    @JsonProperty("settlement_due_deadline_at")
    java.time.LocalDateTime settlementDueDeadlineAt,

    @JsonProperty("payout_cbu")
    String payoutCbu,

    @JsonProperty("payout_alias")
    String payoutAlias,

    @JsonProperty("pool_join_blocked")
    Boolean poolJoinBlocked,

    @JsonProperty("pool_join_blocked_reason")
    String poolJoinBlockedReason
) {
}
