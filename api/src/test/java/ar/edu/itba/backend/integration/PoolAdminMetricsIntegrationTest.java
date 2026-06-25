package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.Business;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PoolAdminMetricsIntegrationTest {

    private static final String BIZ_SUB = "metrics-admin-biz-sub";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private ar.edu.itba.backend.persistence.BusinessJpaDao businessDao;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void adminMetrics_operationsPart_returnsOperationsWithoutOtherSections() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            Business business = businessDao.findById(seeded.businessId()).orElseThrow();
            business.setAuthUserId(BIZ_SUB);
            return seeded;
        });

        mockMvc.perform(get("/api/pools/{poolId}/metrics/admin", scenario.poolId())
                .param("period", "7d")
                .param("part", "operations")
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.operations.delivered_count").isNumber())
            .andExpect(jsonPath("$.capacity").doesNotExist())
            .andExpect(jsonPath("$.quality").doesNotExist());
    }

    @Test
    void adminMetrics_qualityPart_returnsBusinessTable() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            Business business = businessDao.findById(seeded.businessId()).orElseThrow();
            business.setAuthUserId(BIZ_SUB);
            return seeded;
        });

        mockMvc.perform(get("/api/pools/{poolId}/metrics/admin", scenario.poolId())
                .param("period", "7d")
                .param("part", "quality")
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.quality.businesses").isArray())
            .andExpect(jsonPath("$.operations").doesNotExist());
    }

    @Test
    void adminMetrics_forbiddenForBusinessUser() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(get("/api/pools/{poolId}/metrics/admin", scenario.poolId())
                .param("period", "7d")
                .with(user("metrics-admin-outsider-sub").roles("BUSINESS")))
            .andExpect(status().isForbidden());
    }
}
