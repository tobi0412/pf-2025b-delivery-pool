package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.notifications.config.EmailProperties;
import ar.edu.itba.backend.notifications.config.NotificationProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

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
    void sendPoolInvitation_sendsMailWhenConfigured() {
        Pool pool = new Pool();
        pool.setId(99L);
        pool.setName("Pool Test");

        emailService.sendPoolInvitation("invitee@test.local", pool, "tok123", PoolInviteeType.RIDER);

        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(captor.capture());
        SimpleMailMessage msg = captor.getValue();
        assertEquals("invitee@test.local", msg.getTo()[0]);
        assertTrue(msg.getSubject().contains("Pool Test"));
        assertTrue(msg.getText().contains("tok123"));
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
        verify(mailSender, never()).send(org.mockito.ArgumentMatchers.any(SimpleMailMessage.class));
    }

    @Test
    void sendCashSettlementPending_includesAmountInBody() {
        Rider rider = new Rider();
        rider.setFirstName("Ana");
        rider.setSurname("Rider");

        emailService.sendCashSettlementPending("biz@test.local", "Café", rider, new BigDecimal("1500.50"));

        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(captor.capture());
        assertTrue(captor.getValue().getText().contains("1500.50"));
        assertTrue(captor.getValue().getSubject().contains("Café"));
    }
}
