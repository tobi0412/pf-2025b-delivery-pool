package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDate;

public record DailyCountDTO(
    @JsonProperty("date") LocalDate date,
    @JsonProperty("count") long count
) {}
