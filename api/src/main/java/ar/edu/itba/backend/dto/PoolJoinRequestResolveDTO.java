package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;

public record PoolJoinRequestResolveDTO(
    @NotBlank @JsonProperty("status") String status,
    @JsonProperty("rejection_reason") String rejectionReason
) {}
