package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record PoolRosterBusinessDTO(
    Long id,
    String name,
    String phone,
    @JsonProperty("is_admin") boolean admin
) {
}
