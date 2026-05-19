package ar.edu.itba.backend.scheduling;

import ar.edu.itba.backend.model.RiderShiftBooking;
import ar.edu.itba.backend.persistence.RiderShiftBookingJpaDao;
import ar.edu.itba.backend.service.NotificationService;
import ar.edu.itba.backend.shifts.config.ShiftsProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Component
public class ShiftCheckInReminderScheduler {

    private static final Logger log = LoggerFactory.getLogger(ShiftCheckInReminderScheduler.class);

    private final ShiftsProperties shiftsProperties;
    private final RiderShiftBookingJpaDao bookingDao;
    private final NotificationService notificationService;

    public ShiftCheckInReminderScheduler(
        ShiftsProperties shiftsProperties,
        RiderShiftBookingJpaDao bookingDao,
        NotificationService notificationService
    ) {
        this.shiftsProperties = shiftsProperties;
        this.bookingDao = bookingDao;
        this.notificationService = notificationService;
    }

    @Scheduled(fixedDelayString = "${app.shifts.check-in-reminder-interval-ms:60000}")
    @Transactional
    public void sendReminders() {
        if (!shiftsProperties.isEnforceShiftOnAssign()) {
            return;
        }
        int minutesBefore = shiftsProperties.getCheckInWindowMinutesBeforeStart();
        LocalDateTime now = LocalDateTime.now();
        List<RiderShiftBooking> due = bookingDao.findBookedNeedingCheckInReminder(now, minutesBefore);
        for (RiderShiftBooking booking : due) {
            notificationService.notifyShiftCheckInReminder(booking.getRider(), booking);
            booking.setCheckInReminderSentAt(now);
            bookingDao.merge(booking);
            log.info(
                "shift_check_in_reminder booking={} rider={}",
                booking.getId(),
                booking.getRider().getId()
            );
        }
    }
}
