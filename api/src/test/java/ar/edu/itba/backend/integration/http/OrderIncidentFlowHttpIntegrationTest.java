package ar.edu.itba.backend.integration.http;

import ar.edu.itba.backend.dto.OrderIncidentDTO;
import ar.edu.itba.backend.integration.PlanningIntegrationFixture;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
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

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Smoke E2E de flujos de incidencia vía HTTP (misma capa que mobile/web).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@org.springframework.test.context.TestPropertySource(properties = "app.planning.auto-assign-enabled=false")
class OrderIncidentFlowHttpIntegrationTest {

    private static final String BIZ_SUB = "incident-flow-biz-sub";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private OrderService orderService;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void clientAbsent_inTravel_returnAndCancel() throws Exception {
        var scenario = prepareInTravelScenario();

        reportIncident(scenario.orderId(), "CLIENT_ABSENT", "Cliente no atiende");

        mockMvc.perform(get("/api/orders/{id}", scenario.orderId())
                .with(admin()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("RETURNING"))
            .andExpect(jsonPath("$.incident_code").value("CLIENT_ABSENT"));

        mockMvc.perform(post("/api/orders/{id}/mark-at-merchant", scenario.orderId())
                .with(rider(scenario.riderId())))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.return_marked_at_merchant_at").exists());

        mockMvc.perform(post("/api/orders/{id}/confirm-return", scenario.orderId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}")
                .with(business(scenario.businessId())))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("CANCELLED"));
    }

    @Test
    void clientAbsent_beforePickup_rejected() throws Exception {
        var scenario = prepareAssignedScenario();

        mockMvc.perform(post("/api/orders/{id}/incidents", scenario.orderId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"code": "CLIENT_ABSENT", "notes": "No aplica"}
                    """)
                .with(admin()))
            .andExpect(status().isBadRequest());
    }

    @Test
    void wrongAddress_beforePickup_rejected() throws Exception {
        var scenario = prepareAssignedScenario();

        mockMvc.perform(post("/api/orders/{id}/incidents", scenario.orderId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"code": "WRONG_ADDRESS", "notes": "No aplica"}
                    """)
                .with(admin()))
            .andExpect(status().isBadRequest());
    }

    @Test
    void wrongAddress_inTravel_correctDestinationResumesTravel() throws Exception {
        var scenario = prepareInTravelScenario();

        reportIncident(scenario.orderId(), "WRONG_ADDRESS", "Dirección incorrecta");

        mockMvc.perform(get("/api/orders/{id}", scenario.orderId())
                .with(admin()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("AWAITING_ADDRESS_FIX"));

        mockMvc.perform(patch("/api/orders/{id}/destination", scenario.orderId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "destination_address": "Nueva dirección 456",
                      "destination_latitude": -34.6017,
                      "destination_longitude": -58.3796
                    }
                    """)
                .with(business(scenario.businessId())))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("IN_TRAVEL"))
            .andExpect(jsonPath("$.destination_address").value("Nueva dirección 456"));
    }

    @Test
    void merchantClosed_assigned_waitsForMerchantConfirmation() throws Exception {
        var scenario = prepareAssignedScenario();

        mockMvc.perform(post("/api/orders/{id}/incidents", scenario.orderId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "code": "MERCHANT_CLOSED",
                      "notes": "Local cerrado",
                      "rider_latitude": -34.6027,
                      "rider_longitude": -58.3806
                    }
                    """)
                .with(admin()))
            .andExpect(status().isOk());

        mockMvc.perform(get("/api/orders/{id}", scenario.orderId())
                .with(admin()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("AWAITING_MERCHANT_CLOSED_CONFIRM"));
    }

    @Test
    void merchantClosed_assigned_confirmClosedCancelsOrder() throws Exception {
        var scenario = prepareAssignedScenario();

        reportIncident(
            scenario.orderId(),
            "MERCHANT_CLOSED",
            "Local cerrado",
            PlanningIntegrationFixture.POOL_LAT + 0.001,
            PlanningIntegrationFixture.POOL_LON + 0.001
        );

        mockMvc.perform(post("/api/orders/{id}/confirm-merchant-closed", scenario.orderId())
                .with(business(scenario.businessId())))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("CANCELLED"));
    }

    @Test
    void orderDamaged_assigned_rejectedBeforePickup() throws Exception {
        var scenario = prepareAssignedScenario();

        mockMvc.perform(post("/api/orders/{id}/incidents", scenario.orderId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"code": "ORDER_DAMAGED", "notes": "Bolsa rota"}
                    """)
                .with(admin()))
            .andExpect(status().isBadRequest());
    }

    @Test
    void orderDamaged_inTravel_confirmReturnCancels() throws Exception {
        var scenario = prepareInTravelScenario();

        reportIncident(scenario.orderId(), "ORDER_DAMAGED", "Pedido dañado en ruta");

        mockMvc.perform(get("/api/orders/{id}", scenario.orderId())
                .with(admin()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("RETURNING"));

        mockMvc.perform(post("/api/orders/{id}/confirm-return", scenario.orderId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}")
                .with(admin()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("CANCELLED"));
    }

    @Test
    void riderEmergency_assigned_requeuesReady() throws Exception {
        var scenario = prepareAssignedScenario();

        reportIncident(scenario.orderId(), "RIDER_EMERGENCY", "Pinchazo");

        mockMvc.perform(get("/api/orders/{id}", scenario.orderId())
                .with(admin()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("READY"))
            .andExpect(jsonPath("$.rider").doesNotExist());
    }

    @Test
    void riderEmergency_inTravel_confirmReturnRequeuesPriority() throws Exception {
        var scenario = prepareInTravelScenario();

        reportIncident(scenario.orderId(), "RIDER_EMERGENCY", "Emergencia en ruta");

        mockMvc.perform(get("/api/orders/{id}", scenario.orderId())
                .with(admin()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("RETURNING"));

        mockMvc.perform(post("/api/orders/{id}/confirm-return", scenario.orderId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}")
                .with(admin()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("READY"))
            .andExpect(jsonPath("$.rider").doesNotExist());
    }

    @Test
    void duplicateIncidentReport_rejected() throws Exception {
        var scenario = prepareInTravelScenario();

        reportIncident(scenario.orderId(), "CLIENT_ABSENT", "Primera");

        mockMvc.perform(post("/api/orders/{id}/incidents", scenario.orderId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"code": "WRONG_ADDRESS", "notes": "Segunda"}
                    """)
                .with(admin()))
            .andExpect(status().isBadRequest());
    }

    @Test
    void patchStatusToReturning_blocked() throws Exception {
        var scenario = prepareInTravelScenario();

        mockMvc.perform(patch("/api/orders/{id}/status", scenario.orderId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"status": "RETURNING"}
                    """)
                .with(admin()))
            .andExpect(status().isBadRequest());
    }

    @Test
    void poolResolveIncident_onReturning_appliesDefaultAction() throws Exception {
        var scenario = prepareInTravelScenario();

        String incidentJson = mockMvc.perform(post("/api/orders/{id}/incidents", scenario.orderId())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"code": "CLIENT_ABSENT", "notes": "Resolver desde pool"}
                    """)
                .with(admin()))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        long incidentId = objectMapper.readValue(incidentJson, OrderIncidentDTO.class).id();

        mockMvc.perform(post("/api/pools/{poolId}/incidents/{incidentId}/resolve", scenario.poolId(), incidentId)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}")
                .with(admin()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("CANCELLED"));
    }

    private void reportIncident(long orderId, String code, String notes) throws Exception {
        reportIncident(orderId, code, notes, null, null);
    }

    private void reportIncident(
        long orderId,
        String code,
        String notes,
        Double riderLatitude,
        Double riderLongitude
    ) throws Exception {
        String locationJson = riderLatitude != null && riderLongitude != null
            ? """
                ,
                "rider_latitude": %s,
                "rider_longitude": %s
                """.formatted(riderLatitude, riderLongitude)
            : "";
        mockMvc.perform(post("/api/orders/{id}/incidents", orderId)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"code": "%s", "notes": "%s"%s}
                    """.formatted(code, notes, locationJson))
                .with(admin()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value(code));
    }

    private PlanningIntegrationFixture.Scenario prepareAssignedScenario() {
        return transactionTemplate.execute(status -> {
            var seeded = fixture.seedSingleRiderPendingOrder();
            linkRiderAuth(seeded.riderId());
            linkBusinessAuth(seeded.businessId());
            entityManager.flush();
            orderService.assignRider(seeded.orderId(), seeded.riderId(), null);
            return seeded;
        });
    }

    private PlanningIntegrationFixture.Scenario prepareInTravelScenario() {
        return transactionTemplate.execute(status -> {
            var seeded = fixture.seedSingleRiderPendingOrder();
            linkRiderAuth(seeded.riderId());
            linkBusinessAuth(seeded.businessId());
            entityManager.flush();
            orderService.assignRider(seeded.orderId(), seeded.riderId(), null);
            orderService.setStatus(seeded.orderId(), OrderStatus.IN_TRAVEL, null);
            entityManager.flush();
            return seeded;
        });
    }

    private void linkRiderAuth(long riderId) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        rider.setAuthUserId(riderSub(riderId));
        entityManager.merge(rider);
    }

    private static String riderSub(long riderId) {
        return "incident-flow-rider-" + riderId;
    }

    private void linkBusinessAuth(long businessId) {
        Business business = businessDao.findById(businessId).orElseThrow();
        business.setAuthUserId(BIZ_SUB);
        entityManager.merge(business);
    }

    private org.springframework.test.web.servlet.request.RequestPostProcessor rider(long riderId) {
        return user(riderSub(riderId)).roles("RIDER");
    }

    private org.springframework.test.web.servlet.request.RequestPostProcessor business(long businessId) {
        return user(BIZ_SUB).roles("BUSINESS");
    }

    private org.springframework.test.web.servlet.request.RequestPostProcessor admin() {
        return user(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB).roles("ADMIN");
    }
}
