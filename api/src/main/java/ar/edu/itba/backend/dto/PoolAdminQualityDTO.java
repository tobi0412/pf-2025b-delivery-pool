package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

public record PoolAdminQualityDTO(
    @JsonProperty("businesses") List<BusinessQualityRowDTO> businesses
) {}
