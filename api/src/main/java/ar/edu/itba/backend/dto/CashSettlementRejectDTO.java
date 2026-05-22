package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record CashSettlementRejectDTO(
    @JsonProperty("reason") String reason
) {
}
