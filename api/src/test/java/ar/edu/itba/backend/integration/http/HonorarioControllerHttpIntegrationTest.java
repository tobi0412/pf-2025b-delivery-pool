package ar.edu.itba.backend.integration.http;

import ar.edu.itba.backend.dto.LiquidationCreateDTO;
import ar.edu.itba.backend.integration.PlanningIntegrationFixture;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.service.LiquidationService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class HonorarioControllerHttpIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void previewHonorarios_returnsSnapshotForPoolAdmin() throws Exception {
        LocalDateTime periodStart = LocalDateTime.now().minusDays(7).withHour(0).withMinute(0).withSecond(0).withNano(0);
        LocalDateTime periodEnd = LocalDateTime.now().withHour(23).withMinute(59).withSecond(59).withNano(0);

        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(get("/api/pools/{id}/honorarios/preview", scenario.poolId())
                .param("period_start", periodStart.toString())
                .param("period_end", periodEnd.toString())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pool_id").value(scenario.poolId()))
            .andExpect(jsonPath("$.riders").isArray());
    }

    @Test
    void previewHonorarios_forbiddenForBusinessMember() throws Exception {
        LocalDateTime periodStart = LocalDateTime.now().minusDays(7).withHour(0).withMinute(0).withSecond(0).withNano(0);
        LocalDateTime periodEnd = LocalDateTime.now().withHour(23).withMinute(59).withSecond(59).withNano(0);

        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(get("/api/pools/{id}/honorarios/preview", scenario.poolId())
                .param("period_start", periodStart.toString())
                .param("period_end", periodEnd.toString())
                .with(user("http-honor-biz-sub").roles("BUSINESS")))
            .andExpect(status().isForbidden());
    }
}
