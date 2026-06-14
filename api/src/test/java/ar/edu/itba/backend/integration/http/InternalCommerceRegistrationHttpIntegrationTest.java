package ar.edu.itba.backend.integration.http;

import ar.edu.itba.backend.integration.PlanningIntegrationFixture;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
    "app.internal.commerce-registration-secret=test-internal-secret"
})
class InternalCommerceRegistrationHttpIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void commerceRegistration_createsBusinessWithInternalSecret() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(post("/api/internal/commerce-registration")
                .header("X-Internal-Secret", "test-internal-secret")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "supabase_user_id": "commerce-http-sub",
                      "email": "commerce-http@test.local",
                      "name": "Comercio HTTP",
                      "phone": "111",
                      "address": "Calle 1",
                      "pool_id": %d,
                      "latitude": -34.6037,
                      "longitude": -58.3816,
                      "payout_cbu": "1234567890123456789012"
                    }
                    """.formatted(scenario.poolId())))
            .andExpect(status().isNoContent());

        var created = businessDao.findByAuthUserId("commerce-http-sub");
        org.junit.jupiter.api.Assertions.assertFalse(created.isEmpty());
        org.junit.jupiter.api.Assertions.assertEquals(scenario.poolId(), created.getFirst().getPool().getId());
    }

    @Test
    void commerceRegistration_rejectsMissingSecret() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(post("/api/internal/commerce-registration")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "supabase_user_id": "commerce-no-secret",
                      "email": "no-secret@test.local",
                      "name": "Sin Secret",
                      "phone": "111",
                      "address": "Calle 1",
                      "pool_id": %d,
                      "latitude": -34.6037,
                      "longitude": -58.3816,
                      "payout_cbu": "1234567890123456789012"
                    }
                    """.formatted(scenario.poolId())))
            .andExpect(status().isUnauthorized());
    }
}
