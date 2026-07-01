package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.notifications.config.EmailProperties;
import ar.edu.itba.backend.util.DisplayNames;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.Properties;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final EmailProperties emailProperties;
    private final NotificationService notificationService;
    private volatile JavaMailSender mailSender;

    public EmailService(EmailProperties emailProperties, NotificationService notificationService) {
        this.emailProperties = emailProperties;
        this.notificationService = notificationService;
    }

    public void sendPoolInvitation(String toEmail, Pool pool, String token, PoolInviteeType inviteeType) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        Long poolId = pool != null ? pool.getId() : null;
        String joinUrl = notificationService.buildPoolInvitationJoinUrl(token, inviteeType, poolId);
        String poolName = pool != null && pool.getName() != null ? pool.getName() : "DeliveryPool";
        String subject = "Invitación al pool " + poolName;
        String body =
            "Fuiste invitado a unirte al pool \"" + poolName + "\".\n\n"
                + "Usá este enlace para unirte:\n"
                + joinUrl
                + "\n\nEl enlace vence en unos días.";
        send(toEmail.trim(), subject, body);
    }

    public void sendLiquidationClosed(String toEmail, long liquidationId, String poolName, LocalDateTime periodStart, LocalDateTime periodEnd) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "Liquidación cerrada — " + (poolName != null ? poolName : "pool");
        String body =
            "La liquidación #" + liquidationId + " fue cerrada.\n"
                + "Período: " + periodStart + " — " + periodEnd + "\n\n"
                + "Revisá el panel web para el detalle de costos.";
        send(toEmail.trim(), subject, body);
    }

    public void sendShiftNoShowAdminAlert(String toEmail, String riderLabel, String poolName, LocalDateTime slotStart) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "No-show de repartidor — " + (poolName != null ? poolName : "pool");
        String body =
            "El repartidor " + riderLabel + " fue marcado como no-show.\n"
                + "Inicio de slot: " + slotStart + "\n";
        send(toEmail.trim(), subject, body);
    }

    public void sendJoinRequestAdminAlert(String toEmail, String poolName, String requesterName, String requesterType) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "Nueva solicitud de ingreso — " + (poolName != null ? poolName : "pool");
        String body =
            requesterName + " (" + requesterType + ") solicitó unirse al pool \""
                + (poolName != null ? poolName : "")
                + "\".\n\nRevisá la bandeja de solicitudes en el panel del pool.";
        send(toEmail.trim(), subject, body);
    }

    public void sendCashSettlementPending(
        String toEmail,
        String businessName,
        Rider rider,
        java.math.BigDecimal amount
    ) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String riderLabel = rider != null ? DisplayNames.rider(rider) : "repartidor";
        String subject = "Rendición de efectivo pendiente — " + (businessName != null ? businessName : "comercio");
        String body =
            "El repartidor " + riderLabel + " solicitó rendir $" + amount + " en tu local.\n\n"
                + "Ingresá al panel web del pool para confirmar o rechazar la rendición.";
        send(toEmail.trim(), subject, body);
    }

    public void sendCashCompensationTransferRequired(
        String toEmail,
        String businessName,
        String poolName,
        java.math.BigDecimal amount,
        String adminCbu,
        String adminAlias,
        LocalDateTime deadline
    ) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String payout = adminAlias != null && !adminAlias.isBlank()
            ? "Alias: " + adminAlias
            : (adminCbu != null && !adminCbu.isBlank() ? "CBU: " + adminCbu : "(consultar admin)");
        String subject = "Compensación diaria — transferí al administrador";
        String body =
            "Hola " + (businessName != null ? businessName : "comercio") + ",\n\n"
                + "En el pool \"" + (poolName != null ? poolName : "") + "\" debés transferir $"
                + amount + " al administrador.\n"
                + payout + "\n"
                + "Plazo: " + deadline + "\n\n"
                + "Subí el comprobante en el panel web.";
        send(toEmail.trim(), subject, body);
    }

    public void sendCashCompensationProofRejected(
        String toEmail,
        String businessName,
        String poolName,
        java.math.BigDecimal amount,
        String reason
    ) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "Comprobante rechazado — compensación diaria";
        String body =
            "Tu comprobante por $" + amount + " en \"" + (poolName != null ? poolName : "") + "\" fue rechazado.\n"
                + (reason != null ? "Motivo: " + reason + "\n\n" : "\n")
                + "Subí un nuevo comprobante desde el panel web.";
        send(toEmail.trim(), subject, body);
    }

    public void sendCashCompensationOutboundPaid(
        String toEmail,
        String businessName,
        String poolName,
        java.math.BigDecimal amount
    ) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "Compensación recibida — " + (poolName != null ? poolName : "pool");
        String body =
            "Se registró el pago de compensación por $" + amount + ".\n"
                + "Podés ver el comprobante en el panel web.";
        send(toEmail.trim(), subject, body);
    }

    public void sendCashCompensationCycleSummary(
        String toEmail,
        String poolName,
        LocalDateTime periodStart,
        LocalDateTime periodEnd,
        int inboundCount,
        int outboundCount
    ) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "Resumen ciclo compensación — " + (poolName != null ? poolName : "pool");
        String body =
            "Ciclo " + periodStart + " — " + periodEnd + "\n"
                + "Entradas pendientes: " + inboundCount + "\n"
                + "Salidas a distribuir: " + outboundCount + "\n\n"
                + "Revisá la matriz en el panel admin del pool.";
        send(toEmail.trim(), subject, body);
    }

    public void sendCashCompensationAdminPayoutMissing(String toEmail, String poolName) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "Configurá CBU del admin — compensación diaria";
        String body =
            "No se pudo abrir el ciclo diario de compensación en \"" + (poolName != null ? poolName : "pool")
                + "\" porque falta el CBU del administrador.\n\n"
                + "Completá los datos de cobro en Mi perfil.";
        send(toEmail.trim(), subject, body);
    }

    public void sendIncidentReported(
        String toEmail,
        String poolName,
        long orderId,
        String codeLabel,
        String riderLabel,
        String notes
    ) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "Incidencia reportada — pedido #" + orderId;
        String body =
            "Se reportó una incidencia en el pedido #" + orderId + " del pool \""
                + (poolName != null ? poolName : "")
                + "\".\n\n"
                + "Motivo: " + codeLabel + "\n"
                + "Repartidor: " + riderLabel + "\n"
                + (notes != null && !notes.isBlank() ? "Notas: " + notes + "\n\n" : "\n")
                + "Revisá el panel de operaciones para las acciones disponibles.";
        send(toEmail.trim(), subject, body);
    }

    public void sendIncidentReportedAdmin(
        String toEmail,
        String poolName,
        long orderId,
        String codeLabel,
        String riderLabel,
        String notes
    ) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "Incidencia en pool — pedido #" + orderId;
        String body =
            "Incidencia \"" + codeLabel + "\" en pedido #" + orderId + " (pool \""
                + (poolName != null ? poolName : "")
                + "\").\n"
                + "Repartidor: " + riderLabel + "\n"
                + (notes != null && !notes.isBlank() ? "Notas: " + notes : "");
        send(toEmail.trim(), subject, body);
    }

    public void sendOrderReturningPending(String toEmail, String poolName, long orderId) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "Esperando devolución — pedido #" + orderId;
        String body =
            "El pedido #" + orderId + " está en devolución al local.\n"
                + "Confirmá la recepción en el panel cuando el repartidor entregue la mercadería.";
        send(toEmail.trim(), subject, body);
    }

    public void sendAddressCorrectionNeeded(
        String toEmail,
        String poolName,
        long orderId,
        int windowMinutes
    ) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "Corregí la dirección — pedido #" + orderId;
        String body =
            "Dirección incorrecta reportada en pedido #" + orderId + ".\n"
                + "Tenés " + windowMinutes + " minutos para actualizar la dirección en el panel web.\n"
                + "Si no corregís a tiempo, el pedido se cancelará"
                + (windowMinutes > 0 ? " y puede requerir devolución." : ".");
        send(toEmail.trim(), subject, body);
    }

    public void sendMerchantRemediationNeeded(
        String toEmail,
        String poolName,
        long orderId,
        int windowMinutes
    ) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "Pedido dañado — acción requerida #" + orderId;
        String body =
            "Se reportó pedido dañado en #" + orderId + ".\n"
                + "Tenés " + windowMinutes + " minutos para reemplazar el pedido y confirmarlo en el panel.";
        send(toEmail.trim(), subject, body);
    }

    public void sendReturnConfirmed(String toEmail, String poolName, long orderId, String action) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "Devolución confirmada — pedido #" + orderId;
        String body =
            "Se confirmó la devolución del pedido #" + orderId + ".\n"
                + "Acción: " + action;
        send(toEmail.trim(), subject, body);
    }

    private void send(String to, String subject, String text) {
        if (!emailProperties.isConfigured()) {
            log.debug("email omitido (SMTP no configurado): to={} subject={}", to, subject);
            return;
        }
        try {
            SimpleMailMessage msg = new SimpleMailMessage();
            msg.setFrom(emailProperties.getFrom());
            msg.setTo(to);
            msg.setSubject(subject);
            msg.setText(text);
            sender().send(msg);
            log.info("email enviado a={} subject={}", to, subject);
        } catch (Exception e) {
            log.warn("falló email a={} subject={}: {}", to, subject, e.getMessage());
        }
    }

    private JavaMailSender sender() {
        if (mailSender == null) {
            synchronized (this) {
                if (mailSender == null) {
                    JavaMailSenderImpl impl = new JavaMailSenderImpl();
                    impl.setHost(emailProperties.getHost());
                    impl.setPort(emailProperties.getPort());
                    if (emailProperties.getUsername() != null && !emailProperties.getUsername().isBlank()) {
                        impl.setUsername(emailProperties.getUsername());
                        impl.setPassword(emailProperties.getPassword());
                    }
                    Properties props = impl.getJavaMailProperties();
                    props.put("mail.transport.protocol", "smtp");
                    props.put("mail.smtp.auth", String.valueOf(
                        emailProperties.getUsername() != null && !emailProperties.getUsername().isBlank()
                    ));
                    props.put("mail.smtp.starttls.enable", String.valueOf(emailProperties.isStarttls()));
                    mailSender = impl;
                }
            }
        }
        return mailSender;
    }
}
