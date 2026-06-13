package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.ComplianceEventCode;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.VehicleType;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.RiderComplianceService;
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
class PoolCompliancePaginationIntegrationTest {

    private static final String ADMIN_SUB = "compliance-page-admin";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private RiderComplianceService complianceService;

    @Test
    void complianceEvents_supportsCursorPagination() throws Exception {
        Long poolId = transactionTemplate.execute(status -> {
            Pool pool = new Pool();
            pool.setName("Pagination Pool");
            pool.setActive(true);
            pool.setAdminAuthUserId(ADMIN_SUB);
            poolDao.create(pool);

            Rider rider = new Rider();
            rider.setFirstName("Pag");
            rider.setSurname("Rider");
            rider.setEmail("pag-rider@test.local");
            rider.setType(VehicleType.MOTORCYCLE);
            rider.setActive(true);
            rider.setPool(pool);
            riderDao.create(rider);

            for (int i = 0; i < 25; i++) {
                complianceService.recordShiftNoShow(rider, pool, 1000L + i);
            }
            return pool.getId();
        });

        var firstPage = mockMvc.perform(get("/api/pools/{poolId}/compliance-events", poolId)
                .param("limit", "20")
                .with(user(ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items.length()").value(20))
            .andExpect(jsonPath("$.has_more").value(true))
            .andExpect(jsonPath("$.next_cursor").isNumber())
            .andReturn();

        var firstPageJson = com.fasterxml.jackson.databind.json.JsonMapper.builder().build()
            .readTree(firstPage.getResponse().getContentAsString());
        long cursor = firstPageJson.get("next_cursor").asLong();

        mockMvc.perform(get("/api/pools/{poolId}/compliance-events", poolId)
                .param("limit", "20")
                .param("before_id", String.valueOf(cursor))
                .with(user(ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items.length()").value(5))
            .andExpect(jsonPath("$.has_more").value(false));
    }
}
