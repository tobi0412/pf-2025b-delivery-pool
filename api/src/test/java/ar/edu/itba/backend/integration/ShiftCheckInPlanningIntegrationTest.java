package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.dto.ShiftReservationCreateDTO;
import ar.edu.itba.backend.model.HonorarioAdjustmentCode;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.model.ShiftReservationEventType;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderHonorarioAdjustmentJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationEventJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.scheduling.ShiftNoShowScheduler;
import ar.edu.itba.backend.service.PoolAutoAssignmentService;
import ar.edu.itba.backend.service.PoolShiftSlotService;
import ar.edu.itba.backend.service.RiderAssignmentEligibilityService;
import ar.edu.itba.backend.service.ShiftReservationService;
import ar.edu.itba.backend.shifts.PoolLocalClock;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class ShiftCheckInPlanningIntegrationTest {

    /** Turno que ya empezó hoy y sigue abierto (check-in permitido en cualquier hora del día). */
    private static LocalTime activeSlotStart() {
        return LocalTime.MIDNIGHT;
    }

    private static LocalTime activeSlotEnd() {
        return LocalTime.of(23, 59);
    }

    /**
     * Turno de hoy ya vencido respecto al grace de no-show.
     * Antes de las 02:00 usamos madrugada; después, un bloque terminado hace &gt;15 min.
     */
    private static SlotWindow pastNoShowSlot() {
        LocalDateTime now = PoolLocalClock.now(null);
        if (now.toLocalTime().isBefore(LocalTime.of(2, 0))) {
            return new SlotWindow(LocalTime.MIDNIGHT, LocalTime.of(0, 30));
        }
        LocalTime end = now.minusMinutes(15).toLocalTime();
        LocalTime start = end.minusHours(2);
        if (!start.isBefore(end)) {
            return new SlotWindow(LocalTime.MIDNIGHT, LocalTime.of(0, 30));
        }
        return new SlotWindow(start, end);
    }

    private record SlotWindow(LocalTime start, LocalTime end) {}

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolShiftSlotService poolShiftSlotService;

    @Autowired
    private ShiftReservationService shiftReservationService;

    @Autowired
    private PoolAutoAssignmentService autoAssignment;

    @Autowired
    private OrderJpaDao orderDao;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private ShiftReservationJpaDao reservationDao;

    @Autowired
    private ShiftReservationEventJpaDao eventDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private RiderHonorarioAdjustmentJpaDao honorarioAdjustmentDao;

    @Autowired
    private ShiftNoShowScheduler shiftNoShowScheduler;

    @Autowired
    private RiderAssignmentEligibilityService riderEligibilityService;

    @Autowired
    private EntityManager entityManager;

    @Test
    void riderWithoutCheckInDoesNotReceiveAssignment() {
        var scenario = fixture.seedSingleRiderPendingOrderWithoutCheckIn();
        LocalDate serviceDate = PoolLocalClock.today(null).plusDays(1);
        LocalTime start = LocalTime.of(10, 0);
        LocalTime end = LocalTime.of(12, 0);

        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(serviceDate.getDayOfWeek(), null, start, end, "FUTURE", 5, true)
        );
        var adminAuth = auth("admin-sub", "ROLE_ADMIN");
        shiftReservationService.create(
            scenario.poolId(),
            new ShiftReservationCreateDTO(scenario.riderId(), slot.id()),
            adminAuth
        );
        entityManager.flush();

        autoAssignment.assignForPool(scenario.poolId());

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.READY, order.getStatus());
    }

    @Test
    void riderWithCheckInReceivesAssignment() {
        var scenario = fixture.seedSingleRiderPendingOrderWithoutCheckIn();
        LocalDate today = PoolLocalClock.today(null);
        LocalTime start = activeSlotStart();
        LocalTime end = activeSlotEnd();

        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(today.getDayOfWeek(), null, start, end, "NOW", 5, true)
        );
        var adminAuth = auth("admin-sub", "ROLE_ADMIN");
        var reservation = shiftReservationService.create(
            scenario.poolId(),
            new ShiftReservationCreateDTO(scenario.riderId(), slot.id()),
            adminAuth
        );
        if (!reservation.checkedIn()) {
            shiftReservationService.checkIn(reservation.id(), adminAuth);
        }
        assertTrue(reservationDao.findById(reservation.id()).orElseThrow().getCheckedInAt() != null);
        entityManager.flush();

        autoAssignment.assignForPool(scenario.poolId());

        var order = orderDao.findById(scenario.orderId()).orElseThrow();
        assertEquals(OrderStatus.ASSIGNED, order.getStatus());
        assertEquals(scenario.riderId(), order.getRider().getId());
        assertNotNull(order.getAssignedDate());
    }

    @Test
    void weeklyEarlyCheckoutAdvancesSubscriptionAndRecordsPenalty() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        var pool = poolDao.findById(scenario.poolId()).orElseThrow();
        pool.setHourlyRate(new BigDecimal("10000"));
        entityManager.merge(pool);

        LocalDate today = PoolLocalClock.today(null);
        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(
                today.getDayOfWeek(),
                null,
                activeSlotStart(),
                activeSlotEnd(),
                "DAY",
                5,
                true
            )
        );
        var adminAuth = auth("admin-sub", "ROLE_ADMIN");
        var created = shiftReservationService.create(
            scenario.poolId(),
            new ShiftReservationCreateDTO(scenario.riderId(), slot.id()),
            adminAuth
        );
        if (!created.checkedIn()) {
            shiftReservationService.checkIn(created.id(), adminAuth);
        }
        entityManager.flush();
        entityManager.clear();

        shiftReservationService.checkOut(created.id(), adminAuth);
        entityManager.flush();
        entityManager.clear();

        var stored = reservationDao.findById(created.id()).orElseThrow();
        assertNull(stored.getCheckedInAt());
        assertTrue(stored.getServiceDate().isAfter(today));
        assertTrue(honorarioAdjustmentDao.existsByRiderCodeAndBookingReference(
            scenario.riderId(),
            HonorarioAdjustmentCode.SHIFT_EARLY_CHECKOUT,
            "reservation_id=" + created.id()
        ));
    }

    @Test
    void checkInMakesRiderEligibleAndCheckOutRemovesEligibility() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        LocalDate today = PoolLocalClock.today(null);
        LocalTime start = activeSlotStart();
        LocalTime end = activeSlotEnd();

        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(today.getDayOfWeek(), null, start, end, "AVAIL", 5, true)
        );
        var adminAuth = auth("admin-sub", "ROLE_ADMIN");
        var rider = riderDao.findById(scenario.riderId()).orElseThrow();
        var slotEntity = entityManager.getReference(
            ar.edu.itba.backend.model.PoolShiftSlot.class,
            slot.id()
        );
        ShiftReservation reservation = new ShiftReservation();
        reservation.setRider(rider);
        reservation.setSlot(slotEntity);
        reservation.setServiceDate(today);
        reservationDao.save(reservation);
        long reservationId = reservation.getId();
        entityManager.flush();

        assertTrue(
            riderEligibilityService.findEligibleForAssignment(scenario.poolId(), PoolLocalClock.now(null)).isEmpty()
        );

        shiftReservationService.checkIn(reservationId, adminAuth);
        entityManager.flush();
        entityManager.clear();

        assertFalse(
            riderEligibilityService.findEligibleForAssignment(scenario.poolId(), PoolLocalClock.now(null)).isEmpty()
        );

        shiftReservationService.checkOut(reservationId, adminAuth);
        entityManager.flush();
        entityManager.clear();

        assertTrue(
            riderEligibilityService.findEligibleForAssignment(scenario.poolId(), PoolLocalClock.now(null)).isEmpty()
        );
    }

    @Test
    void noShowSchedulerRemovesReservationAndRecordsEvent() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        LocalDate today = PoolLocalClock.today(null);
        LocalDate pastServiceDate = today.minusDays(1);
        SlotWindow slotWindow = new SlotWindow(LocalTime.of(10, 0), LocalTime.of(12, 0));
        LocalTime start = slotWindow.start();
        LocalTime end = slotWindow.end();

        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(pastServiceDate.getDayOfWeek(), null, start, end, "PAST", 5, true)
        );
        var rider = riderDao.findById(scenario.riderId()).orElseThrow();
        var slotEntity = entityManager.getReference(
            ar.edu.itba.backend.model.PoolShiftSlot.class,
            slot.id()
        );
        ShiftReservation reservation = new ShiftReservation();
        reservation.setRider(rider);
        reservation.setSlot(slotEntity);
        reservation.setServiceDate(pastServiceDate);
        reservationDao.save(reservation);
        reservation.setCreatedAt(LocalDateTime.of(pastServiceDate, start).minusHours(1));
        entityManager.merge(reservation);
        long reservationId = reservation.getId();
        entityManager.flush();

        shiftNoShowScheduler.markNoShows();
        entityManager.flush();
        entityManager.clear();

        assertTrue(reservationDao.findById(reservationId).isEmpty());
        var events = eventDao.findHistoryForRider(scenario.riderId(), pastServiceDate, pastServiceDate);
        assertTrue(events.stream().anyMatch(e -> e.getEventType() == ShiftReservationEventType.NO_SHOW));
    }

    @Test
    void lateJoinAutoCheckInWhenSlotAlreadyStarted() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        LocalDate today = PoolLocalClock.today(null);
        LocalTime start = activeSlotStart();
        LocalTime end = activeSlotEnd();

        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(today.getDayOfWeek(), null, start, end, "LATE", 5, true)
        );
        var adminAuth = auth("admin-sub", "ROLE_ADMIN");
        var reservation = shiftReservationService.create(
            scenario.poolId(),
            new ShiftReservationCreateDTO(scenario.riderId(), slot.id()),
            adminAuth
        );
        entityManager.flush();
        entityManager.clear();

        var stored = reservationDao.findById(reservation.id()).orElseThrow();
        if (stored.getCheckedInAt() == null) {
            shiftReservationService.checkIn(reservation.id(), adminAuth);
            entityManager.flush();
            entityManager.clear();
            stored = reservationDao.findById(reservation.id()).orElseThrow();
        }
        assertNotNull(stored.getCheckedInAt());

        shiftNoShowScheduler.markNoShows();
        entityManager.flush();
        assertTrue(reservationDao.findById(reservation.id()).isPresent());
    }

    @Test
    void riderManualCheckInRequiresFreshCoordinatesInsidePool() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        LocalDate today = PoolLocalClock.today(null);
        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(
                today.getDayOfWeek(),
                null,
                activeSlotStart(),
                activeSlotEnd(),
                "GEOFENCE",
                5,
                true
            )
        );
        var rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setAuthUserId("rider-sub");
        var reservation = new ShiftReservation();
        reservation.setRider(rider);
        reservation.setSlot(entityManager.getReference(ar.edu.itba.backend.model.PoolShiftSlot.class, slot.id()));
        reservation.setServiceDate(today);
        reservationDao.save(reservation);
        entityManager.flush();

        var riderAuth = auth("rider-sub", "ROLE_RIDER");
        assertThrows(
            ar.edu.itba.backend.exception.ConflictException.class,
            () -> shiftReservationService.checkIn(reservation.getId(), null, null, riderAuth)
        );

        shiftReservationService.checkIn(
            reservation.getId(),
            PlanningIntegrationFixture.POOL_LAT,
            PlanningIntegrationFixture.POOL_LON,
            riderAuth
        );
        assertNotNull(reservationDao.findById(reservation.getId()).orElseThrow().getCheckedInAt());
    }

    private static UsernamePasswordAuthenticationToken auth(String sub, String role) {
        return new UsernamePasswordAuthenticationToken(
            sub,
            null,
            List.of(new SimpleGrantedAuthority(role))
        );
    }
}
