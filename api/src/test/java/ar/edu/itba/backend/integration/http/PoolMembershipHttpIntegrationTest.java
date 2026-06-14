package ar.edu.itba.backend.integration.http;

import ar.edu.itba.backend.integration.PlanningIntegrationFixture;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PoolMembershipHttpIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void addAndRemoveOutsiderBusiness() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            Business outsider = fixture.addOutsiderBusinessNearPool(
                PlanningIntegrationFixture.POOL_LAT + 0.0015,
                PlanningIntegrationFixture.POOL_LON + 0.0015
            );
            return new MembershipScenario(seeded.poolId(), outsider.getId());
        });

        mockMvc.perform(post("/api/pools/{id}/businesses/{businessId}", scenario.poolId(), scenario.entityId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isNoContent());

        mockMvc.perform(delete("/api/pools/{id}/businesses/{businessId}", scenario.poolId(), scenario.entityId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isNoContent());
    }

    @Test
    void addAndRemoveOutsiderRider() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            Rider outsider = fixture.addSecondRiderWithoutCheckIn(
                seeded.poolId(),
                PlanningIntegrationFixture.POOL_LAT + 0.001,
                PlanningIntegrationFixture.POOL_LON + 0.001
            );
            outsider.setPool(null);
            entityManager.merge(outsider);
            return new MembershipScenario(seeded.poolId(), outsider.getId());
        });

        mockMvc.perform(post("/api/pools/{id}/riders/{riderId}", scenario.poolId(), scenario.entityId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isNoContent());

        mockMvc.perform(delete("/api/pools/{id}/riders/{riderId}", scenario.poolId(), scenario.entityId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isNoContent());
    }

    @Test
    void patchCashSettlementBlockedFlag() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(patch("/api/pools/{id}/riders/{riderId}/cash-settlement-blocked",
                scenario.poolId(), scenario.riderId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"blocked": true, "reason": "HTTP test"}
                    """)
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isNoContent());
    }

    private record MembershipScenario(long poolId, long entityId) {}
}
