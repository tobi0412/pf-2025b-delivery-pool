package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.Payment;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.notifications.ExpoPushClient;
import ar.edu.itba.backend.notifications.ExpoPushClient.ExpoPushMessage;
import ar.edu.itba.backend.notifications.config.NotificationProperties;
import ar.edu.itba.backend.service.incident.ConfirmReturnAction;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

    private final ExpoPushClient expoPushClient;
    private final NotificationProperties properties;

    public NotificationService(ExpoPushClient expoPushClient, NotificationProperties properties) {
        this.expoPushClient = expoPushClient;
        this.properties = properties;
    }

    public void notifyOrderAssigned(Rider rider, Order order) {
        if (rider == null || order == null) {
            return;
        }
        String token = rider.getExpoPushToken();
        if (token == null || token.isBlank()) {
            log.debug("assign push omitido: rider {} sin expo_push_token", rider.getId());
            return;
        }
        String businessName = order.getBusiness() != null ? order.getBusiness().getName() : "comercio";
        expoPushClient.sendMessages(List.of(
            new ExpoPushMessage(
                token.trim(),
                "Nuevo pedido asignado",
                "Pedido #" + order.getId() + " de " + businessName,
                Map.of("type", "ORDER_ASSIGNED", "order_id", order.getId())
            )
        ));
    }

    public void notifyShiftCheckInReminder(Rider rider, ShiftReservation reservation) {
        if (rider == null || reservation == null) {
            return;
        }
        String token = rider.getExpoPushToken();
        if (token == null || token.isBlank()) {
            return;
        }
        String slotLabel = reservation.getScheduledLabel() != null
            ? reservation.getScheduledLabel()
            : "tu turno";
        expoPushClient.sendMessages(List.of(
            new ExpoPushMessage(
                token.trim(),
                "Recordatorio de turno",
                "Tu turno comienza pronto: " + slotLabel + " (" + reservation.getServiceDate() + ")",
                pushData("SHIFT_CHECK_IN_REMINDER", reservation.getId())
            )
        ));
    }

    public void notifyShiftNoShow(Rider rider, long reservationId, java.time.LocalDate serviceDate) {
        if (rider == null) {
            return;
        }
        String token = rider.getExpoPushToken();
        if (token == null || token.isBlank()) {
            log.debug("no-show push omitido: rider {} sin expo_push_token", rider.getId());
            return;
        }
        expoPushClient.sendMessages(List.of(
            new ExpoPushMessage(
                token.trim(),
                "No-show en turno",
                "No registraste check-in a tiempo para el turno del " + serviceDate,
                pushData("SHIFT_NO_SHOW", reservationId)
            )
        ));
    }

    public void notifyCashSettlementPending(Business business, Rider rider, Payment payment) {
        if (business == null || rider == null || payment == null) {
            return;
        }
        log.info(
            "cash_settlement_pending business={} rider={} payment={} amount={}",
            business.getId(),
            rider.getId(),
            payment.getId(),
            payment.getAmount()
        );
    }

    public void notifyCashSettlementConfirmed(Rider rider, Payment payment) {
        if (rider == null || payment == null) {
            return;
        }
        String token = rider.getExpoPushToken();
        if (token == null || token.isBlank()) {
            return;
        }
        expoPushClient.sendMessages(List.of(
            new ExpoPushMessage(
                token.trim(),
                "Rendición confirmada",
                "El comercio confirmó tu rendición de $" + payment.getAmount(),
                cashSettlementPushData("CASH_SETTLEMENT_CONFIRMED", payment.getId())
            )
        ));
    }

    public void notifyCashSettlementRejected(Rider rider, Payment payment) {
        if (rider == null || payment == null) {
            return;
        }
        String token = rider.getExpoPushToken();
        if (token == null || token.isBlank()) {
            return;
        }
        String reason = payment.getRejectionReason();
        String detail = reason != null && !reason.isBlank() ? reason : "Contactá al comercio o al administrador.";
        expoPushClient.sendMessages(List.of(
            new ExpoPushMessage(
                token.trim(),
                "Rendición rechazada",
                detail,
                cashSettlementPushData("CASH_SETTLEMENT_REJECTED", payment.getId())
            )
        ));
    }

    private static Map<String, Object> cashSettlementPushData(String type, Long paymentId) {
        Map<String, Object> data = new HashMap<>();
        data.put("type", type);
        if (paymentId != null) {
            data.put("payment_id", paymentId);
        }
        return Map.copyOf(data);
    }

    private static Map<String, Object> pushData(String type, Long reservationId) {
        Map<String, Object> data = new HashMap<>();
        data.put("type", type);
        if (reservationId != null) {
            data.put("reservation_id", reservationId);
        }
        return Map.copyOf(data);
    }

    public String buildPoolInvitationJoinUrl(String token, PoolInviteeType inviteeType) {
        return buildPoolInvitationJoinUrl(token, inviteeType, null);
    }

    public String buildPoolInvitationJoinUrl(String token, PoolInviteeType inviteeType, Long poolId) {
        String t = token != null ? token.trim() : "";
        if (inviteeType == PoolInviteeType.RIDER) {
            String base = resolveRiderJoinBaseUrl();
            String separator = base.contains("?") ? "&" : "?";
            String poolParam = poolId != null ? "poolId=" + poolId + "&" : "";
            return base + separator + poolParam + "token=" + t;
        }
        String web = webBaseUrl();
        return web + "/pools/join?token=" + t;
    }

    private String resolveRiderJoinBaseUrl() {
        String base = properties.getRiderJoinBaseUrl();
        if (base == null || base.isBlank()) {
            base = "/rider/join";
        }
        base = base.trim();
        if (base.startsWith("/")) {
            return webBaseUrl() + base;
        }
        return base.replaceAll("/$", "");
    }

    private String webBaseUrl() {
        String web = properties.getWebBaseUrl();
        if (web == null || web.isBlank()) {
            return "http://localhost:3000";
        }
        return web.trim().replaceAll("/$", "");
    }

    public String webPanelUrl() {
        return webBaseUrl();
    }

    public void notifyPoolInvitationCreated(Pool pool, String token, PoolInviteeType inviteeType) {
        // Push no aplica hasta que el rider tenga token; el email lo envía EmailService.
        log.debug(
            "invitation_created pool={} type={} join_url={}",
            pool != null ? pool.getId() : null,
            inviteeType,
            buildPoolInvitationJoinUrl(token, inviteeType, pool != null ? pool.getId() : null)
        );
    }

    public void notifyJoinRequestAccepted(Rider rider, Pool pool) {
        if (rider == null || pool == null) {
            return;
        }
        String token = rider.getExpoPushToken();
        if (token == null || token.isBlank()) {
            return;
        }
        expoPushClient.sendMessages(List.of(
            new ExpoPushMessage(
                token.trim(),
                "Solicitud aprobada",
                "Completá tu ingreso a " + pool.getName() + " eligiendo tus turnos.",
                Map.of("type", "JOIN_REQUEST_ACCEPTED", "pool_id", pool.getId())
            )
        ));
    }

    public void notifyJoinRequestApproved(Rider rider, Pool pool) {
        if (rider == null || pool == null) {
            return;
        }
        String token = rider.getExpoPushToken();
        if (token == null || token.isBlank()) {
            return;
        }
        expoPushClient.sendMessages(List.of(
            new ExpoPushMessage(
                token.trim(),
                "¡Bienvenido al pool!",
                "Ya formás parte de " + pool.getName() + ".",
                Map.of("type", "JOIN_REQUEST_APPROVED", "pool_id", pool.getId())
            )
        ));
    }

    public void notifyJoinRequestRejected(Rider rider, Pool pool) {
        if (rider == null || pool == null) {
            return;
        }
        String token = rider.getExpoPushToken();
        if (token == null || token.isBlank()) {
            return;
        }
        expoPushClient.sendMessages(List.of(
            new ExpoPushMessage(
                token.trim(),
                "Solicitud rechazada",
                "Tu solicitud a " + pool.getName() + " fue rechazada.",
                Map.of("type", "JOIN_REQUEST_REJECTED", "pool_id", pool.getId())
            )
        ));
    }

    public void notifyDestinationUpdated(Rider rider, Order order) {
        if (rider == null || order == null) {
            return;
        }
        String token = rider.getExpoPushToken();
        if (token == null || token.isBlank()) {
            return;
        }
        expoPushClient.sendMessages(List.of(
            new ExpoPushMessage(
                token.trim(),
                "Nueva dirección de entrega",
                "Pedido #" + order.getId() + ": " + order.getDestinationAddress(),
                Map.of("type", "ORDER_DESTINATION_UPDATED", "order_id", order.getId())
            )
        ));
    }

    public void notifyReturnConfirmed(Rider rider, Order order, ConfirmReturnAction action) {
        if (rider == null || order == null) {
            return;
        }
        String token = rider.getExpoPushToken();
        if (token == null || token.isBlank()) {
            return;
        }
        String detail = switch (action) {
            case CANCEL -> "El comercio confirmó la devolución. Pedido cancelado.";
            case REQUEUE, REQUEUE_PRIORITY -> "Devolución confirmada. El pedido se reencolará para otro repartidor.";
        };
        expoPushClient.sendMessages(List.of(
            new ExpoPushMessage(
                token.trim(),
                "Devolución confirmada",
                detail,
                Map.of("type", "ORDER_RETURN_CONFIRMED", "order_id", order.getId())
            )
        ));
    }
}
