package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolCreateDTO;
import ar.edu.itba.backend.service.PoolService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PoolCrudIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolService poolService;

    @Test
    void createPool_withRadiusAndCashLimitDefault() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var pool = poolService.getPool(scenario.poolId());
        assertNotNull(pool.getName());
        assertEquals(scenario.businessId(), pool.getAdminBusinessId());
    }

    @Test
    void poolService_createFromDto() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var created = poolService.createPool(new PoolCreateDTO(
            "Pool Nuevo IT",
            scenario.businessId(),
            new java.math.BigDecimal("12000"),
            8000,
            true,
            new java.math.BigDecimal("8000"),
            new java.math.BigDecimal("0.5"),
            null,
            null,
            null,
            null
        ), null);
        assertNotNull(created.getId());
        assertEquals("Pool Nuevo IT", created.getName());
    }
}
