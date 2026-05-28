package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class RiderAssignmentEligibilityService {

    private final ShiftReservationJpaDao reservationDao;

    public RiderAssignmentEligibilityService(ShiftReservationJpaDao reservationDao) {
        this.reservationDao = reservationDao;
    }

    /**
     * Riders elegibles para auto-assign: check-in activo en slot actual + active + no bloqueado por efectivo.
     */
    public List<Rider> findEligibleForAssignment(long poolId, LocalDateTime now) {
        return reservationDao.findCheckedInActiveForPool(poolId, now).stream()
            .map(ShiftReservation::getRider)
            .filter(this::isOperationallyEligible)
            .collect(java.util.stream.Collectors.collectingAndThen(
                java.util.stream.Collectors.toMap(Rider::getId, r -> r, (a, b) -> a, LinkedHashMap::new),
                m -> List.copyOf(m.values())
            ));
    }

    public List<Rider> findAllOnShift(LocalDateTime now) {
        return reservationDao.findAllCheckedInActive(now).stream()
            .map(ShiftReservation::getRider)
            .filter(r -> Boolean.TRUE.equals(r.getActive()))
            .collect(java.util.stream.Collectors.collectingAndThen(
                java.util.stream.Collectors.toMap(Rider::getId, r -> r, (a, b) -> a, LinkedHashMap::new),
                m -> List.copyOf(m.values())
            ));
    }

    public boolean isOnShift(long riderId, LocalDateTime now) {
        return reservationDao.hasCheckedInActiveForRider(riderId, now);
    }

    public boolean isOnShift(Rider rider, LocalDateTime now) {
        if (rider == null || rider.getId() == null) {
            return false;
        }
        return isOnShift(rider.getId(), now);
    }

    private boolean isOperationallyEligible(Rider rider) {
        return Boolean.TRUE.equals(rider.getActive())
            && !Boolean.TRUE.equals(rider.getCashSettlementBlocked());
    }

    public static boolean isSlotActiveNow(ShiftReservation reservation, LocalDateTime now) {
        return ShiftReservationService.isSlotActiveNow(reservation, now);
    }
}
