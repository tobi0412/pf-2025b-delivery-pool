package ar.edu.itba.backend.service;

import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolShiftSlot;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.shifts.PoolLocalClock;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class RiderAssignmentEligibilityService {

    private final ShiftReservationJpaDao reservationDao;
    private final PoolJpaDao poolJpaDao;
    private final RiderJpaDao riderJpaDao;

    public RiderAssignmentEligibilityService(
        ShiftReservationJpaDao reservationDao,
        PoolJpaDao poolJpaDao,
        RiderJpaDao riderJpaDao
    ) {
        this.reservationDao = reservationDao;
        this.poolJpaDao = poolJpaDao;
        this.riderJpaDao = riderJpaDao;
    }

    /**
     * Riders elegibles para auto-assign: check-in activo en slot actual + active + no bloqueado por efectivo.
     * Usa el reloj del pool (misma zona que el check-in), no el reloj del servidor JVM.
     */
    public List<Rider> findEligibleForAssignment(long poolId, LocalDateTime ignoredNow) {
        Pool pool = poolJpaDao.findById(poolId).orElseThrow(NotFoundException::new);
        return findEligibleForAssignment(pool);
    }

    public List<Rider> findEligibleForAssignment(Pool pool) {
        LocalDateTime now = PoolLocalClock.now(pool);
        return reservationDao.findCheckedInActiveForPool(pool.getId(), now).stream()
            .map(ShiftReservation::getRider)
            .filter(this::isOperationallyEligible)
            .collect(java.util.stream.Collectors.collectingAndThen(
                java.util.stream.Collectors.toMap(Rider::getId, r -> r, (a, b) -> a, LinkedHashMap::new),
                m -> List.copyOf(m.values())
            ));
    }

    public List<Rider> findAllOnShift(LocalDateTime ignoredNow) {
        return reservationDao.findAllWithOpenCheckIn().stream()
            .filter(this::isReservationInActiveSlot)
            .map(ShiftReservation::getRider)
            .filter(r -> Boolean.TRUE.equals(r.getActive()))
            .collect(java.util.stream.Collectors.collectingAndThen(
                java.util.stream.Collectors.toMap(Rider::getId, r -> r, (a, b) -> a, LinkedHashMap::new),
                m -> List.copyOf(m.values())
            ));
    }

    public boolean isOnShift(long riderId, LocalDateTime ignoredNow) {
        return riderJpaDao.findById(riderId)
            .map(r -> isOnShift(r, ignoredNow))
            .orElse(false);
    }

    public boolean isOnShift(Rider rider, LocalDateTime ignoredNow) {
        if (rider == null || rider.getId() == null || rider.getPool() == null) {
            return false;
        }
        LocalDateTime now = PoolLocalClock.now(rider.getPool());
        return reservationDao.hasCheckedInActiveForRider(rider.getId(), now);
    }

    /**
     * Reserva con check-in abierto cuyo slot está activo según el reloj del pool.
     * Debe coincidir con {@link ShiftReservationJpaDao#findCheckedInActiveForPool}.
     */
    static boolean isReservationInActiveSlot(ShiftReservation reservation, LocalDateTime poolNow) {
        if (reservation.getCheckedInAt() == null || reservation.getCheckedOutAt() != null) {
            return false;
        }
        PoolShiftSlot slot = reservation.getSlot();
        LocalDate serviceDate = reservation.getServiceDate();
        if (!serviceDate.equals(poolNow.toLocalDate())) {
            return false;
        }
        LocalTime currentTime = poolNow.toLocalTime();
        return !slot.getStartTime().isAfter(currentTime) && slot.getEndTime().isAfter(currentTime);
    }

    private boolean isReservationInActiveSlot(ShiftReservation reservation) {
        Pool pool = reservation.getSlot().getPool();
        return isReservationInActiveSlot(reservation, PoolLocalClock.now(pool));
    }

    private boolean isOperationallyEligible(Rider rider) {
        return Boolean.TRUE.equals(rider.getActive())
            && !Boolean.TRUE.equals(rider.getCashSettlementBlocked());
    }

    public static boolean isSlotActiveNow(ShiftReservation reservation, LocalDateTime now) {
        return ShiftReservationService.isSlotActiveNow(reservation, now);
    }
}
