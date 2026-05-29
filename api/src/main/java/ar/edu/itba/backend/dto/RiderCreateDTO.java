package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.VehicleType;
import com.fasterxml.jackson.annotation.JsonProperty;

public record RiderCreateDTO(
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

    @JsonProperty("active")
    Boolean active,
    
    @JsonProperty("latitude")
    Double latitude,
    
    @JsonProperty("longitude")
    Double longitude,

    @JsonProperty("pool_id")
    Long poolId,

    @JsonProperty("current_cash_amount")
    java.math.BigDecimal currentCashAmount,

    @JsonProperty("cash_limit")
    java.math.BigDecimal cashLimit,

    @JsonProperty("payout_cbu")
    String payoutCbu,

    @JsonProperty("payout_alias")
    String payoutAlias
) {
}
