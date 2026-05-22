package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record CashCompensationReviewDTO(
    @JsonProperty("approved")
    boolean approved,
    @JsonProperty("reason")
    String reason
) {
}
