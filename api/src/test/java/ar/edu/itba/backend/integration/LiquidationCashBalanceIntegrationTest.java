package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.LiquidationCreateDTO;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.CashBalanceSnapshot;
import ar.edu.itba.backend.model.Liquidation;
import ar.edu.itba.backend.model.LiquidationStatus;
import ar.edu.itba.backend.model.Payment;
import ar.edu.itba.backend.model.PaymentStatus;
import ar.edu.itba.backend.model.PaymentType;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.VehicleType;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.LiquidationJpaDao;
import ar.edu.itba.backend.persistence.PaymentJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.LiquidationService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class LiquidationCashBalanceIntegrationTest {

    private static final String ADMIN_SUB = "cash-balance-admin-sub";
    private static final String BIZ_B_SUB = "cash-balance-bar-sub";

    @Autowired
    private LiquidationService liquidationService;

    @Autowired
    private LiquidationJpaDao liquidationJpaDao;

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
    void mixedOrigins_singleDestination_informe62() {
        var scenario = seedCafeBarScenario();
        LocalDateTime start = scenario.periodStart();
        LocalDateTime end = scenario.periodEnd();

        recordCollection(scenario.rider(), scenario.cafeA(), new BigDecimal("10000"), start.plusHours(1));
        recordCollection(scenario.rider(), scenario.barB(), new BigDecimal("2000"), start.plusHours(2));
        recordSettlement(scenario.rider(), scenario.barB(), new BigDecimal("10000"), PaymentStatus.CONFIRMED, start.plusHours(3));
        recordSettlement(scenario.rider(), scenario.barB(), new BigDecimal("5000"), PaymentStatus.PENDING, start.plusHours(4));
        entityManager.flush();

        var created = liquidationService.create(new LiquidationCreateDTO(scenario.poolId(), start, end));
        var preview = liquidationService.cashBalances(created.id());
        assertTrue(preview.preview());

        var lineA = findLine(preview.lines(), scenario.cafeA().getId());
        assertEquals(0, new BigDecimal("10000").compareTo(lineA.cashOriginTotal()));
        assertEquals(0, BigDecimal.ZERO.compareTo(lineA.cashDestinationTotal()));
        assertEquals(0, new BigDecimal("-10000").compareTo(lineA.netBalance()));
        assertEquals(CashBalanceSnapshot.CashBalanceAction.RECEIVE_FROM_ADMIN, lineA.action());

        var lineB = findLine(preview.lines(), scenario.barB().getId());
        assertEquals(0, new BigDecimal("2000").compareTo(lineB.cashOriginTotal()));
        assertEquals(0, new BigDecimal("10000").compareTo(lineB.cashDestinationTotal()));
        assertEquals(0, new BigDecimal("8000").compareTo(lineB.netBalance()));
        assertEquals(CashBalanceSnapshot.CashBalanceAction.PAY_TO_ADMIN, lineB.action());

        assertFalse(preview.reconciliationOk());
    }

    @Test
    void onlyConfirmedSettlementsCount() {
        var scenario = seedCafeBarScenario();
        LocalDateTime start = scenario.periodStart();
        LocalDateTime end = scenario.periodEnd();

        recordCollection(scenario.rider(), scenario.barB(), new BigDecimal("5000"), start.plusHours(1));
        recordSettlement(scenario.rider(), scenario.barB(), new BigDecimal("3000"), PaymentStatus.PENDING, start.plusHours(2));
        entityManager.flush();

        var created = liquidationService.create(new LiquidationCreateDTO(scenario.poolId(), start, end));
        var lineB = findLine(liquidationService.cashBalances(created.id()).lines(), scenario.barB().getId());
        assertEquals(0, BigDecimal.ZERO.compareTo(lineB.cashDestinationTotal()));
    }

    @Test
    void snapshot_immutableAfterClose() {
        var scenario = seedCafeBarScenario();
        LocalDateTime start = scenario.periodStart();
        LocalDateTime end = scenario.periodEnd();

        recordCollection(scenario.rider(), scenario.cafeA(), new BigDecimal("4000"), start.plusHours(1));
        entityManager.flush();

        var created = liquidationService.create(new LiquidationCreateDTO(scenario.poolId(), start, end));
        liquidationService.close(created.id());

        Liquidation closed = liquidationJpaDao.findById(created.id()).orElseThrow();
        assertNotNull(closed.getCashBalanceSnapshot());
        assertEquals(0, new BigDecimal("4000").compareTo(closed.getCashBalanceSnapshot().poolCashCollectedTotal()));

        recordCollection(scenario.rider(), scenario.cafeA(), new BigDecimal("9999"), end.plusDays(1));
        entityManager.flush();

        var afterClose = liquidationService.cashBalances(created.id());
        assertFalse(afterClose.preview());
        assertEquals(0, new BigDecimal("4000").compareTo(afterClose.poolCashCollectedTotal()));
    }

    private CashBalanceSnapshot.CashBalanceLine findLine(
        List<CashBalanceSnapshot.CashBalanceLine> lines,
        long businessId
    ) {
        return lines.stream()
            .filter(l -> l.businessId().equals(businessId))
            .findFirst()
            .orElseThrow();
    }

    private record CashBalanceScenario(
        long poolId,
        Business cafeA,
        Business barB,
        Rider rider,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {}

    private CashBalanceScenario seedCafeBarScenario() {
        Pool pool = new Pool();
        pool.setName("Cash Balance Pool");
        pool.setCenterLatitude(-34.6037);
        pool.setCenterLongitude(-58.3816);
        pool.setOperationRadiusMeters(50_000);
        pool.setActive(true);
        poolDao.create(pool);

        Business cafeA = createBusiness(pool, "Café A");
        Business barB = createBusiness(pool, "Bar B");
        barB.setAuthUserId(BIZ_B_SUB);
        entityManager.merge(barB);
        pool.setAdminAuthUserId(ADMIN_SUB);
        poolDao.merge(pool);

        Rider rider = createRider(pool);
        rider.setAuthUserId("cash-balance-rider");
        rider.setCurrentCashAmount(new BigDecimal("12000"));
        entityManager.merge(rider);

        LocalDateTime start = LocalDateTime.of(2026, 5, 11, 0, 0);
        LocalDateTime end = LocalDateTime.of(2026, 5, 17, 23, 59, 59);
        entityManager.flush();
        return new CashBalanceScenario(pool.getId(), cafeA, barB, rider, start, end);
    }

    private Business createBusiness(Pool pool, String name) {
        Business business = new Business(name, name.toLowerCase().replace(' ', '-') + "@test.local", "111", "Addr");
        business.setActive(true);
        business.setLatitude(-34.60);
        business.setLongitude(-58.38);
        business.setPool(pool);
        businessDao.create(business);
        return business;
    }

    private Rider createRider(Pool pool) {
        Rider rider = new Rider();
        rider.setFirstName("Ana");
        rider.setSurname("Rider");
        rider.setEmail("cash-balance-rider@test.local");
        rider.setPhone("222");
        rider.setIdentification("CB-1");
        rider.setType(VehicleType.BIKE);
        rider.setLicensePlate("CB001");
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

    private void recordSettlement(
        Rider rider,
        Business business,
        BigDecimal amount,
        PaymentStatus status,
        LocalDateTime at
    ) {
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
