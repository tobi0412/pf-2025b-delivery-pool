package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

public record InternalAdminRegistrationDTO(
    @NotBlank @JsonProperty("supabase_user_id") String supabaseUserId,
    @Email @NotBlank @JsonProperty("email") String email,
    @NotBlank @JsonProperty("name") String name,
    @NotBlank @JsonProperty("payout_cbu") String payoutCbu,
    @JsonProperty("payout_alias") String payoutAlias
) {
}
