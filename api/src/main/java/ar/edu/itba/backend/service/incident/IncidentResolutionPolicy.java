package ar.edu.itba.backend.service.incident;

import ar.edu.itba.backend.model.IncidentCode;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import org.springframework.stereotype.Component;

@Component
public class IncidentResolutionPolicy {

    public void validateAllowed(IncidentCode code, Order order) {
        boolean pickedUp = order.getPickedUpDate() != null;
        OrderStatus status = order.getStatus();

        switch (code) {
            case CLIENT_ABSENT -> {
                if (status != OrderStatus.IN_TRAVEL || !pickedUp) {
                    throw new IllegalArgumentException(
                        "Cliente ausente solo aplica cuando ya estás en camino al cliente."
                    );
                }
            }
            case MERCHANT_CLOSED -> {
                if (status != OrderStatus.ASSIGNED || pickedUp) {
                    throw new IllegalArgumentException(
                        "Comercio cerrado solo aplica al llegar al local, antes de retirar el pedido."
                    );
                }
            }
            case WRONG_ADDRESS, ORDER_DAMAGED, RIDER_EMERGENCY -> {
                if (status != OrderStatus.ASSIGNED && status != OrderStatus.IN_TRAVEL) {
                    throw new IllegalArgumentException(
                        "Esta incidencia solo aplica en pedidos ASSIGNED o IN_TRAVEL."
                    );
                }
            }
            default -> throw new IllegalArgumentException("Código de incidencia no soportado.");
        }
    }

    public IncidentOutcome resolve(IncidentCode code, Order order) {
        boolean pickedUp = order.getPickedUpDate() != null;
        return switch (code) {
            case CLIENT_ABSENT -> new IncidentOutcome(IncidentOutcomeType.RETURN_TO_MERCHANT);
            case WRONG_ADDRESS -> new IncidentOutcome(IncidentOutcomeType.AWAIT_ADDRESS_FIX);
            case MERCHANT_CLOSED -> new IncidentOutcome(IncidentOutcomeType.CANCEL_IMMEDIATE);
            case ORDER_DAMAGED -> pickedUp
                ? new IncidentOutcome(IncidentOutcomeType.RETURN_TO_MERCHANT)
                : new IncidentOutcome(IncidentOutcomeType.AWAIT_MERCHANT_REMEDIATION);
            case RIDER_EMERGENCY -> pickedUp
                ? new IncidentOutcome(IncidentOutcomeType.RETURN_TO_MERCHANT)
                : new IncidentOutcome(IncidentOutcomeType.REASSIGN_READY);
        };
    }

    public ConfirmReturnAction defaultConfirmReturnAction(IncidentCode code) {
        return switch (code) {
            case RIDER_EMERGENCY -> ConfirmReturnAction.REQUEUE_PRIORITY;
            case CLIENT_ABSENT, WRONG_ADDRESS, ORDER_DAMAGED, MERCHANT_CLOSED -> ConfirmReturnAction.CANCEL;
        };
    }
}
