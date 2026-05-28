package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.config.CashSettlementProperties;
import ar.edu.itba.backend.dto.CashSettlementDTO;
import ar.edu.itba.backend.exception.ConflictException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.planning.PlanningAgentSnapshot;
import ar.edu.itba.backend.planning.PlanningPairEligibilityChecker;
import ar.edu.itba.backend.planning.PlanningPoolContext;
import ar.edu.itba.backend.planning.PlanningShipmentSnapshot;
import ar.edu.itba.backend.scheduling.SettlementGraceScheduler;
import ar.edu.itba.backend.service.OrderService;
import ar.edu.itba.backend.service.PaymentService;
import ar.edu.itba.backend.service.SettlementGraceService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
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
class SettlementGraceIntegrationTest {

    private static final String RIDER_SUB = "grace-rider-sub";
    private static final String BIZ_SUB = "grace-biz-sub";
    private static final PlanningPoolContext POOL_CTX = new PlanningPoolContext(1L, -34.6037, -58.3816, 5000);

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private OrderService orderService;

    @Autowired
    private PaymentService paymentService;

    @Autowired
    private SettlementGraceService settlementGraceService;

    @Autowired
    private SettlementGraceScheduler settlementGraceScheduler;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void cashOverLimit_entersSettlementDueWithSuggestedBusiness() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);
        entityManager.flush();

        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setCashLimit(new BigDecimal("1000"));
        rider.setCurrentCashAmount(new BigDecimal("1000"));
        settlementGraceService.afterCashBalanceChanged(rider);
        entityManager.flush();

        assertNotNull(rider.getSettlementDueBusinessId());
        assertNotNull(rider.getSettlementDueDeadlineAt());
        assertEquals(scenario.businessId(), rider.getSettlementDueBusinessId());
    }

    @Test
    void planning_allowsCashAtDueBusiness_rejectsOtherPickup() {
        CashSettlementProperties props = new CashSettlementProperties();
        props.setGraceEnabled(true);
        var checker = new PlanningPairEligibilityChecker(props);

        var agent = new PlanningAgentSnapshot(
            1, -34.604, -58.382, -34.604, -58.382, 0, true,
            null, null, 0, null,
            new BigDecimal("1000"), new BigDecimal("1000"), 10L
        );
        var atDue = new PlanningShipmentSnapshot(
            1, 10L, -34.605, -58.383, LocalDateTime.now(), null,
            -34.606, -58.384, new BigDecimal("500"), "CASH"
        );
        var other = new PlanningShipmentSnapshot(
            2, 99L, -34.605, -58.383, LocalDateTime.now(), null,
            -34.606, -58.384, new BigDecimal("500"), "CASH"
        );

        assertTrue(checker.rejectReason(agent, atDue, POOL_CTX).isEmpty());
        assertEquals(
            "settlement_due_wrong_pickup",
            checker.rejectReason(agent, other, POOL_CTX).orElseThrow()
        );
    }

    @Test
    void pickupGate_blocksInTravelWithoutSettlement_atDueBusiness() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        Order order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setPaymentMethod("CASH");
        entityManager.merge(order);

        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setCashLimit(new BigDecimal("1000"));
        rider.setCurrentCashAmount(new BigDecimal("1000"));
        rider.setSettlementDueBusinessId(scenario.businessId());
        rider.setSettlementDueDeadlineAt(LocalDateTime.now().plusHours(2));
        entityManager.merge(rider);
        entityManager.flush();

        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);
        entityManager.flush();

        assertThrows(
            ConflictException.class,
            () -> orderService.setStatus(scenario.orderId(), OrderStatus.IN_TRAVEL, null)
        );
    }

    @Test
    void confirmSettlement_clearsSettlementDue() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setCashLimit(new BigDecimal("1000"));
        rider.setCurrentCashAmount(new BigDecimal("1500"));
        linkRiderAuth(scenario.riderId());
        linkBusinessAuth(scenario.businessId());
        settlementGraceService.afterCashBalanceChanged(rider);
        entityManager.flush();

        var pending = paymentService.requestCashSettlement(
            new CashSettlementDTO(scenario.riderId(), scenario.businessId(), new BigDecimal("600"), null),
            riderAuth()
        );
        paymentService.confirmCashSettlement(pending.id(), businessAuth());
        entityManager.flush();
        entityManager.clear();

        Rider updated = riderDao.findById(scenario.riderId()).orElseThrow();
        assertNull(updated.getSettlementDueBusinessId());
        assertNull(updated.getSettlementDueDeadlineAt());
    }

    @Test
    void graceExpired_blocksAndReassignsAssignedCashOrder() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        Order order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setPaymentMethod("CASH");
        entityManager.merge(order);

        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setCashLimit(new BigDecimal("1000"));
        rider.setCurrentCashAmount(new BigDecimal("1500"));
        rider.setSettlementDueBusinessId(scenario.businessId());
        rider.setSettlementDueDeadlineAt(LocalDateTime.now().minusMinutes(5));
        entityManager.merge(rider);
        entityManager.flush();

        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);
        entityManager.flush();

        settlementGraceScheduler.blockExpiredGraceRiders();
        entityManager.flush();
        entityManager.clear();

        Rider blocked = riderDao.findById(scenario.riderId()).orElseThrow();
        assertTrue(blocked.getCashSettlementBlocked());
        Order released = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.READY, released.getStatus());
        assertNull(released.getRider());
    }

    private void linkRiderAuth(long riderId) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        rider.setAuthUserId(RIDER_SUB);
        entityManager.merge(rider);
    }

    private void linkBusinessAuth(long businessId) {
        Business business = businessDao.findById(businessId).orElseThrow();
        business.setAuthUserId(BIZ_SUB);
        entityManager.merge(business);
    }

    private static UsernamePasswordAuthenticationToken riderAuth() {
        return new UsernamePasswordAuthenticationToken(
            RIDER_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_RIDER"))
        );
    }

    private static UsernamePasswordAuthenticationToken businessAuth() {
        return new UsernamePasswordAuthenticationToken(
            BIZ_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_BUSINESS"))
        );
    }
}
