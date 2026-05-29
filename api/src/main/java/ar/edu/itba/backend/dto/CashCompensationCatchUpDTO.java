package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record CashCompensationCatchUpDTO(
    @JsonProperty("created_count")
    int createdCount
) {
}
