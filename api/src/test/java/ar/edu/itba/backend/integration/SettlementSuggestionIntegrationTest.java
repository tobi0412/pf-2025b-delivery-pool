package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.CashSettlementDTO;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Payment;
import ar.edu.itba.backend.model.PaymentStatus;
import ar.edu.itba.backend.model.PaymentType;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.SettlementSuggestionReason;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.OrderService;
import ar.edu.itba.backend.service.PaymentService;
import ar.edu.itba.backend.service.SettlementSuggestionService;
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
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class SettlementSuggestionIntegrationTest {

    private static final String RIDER_SUB = "suggestion-rider-sub";
    private static final String BIZ_SUB = "suggestion-biz-sub";

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private SettlementSuggestionService settlementSuggestionService;

    @Autowired
    private OrderService orderService;

    @Autowired
    private PaymentService paymentService;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private PaymentJpaDao paymentJpaDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void nextPickup_fromAssignedOrder() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);
        orderService.setStatus(scenario.orderId(), OrderStatus.ASSIGNED, null);
        entityManager.flush();

        var suggestion = settlementSuggestionService.suggestForRider(scenario.riderId());

        assertEquals(SettlementSuggestionReason.NEXT_PICKUP, suggestion.reason());
        assertEquals(scenario.businessId(), suggestion.suggestedBusinessId());
        assertEquals(scenario.orderId(), suggestion.activeOrderId());
    }

    @Test
    void fallback_highestOriginDebt_whenNoActiveOrders() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        long barId = addSecondBusiness(scenario.poolId(), "Bar B");

        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setCurrentCashAmount(new BigDecimal("8000"));
        entityManager.merge(rider);

        recordCollection(rider, businessDao.findById(scenario.businessId()).orElseThrow(), new BigDecimal("10000"));
        recordCollection(rider, businessDao.findById(barId).orElseThrow(), new BigDecimal("2000"));
        recordSettlement(rider, businessDao.findById(barId).orElseThrow(), new BigDecimal("2000"), PaymentStatus.CONFIRMED);
        entityManager.flush();

        var suggestion = settlementSuggestionService.suggestForRider(scenario.riderId());

        assertEquals(SettlementSuggestionReason.HIGHEST_ORIGIN_DEBT, suggestion.reason());
        assertEquals(scenario.businessId(), suggestion.suggestedBusinessId());
    }

    @Test
    void fallback_admin_whenNoDebtAndNoActiveOrders() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        entityManager.flush();

        var suggestion = settlementSuggestionService.suggestForRider(scenario.riderId());

        assertEquals(SettlementSuggestionReason.ADMIN_FALLBACK, suggestion.reason());
        assertEquals(scenario.businessId(), suggestion.suggestedBusinessId());
    }

    @Test
    void requestCashSettlement_rejectsWrongBusiness() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        long otherBusinessId = addSecondBusiness(scenario.poolId(), "Bar B");
        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setAuthUserId(RIDER_SUB);
        rider.setCurrentCashAmount(new BigDecimal("5000"));
        entityManager.merge(rider);
        entityManager.flush();

        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);
        orderService.setStatus(scenario.orderId(), OrderStatus.ASSIGNED, null);
        entityManager.flush();

        assertThrows(
            IllegalArgumentException.class,
            () -> paymentService.requestCashSettlement(
                new CashSettlementDTO(scenario.riderId(), otherBusinessId, new BigDecimal("1000"), null),
                riderAuth()
            )
        );
    }

    @Test
    void requestCashSettlement_persistsSuggestedBusinessId() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setAuthUserId(RIDER_SUB);
        rider.setCurrentCashAmount(new BigDecimal("5000"));
        entityManager.merge(rider);
        entityManager.flush();

        orderService.assignRider(scenario.orderId(), scenario.riderId(), null);
        orderService.setStatus(scenario.orderId(), OrderStatus.ASSIGNED, null);
        entityManager.flush();

        var response = paymentService.requestCashSettlement(
            new CashSettlementDTO(scenario.riderId(), scenario.businessId(), new BigDecimal("1000"), null),
            riderAuth()
        );

        assertNotNull(response.suggestedBusinessId());
        assertEquals(scenario.businessId(), response.suggestedBusinessId());
    }

    private long addSecondBusiness(long poolId, String name) {
        Pool pool = entityManager.find(Pool.class, poolId);
        Business other = new Business(name, name.toLowerCase().replace(' ', '-') + "@test.local", "444", "Av IT 2");
        other.setActive(true);
        other.setLatitude(PlanningIntegrationFixture.POOL_LAT + 0.0015);
        other.setLongitude(PlanningIntegrationFixture.POOL_LON + 0.0015);
        other.setPool(pool);
        businessDao.create(other);
        entityManager.flush();
        return other.getId();
    }

    private void recordCollection(Rider rider, Business business, BigDecimal amount) {
        Payment p = new Payment();
        p.setRider(rider);
        p.setBusiness(business);
        p.setType(PaymentType.CASH_COLLECTED);
        p.setAmount(amount);
        p.setStatus(PaymentStatus.CONFIRMED);
        p.setCreatedAt(LocalDateTime.now());
        paymentJpaDao.create(p);
    }

    private void recordSettlement(Rider rider, Business business, BigDecimal amount, PaymentStatus status) {
        Payment p = new Payment();
        p.setRider(rider);
        p.setBusiness(business);
        p.setType(PaymentType.CASH_SETTLED);
        p.setAmount(amount);
        p.setStatus(status);
        p.setCreatedAt(LocalDateTime.now());
        if (status == PaymentStatus.CONFIRMED) {
            p.setConfirmedAt(LocalDateTime.now());
        }
        paymentJpaDao.create(p);
    }

    private static UsernamePasswordAuthenticationToken riderAuth() {
        return new UsernamePasswordAuthenticationToken(
            RIDER_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_RIDER"))
        );
    }
}
