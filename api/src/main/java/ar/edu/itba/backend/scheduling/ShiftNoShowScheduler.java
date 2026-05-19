package ar.edu.itba.backend.scheduling;

import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.RiderShiftBooking;
import ar.edu.itba.backend.model.ShiftBookingStatus;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.RiderShiftBookingJpaDao;
import ar.edu.itba.backend.service.EmailService;
import ar.edu.itba.backend.service.HonorarioAdjustmentService;
import ar.edu.itba.backend.service.NotificationService;
import ar.edu.itba.backend.service.RiderComplianceService;
import ar.edu.itba.backend.shifts.config.ShiftsProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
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
    private final RiderShiftBookingJpaDao bookingDao;
    private final NotificationService notificationService;
    private final EmailService emailService;
    private final BusinessJpaDao businessJpaDao;
    private final HonorarioAdjustmentService honorarioAdjustmentService;
    private final RiderComplianceService complianceService;

    public ShiftNoShowScheduler(
        ShiftsProperties shiftsProperties,
        RiderShiftBookingJpaDao bookingDao,
        NotificationService notificationService,
        EmailService emailService,
        BusinessJpaDao businessJpaDao,
        HonorarioAdjustmentService honorarioAdjustmentService,
        RiderComplianceService complianceService
    ) {
        this.shiftsProperties = shiftsProperties;
        this.bookingDao = bookingDao;
        this.notificationService = notificationService;
        this.emailService = emailService;
        this.businessJpaDao = businessJpaDao;
        this.honorarioAdjustmentService = honorarioAdjustmentService;
        this.complianceService = complianceService;
    }

    @Scheduled(fixedDelayString = "${app.shifts.no-show-check-interval-ms:60000}")
    @Transactional
    public void markNoShows() {
        if (!shiftsProperties.isEnforceShiftOnAssign()) {
            return;
        }
        LocalDateTime now = LocalDateTime.now();
        List<RiderShiftBooking> candidates = bookingDao.findBookedWithoutCheckInPastGrace(
            now,
            shiftsProperties.getNoShowGraceMinutes()
        );
        for (RiderShiftBooking booking : candidates) {
            booking.setStatus(ShiftBookingStatus.NO_SHOW);
            bookingDao.merge(booking);
            Rider rider = booking.getRider();
            var pool = booking.getSlot().getPool();
            complianceService.recordShiftNoShow(rider, pool, booking.getId());
            honorarioAdjustmentService.recordShiftNoShow(rider, pool, booking.getId());
            notificationService.notifyShiftNoShow(rider, booking);
            notifyPoolAdminNoShow(booking, rider);
            log.info(
                "shift_no_show booking={} rider={} slot={} date={}",
                booking.getId(),
                rider.getId(),
                booking.getSlot().getId(),
                booking.getServiceDate()
            );
        }
    }

    private void notifyPoolAdminNoShow(RiderShiftBooking booking, Rider rider) {
        var pool = booking.getSlot().getPool();
        if (pool == null || pool.getAdminBusinessId() == null) {
            return;
        }
        Optional<String> adminEmail = businessJpaDao.findById(pool.getAdminBusinessId())
            .map(b -> b.getEmail())
            .filter(e -> e != null && !e.isBlank());
        if (adminEmail.isEmpty()) {
            return;
        }
        String riderLabel = rider.getFirstName() != null ? rider.getFirstName() + " " + rider.getSurname() : "rider " + rider.getId();
        LocalDateTime slotStart = LocalDateTime.of(booking.getServiceDate(), booking.getSlot().getStartTime());
        emailService.sendShiftNoShowAdminAlert(adminEmail.get(), riderLabel.trim(), pool.getName(), slotStart);
    }
}
