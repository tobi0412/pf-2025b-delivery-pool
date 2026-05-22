package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record CashSettlementBlockedPatchDTO(
    @JsonProperty("blocked") boolean blocked,
    @JsonProperty("reason") String reason
) {
}
