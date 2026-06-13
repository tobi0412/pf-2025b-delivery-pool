package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.CashCompensationReviewDTO;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.CashCompensationCycleStatus;
import ar.edu.itba.backend.model.CashCompensationTransferDirection;
import ar.edu.itba.backend.model.CashCompensationTransferStatus;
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
import ar.edu.itba.backend.service.CashCompensationService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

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
class CashCompensationIntegrationTest {

    private static final String ADMIN_SUB = "cash-comp-admin-sub";
    private static final String BAR_SUB = "cash-comp-bar-sub";

    @Autowired
    private CashCompensationService cashCompensationService;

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
    void createCycle_generatesLines_idempotent() {
        var scenario = seedScenario(true);
        LocalDateTime periodEnd = LocalDateTime.of(2026, 5, 20, 23, 0);

        Optional<?> first = cashCompensationService.createCycleForPeriodEnd(scenario.pool(), periodEnd);
        assertTrue(first.isPresent());
        var cycle = cycleJpaDao.findByPoolIdAndPeriodEnd(scenario.pool().getId(), periodEnd).orElseThrow();
        assertEquals(CashCompensationCycleStatus.AWAITING_INBOUND, cycle.getStatus());

        var transfers = transferJpaDao.findByCycleId(cycle.getId());
        assertEquals(2, transfers.size());
        assertTrue(transfers.stream().anyMatch(t ->
            t.getDirection() == CashCompensationTransferDirection.BUSINESS_TO_ADMIN
                && t.getBusiness().getId().equals(scenario.barB().getId())
        ));
        assertTrue(transfers.stream().anyMatch(t ->
            t.getDirection() == CashCompensationTransferDirection.ADMIN_TO_BUSINESS
                && t.getBusiness().getId().equals(scenario.cafeA().getId())
        ));

        assertTrue(cashCompensationService.createCycleForPeriodEnd(scenario.pool(), periodEnd).isEmpty());
    }

    @Test
    void createCycle_skipsWithoutAdminPayout() {
        var scenario = seedScenario(false);
        LocalDateTime periodEnd = LocalDateTime.of(2026, 5, 21, 23, 0);
        assertTrue(cashCompensationService.createCycleForPeriodEnd(scenario.pool(), periodEnd).isEmpty());
        assertTrue(cycleJpaDao.findByPoolIdAndPeriodEnd(scenario.pool().getId(), periodEnd).isEmpty());
    }

    @Test
    void inbound_uploadReviewApprove_outboundPaid_closeCycle() {
        var scenario = seedScenario(true);
        LocalDateTime periodEnd = LocalDateTime.of(2026, 5, 20, 23, 0);
        cashCompensationService.createCycleForPeriodEnd(scenario.pool(), periodEnd);
        var cycle = cycleJpaDao.findByPoolIdAndPeriodEnd(scenario.pool().getId(), periodEnd).orElseThrow();

        var inbound = transferJpaDao.findByCycleId(cycle.getId()).stream()
            .filter(t -> t.getDirection() == CashCompensationTransferDirection.BUSINESS_TO_ADMIN)
            .findFirst()
            .orElseThrow();

        var file = new MockMultipartFile("file", "proof.pdf", "application/pdf", "%PDF-1.4".getBytes());
        cashCompensationService.uploadProof(inbound.getId(), file, barAuth());

        inbound = transferJpaDao.findById(inbound.getId()).orElseThrow();
        assertEquals(CashCompensationTransferStatus.PROOF_SUBMITTED, inbound.getStatus());

        cashCompensationService.reviewTransfer(
            inbound.getId(),
            new CashCompensationReviewDTO(true, null),
            adminAuth(scenario.pool().getId())
        );

        var outbound = transferJpaDao.findByCycleId(cycle.getId()).stream()
            .filter(t -> t.getDirection() == CashCompensationTransferDirection.ADMIN_TO_BUSINESS)
            .findFirst()
            .orElseThrow();

        var outboundFile = new MockMultipartFile("file", "out.pdf", "application/pdf", "%PDF-1.4".getBytes());
        cashCompensationService.uploadProof(outbound.getId(), outboundFile, adminAuth(scenario.pool().getId()));

        cycle = cycleJpaDao.findById(cycle.getId()).orElseThrow();
        assertEquals(CashCompensationCycleStatus.CLOSED, cycle.getStatus());
    }

    @Test
    void outbound_blockedUntilInboundApproved() {
        var scenario = seedScenario(true);
        LocalDateTime periodEnd = LocalDateTime.of(2026, 5, 20, 23, 0);
        cashCompensationService.createCycleForPeriodEnd(scenario.pool(), periodEnd);
        var cycle = cycleJpaDao.findByPoolIdAndPeriodEnd(scenario.pool().getId(), periodEnd).orElseThrow();

        var outbound = transferJpaDao.findByCycleId(cycle.getId()).stream()
            .filter(t -> t.getDirection() == CashCompensationTransferDirection.ADMIN_TO_BUSINESS)
            .findFirst()
            .orElseThrow();

        var file = new MockMultipartFile("file", "out.pdf", "application/pdf", "%PDF-1.4".getBytes());
        assertThrows(
            IllegalArgumentException.class,
            () -> cashCompensationService.uploadProof(outbound.getId(), file, adminAuth(scenario.pool().getId()))
        );
    }

    @Test
    void reviewReject_setsRejectedStatus() {
        var scenario = seedScenario(true);
        LocalDateTime periodEnd = LocalDateTime.of(2026, 5, 20, 23, 0);
        cashCompensationService.createCycleForPeriodEnd(scenario.pool(), periodEnd);
        var cycle = cycleJpaDao.findByPoolIdAndPeriodEnd(scenario.pool().getId(), periodEnd).orElseThrow();

        var inbound = transferJpaDao.findByCycleId(cycle.getId()).stream()
            .filter(t -> t.getDirection() == CashCompensationTransferDirection.BUSINESS_TO_ADMIN)
            .findFirst()
            .orElseThrow();

        var file = new MockMultipartFile("file", "proof.pdf", "application/pdf", "%PDF-1.4".getBytes());
        cashCompensationService.uploadProof(inbound.getId(), file, barAuth());
        cashCompensationService.reviewTransfer(
            inbound.getId(),
            new CashCompensationReviewDTO(false, "Monto incorrecto"),
            adminAuth(scenario.pool().getId())
        );

        inbound = transferJpaDao.findById(inbound.getId()).orElseThrow();
        assertEquals(CashCompensationTransferStatus.REJECTED, inbound.getStatus());
        assertEquals("Monto incorrecto", inbound.getRejectionReason());
    }

    private record Scenario(Pool pool, Business cafeA, Business barB, Rider rider) {}

    private Scenario seedScenario(boolean adminPayout) {
        Pool pool = new Pool();
        pool.setName("Cash Comp Pool");
        pool.setCenterLatitude(-34.6037);
        pool.setCenterLongitude(-58.3816);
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
            adminProfile.setEmail("cash-comp-admin@test.local");
            adminProfile.setName("Cash Comp Admin");
            adminProfile.setPayoutCbu("0000000000000000000001");
            entityManager.persist(adminProfile);
        }
        entityManager.merge(cafeA);

        Business barB = createBusiness(pool, "Bar B");
        barB.setAuthUserId(BAR_SUB);
        entityManager.merge(barB);

        pool.setAdminAuthUserId(ADMIN_SUB);
        poolDao.merge(pool);

        Rider rider = createRider(pool);
        LocalDateTime start = LocalDateTime.of(2026, 5, 19, 23, 0);
        LocalDateTime end = LocalDateTime.of(2026, 5, 20, 23, 0);

        recordCollection(rider, cafeA, new BigDecimal("10000"), start.plusHours(2));
        recordCollection(rider, barB, new BigDecimal("2000"), start.plusHours(3));
        recordSettlement(rider, barB, new BigDecimal("10000"), PaymentStatus.CONFIRMED, start.plusHours(4));
        entityManager.flush();

        return new Scenario(pool, cafeA, barB, rider);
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
        rider.setEmail("cash-comp-rider@test.local");
        rider.setPhone("222");
        rider.setIdentification("CC-1");
        rider.setType(VehicleType.BIKE);
        rider.setLicensePlate("CC001");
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

    private static UsernamePasswordAuthenticationToken adminAuth(long poolId) {
        return new UsernamePasswordAuthenticationToken(
            ADMIN_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );
    }

    private static UsernamePasswordAuthenticationToken barAuth() {
        return new UsernamePasswordAuthenticationToken(
            BAR_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_BUSINESS"))
        );
    }
}
