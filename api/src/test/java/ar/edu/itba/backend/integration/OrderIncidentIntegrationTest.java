package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.OrderIncidentCreateDTO;
import ar.edu.itba.backend.model.IncidentCode;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.OrderIncidentService;
import ar.edu.itba.backend.service.OrderService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class OrderIncidentIntegrationTest {

    private static final String RIDER_SUB = "rider-incident-it-sub";

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private OrderService orderService;

    @Autowired
    private OrderIncidentService orderIncidentService;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void linkedRiderReportsIncidentWithoutRoleRiderInJwt() {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedSingleRiderPendingOrder();
            linkRiderAuth(seeded.riderId());
            orderService.assignRider(seeded.orderId(), seeded.riderId(), null);
            orderService.setStatus(
                seeded.orderId(),
                OrderStatus.IN_TRAVEL,
                riderAuth()
            );
            return seeded;
        });

        var incident = orderIncidentService.reportIncident(
            scenario.orderId(),
            new OrderIncidentCreateDTO(IncidentCode.WRONG_ADDRESS, "Dirección incorrecta"),
            businessRoleAuth()
        );

        assertEquals(IncidentCode.WRONG_ADDRESS, incident.code());
        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.CANCELLED, order.getStatus());
        assertNull(order.getRider());
    }

    @Test
    void riderReportsIncidentCancelsOrderAndFreesRider() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        linkRiderAuth(scenario.riderId());
        entityManager.flush();

        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);
        orderService.setStatus(
            scenario.orderId(),
            OrderStatus.IN_TRAVEL,
            riderAuth()
        );
        entityManager.flush();

        var incident = orderIncidentService.reportIncident(
            scenario.orderId(),
            new OrderIncidentCreateDTO(IncidentCode.CLIENT_ABSENT, "Cliente no atiende"),
            riderAuth()
        );

        assertNotNull(incident.id());
        assertEquals(IncidentCode.CLIENT_ABSENT, incident.code());
        assertEquals(scenario.riderId(), incident.riderId());

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.CANCELLED, order.getStatus());
        assertNotNull(order.getCancelledDate());
        assertNull(order.getRider());
    }

    private void linkRiderAuth(long riderId) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        rider.setAuthUserId(RIDER_SUB);
    }

    private UsernamePasswordAuthenticationToken riderAuth() {
        return new UsernamePasswordAuthenticationToken(
            RIDER_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_RIDER"))
        );
    }

    private UsernamePasswordAuthenticationToken businessRoleAuth() {
        return new UsernamePasswordAuthenticationToken(
            RIDER_SUB,
            "n/a",
            List.of(new SimpleGrantedAuthority("ROLE_BUSINESS"))
        );
    }
}
