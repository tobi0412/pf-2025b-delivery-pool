package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record WeekdayCountDTO(
    /** 1 = lunes … 7 = domingo (ISO). */
    @JsonProperty("weekday") int weekday,
    @JsonProperty("count") long count
) {}
