package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.notifications.EmailTemplateBuilder;
import ar.edu.itba.backend.notifications.EmailTemplateBuilder.EmailMessage;
import ar.edu.itba.backend.notifications.EmailTemplateBuilder.Tone;
import ar.edu.itba.backend.notifications.config.EmailProperties;
import ar.edu.itba.backend.util.DisplayNames;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);
    private static final DateTimeFormatter EMAIL_DATETIME = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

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
        EmailMessage message = EmailTemplateBuilder.build(
            "Te invitaron a un pool",
            "Fuiste invitado a unirte al pool \"" + poolName + "\". Completá tu ingreso con el botón de abajo.",
            List.of(EmailTemplateBuilder.detail("Pool", poolName)),
            "El enlace vence en unos días.",
            "Unirme al pool",
            joinUrl,
            Tone.INFO
        );
        send(toEmail.trim(), subject, message);
    }

    public void sendLiquidationClosed(String toEmail, long liquidationId, String poolName, LocalDateTime periodStart, LocalDateTime periodEnd) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String safePoolName = poolName != null ? poolName : "pool";
        String subject = "Liquidación cerrada — " + safePoolName;
        EmailMessage message = EmailTemplateBuilder.build(
            "Liquidación cerrada",
            "La liquidación fue cerrada y ya podés revisar el detalle de costos en el panel web.",
            List.of(
                EmailTemplateBuilder.detail("Liquidación", "#" + liquidationId),
                EmailTemplateBuilder.detail("Pool", safePoolName),
                EmailTemplateBuilder.detail("Período", formatPeriod(periodStart, periodEnd))
            ),
            null,
            "Ver liquidación",
            notificationService.webPanelUrl() + "/liquidaciones",
            Tone.SUCCESS
        );
        send(toEmail.trim(), subject, message);
    }

    public void sendShiftNoShowAdminAlert(String toEmail, String riderLabel, String poolName, LocalDateTime slotStart) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String safePoolName = poolName != null ? poolName : "pool";
        String subject = "No-show de repartidor — " + safePoolName;
        EmailMessage message = EmailTemplateBuilder.build(
            "Repartidor marcado como no-show",
            "Un repartidor no se presentó a su turno. Revisá la planificación del pool para tomar acción.",
            List.of(
                EmailTemplateBuilder.detail("Repartidor", riderLabel),
                EmailTemplateBuilder.detail("Pool", safePoolName),
                EmailTemplateBuilder.detail("Inicio de slot", formatDateTime(slotStart))
            ),
            null,
            "Ir al panel",
            notificationService.webPanelUrl(),
            Tone.WARNING
        );
        send(toEmail.trim(), subject, message);
    }

    public void sendJoinRequestAdminAlert(String toEmail, String poolName, String requesterName, String requesterType) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String safePoolName = poolName != null ? poolName : "";
        String subject = "Nueva solicitud de ingreso — " + (safePoolName.isBlank() ? "pool" : safePoolName);
        EmailMessage message = EmailTemplateBuilder.build(
            "Nueva solicitud de ingreso",
            requesterName + " solicitó unirse al pool. Revisá la bandeja de solicitudes para aprobar o rechazar.",
            List.of(
                EmailTemplateBuilder.detail("Solicitante", requesterName),
                EmailTemplateBuilder.detail("Tipo", requesterType),
                EmailTemplateBuilder.detail("Pool", safePoolName)
            ),
            null,
            "Revisar solicitudes",
            notificationService.webPanelUrl() + "/pools",
            Tone.INFO
        );
        send(toEmail.trim(), subject, message);
    }

    public void sendCashSettlementPending(
        String toEmail,
        String businessName,
        Rider rider,
        BigDecimal amount
    ) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String riderLabel = rider != null ? DisplayNames.rider(rider) : "repartidor";
        String safeBusinessName = businessName != null ? businessName : "comercio";
        String subject = "Rendición de efectivo pendiente — " + safeBusinessName;
        EmailMessage message = EmailTemplateBuilder.build(
            "Rendición de efectivo pendiente",
            "Un repartidor solicitó rendir efectivo en tu local. Confirmá o rechazá la rendición desde el panel.",
            List.of(
                EmailTemplateBuilder.detail("Comercio", safeBusinessName),
                EmailTemplateBuilder.detail("Repartidor", riderLabel),
                EmailTemplateBuilder.detail("Monto", formatMoney(amount))
            ),
            null,
            "Revisar rendición",
            notificationService.webPanelUrl(),
            Tone.WARNING
        );
        send(toEmail.trim(), subject, message);
    }

    public void sendCashCompensationTransferRequired(
        String toEmail,
        String businessName,
        String poolName,
        BigDecimal amount,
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
        String safeBusinessName = businessName != null ? businessName : "comercio";
        String safePoolName = poolName != null ? poolName : "";
        String subject = "Compensación diaria — transferí al administrador";
        EmailMessage message = EmailTemplateBuilder.build(
            "Transferencia pendiente al administrador",
            "Debés transferir la compensación diaria al administrador del pool y subir el comprobante en el panel web.",
            List.of(
                EmailTemplateBuilder.detail("Comercio", safeBusinessName),
                EmailTemplateBuilder.detail("Pool", safePoolName),
                EmailTemplateBuilder.detail("Monto", formatMoney(amount)),
                EmailTemplateBuilder.detail("Datos de cobro", payout),
                EmailTemplateBuilder.detail("Plazo", formatDateTime(deadline))
            ),
            null,
            "Subir comprobante",
            notificationService.webPanelUrl(),
            Tone.WARNING
        );
        send(toEmail.trim(), subject, message);
    }

    public void sendCashCompensationProofRejected(
        String toEmail,
        String businessName,
        String poolName,
        BigDecimal amount,
        String reason
    ) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String safePoolName = poolName != null ? poolName : "";
        String subject = "Comprobante rechazado — compensación diaria";
        List<EmailTemplateBuilder.Detail> details = new ArrayList<>(List.of(
            EmailTemplateBuilder.detail("Comercio", businessName != null ? businessName : "comercio"),
            EmailTemplateBuilder.detail("Pool", safePoolName),
            EmailTemplateBuilder.detail("Monto", formatMoney(amount))
        ));
        if (reason != null && !reason.isBlank()) {
            details.add(EmailTemplateBuilder.detail("Motivo", reason));
        }
        EmailMessage message = EmailTemplateBuilder.build(
            "Comprobante rechazado",
            "Tu comprobante de compensación fue rechazado. Subí uno nuevo desde el panel web.",
            details,
            null,
            "Subir nuevo comprobante",
            notificationService.webPanelUrl(),
            Tone.DANGER
        );
        send(toEmail.trim(), subject, message);
    }

    public void sendCashCompensationOutboundPaid(
        String toEmail,
        String businessName,
        String poolName,
        BigDecimal amount
    ) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String safePoolName = poolName != null ? poolName : "pool";
        String subject = "Compensación recibida — " + safePoolName;
        EmailMessage message = EmailTemplateBuilder.build(
            "Compensación registrada",
            "Se registró el pago de compensación. Podés ver el comprobante en el panel web.",
            List.of(
                EmailTemplateBuilder.detail("Comercio", businessName != null ? businessName : "comercio"),
                EmailTemplateBuilder.detail("Pool", safePoolName),
                EmailTemplateBuilder.detail("Monto", formatMoney(amount))
            ),
            null,
            "Ver comprobante",
            notificationService.webPanelUrl(),
            Tone.SUCCESS
        );
        send(toEmail.trim(), subject, message);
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
        String safePoolName = poolName != null ? poolName : "pool";
        String subject = "Resumen ciclo compensación — " + safePoolName;
        EmailMessage message = EmailTemplateBuilder.build(
            "Resumen del ciclo de compensación",
            "Se abrió un nuevo ciclo diario de compensación. Revisá la matriz en el panel admin del pool.",
            List.of(
                EmailTemplateBuilder.detail("Pool", safePoolName),
                EmailTemplateBuilder.detail("Período", formatPeriod(periodStart, periodEnd)),
                EmailTemplateBuilder.detail("Entradas pendientes", String.valueOf(inboundCount)),
                EmailTemplateBuilder.detail("Salidas a distribuir", String.valueOf(outboundCount))
            ),
            null,
            "Ver matriz de compensación",
            notificationService.webPanelUrl(),
            Tone.INFO
        );
        send(toEmail.trim(), subject, message);
    }

    public void sendCashCompensationAdminPayoutMissing(String toEmail, String poolName) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String safePoolName = poolName != null ? poolName : "pool";
        String subject = "Configurá CBU del admin — compensación diaria";
        EmailMessage message = EmailTemplateBuilder.build(
            "Faltan datos de cobro del administrador",
            "No se pudo abrir el ciclo diario de compensación porque falta el CBU del administrador.",
            List.of(EmailTemplateBuilder.detail("Pool", safePoolName)),
            "Completá los datos de cobro en Mi perfil para habilitar la compensación.",
            "Completar perfil",
            notificationService.webPanelUrl() + "/profile",
            Tone.WARNING
        );
        send(toEmail.trim(), subject, message);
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
        String safePoolName = poolName != null ? poolName : "";
        String subject = "Incidencia reportada — pedido #" + orderId;
        EmailMessage message = EmailTemplateBuilder.build(
            "Incidencia en un pedido",
            "Se reportó una incidencia que requiere revisión en el panel de operaciones.",
            incidentDetails(safePoolName, orderId, codeLabel, riderLabel, notes),
            null,
            "Revisar incidencia",
            notificationService.webPanelUrl(),
            Tone.DANGER
        );
        send(toEmail.trim(), subject, message);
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
        String safePoolName = poolName != null ? poolName : "";
        String subject = "Incidencia en pool — pedido #" + orderId;
        EmailMessage message = EmailTemplateBuilder.build(
            "Incidencia operativa",
            "Se registró una incidencia en un pedido del pool.",
            incidentDetails(safePoolName, orderId, codeLabel, riderLabel, notes),
            null,
            "Ir al panel",
            notificationService.webPanelUrl(),
            Tone.WARNING
        );
        send(toEmail.trim(), subject, message);
    }

    public void sendOrderReturningPending(String toEmail, String poolName, long orderId) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "Esperando devolución — pedido #" + orderId;
        EmailMessage message = EmailTemplateBuilder.build(
            "Pedido en devolución",
            "El pedido está volviendo al local. Confirmá la recepción cuando el repartidor entregue la mercadería.",
            List.of(
                EmailTemplateBuilder.detail("Pedido", "#" + orderId),
                EmailTemplateBuilder.detail("Pool", poolName != null ? poolName : "")
            ),
            null,
            "Confirmar recepción",
            notificationService.webPanelUrl(),
            Tone.INFO
        );
        send(toEmail.trim(), subject, message);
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
        String footnote = windowMinutes > 0
            ? "Si no corregís a tiempo, el pedido se cancelará y puede requerir devolución."
            : null;
        EmailMessage message = EmailTemplateBuilder.build(
            "Dirección incorrecta",
            "Se reportó una dirección incorrecta. Tenés "
                + windowMinutes
                + " minutos para actualizarla en el panel web.",
            List.of(
                EmailTemplateBuilder.detail("Pedido", "#" + orderId),
                EmailTemplateBuilder.detail("Pool", poolName != null ? poolName : ""),
                EmailTemplateBuilder.detail("Tiempo disponible", windowMinutes + " minutos")
            ),
            footnote,
            "Corregir dirección",
            notificationService.webPanelUrl(),
            Tone.WARNING
        );
        send(toEmail.trim(), subject, message);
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
        EmailMessage message = EmailTemplateBuilder.build(
            "Pedido dañado",
            "Se reportó un pedido dañado. Reemplazalo y confirmalo en el panel dentro del plazo indicado.",
            List.of(
                EmailTemplateBuilder.detail("Pedido", "#" + orderId),
                EmailTemplateBuilder.detail("Pool", poolName != null ? poolName : ""),
                EmailTemplateBuilder.detail("Plazo", windowMinutes + " minutos")
            ),
            null,
            "Gestionar pedido",
            notificationService.webPanelUrl(),
            Tone.WARNING
        );
        send(toEmail.trim(), subject, message);
    }

    public void sendMerchantClosedConfirmationNeeded(
        String toEmail,
        String poolName,
        long orderId,
        int windowMinutes,
        String riderLabel
    ) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "¿Estás abierto? — pedido #" + orderId;
        EmailMessage message = EmailTemplateBuilder.build(
            "Confirmá si el local está abierto",
            riderLabel + " reportó que el comercio está cerrado. Confirmá en el panel si el local está abierto o cerrado.",
            List.of(
                EmailTemplateBuilder.detail("Pedido", "#" + orderId),
                EmailTemplateBuilder.detail("Pool", poolName != null ? poolName : ""),
                EmailTemplateBuilder.detail("Repartidor", riderLabel),
                EmailTemplateBuilder.detail("Plazo", windowMinutes + " minutos")
            ),
            "Si confirmás que estás abierto, se registrará una penalización al repartidor por reporte falso.",
            "Responder en el panel",
            notificationService.webPanelUrl(),
            Tone.WARNING
        );
        send(toEmail.trim(), subject, message);
    }

    public void sendReturnConfirmed(String toEmail, String poolName, long orderId, String action) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String subject = "Devolución confirmada — pedido #" + orderId;
        EmailMessage message = EmailTemplateBuilder.build(
            "Devolución confirmada",
            "Se confirmó la devolución del pedido en el local.",
            List.of(
                EmailTemplateBuilder.detail("Pedido", "#" + orderId),
                EmailTemplateBuilder.detail("Pool", poolName != null ? poolName : ""),
                EmailTemplateBuilder.detail("Acción", action)
            ),
            null,
            "Ver pedido",
            notificationService.webPanelUrl(),
            Tone.SUCCESS
        );
        send(toEmail.trim(), subject, message);
    }

    private List<EmailTemplateBuilder.Detail> incidentDetails(
        String poolName,
        long orderId,
        String codeLabel,
        String riderLabel,
        String notes
    ) {
        List<EmailTemplateBuilder.Detail> details = new ArrayList<>(List.of(
            EmailTemplateBuilder.detail("Pedido", "#" + orderId),
            EmailTemplateBuilder.detail("Pool", poolName),
            EmailTemplateBuilder.detail("Motivo", codeLabel),
            EmailTemplateBuilder.detail("Repartidor", riderLabel)
        ));
        if (notes != null && !notes.isBlank()) {
            details.add(EmailTemplateBuilder.detail("Notas", notes));
        }
        return details;
    }

    private static String formatDateTime(LocalDateTime value) {
        return value != null ? value.format(EMAIL_DATETIME) : "—";
    }

    private static String formatPeriod(LocalDateTime start, LocalDateTime end) {
        return formatDateTime(start) + " — " + formatDateTime(end);
    }

    private static String formatMoney(BigDecimal amount) {
        return amount != null ? "$" + amount : "$0";
    }

    private void send(String to, String subject, EmailMessage message) {
        if (!emailProperties.isConfigured()) {
            log.debug("email omitido (SMTP no configurado): to={} subject={}", to, subject);
            return;
        }
        try {
            MimeMessage mimeMessage = sender().createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mimeMessage, true, "UTF-8");
            helper.setFrom(emailProperties.getFrom());
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(message.plainText(), message.html());
            sender().send(mimeMessage);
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
