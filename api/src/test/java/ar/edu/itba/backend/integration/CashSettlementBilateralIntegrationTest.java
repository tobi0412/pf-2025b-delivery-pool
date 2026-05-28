package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.CashSettlementDTO;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.PaymentStatus;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.OrderService;
import ar.edu.itba.backend.service.PaymentService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class CashSettlementBilateralIntegrationTest {

    private static final String RIDER_SUB = "cash-settle-rider-sub";
    private static final String BIZ_SUB = "cash-settle-biz-sub";
    private static final String OTHER_BIZ_SUB = "cash-settle-other-biz-sub";

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PaymentService paymentService;

    @Autowired
    private OrderService orderService;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void request_createsPending_withoutLoweringCash() {
        var scenario = seedRiderWithCash(new BigDecimal("5000.00"));
        linkRiderAuth(scenario.riderId());
        linkBusinessAuth(scenario.businessId(), BIZ_SUB);

        var response = paymentService.requestCashSettlement(
            new CashSettlementDTO(scenario.riderId(), scenario.businessId(), new BigDecimal("3000.00"), null),
            riderAuth()
        );

        assertEquals(PaymentStatus.PENDING, response.status());
        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        assertEquals(0, new BigDecimal("5000.00").compareTo(rider.getCurrentCashAmount()));
    }

    @Test
    void confirm_lowersRiderCash_andConfirmed() {
        var scenario = seedRiderWithCash(new BigDecimal("5000.00"));
        linkRiderAuth(scenario.riderId());
        linkBusinessAuth(scenario.businessId(), BIZ_SUB);

        var pending = paymentService.requestCashSettlement(
            new CashSettlementDTO(scenario.riderId(), scenario.businessId(), new BigDecimal("3000.00"), null),
            riderAuth()
        );

        var confirmed = paymentService.confirmCashSettlement(pending.id(), businessAuth(BIZ_SUB));
        assertEquals(PaymentStatus.CONFIRMED, confirmed.status());

        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        assertEquals(0, new BigDecimal("2000.00").compareTo(rider.getCurrentCashAmount()));
    }

    @Test
    void reject_keepsRiderCash() {
        var scenario = seedRiderWithCash(new BigDecimal("5000.00"));
        linkRiderAuth(scenario.riderId());
        linkBusinessAuth(scenario.businessId(), BIZ_SUB);

        var pending = paymentService.requestCashSettlement(
            new CashSettlementDTO(scenario.riderId(), scenario.businessId(), new BigDecimal("3000.00"), null),
            riderAuth()
        );

        var rejected = paymentService.rejectCashSettlement(pending.id(), "No recibí el efectivo", businessAuth(BIZ_SUB));
        assertEquals(PaymentStatus.REJECTED, rejected.status());

        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        assertEquals(0, new BigDecimal("5000.00").compareTo(rider.getCurrentCashAmount()));
    }

    @Test
    void onlyReceivingBusinessCanConfirm() {
        var scenario = seedRiderWithCash(new BigDecimal("5000.00"));
        long otherBusinessId = addSecondBusiness(scenario.poolId());
        linkRiderAuth(scenario.riderId());
        linkBusinessAuth(scenario.businessId(), BIZ_SUB);
        linkBusinessAuth(otherBusinessId, OTHER_BIZ_SUB);

        var pending = paymentService.requestCashSettlement(
            new CashSettlementDTO(scenario.riderId(), scenario.businessId(), new BigDecimal("1000.00"), null),
            riderAuth()
        );

        assertThrows(
            ResponseStatusException.class,
            () -> paymentService.confirmCashSettlement(pending.id(), businessAuth(OTHER_BIZ_SUB))
        );
    }

    @Test
    void pendingAmountCannotExceedCashOnHand() {
        var scenario = seedRiderWithCash(new BigDecimal("1000.00"));
        linkRiderAuth(scenario.riderId());

        assertThrows(
            IllegalArgumentException.class,
            () -> paymentService.requestCashSettlement(
                new CashSettlementDTO(scenario.riderId(), scenario.businessId(), new BigDecimal("1500.00"), null),
                riderAuth()
            )
        );
    }

    @Test
    void doubleConfirm_idempotent() {
        var scenario = seedRiderWithCash(new BigDecimal("5000.00"));
        linkRiderAuth(scenario.riderId());
        linkBusinessAuth(scenario.businessId(), BIZ_SUB);

        var pending = paymentService.requestCashSettlement(
            new CashSettlementDTO(scenario.riderId(), scenario.businessId(), new BigDecimal("2000.00"), null),
            riderAuth()
        );

        paymentService.confirmCashSettlement(pending.id(), businessAuth(BIZ_SUB));
        paymentService.confirmCashSettlement(pending.id(), businessAuth(BIZ_SUB));

        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        assertEquals(0, new BigDecimal("3000.00").compareTo(rider.getCurrentCashAmount()));
    }

    private PlanningIntegrationFixture.Scenario seedRiderWithCash(BigDecimal cashAmount) {
        var scenario = fixture.seedSingleRiderPendingOrder();
        Order order = orderDao.findById(scenario.orderId()).orElseThrow();
        order.setPaymentMethod("CASH");
        entityManager.merge(order);
        entityManager.flush();

        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);
        orderService.setStatus(scenario.orderId(), OrderStatus.IN_TRAVEL, null);
        orderService.setStatus(scenario.orderId(), OrderStatus.DELIVERED, null);
        entityManager.flush();

        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setCurrentCashAmount(cashAmount);
        entityManager.merge(rider);
        entityManager.flush();
        return scenario;
    }

    private long addSecondBusiness(long poolId) {
        Pool pool = entityManager.find(Pool.class, poolId);
        Business other = new Business("Bar IT", "bar-it@test.local", "444", "Av IT 2");
        other.setActive(true);
        other.setLatitude(PlanningIntegrationFixture.POOL_LAT + 0.0015);
        other.setLongitude(PlanningIntegrationFixture.POOL_LON + 0.0015);
        other.setPool(pool);
        businessDao.create(other);
        entityManager.flush();
        return other.getId();
    }

    private void linkRiderAuth(long riderId) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        rider.setAuthUserId(RIDER_SUB);
        entityManager.merge(rider);
    }

    private void linkBusinessAuth(long businessId, String sub) {
        Business business = businessDao.findById(businessId).orElseThrow();
        business.setAuthUserId(sub);
        entityManager.merge(business);
    }

    private static UsernamePasswordAuthenticationToken riderAuth() {
        return new UsernamePasswordAuthenticationToken(
            RIDER_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_RIDER"))
        );
    }

    private static UsernamePasswordAuthenticationToken businessAuth(String sub) {
        return new UsernamePasswordAuthenticationToken(
            sub,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_BUSINESS"))
        );
    }
}
