package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.SettlementGraceService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertNull;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@TestPropertySource(properties = "app.cash-settlement.grace-enabled=false")
@Transactional
class SettlementGraceDisabledIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private SettlementGraceService settlementGraceService;

    @Autowired
    private EntityManager entityManager;

    @Test
    void doesNotSetSettlementDueWhenGraceDisabled() {
        var scenario = fixture.seedSingleRiderPendingOrder();
        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setCashLimit(new BigDecimal("1000"));
        rider.setCurrentCashAmount(new BigDecimal("1500"));
        settlementGraceService.afterCashBalanceChanged(rider);
        entityManager.flush();

        assertNull(rider.getSettlementDueBusinessId());
        assertNull(rider.getSettlementDueDeadlineAt());
    }
}
