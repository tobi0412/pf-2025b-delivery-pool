package ar.edu.itba.backend.integration.http;

import ar.edu.itba.backend.integration.PlanningIntegrationFixture;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import java.time.format.DateTimeFormatter;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PoolControllerHttpIntegrationTest {

    private static final String BIZ_SUB = "http-pool-biz-sub";
    private static final String RIDER_SUB = "http-pool-rider-sub";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void listPools_returnsSeededPool() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(get("/api/pools"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[?(@.id == " + scenario.poolId() + ")].name").isNotEmpty());
    }

    @Test
    void getPoolById_returnsPoolDetails() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(get("/api/pools/{id}", scenario.poolId()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(scenario.poolId()))
            .andExpect(jsonPath("$.active").value(true));
    }

    @Test
    void getRoster_returnsBusinessAndRider() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkBusinessAuth(seeded.businessId());
            return seeded;
        });

        mockMvc.perform(get("/api/pools/{id}/roster", scenario.poolId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.businesses[?(@.id == " + scenario.businessId() + ")]").exists())
            .andExpect(jsonPath("$.riders[?(@.id == " + scenario.riderId() + ")]").exists());
    }

    @Test
    void getTerms_returnsPoolTermsForMember() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkBusinessAuth(seeded.businessId());
            return seeded;
        });

        mockMvc.perform(get("/api/pools/{id}/terms", scenario.poolId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pool_id").value(scenario.poolId()));
    }

    @Test
    void discover_returnsNearbyPoolForEligibleRider() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedLoneRiderNearPool();
            linkRiderAuth(seeded.riderId());
            return seeded;
        });

        mockMvc.perform(get("/api/pools/discover")
                .param("lat", String.valueOf(PlanningIntegrationFixture.POOL_LAT))
                .param("lon", String.valueOf(PlanningIntegrationFixture.POOL_LON))
                .with(user(RIDER_SUB).roles("RIDER")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[?(@.pool_id == " + scenario.poolId() + ")]").exists());
    }

    @Test
    void createJoinRequest_andApproveViaPatch() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedLoneRiderNearPool();
            linkRiderAuth(seeded.riderId());
            return seeded;
        });

        String createResponse = mockMvc.perform(post("/api/pools/{id}/join-requests", scenario.poolId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"message": "Quiero unirme", "terms_version": "1", "terms_accepted": true}
                    """)
                .with(user(RIDER_SUB).roles("RIDER")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("PENDING"))
            .andReturn()
            .getResponse()
            .getContentAsString();

        long requestId = objectMapper.readTree(createResponse).get("id").asLong();

        mockMvc.perform(patch("/api/pools/{id}/join-requests/{reqId}", scenario.poolId(), requestId)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"status\": \"APPROVED\"}")
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("ACCEPTED"));
    }

    @Test
    void listJoinRequests_returnsPendingForAdmin() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedLoneRiderNearPool();
            linkRiderAuth(seeded.riderId());
            return seeded;
        });

        mockMvc.perform(post("/api/pools/{id}/join-requests", scenario.poolId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"terms_version": "1", "terms_accepted": true}
                    """)
                .with(user(RIDER_SUB).roles("RIDER")))
            .andExpect(status().isOk());

        mockMvc.perform(get("/api/pools/{id}/join-requests", scenario.poolId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].status").value("PENDING"));
    }

    @Test
    void createInvitation_andJoinPreview() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        String inviteJson = mockMvc.perform(post("/api/pools/{id}/invitations", scenario.poolId())
                .param("invitee_type", "BUSINESS")
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.token").isNotEmpty())
            .andReturn()
            .getResponse()
            .getContentAsString();

        String token = objectMapper.readTree(inviteJson).get("token").asText();

        mockMvc.perform(get("/api/pools/join-preview").param("token", token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pool_id").value(scenario.poolId()));
    }

    @Test
    void runPlanning_returnsAccepted() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedSingleRiderPendingOrder());

        mockMvc.perform(post("/api/pools/{id}/planning/run", scenario.poolId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isAccepted());
    }

    @Test
    void listIncidents_returnsPageForMember() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkBusinessAuth(seeded.businessId());
            return seeded;
        });

        LocalDateTime start = LocalDateTime.now().minusDays(1);
        LocalDateTime end = LocalDateTime.now().plusDays(1);
        DateTimeFormatter fmt = DateTimeFormatter.ISO_LOCAL_DATE_TIME;

        mockMvc.perform(get("/api/pools/{id}/incidents", scenario.poolId())
                .param("period_start", start.format(fmt))
                .param("period_end", end.format(fmt))
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items").isArray());
    }

    @Test
    void payoutInfo_andMapContext_forMember() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkBusinessAuth(seeded.businessId());
            Pool pool = poolDao.findById(seeded.poolId()).orElseThrow();
            pool.setAdminAuthUserId(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB);
            entityManager.merge(pool);
            return seeded;
        });

        mockMvc.perform(get("/api/pools/{id}/payout-info", scenario.poolId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pool_id").value(scenario.poolId()));

        mockMvc.perform(get("/api/pools/{id}/map-context", scenario.poolId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pool_id").value(scenario.poolId()));
    }

    @Test
    void planningDiagnostics_andDiscoverMe() throws Exception {
        String riderSub = "http-pool-discover-me-sub";
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedLoneRiderNearPool();
            linkRiderAuth(seeded.riderId(), riderSub);
            return seeded;
        });

        mockMvc.perform(get("/api/pools/{id}/planning/diagnostics", scenario.poolId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pool_id").value(scenario.poolId()));

        mockMvc.perform(get("/api/pools/discover/me")
                .with(user(riderSub).roles("RIDER")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[?(@.pool_id == " + scenario.poolId() + ")]").exists());
    }

    @Test
    void patchPoolHonorarioConfig() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(patch("/api/pools/{id}", scenario.poolId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"hourly_rate": 9500.00}
                    """)
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.hourly_rate").value(9500.0));
    }

    private void linkBusinessAuth(long businessId) {
        Business business = businessDao.findById(businessId).orElseThrow();
        business.setAuthUserId(BIZ_SUB);
        entityManager.merge(business);
    }

    private void linkRiderAuth(long riderId) {
        linkRiderAuth(riderId, RIDER_SUB);
    }

    private void linkRiderAuth(long riderId, String sub) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        rider.setAuthUserId(sub);
        entityManager.merge(rider);
    }
}
