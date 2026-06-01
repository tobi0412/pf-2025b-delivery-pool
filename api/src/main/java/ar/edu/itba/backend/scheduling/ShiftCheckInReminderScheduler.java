package ar.edu.itba.backend.scheduling;

import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.service.NotificationService;
import ar.edu.itba.backend.shifts.config.ShiftsProperties;
import ar.edu.itba.backend.shifts.PoolLocalClock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Component
public class ShiftCheckInReminderScheduler {

    private static final Logger log = LoggerFactory.getLogger(ShiftCheckInReminderScheduler.class);

    private final ShiftsProperties shiftsProperties;
    private final ShiftReservationJpaDao reservationDao;
    private final NotificationService notificationService;

    public ShiftCheckInReminderScheduler(
        ShiftsProperties shiftsProperties,
        ShiftReservationJpaDao reservationDao,
        NotificationService notificationService
    ) {
        this.shiftsProperties = shiftsProperties;
        this.reservationDao = reservationDao;
        this.notificationService = notificationService;
    }

    @Scheduled(fixedDelayString = "${app.shifts.check-in-reminder-interval-ms:60000}")
    @SchedulerLock(name = "shiftCheckInReminder", lockAtMostFor = "2m")
    @Transactional
    public void sendReminders() {
        int minutesBefore = shiftsProperties.getCheckInWindowMinutesBeforeStart();
        LocalDateTime now = PoolLocalClock.now(null);
        List<ShiftReservation> due = reservationDao.findNeedingCheckInReminder(now, minutesBefore);
        for (ShiftReservation reservation : due) {
            notificationService.notifyShiftCheckInReminder(reservation.getRider(), reservation);
            reservation.setCheckInReminderSentAt(now);
            reservationDao.merge(reservation);
            log.info(
                "shift_check_in_reminder reservation={} rider={}",
                reservation.getId(),
                reservation.getRider().getId()
            );
        }
    }
}
