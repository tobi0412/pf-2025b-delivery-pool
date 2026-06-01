package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record DistanceBucketCountDTO(
    @JsonProperty("label") String label,
    @JsonProperty("count") long count
) {}
