package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;

public record InternalCommerceRegistrationDTO(
    @NotBlank @JsonProperty("supabase_user_id") String supabaseUserId,
    @NotBlank String name,
    @NotBlank String address,
    @NotBlank String email,
    @NotBlank String phone,
    @JsonProperty("pool_id") Long poolId,
    Double latitude,
    Double longitude,
    @NotBlank @JsonProperty("payout_cbu") String payoutCbu,
    @JsonProperty("payout_alias") String payoutAlias
) {
    public BusinessCreateDTO toBusinessCreateDTO() {
        return new BusinessCreateDTO(name, address, email, phone, true, latitude, longitude, poolId, payoutCbu, payoutAlias);
    }
}
