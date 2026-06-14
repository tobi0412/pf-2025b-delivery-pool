package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.CashBalanceSnapshot;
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
import ar.edu.itba.backend.service.CashBalanceService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class CashBalanceServiceIntegrationTest {

    @Autowired
    private CashBalanceService cashBalanceService;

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
    void compute_mixedOriginsAndSettlements() {
        var scenario = seedScenario();
        recordCollection(scenario.rider(), scenario.cafeA(), new BigDecimal("10000"), scenario.start().plusHours(1));
        recordCollection(scenario.rider(), scenario.barB(), new BigDecimal("2000"), scenario.start().plusHours(2));
        recordSettlement(scenario.rider(), scenario.barB(), new BigDecimal("10000"), PaymentStatus.CONFIRMED, scenario.start().plusHours(3));
        entityManager.flush();

        CashBalanceSnapshot snapshot = cashBalanceService.compute(
            scenario.poolId(),
            scenario.start(),
            scenario.end(),
            null
        );

        var lineA = findLine(snapshot, scenario.cafeA().getId());
        assertEquals(0, new BigDecimal("10000").compareTo(lineA.cashOriginTotal()));
        assertEquals(CashBalanceSnapshot.CashBalanceAction.RECEIVE_FROM_ADMIN, lineA.action());

        var lineB = findLine(snapshot, scenario.barB().getId());
        assertEquals(0, new BigDecimal("8000").compareTo(lineB.netBalance()));
        assertEquals(CashBalanceSnapshot.CashBalanceAction.PAY_TO_ADMIN, lineB.action());
        assertFalse(snapshot.reconciliationOk());
    }

    @Test
    void compute_onlyConfirmedSettlementsCount() {
        var scenario = seedScenario();
        recordCollection(scenario.rider(), scenario.barB(), new BigDecimal("5000"), scenario.start().plusHours(1));
        recordSettlement(scenario.rider(), scenario.barB(), new BigDecimal("3000"), PaymentStatus.PENDING, scenario.start().plusHours(2));
        entityManager.flush();

        CashBalanceSnapshot snapshot = cashBalanceService.compute(
            scenario.poolId(),
            scenario.start(),
            scenario.end(),
            null
        );
        var lineB = findLine(snapshot, scenario.barB().getId());
        assertEquals(0, BigDecimal.ZERO.compareTo(lineB.cashDestinationTotal()));
    }

    @Test
    void withSettlementBalance_subtractsServiceCost() {
        var scenario = seedScenario();
        recordCollection(scenario.rider(), scenario.cafeA(), new BigDecimal("10000"), scenario.start().plusHours(1));
        entityManager.flush();

        CashBalanceSnapshot base = cashBalanceService.compute(
            scenario.poolId(),
            scenario.start(),
            scenario.end(),
            null
        );
        CashBalanceSnapshot adjusted = cashBalanceService.withSettlementBalance(
            base,
            Map.of(scenario.cafeA().getId(), new BigDecimal("3000"))
        );

        var lineA = findLine(adjusted, scenario.cafeA().getId());
        assertEquals(0, new BigDecimal("3000").compareTo(lineA.serviceCost()));
        assertEquals(0, new BigDecimal("7000").compareTo(lineA.netBalance()));
        assertEquals(CashBalanceSnapshot.CashBalanceAction.RECEIVE_FROM_ADMIN, lineA.action());
    }

    private CashBalanceSnapshot.CashBalanceLine findLine(CashBalanceSnapshot snapshot, long businessId) {
        return snapshot.lines().stream()
            .filter(l -> l.businessId().equals(businessId))
            .findFirst()
            .orElseThrow();
    }

    private record Scenario(long poolId, Business cafeA, Business barB, Rider rider, LocalDateTime start, LocalDateTime end) {}

    private Scenario seedScenario() {
        Pool pool = new Pool();
        pool.setName("Cash Balance Svc Pool");
        pool.setCenterLatitude(PlanningIntegrationFixture.POOL_LAT);
        pool.setCenterLongitude(PlanningIntegrationFixture.POOL_LON);
        pool.setOperationRadiusMeters(50_000);
        pool.setActive(true);
        poolDao.create(pool);

        Business cafeA = createBusiness(pool, "Café A");
        Business barB = createBusiness(pool, "Bar B");
        Rider rider = createRider(pool);

        LocalDateTime start = LocalDateTime.of(2026, 5, 11, 0, 0);
        LocalDateTime end = LocalDateTime.of(2026, 5, 17, 23, 59, 59);
        entityManager.flush();
        return new Scenario(pool.getId(), cafeA, barB, rider, start, end);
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
        rider.setEmail("cash-balance-svc@test.local");
        rider.setPhone("222");
        rider.setIdentification("CBS-1");
        rider.setType(VehicleType.BIKE);
        rider.setLicensePlate("CBS001");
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
}
