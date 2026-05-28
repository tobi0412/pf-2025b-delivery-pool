package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.SettlementSuggestionDTO;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.SettlementSuggestionReason;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.OrderService;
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SettlementSuggestionHttpIntegrationTest {

    private static final String RIDER_SUB = "http-suggestion-rider-sub";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private OrderService orderService;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void getSettlementSuggestion_returnsNextPickupWithActiveOrder() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedSingleRiderPendingOrder();
            linkRiderAuth(seeded.riderId());
            orderService.assignRider(seeded.orderId(), seeded.riderId(), null);
            orderService.setStatus(seeded.orderId(), OrderStatus.ASSIGNED, null);
            return seeded;
        });

        String json = mockMvc.perform(get("/api/riders/me/settlement-suggestion")
                .with(user(RIDER_SUB).roles("RIDER")))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        SettlementSuggestionDTO body = objectMapper.readValue(json, SettlementSuggestionDTO.class);
        assertNotNull(body);
        assertEquals(SettlementSuggestionReason.NEXT_PICKUP, body.reason());
        assertEquals(scenario.businessId(), body.suggestedBusinessId());
        assertEquals(scenario.orderId(), body.activeOrderId());
    }

    private void linkRiderAuth(long riderId) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        rider.setAuthUserId(RIDER_SUB);
        entityManager.merge(rider);
    }
}
