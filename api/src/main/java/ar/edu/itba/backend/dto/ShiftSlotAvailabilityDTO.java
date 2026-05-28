package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;

public record ShiftSlotAvailabilityDTO(
    @JsonProperty("slot_id") long slotId,
    @JsonProperty("pool_id") long poolId,
    @JsonProperty("service_date") LocalDate serviceDate,
    @JsonProperty("day_of_week") DayOfWeek dayOfWeek,
    @JsonProperty("start_time") LocalTime startTime,
    @JsonProperty("end_time") LocalTime endTime,
    @JsonProperty("label") String label,
    @JsonProperty("max_motorcycles") int maxMotorcycles,
    @JsonProperty("booked_count") int bookedCount,
    @JsonProperty("spots_remaining") int spotsRemaining
) {
}
