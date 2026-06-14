package ar.edu.itba.backend.integration.http;

import ar.edu.itba.backend.integration.PlanningIntegrationFixture;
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
class AdminProfileControllerHttpIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void getProfile_returnsAdminProfileForAuthenticatedAdmin() throws Exception {
        transactionTemplate.executeWithoutResult(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(get("/api/admin/me/profile")
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.auth_user_id").value(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB))
            .andExpect(jsonPath("$.email").isNotEmpty())
            .andExpect(jsonPath("$.name").value("Admin IT"));
    }

    @Test
    void patchProfile_updatesPayoutDetails() throws Exception {
        transactionTemplate.executeWithoutResult(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch("/api/admin/me/profile")
                .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                .content("""
                    {"payout_cbu": "0000000000000000000001", "name": "Admin Actualizado"}
                    """)
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Admin Actualizado"));
    }

    @Test
    void getProfile_deniesNonAdminUser() throws Exception {
        mockMvc.perform(get("/api/admin/me/profile")
                .with(user("not-admin-sub").roles("BUSINESS")))
            .andExpect(status().isInternalServerError())
            .andExpect(jsonPath("$.message").value("Access Denied"));
    }
}
