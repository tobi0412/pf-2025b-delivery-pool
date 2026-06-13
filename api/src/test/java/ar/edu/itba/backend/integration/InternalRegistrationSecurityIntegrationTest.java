package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.persistence.AdminProfileJpaDao;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
    "app.security.require-auth=true",
    "app.security.supabase-jwt-secret=0123456789abcdef0123456789abcdef",
    "app.internal.commerce-registration-secret=test-internal-secret"
})
class InternalRegistrationSecurityIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AdminProfileJpaDao adminProfileDao;

    @Test
    void adminRegistration_allowsInternalSecretWithoutBearerToken() throws Exception {
        mockMvc.perform(post("/api/internal/admin-registration")
                .header("X-Internal-Secret", "test-internal-secret")
                .contentType("application/json")
                .content("""
                    {
                      "supabase_user_id": "admin-security-test-sub",
                      "email": "admin-security@test.local",
                      "name": "Admin Security",
                      "payout_cbu": "1234567890123456789012",
                      "payout_alias": "admin.security"
                    }
                    """))
            .andExpect(status().isNoContent());

        assertTrue(adminProfileDao.findByAuthUserId("admin-security-test-sub").isPresent());
    }
}
