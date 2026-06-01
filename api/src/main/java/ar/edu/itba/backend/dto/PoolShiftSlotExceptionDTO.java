package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDate;
import java.time.LocalTime;

public record PoolShiftSlotExceptionDTO(
    @JsonProperty("id") long id,
    @JsonProperty("slot_id") long slotId,
    @JsonProperty("service_date") LocalDate serviceDate,
    @JsonProperty("cancelled") boolean cancelled,
    @JsonProperty("start_time") LocalTime startTime,
    @JsonProperty("end_time") LocalTime endTime,
    @JsonProperty("label") String label,
    @JsonProperty("max_motorcycles") Integer maxMotorcycles
) {
}
