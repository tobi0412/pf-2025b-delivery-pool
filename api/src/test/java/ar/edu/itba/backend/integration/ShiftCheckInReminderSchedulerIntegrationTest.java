package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.scheduling.ShiftCheckInReminderScheduler;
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

import static org.junit.jupiter.api.Assertions.assertNotNull;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class ShiftCheckInReminderSchedulerIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private ShiftCheckInReminderScheduler scheduler;

    @Autowired
    private PoolShiftSlotService poolShiftSlotService;

    @Autowired
    private ShiftReservationJpaDao reservationDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void sendReminders_marksReminderSentForUpcomingSlot() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        LocalDateTime now = PoolLocalClock.now(null);
        LocalTime slotStartTime = now.plusMinutes(14).toLocalTime();
        LocalTime slotEndTime = slotStartTime.plusHours(2);
        LocalDate serviceDate = now.toLocalDate();
        if (slotEndTime.isBefore(slotStartTime)) {
            serviceDate = serviceDate.plusDays(1);
        }

        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(serviceDate.getDayOfWeek(), null, slotStartTime, slotEndTime, "REM", 5, true)
        );
        var rider = riderDao.findById(scenario.riderId()).orElseThrow();
        var slotEntity = entityManager.getReference(
            ar.edu.itba.backend.model.PoolShiftSlot.class,
            slot.id()
        );
        ShiftReservation reservation = new ShiftReservation();
        reservation.setRider(rider);
        reservation.setSlot(slotEntity);
        reservation.setServiceDate(serviceDate);
        reservationDao.save(reservation);
        long reservationId = reservation.getId();
        entityManager.flush();

        scheduler.sendReminders();
        entityManager.flush();
        entityManager.clear();

        ShiftReservation updated = reservationDao.findById(reservationId).orElseThrow();
        assertNotNull(updated.getCheckInReminderSentAt());
    }
}
