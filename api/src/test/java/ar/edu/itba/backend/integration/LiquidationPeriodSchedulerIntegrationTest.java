package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.scheduling.LiquidationPeriodScheduler;
import ar.edu.itba.backend.service.LiquidationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertFalse;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@TestPropertySource(properties = "app.liquidation.auto-close.enabled=true")
@Transactional
class LiquidationPeriodSchedulerIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private LiquidationPeriodScheduler scheduler;

    @Autowired
    private LiquidationService liquidationService;

    @Test
    void ensureCurrentWeekOpen_createsOpenLiquidationForPool() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();

        scheduler.ensureCurrentWeekOpenForAllPools();

        var liquidations = liquidationService.listByPool(scenario.poolId());
        assertFalse(liquidations.isEmpty());
    }
}
