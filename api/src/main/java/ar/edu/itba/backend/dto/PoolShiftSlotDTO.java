package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;

public record PoolShiftSlotDTO(
    @JsonProperty("id") long id,
    @JsonProperty("pool_id") long poolId,
    @JsonProperty("day_of_week") DayOfWeek dayOfWeek,
    @JsonProperty("local_date") LocalDate localDate,
    @JsonProperty("start_time") LocalTime startTime,
    @JsonProperty("end_time") LocalTime endTime,
    @JsonProperty("label") String label,
    @JsonProperty("max_motorcycles") int maxMotorcycles,
    @JsonProperty("active") boolean active
) {
}
