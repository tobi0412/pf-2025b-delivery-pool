package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.DayOfWeek;

public record ShiftReservationDTO(
    @JsonProperty("id") long id,
    @JsonProperty("rider_id") long riderId,
    @JsonProperty("rider_name") String riderName,
    @JsonProperty("pool_id") long poolId,
    @JsonProperty("slot_id") long slotId,
    @JsonProperty("service_date") LocalDate serviceDate,
    @JsonProperty("day_of_week") DayOfWeek dayOfWeek,
    @JsonProperty("start_time") LocalTime startTime,
    @JsonProperty("end_time") LocalTime endTime,
    @JsonProperty("slot_label") String slotLabel,
    @JsonProperty("checked_in") boolean checkedIn,
    @JsonProperty("checked_in_at") LocalDateTime checkedInAt,
    @JsonProperty("checked_out_at") LocalDateTime checkedOutAt
) {
}
