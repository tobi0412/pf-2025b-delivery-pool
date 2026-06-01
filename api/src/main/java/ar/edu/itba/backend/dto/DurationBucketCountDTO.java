package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record DurationBucketCountDTO(
    @JsonProperty("label") String label,
    @JsonProperty("count") long count
) {}
