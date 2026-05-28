package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;

public record PoolShiftSlotCreateDTO(
    @JsonProperty("day_of_week") DayOfWeek dayOfWeek,
    @JsonProperty("local_date") LocalDate localDate,
    @NotNull @JsonProperty("start_time") LocalTime startTime,
    @NotNull @JsonProperty("end_time") LocalTime endTime,
    @JsonProperty("label") String label,
    @NotNull @Min(1) @JsonProperty("max_motorcycles") Integer maxMotorcycles,
    @JsonProperty("active") Boolean active
) {
}
