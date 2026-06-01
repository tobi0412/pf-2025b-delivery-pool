package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;

import java.util.List;

public record PoolJoinRequestCompleteDTO(
    @NotEmpty @Valid
    @JsonProperty("reservation_requests")
    List<ShiftReservationRequestDTO> reservationRequests
) {}
