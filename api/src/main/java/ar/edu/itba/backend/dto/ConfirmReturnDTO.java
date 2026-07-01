package ar.edu.itba.backend.dto;

import ar.edu.itba.backend.service.incident.ConfirmReturnAction;
import com.fasterxml.jackson.annotation.JsonProperty;
public record ConfirmReturnDTO(
    @JsonProperty("action")
    ConfirmReturnAction action
) {}
