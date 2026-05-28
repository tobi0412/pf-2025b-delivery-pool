package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;

public record RiderPushTokenPatchDTO(
    @NotBlank @JsonProperty("expo_push_token") String expoPushToken
) {}
