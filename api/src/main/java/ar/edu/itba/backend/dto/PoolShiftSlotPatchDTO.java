package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Min;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;

public record PoolShiftSlotPatchDTO(
    @JsonProperty("day_of_week") DayOfWeek dayOfWeek,
    @JsonProperty("local_date") LocalDate localDate,
    @JsonProperty("start_time") LocalTime startTime,
    @JsonProperty("end_time") LocalTime endTime,
    @JsonProperty("label") String label,
    @Min(1) @JsonProperty("max_motorcycles") Integer maxMotorcycles,
    @JsonProperty("active") Boolean active
) {
}
