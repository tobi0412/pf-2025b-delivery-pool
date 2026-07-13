package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.RiderPayAdjustmentCreateDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.ComplianceEventCode;
import ar.edu.itba.backend.model.RiderPayAdjustmentCode;
import ar.edu.itba.backend.model.RiderPayAdjustmentType;
import ar.edu.itba.backend.model.RiderPaySnapshot;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.VehicleType;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderComplianceEventJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.RiderPayAdjustmentService;
import ar.edu.itba.backend.service.RiderPayService;
import ar.edu.itba.backend.service.PoolShiftSlotService;
import ar.edu.itba.backend.service.RiderComplianceService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class RiderPayAdjustmentIntegrationTest {

    private static final BigDecimal HOURLY_RATE = new BigDecimal("8000.00");

    @Autowired
    private RiderPayService riderPayService;

    @Autowired
    private RiderPayAdjustmentService adjustmentService;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private PoolShiftSlotService poolShiftSlotService;

    @Autowired
    private EntityManager entityManager;

    @Test
    void b36_noShowDoesNotBillHours_penaltyWhenConfigured() {
        Seed seed = seedPool();
        seed.pool.setShiftNoShowPenaltyAmount(new BigDecimal("500.00"));
        poolDao.merge(seed.pool);

        adjustmentService.recordShiftNoShow(seed.rider, seed.pool, 42L);
        entityManager.flush();

        RiderPaySnapshot snapshot = riderPayService.compute(seed.pool.getId(), seed.periodStart, seed.periodEnd);

        var riderLine = snapshot.riders().stream()
            .filter(r -> r.riderId().equals(seed.rider.getId()))
            .findFirst()
            .orElseThrow();
        assertEquals(0, riderLine.slotsCompleted());
        assertEquals(new BigDecimal("500.00"), riderLine.penaltiesTotal());
        assertEquals(new BigDecimal("-500.00"), riderLine.netHonorarium());
        assertEquals(new BigDecimal("-500.00"), snapshot.poolTotalCost());
        assertEquals(1, snapshot.businesses().size());
        assertEquals(new BigDecimal("-500.00"), snapshot.businesses().getFirst().totalCost());
        assertTrue(snapshot.reconciliationOk());
        assertEquals(1, snapshot.adjustments().size());
    }

    @Test
    void b40_rejectsCashShortageManualAdjustment() {
        Seed seed = seedPool();
        assertThrows(IllegalArgumentException.class, () -> adjustmentService.createManual(
            seed.pool.getId(),
            new RiderPayAdjustmentCreateDTO(
                seed.rider.getId(),
                RiderPayAdjustmentType.PENALTY,
                RiderPayAdjustmentCode.CASH_SHORTAGE,
                new BigDecimal("100.00"),
                null,
                "dup"
            )
        ));
    }

    private Seed seedPool() {
        Pool pool = new Pool();
        pool.setName("Adj Pool");
        pool.setCenterLatitude(-34.6037);
        pool.setCenterLongitude(-58.3816);
        pool.setOperationRadiusMeters(50_000);
        pool.setActive(true);
        pool.setHourlyRate(HOURLY_RATE);
        pool.setCostEqualShareRatio(new BigDecimal("0.5000"));
        poolDao.create(pool);

        Business business = new Business("Biz", "biz@test.local", "1", "Addr");
        business.setActive(true);
        business.setLatitude(-34.60);
        business.setLongitude(-58.38);
        business.setPool(pool);
        businessDao.create(business);

        Rider rider = new Rider();
        rider.setFirstName("R");
        rider.setSurname("A");
        rider.setEmail("adj-rider@test.local");
        rider.setPhone("1");
        rider.setIdentification("ADJ");
        rider.setType(VehicleType.MOTORCYCLE);
        rider.setLicensePlate("ADJ1");
        rider.setActive(true);
        rider.setPool(pool);
        riderDao.create(rider);

        var slot = poolShiftSlotService.create(
            pool.getId(),
            new PoolShiftSlotCreateDTO(
                DayOfWeek.MONDAY,
                null,
                LocalTime.of(12, 0),
                LocalTime.of(14, 0),
                "LUNCH",
                2,
                true
            )
        );

        LocalDate monday = LocalDate.now().with(DayOfWeek.MONDAY);
        if (monday.isAfter(LocalDate.now())) {
            monday = monday.minusWeeks(1);
        }
        LocalDateTime periodStart = monday.atStartOfDay();
        LocalDateTime periodEnd = monday.plusDays(6).atTime(23, 59, 59);

        return new Seed(pool, rider, slot.id(), monday, periodStart, periodEnd);
    }

    private record Seed(
        Pool pool,
        Rider rider,
        long slotId,
        LocalDate monday,
        LocalDateTime periodStart,
        LocalDateTime periodEnd
    ) {
    }
}

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class RiderComplianceIntegrationTest {

    @Autowired
    private RiderComplianceService complianceService;

    @Autowired
    private RiderComplianceEventJpaDao eventDao;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void noShowCreatesComplianceEvent() {
        Pool pool = new Pool();
        pool.setName("Compliance Pool");
        pool.setActive(true);
        poolDao.create(pool);

        Rider rider = new Rider();
        rider.setFirstName("C");
        rider.setSurname("R");
        rider.setEmail("compliance@test.local");
        rider.setType(VehicleType.MOTORCYCLE);
        rider.setActive(true);
        rider.setPool(pool);
        riderDao.create(rider);

        complianceService.recordShiftNoShow(rider, pool, 99L);
        entityManager.flush();

        var events = eventDao.findByPoolId(pool.getId(), 10);
        assertEquals(1, events.size());
        assertEquals(ComplianceEventCode.SHIFT_NO_SHOW, events.getFirst().getCode());
    }
}
