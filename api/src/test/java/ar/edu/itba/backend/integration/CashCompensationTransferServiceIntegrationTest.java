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
import ar.edu.itba.backend.service.CashCompensationCycleService;
import ar.edu.itba.backend.service.CashCompensationTransferService;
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class CashCompensationTransferServiceIntegrationTest {

    private static final String ADMIN_SUB = "transfer-svc-admin";
    private static final String BAR_SUB = "transfer-svc-bar-sub";

    @Autowired
    private CashCompensationCycleService cycleService;

    @Autowired
    private CashCompensationTransferService transferService;

    @Autowired
    private CashCompensationCycleJpaDao cycleJpaDao;

    @Autowired
    private CashCompensationTransferJpaDao transferJpaDao;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private RiderJpaDao riderJpaDao;

    @Autowired
    private PaymentJpaDao paymentJpaDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void submitPayment_marksInboundAsProofSubmitted() {
        var scenario = seedScenario();
        var inbound = openCycleInbound(scenario);

        var dto = transferService.submitPayment(inbound.getId(), barAuth());
        assertEquals(CashCompensationTransferStatus.PROOF_SUBMITTED, dto.status());
    }

    @Test
    void reviewTransfer_approveThenOutboundPaid_closesCycle() {
        var scenario = seedScenario();
        var inbound = openCycleInbound(scenario);

        var file = new MockMultipartFile("file", "proof.pdf", "application/pdf", "%PDF-1.4".getBytes());
        transferService.uploadProof(inbound.getId(), file, barAuth());
        transferService.reviewTransfer(
            inbound.getId(),
            new CashCompensationReviewDTO(true, null),
            adminAuth()
        );

        var outbound = transferJpaDao.findByCycleId(inbound.getCycle().getId()).stream()
            .filter(t -> t.getDirection() == CashCompensationTransferDirection.ADMIN_TO_BUSINESS)
            .findFirst()
            .orElseThrow();

        var outboundFile = new MockMultipartFile("file", "out.pdf", "application/pdf", "%PDF-1.4".getBytes());
        transferService.uploadProof(outbound.getId(), outboundFile, adminAuth());

        var cycle = cycleJpaDao.findById(inbound.getCycle().getId()).orElseThrow();
        assertEquals(CashCompensationCycleStatus.CLOSED, cycle.getStatus());
    }

    @Test
    void outbound_blockedUntilInboundApproved() {
        var scenario = seedScenario();
        var inbound = openCycleInbound(scenario);
        var outbound = transferJpaDao.findByCycleId(inbound.getCycle().getId()).stream()
            .filter(t -> t.getDirection() == CashCompensationTransferDirection.ADMIN_TO_BUSINESS)
            .findFirst()
            .orElseThrow();

        var file = new MockMultipartFile("file", "out.pdf", "application/pdf", "%PDF-1.4".getBytes());
        assertThrows(
            IllegalArgumentException.class,
            () -> transferService.uploadProof(outbound.getId(), file, adminAuth())
        );
    }

    private ar.edu.itba.backend.model.CashCompensationTransfer openCycleInbound(Scenario scenario) {
        LocalDateTime periodEnd = LocalDateTime.of(2026, 5, 20, 23, 0);
        cycleService.createCycleForPeriodEnd(scenario.pool(), periodEnd);
        var cycle = cycleJpaDao.findByPoolIdAndPeriodEnd(scenario.pool().getId(), periodEnd).orElseThrow();
        return transferJpaDao.findByCycleId(cycle.getId()).stream()
            .filter(t -> t.getDirection() == CashCompensationTransferDirection.BUSINESS_TO_ADMIN)
            .findFirst()
            .orElseThrow();
    }

    private record Scenario(Pool pool, Business cafeA, Business barB, Rider rider) {}

    private Scenario seedScenario() {
        Pool pool = new Pool();
        pool.setName("Transfer Svc Pool");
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
        var adminProfile = new ar.edu.itba.backend.model.AdminProfile();
        adminProfile.setAuthUserId(ADMIN_SUB);
        adminProfile.setEmail("transfer-admin@test.local");
        adminProfile.setName("Transfer Admin");
        adminProfile.setPayoutCbu("0000000000000000000001");
        entityManager.persist(adminProfile);

        Business barB = createBusiness(pool, "Bar B");
        barB.setAuthUserId(BAR_SUB);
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
        rider.setEmail("transfer-svc-rider@test.local");
        rider.setPhone("222");
        rider.setIdentification("TR-1");
        rider.setType(VehicleType.BIKE);
        rider.setLicensePlate("TR001");
        rider.setActive(true);
        rider.setPool(pool);
        riderJpaDao.create(rider);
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

    private static UsernamePasswordAuthenticationToken adminAuth() {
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
