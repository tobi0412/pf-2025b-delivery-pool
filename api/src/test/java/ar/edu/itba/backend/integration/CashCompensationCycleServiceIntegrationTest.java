package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.CashCompensationConfigPatchDTO;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.CashCompensationCycleStatus;
import ar.edu.itba.backend.model.CashCompensationTransferDirection;
import ar.edu.itba.backend.model.Payment;
import ar.edu.itba.backend.model.PaymentStatus;
import ar.edu.itba.backend.model.PaymentType;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.VehicleType;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.CashCompensationCycleJpaDao;
import ar.edu.itba.backend.persistence.CashCompensationTransferJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.CashCompensationCycleService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class CashCompensationCycleServiceIntegrationTest {

    private static final String ADMIN_SUB = "cycle-svc-admin";

    @Autowired
    private CashCompensationCycleService cycleService;

    @Autowired
    private CashCompensationCycleJpaDao cycleJpaDao;

    @Autowired
    private CashCompensationTransferJpaDao transferJpaDao;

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

    @Test
    void getConfig_returnsDailyCompensationDefaults() {
        var scenario = seedScenario(true);
        var config = cycleService.getConfig(scenario.pool().getId());
        assertEquals(scenario.pool().getId(), config.poolId());
        assertTrue(config.dailyCashCompensationEnabled());
        assertEquals(LocalTime.of(23, 0), config.dailyCashCompensationTime());
        assertTrue(config.adminPayoutConfigured());
    }

    @Test
    void createCycleForPeriodEnd_generatesTransfersAndIsIdempotent() {
        var scenario = seedScenario(true);
        LocalDateTime periodEnd = LocalDateTime.of(2026, 5, 20, 23, 0);

        assertTrue(cycleService.createCycleForPeriodEnd(scenario.pool(), periodEnd).isPresent());
        var cycle = cycleJpaDao.findByPoolIdAndPeriodEnd(scenario.pool().getId(), periodEnd).orElseThrow();
        assertEquals(CashCompensationCycleStatus.AWAITING_INBOUND, cycle.getStatus());
        assertEquals(2, transferJpaDao.findByCycleId(cycle.getId()).size());

        assertTrue(cycleService.createCycleForPeriodEnd(scenario.pool(), periodEnd).isEmpty());
    }

    @Test
    void patchConfig_updatesGraceHours() {
        var scenario = seedScenario(true);
        var patched = cycleService.patchConfig(
            scenario.pool().getId(),
            new CashCompensationConfigPatchDTO(null, null, null, 48, null)
        );
        assertEquals(48, patched.dailyCompensationGraceHours());
    }

    @Test
    void getCurrent_forbiddenForUnknownMember() {
        var scenario = seedScenario(true);
        LocalDateTime periodEnd = LocalDateTime.of(2026, 5, 20, 23, 0);
        cycleService.createCycleForPeriodEnd(scenario.pool(), periodEnd);

        assertThrows(
            ResponseStatusException.class,
            () -> cycleService.getCurrent(scenario.pool().getId(), outsiderAuth())
        );
    }

    private record Scenario(Pool pool, Business cafeA, Business barB, Rider rider) {}

    private Scenario seedScenario(boolean adminPayout) {
        Pool pool = new Pool();
        pool.setName("Cycle Svc Pool");
        pool.setCenterLatitude(PlanningIntegrationFixture.POOL_LAT);
        pool.setCenterLongitude(PlanningIntegrationFixture.POOL_LON);
        pool.setOperationRadiusMeters(50_000);
        pool.setActive(true);
        pool.setDailyCashCompensationEnabled(true);
        pool.setDailyCashCompensationTime(LocalTime.of(23, 0));
        pool.setDailyCompensationGraceHours(24);
        pool.setRequireAllInboundBeforePayout(true);
        poolDao.create(pool);

        Business cafeA = createBusiness(pool, "Café A");
        if (adminPayout) {
            var adminProfile = new ar.edu.itba.backend.model.AdminProfile();
            adminProfile.setAuthUserId(ADMIN_SUB);
            adminProfile.setEmail("cycle-admin@test.local");
            adminProfile.setName("Cycle Admin");
            adminProfile.setPayoutCbu("0000000000000000000001");
            entityManager.persist(adminProfile);
        }

        Business barB = createBusiness(pool, "Bar B");
        barB.setAuthUserId("cycle-bar-sub");
        entityManager.merge(barB);

        pool.setAdminAuthUserId(ADMIN_SUB);
        poolDao.merge(pool);

        Rider rider = createRider(pool);
        LocalDateTime start = LocalDateTime.of(2026, 5, 19, 23, 0);
        recordCollection(rider, cafeA, new BigDecimal("10000"), start.plusHours(2));
        recordCollection(rider, barB, new BigDecimal("2000"), start.plusHours(3));
        recordSettlement(rider, barB, new BigDecimal("10000"), PaymentStatus.CONFIRMED, start.plusHours(4));
        entityManager.flush();

        return new Scenario(pool, cafeA, barB, rider);
    }

    private Business createBusiness(Pool pool, String name) {
        Business business = new Business(name, name.toLowerCase().replace(' ', '-') + "@test.local", "111", "Addr");
        business.setActive(true);
        business.setLatitude(PlanningIntegrationFixture.POOL_LAT + 0.001);
        business.setLongitude(PlanningIntegrationFixture.POOL_LON + 0.001);
        business.setPool(pool);
        businessDao.create(business);
        return business;
    }

    private Rider createRider(Pool pool) {
        Rider rider = new Rider();
        rider.setFirstName("Ana");
        rider.setSurname("Rider");
        rider.setEmail("cycle-svc-rider@test.local");
        rider.setPhone("222");
        rider.setIdentification("CY-1");
        rider.setType(VehicleType.BIKE);
        rider.setLicensePlate("CY001");
        rider.setActive(true);
        rider.setPool(pool);
        riderDao.create(rider);
        return rider;
    }

    private void recordCollection(Rider rider, Business business, BigDecimal amount, LocalDateTime at) {
        Payment p = new Payment();
        p.setRider(rider);
        p.setBusiness(business);
        p.setType(PaymentType.CASH_COLLECTED);
        p.setAmount(amount);
        p.setStatus(PaymentStatus.CONFIRMED);
        p.setCreatedAt(at);
        paymentJpaDao.create(p);
    }

    private void recordSettlement(Rider rider, Business business, BigDecimal amount, PaymentStatus status, LocalDateTime at) {
        Payment p = new Payment();
        p.setRider(rider);
        p.setBusiness(business);
        p.setType(PaymentType.CASH_SETTLED);
        p.setAmount(amount);
        p.setStatus(status);
        p.setCreatedAt(at);
        if (status == PaymentStatus.CONFIRMED) {
            p.setConfirmedAt(at);
        }
        paymentJpaDao.create(p);
    }

    private static UsernamePasswordAuthenticationToken outsiderAuth() {
        return new UsernamePasswordAuthenticationToken(
            "outsider-sub",
            null,
            List.of(new SimpleGrantedAuthority("ROLE_RIDER"))
        );
    }
}
