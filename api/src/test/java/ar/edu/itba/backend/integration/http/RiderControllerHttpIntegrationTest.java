package ar.edu.itba.backend.integration.http;

import ar.edu.itba.backend.integration.PlanningIntegrationFixture;
import ar.edu.itba.backend.model.ComplianceEventCode;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.PoolService;
import ar.edu.itba.backend.service.RiderComplianceService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class RiderControllerHttpIntegrationTest {

    private static final String RIDER_SUB = "http-rider-me-sub";
    private static final String VALID_CBU = "0000000000000000000001";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private PoolService poolService;

    @Autowired
    private ar.edu.itba.backend.service.PoolShiftSlotService poolShiftSlotService;

    @Autowired
    private RiderComplianceService complianceService;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void getAllRiders_includesSeededRider() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(get("/api/riders"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[?(@.id == " + scenario.riderId() + ")].first_name").value("Ana"));
    }

    @Test
    void getMe_returnsLinkedRiderProfile() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkRiderAuth(seeded.riderId());
            return seeded;
        });

        mockMvc.perform(get("/api/riders/me")
                .with(user(RIDER_SUB).roles("RIDER")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(scenario.riderId()))
            .andExpect(jsonPath("$.email").isNotEmpty())
            .andExpect(jsonPath("$.pool_id").value(scenario.poolId()));
    }

    @Test
    void getRiderById_andCashBalanceById() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(get("/api/riders/{id}", scenario.riderId()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(scenario.riderId()));

        mockMvc.perform(get("/api/riders/{id}/cash-balance", scenario.riderId()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.current_cash_amount").exists());
    }

    @Test
    void getOnShiftRiders_includesCheckedInRider() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(get("/api/riders/on-shift"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[?(@.id == " + scenario.riderId() + ")].on_shift").value(true));
    }

    @Test
    void createRider_withMatchingJwtEmail() throws Exception {
        String email = "http-new-rider@test.local";
        String sub = "http-new-rider-sub";

        mockMvc.perform(post("/api/riders")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "first_name": "Nuevo",
                      "surname": "Rider",
                      "email": "%s",
                      "phone": "555",
                      "identification": "NR-1",
                      "type": "BIKE",
                      "license_plate": "NR001",
                      "active": true,
                      "latitude": -34.6037,
                      "longitude": -58.3816,
                      "payout_cbu": "%s"
                    }
                    """.formatted(email, VALID_CBU))
                .with(jwt().jwt(j -> j.subject(sub).claim("email", email))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.email").value(email))
            .andExpect(jsonPath("$.first_name").value("Nuevo"));
    }

    @Test
    void patchLocation_updatesCoordinates() throws Exception {
        String sub = "http-rider-loc-sub";
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkRiderAuth(seeded.riderId(), sub);
            return seeded;
        });

        mockMvc.perform(patch("/api/riders/{id}/location", scenario.riderId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"latitude": -34.6100, "longitude": -58.3900}
                    """)
                .with(user(sub).roles("RIDER")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.latitude").value(-34.6100))
            .andExpect(jsonPath("$.longitude").value(-58.3900));
    }

    @Test
    void myCashBalance_returnsRiderBalance() throws Exception {
        String sub = "http-rider-cash-sub";
        transactionTemplate.executeWithoutResult(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkRiderAuth(seeded.riderId(), sub);
        });

        mockMvc.perform(get("/api/riders/me/cash-balance")
                .with(user(sub).roles("RIDER")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.current_cash_amount").exists());
    }

    @Test
    void myComplianceEvents_returnsRecordedEvents() throws Exception {
        String sub = "http-rider-compliance-sub";
        transactionTemplate.executeWithoutResult(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkRiderAuth(seeded.riderId(), sub);
            Rider rider = riderDao.findById(seeded.riderId()).orElseThrow();
            complianceService.recordShiftNoShow(rider, rider.getPool(), 99L);
        });

        mockMvc.perform(get("/api/riders/me/compliance-events")
                .with(user(sub).roles("RIDER")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items[0].code").value(ComplianceEventCode.SHIFT_NO_SHOW.name()));
    }

    @Test
    void leavePool_removesRiderFromPool() throws Exception {
        String sub = "http-rider-leave-sub";
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
            linkRiderAuth(seeded.riderId(), sub);
            return seeded;
        });

        mockMvc.perform(post("/api/riders/me/leave-pool")
                .with(user(sub).roles("RIDER")))
            .andExpect(status().isNoContent());

        Rider updated = riderDao.findById(scenario.riderId()).orElseThrow();
        org.junit.jupiter.api.Assertions.assertNull(updated.getPool());
    }

    @Test
    void joinPool_viaInvitationToken() throws Exception {
        String sub = "http-rider-join-sub";
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
            Rider rider = riderDao.findById(seeded.riderId()).orElseThrow();
            rider.setPool(null);
            entityManager.merge(rider);
            linkRiderAuth(seeded.riderId(), sub);
            var slot = poolShiftSlotService.create(
                seeded.poolId(),
                new ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO(
                    java.time.DayOfWeek.MONDAY,
                    null,
                    java.time.LocalTime.of(12, 0),
                    java.time.LocalTime.of(14, 0),
                    "JOIN",
                    2,
                    true
                )
            );
            return new JoinScenario(seeded.poolId(), seeded.riderId(), slot.id());
        });

        var invite = poolService.createInvitation(
            scenario.poolId(),
            PoolInviteeType.RIDER,
            null,
            new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
                PlanningIntegrationFixture.DEFAULT_ADMIN_SUB,
                null,
                java.util.List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_ADMIN"))
            )
        );

        mockMvc.perform(post("/api/riders/me/join-pool")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "invitation_token": "%s",
                      "reservation_requests": [{"slot_id": %d}],
                      "terms_version": "1",
                      "terms_accepted": true
                    }
                    """.formatted(invite.token(), scenario.slotId()))
                .with(user(sub).roles("RIDER")))
            .andExpect(status().isNoContent());

        Rider updated = riderDao.findById(scenario.riderId()).orElseThrow();
        org.junit.jupiter.api.Assertions.assertNotNull(updated.getPool());
        org.junit.jupiter.api.Assertions.assertEquals(scenario.poolId(), updated.getPool().getId());
    }

    private record JoinScenario(long poolId, long riderId, long slotId) {}

    private void linkRiderAuth(long riderId, String sub) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        rider.setAuthUserId(sub);
        entityManager.merge(rider);
    }

    private void linkRiderAuth(long riderId) {
        linkRiderAuth(riderId, RIDER_SUB);
    }
}
