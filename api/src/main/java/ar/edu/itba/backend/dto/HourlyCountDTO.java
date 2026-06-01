package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record HourlyCountDTO(
    @JsonProperty("hour") int hour,
    @JsonProperty("count") long count
) {}
