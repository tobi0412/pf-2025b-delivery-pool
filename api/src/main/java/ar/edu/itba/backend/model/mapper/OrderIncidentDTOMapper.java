package ar.edu.itba.backend.model.mapper;

import ar.edu.itba.backend.dto.OrderIncidentDTO;
import ar.edu.itba.backend.model.OrderIncident;

public final class OrderIncidentDTOMapper {

    private OrderIncidentDTOMapper() {
    }

    public static OrderIncidentDTO map(OrderIncident incident) {
        return new OrderIncidentDTO(
            incident.getId(),
            incident.getOrder().getId(),
            incident.getRider().getId(),
            incident.getCode(),
            incident.getCode() != null ? incident.getCode().displayName() : null,
            incident.getNotes(),
            incident.getCreatedAt(),
            incident.getResolvedBy()
        );
    }
}
