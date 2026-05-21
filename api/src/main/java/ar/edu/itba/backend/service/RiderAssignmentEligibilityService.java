package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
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
    private final ShiftReservationJpaDao reservationDao;

    public RiderAssignmentEligibilityService(
        ShiftsProperties shiftsProperties,
        RiderJpaDao riderDao,
        ShiftReservationJpaDao reservationDao
    ) {
        this.shiftsProperties = shiftsProperties;
        this.riderDao = riderDao;
        this.reservationDao = reservationDao;
    }

    /**
     * Riders elegibles para auto-assign: available + active + (si enforce) reserva con check-in en slot actual.
     */
    public List<Rider> findEligibleForAssignment(long poolId, LocalDateTime now) {
        List<Rider> available = riderDao.findAvailableActiveByPoolId(poolId);
        if (!shiftsProperties.isEnforceShiftOnAssign()) {
            return available;
        }
        Set<Long> checkedInRiderIds = reservationDao.findCheckedInActiveForPool(poolId, now).stream()
            .map(r -> r.getRider().getId())
            .collect(Collectors.toSet());
        return available.stream()
            .filter(r -> checkedInRiderIds.contains(r.getId()))
            .toList();
    }

    public static boolean isSlotActiveNow(ShiftReservation reservation, LocalDateTime now) {
        return ShiftReservationService.isSlotActiveNow(reservation, now);
    }
}
