package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolCreateDTO;
import ar.edu.itba.backend.service.PoolService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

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
        assertEquals(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB, pool.getAdminAuthUserId());
    }

    @Test
    void poolService_createFromDto() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var created = poolService.createPool(new PoolCreateDTO(
            "Pool Nuevo IT",
            PlanningIntegrationFixture.POOL_LAT,
            PlanningIntegrationFixture.POOL_LON,
            new java.math.BigDecimal("12000"),
            8000,
            true,
            new java.math.BigDecimal("8000"),
            new java.math.BigDecimal("0.5"),
            null,
            null,
            null,
            null
        ), adminAuth());
        assertNotNull(created.getId());
        assertEquals("Pool Nuevo IT", created.getName());
    }

    private static UsernamePasswordAuthenticationToken adminAuth() {
        return new UsernamePasswordAuthenticationToken(
            PlanningIntegrationFixture.DEFAULT_ADMIN_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );
    }
}
