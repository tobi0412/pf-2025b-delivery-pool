package ar.edu.itba.backend.scheduling;

import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.persistence.AdminProfileJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.service.EmailService;
import ar.edu.itba.backend.service.NotificationService;
import ar.edu.itba.backend.service.ShiftReservationService;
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
import java.util.Optional;

@Component
public class ShiftNoShowScheduler {

    private static final Logger log = LoggerFactory.getLogger(ShiftNoShowScheduler.class);

    private final ShiftsProperties shiftsProperties;
    private final ShiftReservationJpaDao reservationDao;
    private final ShiftReservationService shiftReservationService;
    private final NotificationService notificationService;
    private final EmailService emailService;
    private final AdminProfileJpaDao adminProfileJpaDao;

    public ShiftNoShowScheduler(
        ShiftsProperties shiftsProperties,
        ShiftReservationJpaDao reservationDao,
        ShiftReservationService shiftReservationService,
        NotificationService notificationService,
        EmailService emailService,
        AdminProfileJpaDao adminProfileJpaDao
    ) {
        this.shiftsProperties = shiftsProperties;
        this.reservationDao = reservationDao;
        this.shiftReservationService = shiftReservationService;
        this.notificationService = notificationService;
        this.emailService = emailService;
        this.adminProfileJpaDao = adminProfileJpaDao;
    }

    @Scheduled(fixedDelayString = "${app.shifts.no-show-check-interval-ms:60000}")
    @SchedulerLock(name = "shiftNoShow", lockAtMostFor = "2m")
    @Transactional
    public void markNoShows() {
        LocalDateTime now = PoolLocalClock.now(null);
        List<ShiftReservation> candidates = reservationDao.findWithoutCheckInPastGrace(
            now,
            shiftsProperties.getNoShowGraceMinutes(),
            shiftsProperties.getLateJoinGraceMinutes()
        );
        for (ShiftReservation reservation : candidates) {
            long reservationId = reservation.getId();
            Rider rider = reservation.getRider();
            var serviceDate = reservation.getServiceDate();
            var slotId = reservation.getSlot().getId();
            var pool = reservation.getSlot().getPool();
            var slotStart = ar.edu.itba.backend.shifts.ShiftReservationTiming.slotStart(reservation);
            shiftReservationService.markNoShow(reservation);
            notificationService.notifyShiftNoShow(rider, reservationId, serviceDate);
            notifyPoolAdminNoShow(pool, rider, slotStart);
            log.info(
                "shift_no_show reservation={} rider={} slot={} date={}",
                reservationId,
                rider.getId(),
                slotId,
                serviceDate
            );
        }
    }

    private void notifyPoolAdminNoShow(ar.edu.itba.backend.model.Pool pool, Rider rider, LocalDateTime slotStart) {
        if (pool == null || pool.getAdminAuthUserId() == null) {
            return;
        }
        Optional<String> adminEmail = adminProfileJpaDao.findByAuthUserId(pool.getAdminAuthUserId())
            .map(p -> p.getEmail())
            .filter(e -> e != null && !e.isBlank());
        if (adminEmail.isEmpty()) {
            return;
        }
        String riderLabel = rider.getFirstName() != null ? rider.getFirstName() + " " + rider.getSurname() : "rider " + rider.getId();
        emailService.sendShiftNoShowAdminAlert(adminEmail.get(), riderLabel.trim(), pool.getName(), slotStart);
    }
}
