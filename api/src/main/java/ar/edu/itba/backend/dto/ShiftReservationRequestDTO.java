package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record ShiftReservationRequestDTO(
    @jakarta.validation.constraints.NotNull @JsonProperty("slot_id") Long slotId
) {
}
