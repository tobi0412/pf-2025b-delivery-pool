package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.ShiftReservationEventType;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

public record ShiftReservationEventDTO(
    @JsonProperty("id") long id,
    @JsonProperty("reservation_id") Long reservationId,
    @JsonProperty("rider_id") long riderId,
    @JsonProperty("rider_name") String riderName,
    @JsonProperty("pool_id") long poolId,
    @JsonProperty("slot_id") long slotId,
    @JsonProperty("service_date") LocalDate serviceDate,
    @JsonProperty("start_time") LocalTime startTime,
    @JsonProperty("end_time") LocalTime endTime,
    @JsonProperty("slot_label") String slotLabel,
    @JsonProperty("event_type") ShiftReservationEventType eventType,
    @JsonProperty("occurred_at") LocalDateTime occurredAt,
    @JsonProperty("metadata_json") String metadataJson
) {
}
