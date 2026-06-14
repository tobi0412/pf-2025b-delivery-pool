package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.scheduling.ShiftAutoCheckoutScheduler;
import ar.edu.itba.backend.service.PoolShiftSlotService;
import ar.edu.itba.backend.shifts.PoolLocalClock;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalTime;

import static org.junit.jupiter.api.Assertions.assertNull;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class ShiftAutoCheckoutSchedulerIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private ShiftAutoCheckoutScheduler scheduler;

    @Autowired
    private PoolShiftSlotService poolShiftSlotService;

    @Autowired
    private ShiftReservationJpaDao reservationDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void closeEndedOccurrences_checksOutPastSlot() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        LocalDate today = PoolLocalClock.today(null);
        LocalTime end = LocalTime.of(0, 30);
        LocalTime start = LocalTime.MIDNIGHT;

        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(today.getDayOfWeek(), null, start, end, "ENDED", 5, true)
        );
        var rider = riderDao.findById(scenario.riderId()).orElseThrow();
        var slotEntity = entityManager.getReference(
            ar.edu.itba.backend.model.PoolShiftSlot.class,
            slot.id()
        );
        ShiftReservation reservation = new ShiftReservation();
        reservation.setRider(rider);
        reservation.setSlot(slotEntity);
        reservation.setServiceDate(today);
        reservation.setCheckedInAt(PoolLocalClock.now(null).minusHours(1));
        reservationDao.save(reservation);
        long reservationId = reservation.getId();
        entityManager.flush();
        entityManager.clear();

        scheduler.closeEndedOccurrences();
        entityManager.flush();
        entityManager.clear();

        ShiftReservation stored = reservationDao.findById(reservationId).orElseThrow();
        assertNull(stored.getCheckedInAt());
    }
}
