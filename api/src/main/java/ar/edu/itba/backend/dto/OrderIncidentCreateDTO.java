package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.model.IncidentCode;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;

public record OrderIncidentCreateDTO(
    @JsonProperty("code")
    @NotNull(message = "code es requerido")
    IncidentCode code,
    @JsonProperty("notes")
    String notes,
    @JsonProperty("rider_latitude")
    Double riderLatitude,
    @JsonProperty("rider_longitude")
    Double riderLongitude
) {
}
