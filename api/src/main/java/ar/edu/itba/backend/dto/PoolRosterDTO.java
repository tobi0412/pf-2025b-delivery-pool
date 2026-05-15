package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

public record PoolRosterDTO(
    @JsonProperty("pool") PoolDTO pool,
    @JsonProperty("businesses") List<PoolRosterBusinessDTO> businesses,
    @JsonProperty("riders") List<PoolRosterRiderDTO> riders
) {
}
