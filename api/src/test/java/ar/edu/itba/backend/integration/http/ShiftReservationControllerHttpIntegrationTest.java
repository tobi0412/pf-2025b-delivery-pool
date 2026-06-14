package ar.edu.itba.backend.integration.http;

import ar.edu.itba.backend.integration.PlanningIntegrationFixture;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.shifts.PoolLocalClock;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ShiftReservationControllerHttpIntegrationTest {

    private static final String BIZ_SUB = "http-shift-res-biz-sub";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void getAvailability_returnsSlotsForDateRange() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkBusinessAuth(seeded.businessId());
            return seeded;
        });

        LocalDate today = PoolLocalClock.today(null);

        mockMvc.perform(get("/api/pools/{poolId}/shift-slots/availability", scenario.poolId())
                .param("from", today.toString())
                .param("to", today.toString())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$").isArray())
            .andExpect(jsonPath("$[0].service_date").value(today.toString()));
    }

    @Test
    void listReservationsByPool_returnsCheckedInReservation() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkBusinessAuth(seeded.businessId());
            return seeded;
        });

        mockMvc.perform(get("/api/pools/{poolId}/shift-reservations", scenario.poolId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].rider_id").value(scenario.riderId()))
            .andExpect(jsonPath("$[0].checked_in_at").exists());
    }

    @Test
    void checkOutCheckedInReservation() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusiness();
            linkBusinessAuth(seeded.businessId());
            return seeded;
        });

        String listJson = mockMvc.perform(get("/api/pools/{poolId}/shift-reservations", scenario.poolId())
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        long reservationId = new com.fasterxml.jackson.databind.ObjectMapper()
            .readTree(listJson)
            .get(0)
            .get("id")
            .asLong();

        mockMvc.perform(post("/api/shift-reservations/{id}/check-out", reservationId)
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk());
    }

    private void linkBusinessAuth(long businessId) {
        Business business = businessDao.findById(businessId).orElseThrow();
        business.setAuthUserId(BIZ_SUB);
        entityManager.merge(business);
    }
}
