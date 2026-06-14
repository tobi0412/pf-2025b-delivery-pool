package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolRiderPayPatchDTO;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.service.PoolService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PoolRiderPayConfigIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolService poolService;

    @Autowired
    private PoolJpaDao poolDao;

    @Test
    void patchRiderPayConfigPersistsValues() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();

        var updated = poolService.patchRiderPayConfig(
            scenario.poolId(),
            new PoolRiderPayPatchDTO(new BigDecimal("3500.00"), new BigDecimal("0.6"))
        );

        assertEquals(new BigDecimal("3500.00"), updated.getHourlyRate());
        assertEquals(new BigDecimal("0.6"), updated.getCostEqualShareRatio());

        var reloaded = poolDao.findById(scenario.poolId()).orElseThrow();
        assertEquals(new BigDecimal("3500.00"), reloaded.getHourlyRate());
        assertEquals(new BigDecimal("0.6"), reloaded.getCostEqualShareRatio());
    }

    @Test
    void patchRejectsAlphaOutOfRange() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();

        assertThrows(
            IllegalArgumentException.class,
            () -> poolService.patchRiderPayConfig(
                scenario.poolId(),
                new PoolRiderPayPatchDTO(null, new BigDecimal("1.5"))
            )
        );
    }

    @Test
    void patchRejectsNegativeHourlyRate() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();

        assertThrows(
            IllegalArgumentException.class,
            () -> poolService.patchRiderPayConfig(
                scenario.poolId(),
                new PoolRiderPayPatchDTO(new BigDecimal("-1"), null)
            )
        );
    }
}
