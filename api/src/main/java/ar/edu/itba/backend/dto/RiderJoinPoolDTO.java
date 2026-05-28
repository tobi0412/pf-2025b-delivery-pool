package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;

import java.util.List;

public record RiderJoinPoolDTO(
    @NotBlank @JsonProperty("invitation_token") String invitationToken,
    @NotEmpty @Valid
    @JsonProperty("reservation_requests")
    @JsonAlias("booking_requests")
    List<ShiftReservationRequestDTO> reservationRequests,
    @JsonProperty("terms_version") String termsVersion,
    @JsonProperty("terms_accepted") Boolean termsAccepted
) {
}
