package ar.edu.itba.backend.integration.http;

import ar.edu.itba.backend.integration.PlanningIntegrationFixture;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PublicPoolGeoControllerHttpIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void getGeo_returnsPoolCenterAndRadius() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedPoolWithRiderAndBusiness());

        mockMvc.perform(get("/api/public/pools/{id}/geo", scenario.poolId()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.center_latitude").value(PlanningIntegrationFixture.POOL_LAT))
            .andExpect(jsonPath("$.center_longitude").value(PlanningIntegrationFixture.POOL_LON))
            .andExpect(jsonPath("$.operation_radius_meters").value(50_000));
    }

    @Test
    void getGeo_returnsNotFoundForMissingPool() throws Exception {
        mockMvc.perform(get("/api/public/pools/{id}/geo", 999_999L))
            .andExpect(status().isNotFound());
    }
}
