package ar.edu.itba.backend.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

/** Cuerpo para completar coords faltantes (geocoder), sin sobreescribir puntos ya guardados. */
public record PersistGeocodedCoordsDTO(
    @NotNull
    @DecimalMin("-90.0")
    @DecimalMax("90.0")
    Double latitude,

    @NotNull
    @DecimalMin("-180.0")
    @DecimalMax("180.0")
    Double longitude
) {}
