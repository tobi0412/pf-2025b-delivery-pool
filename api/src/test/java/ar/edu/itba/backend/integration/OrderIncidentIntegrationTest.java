package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.ConfirmReturnDTO;
import ar.edu.itba.backend.dto.OrderIncidentCreateDTO;
import ar.edu.itba.backend.model.IncidentCode;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.scheduling.IncidentTimeoutScheduler;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.service.OrderIncidentService;
import ar.edu.itba.backend.service.OrderService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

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
    private IncidentTimeoutScheduler incidentTimeoutScheduler;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void wrongAddressInTravelOpensAddressCorrectionWindow() {
        var scenario = prepareInTravelScenario();

        var incident = orderIncidentService.reportIncident(
            scenario.orderId(),
            new OrderIncidentCreateDTO(IncidentCode.WRONG_ADDRESS, "Dirección incorrecta", null, null),
            riderAuth()
        );

        assertEquals(IncidentCode.WRONG_ADDRESS, incident.code());
        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.AWAITING_ADDRESS_FIX, order.getStatus());
        assertNotNull(order.getAddressCorrectionDeadlineAt());
        assertNotNull(order.getRider());
    }

    @Test
    void expiredAddressCorrectionIsProcessedWhenOrdersAreListed() {
        var scenario = prepareInTravelScenario();

        orderIncidentService.reportIncident(
            scenario.orderId(),
            new OrderIncidentCreateDTO(IncidentCode.WRONG_ADDRESS, "Dirección incorrecta", null, null),
            riderAuth()
        );
        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setAddressCorrectionDeadlineAt(LocalDateTime.now().minusMinutes(1));
        entityManager.flush();

        var page = orderService.getOrdersPage(
            null,
            List.of(OrderStatus.RETURNING, OrderStatus.AWAITING_ADDRESS_FIX),
            null,
            null,
            AuthUserIds.OrderAccessFilter.unrestricted(),
            0,
            20
        );

        var dto = page.content().stream()
            .filter(o -> o.id() == scenario.orderId())
            .findFirst()
            .orElseThrow();
        assertEquals(OrderStatus.RETURNING, dto.status());
        var updated = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.RETURNING, updated.getStatus());
        assertTrue(updated.isReturnRequired());
        assertNull(updated.getAddressCorrectionDeadlineAt());
    }

    @Test
    void expiredAddressCorrectionIsProcessedWhenActiveOrdersAreListed() {
        var scenario = prepareInTravelScenario();

        orderIncidentService.reportIncident(
            scenario.orderId(),
            new OrderIncidentCreateDTO(IncidentCode.WRONG_ADDRESS, "Dirección incorrecta", null, null),
            riderAuth()
        );
        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setAddressCorrectionDeadlineAt(LocalDateTime.now().minusMinutes(1));
        entityManager.flush();

        var orders = orderService.getOrders(
            null,
            null,
            null,
            AuthUserIds.OrderAccessFilter.unrestricted()
        );

        var listed = orders.stream()
            .filter(o -> o.getId().equals(scenario.orderId()))
            .findFirst()
            .orElseThrow();
        assertEquals(OrderStatus.RETURNING, listed.getStatus());
        assertTrue(listed.isReturnRequired());
        assertNull(listed.getAddressCorrectionDeadlineAt());
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void schedulerPersistsExpiredAddressCorrectionBeforeNextRun() {
        String schedulerRiderSub = "rider-incident-scheduler-sub";
        Long orderId = transactionTemplate.execute(status -> {
            var scenario = fixture.seedSingleRiderPendingOrder();
            Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
            rider.setAuthUserId(schedulerRiderSub);
            entityManager.flush();
            orderService.assignRider(scenario.orderId(), scenario.riderId(), null);
            var schedulerRiderAuth = new UsernamePasswordAuthenticationToken(
                schedulerRiderSub,
                null,
                List.of(new SimpleGrantedAuthority("ROLE_RIDER"))
            );
            orderService.setStatus(
                scenario.orderId(),
                OrderStatus.IN_TRAVEL,
                schedulerRiderAuth
            );
            orderIncidentService.reportIncident(
                scenario.orderId(),
                new OrderIncidentCreateDTO(IncidentCode.WRONG_ADDRESS, "Dirección incorrecta", null, null),
                schedulerRiderAuth
            );
            var order = orderDao.findById(scenario.orderId()).orElseThrow();
            order.setAddressCorrectionDeadlineAt(LocalDateTime.now().minusMinutes(1));
            entityManager.flush();
            return scenario.orderId();
        });

        incidentTimeoutScheduler.processExpiredWindows();

        transactionTemplate.executeWithoutResult(status -> {
            var updated = orderDao.findById(orderId).orElseThrow();
            assertEquals(OrderStatus.RETURNING, updated.getStatus());
            assertTrue(updated.isReturnRequired());
            assertNull(updated.getAddressCorrectionDeadlineAt());
        });

        incidentTimeoutScheduler.processExpiredWindows();

        transactionTemplate.executeWithoutResult(status -> {
            var updated = orderDao.findById(orderId).orElseThrow();
            assertEquals(OrderStatus.RETURNING, updated.getStatus());
            assertTrue(updated.isReturnRequired());
            assertNull(updated.getAddressCorrectionDeadlineAt());
        });
    }

    @Test
    void wrongAddressBeforePickupRejected() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        linkRiderAuth(scenario.riderId());
        entityManager.flush();
        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);

        assertThrows(
            IllegalArgumentException.class,
            () -> orderIncidentService.reportIncident(
                scenario.orderId(),
                new OrderIncidentCreateDTO(IncidentCode.WRONG_ADDRESS, "Dirección incorrecta", null, null),
                riderAuth()
            )
        );
    }

    @Test
    void clientAbsentInTravelRequiresReturnToMerchant() {
        var scenario = prepareInTravelScenario();

        var incident = orderIncidentService.reportIncident(
            scenario.orderId(),
            new OrderIncidentCreateDTO(IncidentCode.CLIENT_ABSENT, "Cliente no atiende", null, null),
            riderAuth()
        );

        assertEquals(IncidentCode.CLIENT_ABSENT, incident.code());
        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.RETURNING, order.getStatus());
        assertTrue(order.isReturnRequired());
        assertNotNull(order.getRider());
        assertNull(order.getCancelledDate());
    }

    @Test
    void merchantClosedBeforePickupWaitsForMerchantConfirmation() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        linkRiderAuth(scenario.riderId());
        entityManager.flush();
        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);

        var incident = orderIncidentService.reportIncident(
            scenario.orderId(),
            merchantClosedAtBusiness("Local cerrado"),
            riderAuth()
        );

        assertEquals(IncidentCode.MERCHANT_CLOSED, incident.code());
        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.AWAITING_MERCHANT_CLOSED_CONFIRM, order.getStatus());
        assertNotNull(order.getMerchantClosedConfirmDeadlineAt());
        assertNotNull(order.getRider());
    }

    @Test
    void merchantClosedBeforePickupRejectedWithoutLocation() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        linkRiderAuth(scenario.riderId());
        entityManager.flush();
        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);

        assertThrows(
            IllegalArgumentException.class,
            () -> orderIncidentService.reportIncident(
                scenario.orderId(),
                new OrderIncidentCreateDTO(IncidentCode.MERCHANT_CLOSED, "Local cerrado", null, null),
                riderAuth()
            )
        );
    }

    @Test
    void orderDamagedBeforePickupRejected() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        linkRiderAuth(scenario.riderId());
        entityManager.flush();
        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);

        assertThrows(
            IllegalArgumentException.class,
            () -> orderIncidentService.reportIncident(
                scenario.orderId(),
                new OrderIncidentCreateDTO(IncidentCode.ORDER_DAMAGED, "Bolsa rota", null, null),
                riderAuth()
            )
        );
    }

    @Test
    void orderDamagedInTravelRequiresReturnToMerchant() {
        var scenario = prepareInTravelScenario();

        orderIncidentService.reportIncident(
            scenario.orderId(),
            new OrderIncidentCreateDTO(IncidentCode.ORDER_DAMAGED, "Bolsa rota", null, null),
            riderAuth()
        );

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.RETURNING, order.getStatus());
        assertTrue(order.isReturnRequired());
    }

    @Test
    void merchantClosedConfirmOpenPenalizesRider() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        linkRiderAuth(scenario.riderId());
        entityManager.flush();
        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);

        orderIncidentService.reportIncident(
            scenario.orderId(),
            merchantClosedAtBusiness("Local cerrado"),
            riderAuth()
        );

        var confirmed = orderIncidentService.confirmMerchantOpen(
            scenario.orderId(),
            adminAuth()
        );

        assertEquals(OrderStatus.ASSIGNED, confirmed.getStatus());
    }

    @Test
    void riderEmergencyBeforePickupRequeuesReady() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        linkRiderAuth(scenario.riderId());
        entityManager.flush();
        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);

        orderIncidentService.reportIncident(
            scenario.orderId(),
            new OrderIncidentCreateDTO(IncidentCode.RIDER_EMERGENCY, "Pinchazo", null, null),
            riderAuth()
        );

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.READY, order.getStatus());
        assertNull(order.getRider());
    }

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
            new OrderIncidentCreateDTO(IncidentCode.WRONG_ADDRESS, "Dirección incorrecta", null, null),
            businessRoleAuth()
        );

        assertEquals(IncidentCode.WRONG_ADDRESS, incident.code());
        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.AWAITING_ADDRESS_FIX, order.getStatus());
    }

    @Test
    void duplicateIncidentReportRejected() {
        var scenario = prepareInTravelScenario();

        orderIncidentService.reportIncident(
            scenario.orderId(),
            new OrderIncidentCreateDTO(IncidentCode.CLIENT_ABSENT, "Cliente no atiende", null, null),
            riderAuth()
        );

        assertThrows(
            IllegalArgumentException.class,
            () -> orderIncidentService.reportIncident(
                scenario.orderId(),
                new OrderIncidentCreateDTO(IncidentCode.WRONG_ADDRESS, "Segundo reporte", null, null),
                riderAuth()
            )
        );
    }

    @Test
    void confirmReturnRiderEmergencyRequeuesPriority() {
        var scenario = prepareInTravelScenario();

        orderIncidentService.reportIncident(
            scenario.orderId(),
            new OrderIncidentCreateDTO(IncidentCode.RIDER_EMERGENCY, "Pinchazo en ruta", null, null),
            riderAuth()
        );

        var returning = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.RETURNING, returning.getStatus());

        var confirmed = orderIncidentService.confirmReturn(
            scenario.orderId(),
            new ConfirmReturnDTO(null),
            adminAuth()
        );

        assertEquals(OrderStatus.READY, confirmed.getStatus());
        assertNull(confirmed.getRider());
        assertNull(confirmed.getPickedUpDate());
    }

    @Test
    void toOrderDtoIncludesIncidentForReturningOrder() {
        var scenario = prepareInTravelScenario();

        orderIncidentService.reportIncident(
            scenario.orderId(),
            new OrderIncidentCreateDTO(IncidentCode.CLIENT_ABSENT, "Cliente no atiende", null, null),
            riderAuth()
        );

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        var dto = orderService.toOrderDto(order);

        assertEquals("CLIENT_ABSENT", dto.incidentCode());
        assertEquals("Cliente ausente", dto.incidentLabel());
    }

    @Test
    void setStatusCannotBypassToReturning() {
        var scenario = prepareInTravelScenario();

        assertThrows(
            IllegalArgumentException.class,
            () -> orderService.setStatus(scenario.orderId(), OrderStatus.RETURNING, riderAuth())
        );
    }

    private PlanningIntegrationFixture.Scenario prepareInTravelScenario() {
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
        return scenario;
    }

    private void linkRiderAuth(long riderId) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        rider.setAuthUserId(RIDER_SUB);
    }

    private OrderIncidentCreateDTO merchantClosedAtBusiness(String notes) {
        return new OrderIncidentCreateDTO(
            IncidentCode.MERCHANT_CLOSED,
            notes,
            PlanningIntegrationFixture.POOL_LAT + 0.001,
            PlanningIntegrationFixture.POOL_LON + 0.001
        );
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

    private UsernamePasswordAuthenticationToken adminAuth() {
        return new UsernamePasswordAuthenticationToken(
            PlanningIntegrationFixture.DEFAULT_ADMIN_SUB,
            "n/a",
            List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );
    }
}
