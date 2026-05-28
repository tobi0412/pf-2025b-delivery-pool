package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.notifications.ExpoPushClient;
import ar.edu.itba.backend.notifications.ExpoPushClient.ExpoPushMessage;
import ar.edu.itba.backend.notifications.config.NotificationProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

    @Mock
    private ExpoPushClient expoPushClient;

    private NotificationService notificationService;

    @BeforeEach
    void setUp() {
        NotificationProperties props = new NotificationProperties();
        props.setWebBaseUrl("http://localhost:3000");
        props.setRiderJoinBaseUrl("/rider/join");
        notificationService = new NotificationService(expoPushClient, props);
    }

    @Test
    void notifyOrderAssigned_sendsPushWhenTokenPresent() {
        Rider rider = new Rider();
        rider.setId(7L);
        rider.setExpoPushToken("ExponentPushToken[abc]");

        Business business = new Business();
        business.setName("Panadería");

        Order order = new Order();
        order.setId(42L);
        order.setBusiness(business);

        notificationService.notifyOrderAssigned(rider, order);

        ArgumentCaptor<List<ExpoPushMessage>> captor = ArgumentCaptor.forClass(List.class);
        verify(expoPushClient).sendMessages(captor.capture());
        ExpoPushMessage msg = captor.getValue().get(0);
        assertEquals("ExponentPushToken[abc]", msg.to());
        assertTrue(msg.title().contains("pedido"));
        assertEquals(42L, msg.data().get("order_id"));
        assertEquals("ORDER_ASSIGNED", msg.data().get("type"));
    }

    @Test
    void notifyOrderAssigned_skipsWhenNoToken() {
        Rider rider = new Rider();
        rider.setId(1L);
        Order order = new Order();
        order.setId(2L);

        notificationService.notifyOrderAssigned(rider, order);

        verify(expoPushClient, never()).sendMessages(any());
    }

    @Test
    void notifyShiftCheckInReminder_sendsPush() {
        Rider rider = new Rider();
        rider.setExpoPushToken("ExponentPushToken[x]");

        ShiftReservation reservation = new ShiftReservation();
        reservation.setServiceDate(java.time.LocalDate.of(2026, 5, 20));

        notificationService.notifyShiftCheckInReminder(rider, reservation);

        verify(expoPushClient).sendMessages(any());
    }

    @Test
    void buildPoolInvitationJoinUrl_riderUsesWebBridge() {
        String url = notificationService.buildPoolInvitationJoinUrl(
            "tok123",
            ar.edu.itba.backend.model.PoolInviteeType.RIDER,
            99L
        );
        assertEquals("http://localhost:3000/rider/join?poolId=99&token=tok123", url);
    }

    @Test
    void buildPoolInvitationJoinUrl_businessUsesWeb() {
        String url = notificationService.buildPoolInvitationJoinUrl(
            "tok456",
            ar.edu.itba.backend.model.PoolInviteeType.BUSINESS
        );
        assertEquals("http://localhost:3000/pools/join?token=tok456", url);
    }
}
