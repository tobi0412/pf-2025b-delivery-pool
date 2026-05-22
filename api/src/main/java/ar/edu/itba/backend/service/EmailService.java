package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.notifications.config.EmailProperties;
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

    public void sendCashSettlementPending(
        String toEmail,
        String businessName,
        Rider rider,
        java.math.BigDecimal amount
    ) {
        if (toEmail == null || toEmail.isBlank()) {
            return;
        }
        String riderLabel = rider != null
            ? rider.getFirstName() + " " + rider.getSurname()
            : "repartidor";
        String subject = "Rendición de efectivo pendiente — " + (businessName != null ? businessName : "comercio");
        String body =
            "El repartidor " + riderLabel + " solicitó rendir $" + amount + " en tu local.\n\n"
                + "Ingresá al panel web del pool para confirmar o rechazar la rendición.";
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
