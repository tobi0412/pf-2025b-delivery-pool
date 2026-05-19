package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.ShiftBookingStatus;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

public record RiderShiftBookingDTO(
    @JsonProperty("id") long id,
    @JsonProperty("rider_id") long riderId,
    @JsonProperty("rider_name") String riderName,
    @JsonProperty("pool_id") long poolId,
    @JsonProperty("slot_id") long slotId,
    @JsonProperty("service_date") LocalDate serviceDate,
    @JsonProperty("start_time") LocalTime startTime,
    @JsonProperty("end_time") LocalTime endTime,
    @JsonProperty("slot_label") String slotLabel,
    @JsonProperty("status") ShiftBookingStatus status,
    @JsonProperty("late_cancel") boolean lateCancel,
    @JsonProperty("checked_in_at") LocalDateTime checkedInAt,
    @JsonProperty("checked_out_at") LocalDateTime checkedOutAt
) {
}
