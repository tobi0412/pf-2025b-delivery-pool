package ar.edu.itba.backend.integration.http;

import ar.edu.itba.backend.dto.OrderDTO;
import ar.edu.itba.backend.integration.PlanningIntegrationFixture;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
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

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class OrderControllerHttpIntegrationTest {

    private static final String BIZ_SUB = "http-order-biz-sub";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private OrderService orderService;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void getOrders_returnsSeededOrder() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedSingleRiderPendingOrder());

        mockMvc.perform(get("/api/orders"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[?(@.id == " + scenario.orderId() + ")].status").value("READY"));
    }

    @Test
    void createOrder_returnsPendingOrder() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
            linkBusinessAuth(seeded.businessId());
            return seeded;
        });

        mockMvc.perform(post("/api/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "description": "Pedido HTTP",
                      "destination_address": "Av Test 123",
                      "destination_latitude": -34.605,
                      "destination_longitude": -58.383,
                      "business_id": %d,
                      "amount": 1800,
                      "notes": "",
                      "client_phone": "1122334455",
                      "payment_method": "CARD"
                    }
                    """.formatted(scenario.businessId()))
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("PENDING"))
            .andExpect(jsonPath("$.description").value("Pedido HTTP"));
    }

    @Test
    void getOrderById_returnsOrderDetails() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedSingleRiderPendingOrder());

        mockMvc.perform(get("/api/orders/{id}", scenario.orderId()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(scenario.orderId()))
            .andExpect(jsonPath("$.description").value("Pedido IT"));
    }

    @Test
    void patchStatus_marksOrderReady() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
            linkBusinessAuth(seeded.businessId());
            return seeded;
        });

        String createResponse = mockMvc.perform(post("/api/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "description": "Para marcar listo",
                      "destination_address": "Av Test 456",
                      "destination_latitude": -34.605,
                      "destination_longitude": -58.383,
                      "business_id": %d,
                      "amount": 1200,
                      "notes": "",
                      "client_phone": "1199887766",
                      "payment_method": "CASH"
                    }
                    """.formatted(scenario.businessId()))
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        long orderId = objectMapper.readValue(createResponse, OrderDTO.class).id();

        mockMvc.perform(patch("/api/orders/{id}/status", orderId)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"status\": \"READY\"}")
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("READY"));
    }

    @Test
    void markReady_promotesPendingOrder() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
            linkBusinessAuth(seeded.businessId());
            return seeded;
        });

        String createResponse = mockMvc.perform(post("/api/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "description": "Para mark-ready",
                      "destination_address": "Av Test 789",
                      "destination_latitude": -34.605,
                      "destination_longitude": -58.383,
                      "business_id": %d,
                      "amount": 900,
                      "notes": "",
                      "client_phone": "1111222233",
                      "payment_method": "CARD"
                    }
                    """.formatted(scenario.businessId()))
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        long orderId = objectMapper.readValue(createResponse, OrderDTO.class).id();

        mockMvc.perform(post("/api/orders/{id}/mark-ready", orderId)
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("READY"));
    }

    @Test
    void assignRider_byPoolAdmin() throws Exception {
        var scenario = transactionTemplate.execute(status -> fixture.seedSingleRiderPendingOrder());

        mockMvc.perform(post("/api/orders/{id}/assign/{riderId}", scenario.orderId(), scenario.riderId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("ASSIGNED"))
            .andExpect(jsonPath("$.rider.id").value(scenario.riderId()));
    }

    @Test
    void reportIncident_wrongAddressOpensAddressCorrectionWindow() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedSingleRiderPendingOrder();
            orderService.assignRider(seeded.orderId(), seeded.riderId(), null);
            orderService.setStatus(seeded.orderId(), OrderStatus.IN_TRAVEL, null);
            return seeded;
        });

        mockMvc.perform(post("/api/orders/{id}/incidents", scenario.orderId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"code": "WRONG_ADDRESS", "notes": "Dirección incorrecta"}
                    """)
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value("WRONG_ADDRESS"));

        mockMvc.perform(get("/api/orders/{id}", scenario.orderId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("AWAITING_ADDRESS_FIX"))
            .andExpect(jsonPath("$.incident_code").value("WRONG_ADDRESS"));
    }

    @Test
    void reassignOrder_byPoolAdmin() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedSingleRiderPendingOrder();
            orderService.assignRider(seeded.orderId(), seeded.riderId(), null);
            return seeded;
        });

        mockMvc.perform(post("/api/orders/{id}/reassign", scenario.orderId())
                .with(user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("ASSIGNED"))
            .andExpect(jsonPath("$.rider.id").value(scenario.riderId()));
    }

    @Test
    void getOrdersPage_andPending() throws Exception {
        transactionTemplate.executeWithoutResult(status -> fixture.seedSingleRiderPendingOrder());

        mockMvc.perform(get("/api/orders/page").param("size", "10"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content").isArray());

        mockMvc.perform(get("/api/orders/pending"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$").isArray());
    }

    @Test
    void patchDestinationCoordinates_updatesOrder() throws Exception {
        var scenario = transactionTemplate.execute(status -> {
            var seeded = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
            linkBusinessAuth(seeded.businessId());
            return seeded;
        });

        String createResponse = mockMvc.perform(post("/api/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "description": "Sin coords",
                      "destination_address": "Av Sin Coords 1",
                      "business_id": %d,
                      "amount": 800,
                      "notes": "",
                      "client_phone": "1111111111",
                      "payment_method": "CARD"
                    }
                    """.formatted(scenario.businessId()))
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        long orderId = objectMapper.readValue(createResponse, OrderDTO.class).id();

        mockMvc.perform(patch("/api/orders/{id}/destination-coordinates", orderId)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"latitude": -34.6105, "longitude": -58.3910}
                    """)
                .with(user(BIZ_SUB).roles("BUSINESS")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.destination_latitude").value(-34.6105));
    }

    private void linkBusinessAuth(long businessId) {
        Business business = businessDao.findById(businessId).orElseThrow();
        business.setAuthUserId(BIZ_SUB);
        entityManager.merge(business);
    }
}
