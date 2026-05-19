package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record ShiftBookingRequestDTO(
    @NotNull @JsonProperty("slot_id") Long slotId,
    @NotNull @JsonProperty("service_date") LocalDate serviceDate
) {
}
