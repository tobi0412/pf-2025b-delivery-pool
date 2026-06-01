package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record ShiftReservationCreateDTO(
    @JsonProperty("rider_id") Long riderId,
    @jakarta.validation.constraints.NotNull @JsonProperty("slot_id") Long slotId
) {
}
