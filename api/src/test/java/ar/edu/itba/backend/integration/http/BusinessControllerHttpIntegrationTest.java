package ar.edu.itba.backend.integration.http;

import ar.edu.itba.backend.integration.PlanningIntegrationFixture;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.service.PoolService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class BusinessControllerHttpIntegrationTest {

    private static final String BIZ_SUB = "http-business-biz-sub";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private PoolService poolService;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void getAllBusinesses_withoutAuth_returnsAllBusinesses() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(get("/api/businesses"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[?(@.id == " + scenario.businessId() + ")].name").isNotEmpty());
    }

    @Test
    void getAllBusinesses_withAuth_returnsLinkedBusinesses() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkBusinessAuth(seeded.businessId());
            return seeded;
        });

        mockMvc.perform(get("/api/businesses")
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[?(@.id == " + scenario.businessId() + ")].name").isNotEmpty());
    }

    @Test
    void getBusinessById_returnsBusinessDetails() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkBusinessAuth(seeded.businessId());
            return seeded;
        });

        mockMvc.perform(get("/api/businesses/{id}", scenario.businessId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(scenario.businessId()))
            .andExpect(jsonPath("$.pool_id").value(scenario.poolId()));
    }

    @Test
    void patchCoordinates_persistsGeocodedCoords() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            Business outsider = fixture.addOutsiderBusinessNearPool(
                PlanningIntegrationFixture.POOL_LAT,
                PlanningIntegrationFixture.POOL_LON
            );
            outsider.setAuthUserId("http-biz-coords-sub");
            outsider.setLatitude(null);
            outsider.setLongitude(null);
            entityManager.merge(outsider);
            return outsider.getId();
        });

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch(
                "/api/businesses/{id}/coordinates", scenario)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"latitude": -34.6040, "longitude": -58.3820}
                    """)
                .with(user("http-biz-coords-sub").roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.latitude").value(-34.6040));
    }

    @Test
    void createBusiness_linksAuthUser() throws Exception {
        String sub = "http-new-business-sub";

        mockMvc.perform(post("/api/businesses")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "name": "Nuevo Comercio HTTP",
                      "address": "Av Nueva 1",
                      "email": "nuevo-comercio-http@test.local",
                      "phone": "4444",
                      "active": true,
                      "payout_cbu": "0000000000000000000001"
                    }
                    """)
                .with(user(sub).roles("BUSINESS")))
            .andExpect(status().isOk());

        mockMvc.perform(get("/api/businesses")
                .with(user(sub).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[?(@.name == 'Nuevo Comercio HTTP')]").exists());
    }

    @Test
    void joinPool_viaInvitationToken() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();

            var invite = poolService.createInvitation(
                seeded.poolId(),
                PoolInviteeType.BUSINESS,
                "join-biz-http@test.local",
                new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
                    PlanningIntegrationFixture.DEFAULT_ADMIN_SUB,
                    null,
                    java.util.List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_ADMIN"))
                )
            );

            Business outsider = fixture.addOutsiderBusinessNearPool(
                PlanningIntegrationFixture.POOL_LAT + 0.002,
                PlanningIntegrationFixture.POOL_LON + 0.002
            );
            outsider.setAuthUserId("http-join-biz-sub");
            outsider.setEmail("join-biz-http@test.local");
            outsider.setPayoutCbu("0000000000000000000001");
            entityManager.merge(outsider);
            entityManager.flush();

            return new JoinBizScenario(seeded.poolId(), outsider.getId(), invite.token());
        });

        mockMvc.perform(post("/api/businesses/me/join-pool")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "token": "%s",
                      "business_id": %d,
                      "terms_version": "1",
                      "terms_accepted": true
                    }
                    """.formatted(scenario.token(), scenario.businessId()))
                .with(user("http-join-biz-sub").roles("BUSINESS")))
            .andExpect(status().isNoContent());

        Business updated = businessDao.findById(scenario.businessId()).orElseThrow();
        org.junit.jupiter.api.Assertions.assertNotNull(updated.getPool());
        org.junit.jupiter.api.Assertions.assertEquals(scenario.poolId(), updated.getPool().getId());
    }

    private record JoinBizScenario(long poolId, long businessId, String token) {}

    private void linkBusinessAuth(long businessId) {
        Business business = businessDao.findById(businessId).orElseThrow();
        business.setAuthUserId(BIZ_SUB);
        entityManager.merge(business);
    }
}
