package ar.edu.itba.backend.model.mapper;

import ar.edu.itba.backend.dto.OrderIncidentDTO;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderIncident;
import ar.edu.itba.backend.model.OrderStatus;

public final class OrderIncidentDTOMapper {

    private OrderIncidentDTOMapper() {
    }

    public static OrderIncidentDTO map(OrderIncident incident) {
        return map(incident, incident.getOrder());
    }

    public static OrderIncidentDTO map(OrderIncident incident, Order order) {
        OrderStatus statusAfter = order != null ? order.getStatus() : null;
        boolean requiresReturn = order != null && order.isReturnRequired();
        String outcome = inferOutcome(incident, order);
        return new OrderIncidentDTO(
            incident.getId(),
            order != null ? order.getId() : incident.getOrder().getId(),
            incident.getRider().getId(),
            incident.getCode(),
            incident.getCode() != null ? incident.getCode().displayName() : null,
            incident.getNotes(),
            incident.getCreatedAt(),
            incident.getResolvedBy(),
            outcome,
            statusAfter,
            requiresReturn
        );
    }

    private static String inferOutcome(OrderIncident incident, Order order) {
        if (incident.getCode() == null || order == null) {
            return null;
        }
        OrderStatus status = order.getStatus();
        return switch (incident.getCode()) {
            case CLIENT_ABSENT -> status == OrderStatus.RETURNING ? "RETURN_TO_MERCHANT" : null;
            case WRONG_ADDRESS -> status == OrderStatus.AWAITING_ADDRESS_FIX
                ? "AWAIT_ADDRESS_FIX"
                : (status == OrderStatus.RETURNING ? "RETURN_TO_MERCHANT" : "CANCEL_IMMEDIATE");
            case MERCHANT_CLOSED -> status == OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM
                ? "AWAIT_MERCHANT_CLOSED_CONFIRM"
                : (status == OrderStatus.CANCELLED ? "CANCEL_IMMEDIATE" : null);
            case ORDER_DAMAGED -> status == OrderStatus.RETURNING ? "RETURN_TO_MERCHANT" : "CANCEL_IMMEDIATE";
            case RIDER_EMERGENCY -> status == OrderStatus.READY
                ? "REASSIGN_READY"
                : (status == OrderStatus.RETURNING ? "RETURN_TO_MERCHANT" : null);
        };
    }
}
