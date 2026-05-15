package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record PoolRosterBusinessDTO(
    Long id,
    String name,
    @JsonProperty("is_admin") boolean admin
) {
}
