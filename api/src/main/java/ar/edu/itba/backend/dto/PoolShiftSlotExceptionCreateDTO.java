package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.time.LocalTime;

public record PoolShiftSlotExceptionCreateDTO(
    @NotNull @JsonProperty("service_date") LocalDate serviceDate,
    @JsonProperty("cancelled") Boolean cancelled,
    @JsonProperty("start_time") LocalTime startTime,
    @JsonProperty("end_time") LocalTime endTime,
    @JsonProperty("label") String label,
    @Min(1) @JsonProperty("max_motorcycles") Integer maxMotorcycles
) {
}
