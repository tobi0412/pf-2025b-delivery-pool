package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.CashSettlementDTO;
import ar.edu.itba.backend.model.PaymentStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.PaymentService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@TestPropertySource(properties = "app.cash-settlement.auto-block-after-rejects=2")
@Transactional
class CashSettlementAutoBlockIntegrationTest {

    private static final String RIDER_SUB = "auto-block-rider-sub";
    private static final String BIZ_SUB = "auto-block-biz-sub";

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PaymentService paymentService;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void secondRejectWithinWindow_blocksRider() {
        var scenario = seedRiderWithCash(new BigDecimal("5000"));
        linkRiderAuth(scenario.riderId());
        linkBusinessAuth(scenario.businessId(), BIZ_SUB);

        var first = paymentService.requestCashSettlement(
            new CashSettlementDTO(scenario.riderId(), scenario.businessId(), new BigDecimal("1000"), null),
            riderAuth()
        );
        paymentService.rejectCashSettlement(first.id(), "Motivo 1", businessAuth());
        entityManager.flush();
        entityManager.clear();

        Rider afterFirst = riderDao.findById(scenario.riderId()).orElseThrow();
        assertFalse(Boolean.TRUE.equals(afterFirst.getCashSettlementBlocked()));

        var second = paymentService.requestCashSettlement(
            new CashSettlementDTO(scenario.riderId(), scenario.businessId(), new BigDecimal("1000"), null),
            riderAuth()
        );
        paymentService.rejectCashSettlement(second.id(), "Motivo 2", businessAuth());
        entityManager.flush();
        entityManager.clear();

        Rider afterSecond = riderDao.findById(scenario.riderId()).orElseThrow();
        assertTrue(Boolean.TRUE.equals(afterSecond.getCashSettlementBlocked()));
    }

    private PlanningIntegrationFixture.Scenario seedRiderWithCash(BigDecimal cashAmount) {
        var scenario = fixture.seedSingleRiderPendingOrder();
        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setCurrentCashAmount(cashAmount);
        entityManager.merge(rider);
        return scenario;
    }

    private void linkRiderAuth(long riderId) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        rider.setAuthUserId(RIDER_SUB);
        entityManager.merge(rider);
    }

    private void linkBusinessAuth(long businessId, String sub) {
        var business = entityManager.find(ar.edu.itba.backend.model.Business.class, businessId);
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

    private static UsernamePasswordAuthenticationToken businessAuth() {
        return new UsernamePasswordAuthenticationToken(
            BIZ_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );
    }
}
