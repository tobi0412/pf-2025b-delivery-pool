package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;

public record UpdateOrderDestinationDTO(
    @NotBlank
    @JsonProperty("destination_address")
    String destinationAddress,

    @JsonProperty("destination_latitude")
    Double destinationLatitude,

    @JsonProperty("destination_longitude")
    Double destinationLongitude
) {}
