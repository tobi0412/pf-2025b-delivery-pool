package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.RiderShiftBooking;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.RiderShiftBookingJpaDao;
import ar.edu.itba.backend.shifts.config.ShiftsProperties;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class RiderAssignmentEligibilityService {

    private final ShiftsProperties shiftsProperties;
    private final RiderJpaDao riderDao;
    private final RiderShiftBookingJpaDao bookingDao;

    public RiderAssignmentEligibilityService(
        ShiftsProperties shiftsProperties,
        RiderJpaDao riderDao,
        RiderShiftBookingJpaDao bookingDao
    ) {
        this.shiftsProperties = shiftsProperties;
        this.riderDao = riderDao;
        this.bookingDao = bookingDao;
    }

    /**
     * Riders elegibles para auto-assign: available + active + (si enforce) booking con check-in en slot actual.
     */
    public List<Rider> findEligibleForAssignment(long poolId, LocalDateTime now) {
        List<Rider> available = riderDao.findAvailableActiveByPoolId(poolId);
        if (!shiftsProperties.isEnforceShiftOnAssign()) {
            return available;
        }
        Set<Long> checkedInRiderIds = bookingDao.findCheckedInActiveForPool(poolId, now).stream()
            .map(b -> b.getRider().getId())
            .collect(Collectors.toSet());
        return available.stream()
            .filter(r -> checkedInRiderIds.contains(r.getId()))
            .toList();
    }

    public static boolean isSlotActiveNow(RiderShiftBooking booking, LocalDateTime now) {
        var slot = booking.getSlot();
        LocalDateTime start = LocalDateTime.of(booking.getServiceDate(), slot.getStartTime());
        LocalDateTime end = LocalDateTime.of(booking.getServiceDate(), slot.getEndTime());
        return !now.isBefore(start) && now.isBefore(end);
    }
}
