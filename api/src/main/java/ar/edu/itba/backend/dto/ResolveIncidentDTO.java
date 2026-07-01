package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;

public record ResolveIncidentDTO(
    @JsonProperty("apply_penalty")
    Boolean applyPenalty,

    @JsonProperty("penalty_amount")
    BigDecimal penaltyAmount,

    @JsonProperty("notes")
    String notes
) {}
