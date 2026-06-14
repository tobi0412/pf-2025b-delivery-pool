package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.model.ShiftReservationEventType;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationEventJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.scheduling.ShiftNoShowScheduler;
import ar.edu.itba.backend.service.PoolShiftSlotService;
import ar.edu.itba.backend.shifts.PoolLocalClock;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class ShiftNoShowSchedulerIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private ShiftNoShowScheduler scheduler;

    @Autowired
    private PoolShiftSlotService poolShiftSlotService;

    @Autowired
    private ShiftReservationJpaDao reservationDao;

    @Autowired
    private ShiftReservationEventJpaDao eventDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void markNoShows_removesPastReservationWithoutCheckIn() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        LocalDate pastServiceDate = PoolLocalClock.today(null).minusDays(1);
        LocalTime start = LocalTime.of(10, 0);
        LocalTime end = LocalTime.of(12, 0);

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

        scheduler.markNoShows();
        entityManager.flush();
        entityManager.clear();

        assertTrue(reservationDao.findById(reservationId).isEmpty());
        var events = eventDao.findHistoryForRider(scenario.riderId(), pastServiceDate, pastServiceDate);
        assertTrue(events.stream().anyMatch(e -> e.getEventType() == ShiftReservationEventType.NO_SHOW));
    }
}
