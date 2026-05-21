package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record ShiftReservationCreateDTO(
    @JsonProperty("rider_id") Long riderId,
    @NotNull @JsonProperty("slot_id") Long slotId,
    @NotNull @JsonProperty("service_date") LocalDate serviceDate
) {
}
