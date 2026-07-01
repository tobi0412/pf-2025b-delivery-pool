package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.notifications.config.EmailProperties;
import ar.edu.itba.backend.notifications.config.NotificationProperties;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EmailServiceTest {

    @Mock
    private JavaMailSender mailSender;

    private EmailService emailService;

    @BeforeEach
    void setUp() {
        EmailProperties emailProperties = new EmailProperties();
        emailProperties.setEnabled(true);
        emailProperties.setHost("smtp.test.local");
        emailProperties.setPort(587);
        emailProperties.setFrom("noreply@test.local");

        NotificationProperties notificationProperties = new NotificationProperties();
        notificationProperties.setWebBaseUrl("http://localhost:3000");
        notificationProperties.setRiderJoinBaseUrl("/rider/join");
        NotificationService notificationService = new NotificationService(null, notificationProperties);

        emailService = new EmailService(emailProperties, notificationService);
        ReflectionTestUtils.setField(emailService, "mailSender", mailSender);
    }

    @Test
    void sendPoolInvitation_sendsHtmlMailWhenConfigured() throws Exception {
        when(mailSender.createMimeMessage()).thenAnswer(inv -> new MimeMessage(Session.getDefaultInstance(new Properties())));

        Pool pool = new Pool();
        pool.setId(99L);
        pool.setName("Pool Test");

        emailService.sendPoolInvitation("invitee@test.local", pool, "tok123", PoolInviteeType.RIDER);

        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender).send(captor.capture());
        MimeMessage msg = captor.getValue();
        assertEquals("invitee@test.local", msg.getAllRecipients()[0].toString());
        assertTrue(msg.getSubject().contains("Pool Test"));

        String plainText = extractPlainText(msg);
        String html = extractHtml(msg);
        assertTrue(plainText.contains("tok123"));
        assertTrue(html.contains("tok123"));
        assertTrue(html.contains("DeliveryPool"));
        assertTrue(html.contains("Unirme al pool"));
    }

    @Test
    void sendLiquidationClosed_skipsBlankEmail() {
        emailService.sendLiquidationClosed(
            "  ",
            1L,
            "Pool",
            LocalDateTime.of(2026, 5, 1, 0, 0),
            LocalDateTime.of(2026, 5, 7, 23, 59)
        );
        verify(mailSender, never()).send(org.mockito.ArgumentMatchers.any(MimeMessage.class));
    }

    @Test
    void sendCashSettlementPending_includesAmountInBody() throws Exception {
        when(mailSender.createMimeMessage()).thenAnswer(inv -> new MimeMessage(Session.getDefaultInstance(new Properties())));

        Rider rider = new Rider();
        rider.setFirstName("Ana");
        rider.setSurname("Rider");

        emailService.sendCashSettlementPending("biz@test.local", "Café", rider, new BigDecimal("1500.50"));

        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender).send(captor.capture());
        String plainText = extractPlainText(captor.getValue());
        String html = extractHtml(captor.getValue());
        assertTrue(plainText.contains("1500.50"));
        assertTrue(html.contains("1500.50"));
        assertTrue(captor.getValue().getSubject().contains("Café"));
    }

    private static String extractPlainText(MimeMessage message) throws Exception {
        return extractPart(message.getContent(), "text/plain");
    }

    private static String extractHtml(MimeMessage message) throws Exception {
        return extractPart(message.getContent(), "text/html");
    }

    private static String extractPart(Object content, String mimeType) throws Exception {
        if (content instanceof String text) {
            return text;
        }
        if (content instanceof MimeMultipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                var bodyPart = multipart.getBodyPart(i);
                if (bodyPart.isMimeType(mimeType)) {
                    return extractPart(bodyPart.getContent(), mimeType);
                }
                String nestedContent = extractPart(bodyPart.getContent(), mimeType);
                if (!nestedContent.isEmpty()) {
                    return nestedContent;
                }
            }
        }
        return "";
    }
}
