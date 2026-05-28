package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record PoolRemovalDTO(
    @JsonProperty("removal_reason") String removalReason
) {}
