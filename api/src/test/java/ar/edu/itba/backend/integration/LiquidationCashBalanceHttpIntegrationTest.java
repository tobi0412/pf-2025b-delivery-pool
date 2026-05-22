package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.LiquidationCreateDTO;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Payment;
import ar.edu.itba.backend.model.PaymentStatus;
import ar.edu.itba.backend.model.PaymentType;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.VehicleType;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.LiquidationService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class LiquidationCashBalanceHttpIntegrationTest {

    private static final String CAFE_SUB = "http-cash-cafe-sub";
    private static final String BAR_SUB = "http-cash-bar-sub";
    private static final String ADMIN_SUB = "http-cash-admin-sub";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private LiquidationService liquidationService;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private PaymentJpaDao paymentJpaDao;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Test
    void cashBalances_filtersLinesForBusinessMember() throws Exception {
        var scenario = transactionTemplate.execute(st -> seedCafeBarScenario());
        var created = transactionTemplate.execute(st ->
            liquidationService.create(
                new LiquidationCreateDTO(scenario.poolId(), scenario.periodStart(), scenario.periodEnd())
            )
        );

        String json = mockMvc.perform(get("/api/liquidations/" + created.id() + "/cash-balances")
                .with(user(BAR_SUB)))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        JsonNode body = objectMapper.readTree(json);
        assertEquals(1, body.get("lines").size());
        assertEquals(scenario.barB().getId(), body.get("lines").get(0).get("business_id").asLong());
    }

    @Test
    void cashBalanceMatrix_adminOnly() throws Exception {
        var scenario = transactionTemplate.execute(st -> seedCafeBarScenario());
        var created = transactionTemplate.execute(st ->
            liquidationService.create(
                new LiquidationCreateDTO(scenario.poolId(), scenario.periodStart(), scenario.periodEnd())
            )
        );

        String json = mockMvc.perform(get("/api/liquidations/" + created.id() + "/cash-balances/matrix")
                .with(user(ADMIN_SUB)))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        JsonNode body = objectMapper.readTree(json);
        assertTrue(body.get("lines").size() >= 2);
    }

    @Test
    void cashBalanceMatrix_forbiddenForNonAdminMember() throws Exception {
        var scenario = transactionTemplate.execute(st -> seedCafeBarScenario());
        var created = transactionTemplate.execute(st ->
            liquidationService.create(
                new LiquidationCreateDTO(scenario.poolId(), scenario.periodStart(), scenario.periodEnd())
            )
        );

        mockMvc.perform(get("/api/liquidations/" + created.id() + "/cash-balances/matrix")
                .with(user(BAR_SUB)))
            .andExpect(status().isForbidden());
    }

    private record CafeBarScenario(
        long poolId,
        Business cafeA,
        Business barB,
        Rider rider,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {}

    private CafeBarScenario seedCafeBarScenario() {
        long n = System.nanoTime();
        Pool pool = new Pool();
        pool.setName("HTTP Cash Pool " + n);
        pool.setCenterLatitude(PlanningIntegrationFixture.POOL_LAT);
        pool.setCenterLongitude(PlanningIntegrationFixture.POOL_LON);
        pool.setOperationRadiusMeters(50_000);
        pool.setActive(true);
        poolDao.create(pool);

        Business cafeA = new Business("Café A", "cafe-a-http-" + n + "@test.local", "111", "Av A");
        cafeA.setActive(true);
        cafeA.setLatitude(PlanningIntegrationFixture.POOL_LAT + 0.001);
        cafeA.setLongitude(PlanningIntegrationFixture.POOL_LON + 0.001);
        cafeA.setPool(pool);
        cafeA.setAuthUserId(CAFE_SUB);
        businessDao.create(cafeA);

        Business barB = new Business("Bar B", "bar-b-http-" + n + "@test.local", "222", "Av B");
        barB.setActive(true);
        barB.setLatitude(PlanningIntegrationFixture.POOL_LAT + 0.002);
        barB.setLongitude(PlanningIntegrationFixture.POOL_LON + 0.002);
        barB.setPool(pool);
        barB.setAuthUserId(BAR_SUB);
        businessDao.create(barB);

        pool.setAdminBusinessId(cafeA.getId());
        poolDao.merge(pool);
        cafeA.setAuthUserId(ADMIN_SUB);
        entityManager.merge(cafeA);

        Rider rider = new Rider();
        rider.setFirstName("R");
        rider.setSurname("Http");
        rider.setEmail("r-http-" + n + "@test.local");
        rider.setPhone("333");
        rider.setIdentification("HTTP-1");
        rider.setType(VehicleType.BIKE);
        rider.setLicensePlate("H001");
        rider.setAvailable(true);
        rider.setActive(true);
        rider.setPool(pool);
        riderDao.create(rider);

        LocalDateTime start = LocalDateTime.now().minusDays(7).withHour(0).withMinute(0).withSecond(0).withNano(0);
        LocalDateTime end = LocalDateTime.now().withHour(23).withMinute(59).withSecond(59).withNano(0);

        recordCollection(rider, cafeA, new BigDecimal("10000"), start.plusHours(1));
        recordCollection(rider, barB, new BigDecimal("2000"), start.plusHours(2));
        recordSettlement(rider, barB, new BigDecimal("10000"), PaymentStatus.CONFIRMED, start.plusHours(3));

        return new CafeBarScenario(pool.getId(), cafeA, barB, rider, start, end);
    }

    private void recordCollection(Rider rider, Business business, BigDecimal amount, LocalDateTime at) {
        Payment payment = new Payment();
        payment.setRider(rider);
        payment.setBusiness(business);
        payment.setAmount(amount);
        payment.setType(PaymentType.CASH_COLLECTED);
        payment.setStatus(PaymentStatus.CONFIRMED);
        payment.setCreatedAt(at);
        paymentJpaDao.create(payment);
    }

    private void recordSettlement(Rider rider, Business business, BigDecimal amount, PaymentStatus status, LocalDateTime at) {
        Payment payment = new Payment();
        payment.setRider(rider);
        payment.setBusiness(business);
        payment.setAmount(amount);
        payment.setType(PaymentType.CASH_SETTLED);
        payment.setStatus(status);
        payment.setCreatedAt(at);
        if (status == PaymentStatus.CONFIRMED) {
            payment.setConfirmedAt(at);
            payment.setConfirmedByBusinessId(business.getId());
        }
        paymentJpaDao.create(payment);
    }
}
