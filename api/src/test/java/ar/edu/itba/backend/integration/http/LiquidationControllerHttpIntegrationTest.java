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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class LiquidationControllerHttpIntegrationTest {

    private static final String BIZ_SUB = "http-liquidation-biz-sub";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private LiquidationService liquidationService;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void listByPool_withoutLiquidations_returnsEmptyList() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkBusinessAuth(seeded.businessId());
            return seeded;
        });

        mockMvc.perform(get("/api/liquidations/pool/{poolId}", scenario.poolId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void listByPool_withLiquidation_returnsCreatedLiquidation() throws Exception {
        LocalDateTime periodStart = LocalDateTime.now().minusDays(7).withHour(0).withMinute(0).withSecond(0).withNano(0);
        LocalDateTime periodEnd = LocalDateTime.now().withHour(23).withMinute(59).withSecond(59).withNano(0);

        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkBusinessAuth(seeded.businessId());
            var created = liquidationService.create(new LiquidationCreateDTO(seeded.poolId(), periodStart, periodEnd));
            return new Scenario(seeded.poolId(), created.id());
        });

        mockMvc.perform(get("/api/liquidations/pool/{poolId}", scenario.poolId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].id").value(scenario.liquidationId()))
            .andExpect(jsonPath("$[0].pool_id").value(scenario.poolId()));
    }

    @Test
    void listByPool_forbiddenForUnrelatedUser() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(get("/api/liquidations/pool/{poolId}", scenario.poolId())
                .with(user("stranger-sub").roles("BUSINESS")))
            .andExpect(status().isForbidden());
    }

    @Test
    void liquidationDetailEndpoints_returnReadModels() throws Exception {
        LocalDateTime periodStart = LocalDateTime.now().minusDays(7).withHour(0).withMinute(0).withSecond(0).withNano(0);
        LocalDateTime periodEnd = LocalDateTime.now().withHour(23).withMinute(59).withSecond(59).withNano(0);

        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkBusinessAuth(seeded.businessId());
            var created = liquidationService.create(new LiquidationCreateDTO(seeded.poolId(), periodStart, periodEnd));
            return new Scenario(seeded.poolId(), created.id());
        });

        mockMvc.perform(get("/api/liquidations/{id}/summary", scenario.liquidationId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.liquidation_id").value(scenario.liquidationId()));

        mockMvc.perform(get("/api/liquidations/{id}/honorarios", scenario.liquidationId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.riders").isArray());

        mockMvc.perform(get("/api/liquidations/{id}/costos-comercio", scenario.liquidationId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.businesses").isArray());

        mockMvc.perform(get("/api/liquidations/{id}/rider-payouts", scenario.liquidationId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$").isArray());

        mockMvc.perform(get("/api/liquidations/{id}/cash-balances", scenario.liquidationId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.lines").isArray());
    }

    @Test
    void closeLiquidation_byPoolAdmin() throws Exception {
        LocalDateTime periodStart = LocalDateTime.now().minusDays(7).withHour(0).withMinute(0).withSecond(0).withNano(0);
        LocalDateTime periodEnd = LocalDateTime.now().withHour(23).withMinute(59).withSecond(59).withNano(0);

        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            var created = liquidationService.create(new LiquidationCreateDTO(seeded.poolId(), periodStart, periodEnd));
            return new Scenario(seeded.poolId(), created.id());
        });

        mockMvc.perform(post("/api/liquidations/{id}/close", scenario.liquidationId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("CLOSED"));
    }

    @Test
    void getLiquidationById_andCreateViaHttp() throws Exception {
        LocalDateTime periodStart = LocalDateTime.now().minusDays(14).withHour(0).withMinute(0).withSecond(0).withNano(0);
        LocalDateTime periodEnd = LocalDateTime.now().minusDays(7).withHour(23).withMinute(59).withSecond(59).withNano(0);

        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkBusinessAuth(seeded.businessId());
            return seeded;
        });

        String createResponse = mockMvc.perform(post("/api/liquidations")
                .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "pool_id": %d,
                      "period_start": "%s",
                      "period_end": "%s"
                    }
                    """.formatted(scenario.poolId(), periodStart, periodEnd))
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pool_id").value(scenario.poolId()))
            .andReturn()
            .getResponse()
            .getContentAsString();

        long liquidationId = new com.fasterxml.jackson.databind.ObjectMapper()
            .readTree(createResponse)
            .get("id")
            .asLong();

        mockMvc.perform(get("/api/liquidations/{id}", liquidationId)
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(liquidationId));
    }

    @Test
    void businessServicePayments_andMarkRiderPaid() throws Exception {
        LocalDateTime periodStart = LocalDateTime.now().minusDays(7).withHour(0).withMinute(0).withSecond(0).withNano(0);
        LocalDateTime periodEnd = LocalDateTime.now().withHour(23).withMinute(59).withSecond(59).withNano(0);

        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkBusinessAuth(seeded.businessId());
            var created = liquidationService.create(new LiquidationCreateDTO(seeded.poolId(), periodStart, periodEnd));
            liquidationService.close(created.id());
            return new ClosedScenario(seeded.poolId(), created.id(), seeded.riderId(), seeded.businessId());
        });

        mockMvc.perform(get("/api/liquidations/{id}/business-service-payments", scenario.liquidationId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$").isArray());

        mockMvc.perform(post("/api/liquidations/{id}/rider-payouts/{riderId}/mark-paid",
                scenario.liquidationId(), scenario.riderId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.rider_id").value(scenario.riderId()));

        mockMvc.perform(get("/api/liquidations/{id}/cash-balances/matrix", scenario.liquidationId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.lines").isArray());
    }

    private void linkBusinessAuth(long businessId) {
        Business business = businessDao.findById(businessId).orElseThrow();
        business.setAuthUserId(BIZ_SUB);
        entityManager.merge(business);
    }

    private record Scenario(long poolId, long liquidationId) {}

    private record ClosedScenario(long poolId, long liquidationId, long riderId, long businessId) {}
}
