package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.ShiftReservationCreateDTO;
import ar.edu.itba.backend.dto.ShiftReservationDTO;
import ar.edu.itba.backend.dto.ShiftReservationEventDTO;
import ar.edu.itba.backend.dto.ShiftReservationRequestDTO;
import ar.edu.itba.backend.dto.ShiftSlotAvailabilityDTO;
import ar.edu.itba.backend.exception.ConflictException;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.exception.SlotFullException;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolShiftSlot;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.model.ShiftReservationEvent;
import ar.edu.itba.backend.model.ShiftReservationEventType;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.PoolShiftSlotJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationEventJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.shifts.PoolLocalClock;
import ar.edu.itba.backend.shifts.ShiftReservationTiming;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.util.DisplayNames;
import ar.edu.itba.backend.shifts.config.ShiftsProperties;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
public class ShiftReservationService {

    private final ShiftReservationJpaDao reservationDao;
    private final ShiftReservationEventJpaDao eventDao;
    private final PoolShiftSlotJpaDao slotDao;
    private final PoolJpaDao poolDao;
    private final RiderJpaDao riderDao;
    private final PoolAuthorization poolAuthorization;
    private final ShiftsProperties shiftsProperties;
    private final HonorarioAdjustmentService honorarioAdjustmentService;
    private final RiderComplianceService complianceService;
    private final PoolPlanningTriggerPublisher planningTriggerPublisher;

    public ShiftReservationService(
        ShiftReservationJpaDao reservationDao,
        ShiftReservationEventJpaDao eventDao,
        PoolShiftSlotJpaDao slotDao,
        PoolJpaDao poolDao,
        RiderJpaDao riderDao,
        PoolAuthorization poolAuthorization,
        ShiftsProperties shiftsProperties,
        HonorarioAdjustmentService honorarioAdjustmentService,
        RiderComplianceService complianceService,
        PoolPlanningTriggerPublisher planningTriggerPublisher
    ) {
        this.reservationDao = reservationDao;
        this.eventDao = eventDao;
        this.slotDao = slotDao;
        this.poolDao = poolDao;
        this.riderDao = riderDao;
        this.poolAuthorization = poolAuthorization;
        this.shiftsProperties = shiftsProperties;
        this.honorarioAdjustmentService = honorarioAdjustmentService;
        this.complianceService = complianceService;
        this.planningTriggerPublisher = planningTriggerPublisher;
    }

    @Transactional(readOnly = true)
    public List<ShiftSlotAvailabilityDTO> availability(
        long poolId,
        LocalDate from,
        LocalDate to
    ) {
        poolDao.findById(poolId).orElseThrow(NotFoundException::new);
        validateDateRange(from, to);

        List<PoolShiftSlot> slots = slotDao.findByPoolId(poolId).stream()
            .filter(s -> Boolean.TRUE.equals(s.getActive()))
            .toList();
        var activeCounts = reservationDao.countActiveByPoolAndDateRange(poolId, from, to);

        List<ShiftSlotAvailabilityDTO> result = new ArrayList<>();
        for (LocalDate date = from; !date.isAfter(to); date = date.plusDays(1)) {
            for (PoolShiftSlot slot : slots) {
                if (!slotAppliesOnDate(slot, date)) {
                    continue;
                }
                int booked = activeCounts
                    .getOrDefault(ShiftReservationJpaDao.slotDateKey(slot.getId(), date), 0L)
                    .intValue();
                int remaining = slot.getMaxMotorcycles() - booked;
                if (remaining > 0) {
                    result.add(new ShiftSlotAvailabilityDTO(
                        slot.getId(),
                        poolId,
                        date,
                        slot.getDayOfWeek(),
                        slot.getStartTime(),
                        slot.getEndTime(),
                        slot.getLabel(),
                        slot.getMaxMotorcycles(),
                        booked,
                        remaining
                    ));
                }
            }
        }
        return result;
    }

    @Transactional(readOnly = true)
    public List<ShiftReservationDTO> listByPool(long poolId) {
        poolDao.findById(poolId).orElseThrow(NotFoundException::new);
        return reservationDao.findByPoolId(poolId).stream().map(ShiftReservationService::toDto).toList();
    }

    @Transactional(readOnly = true)
    public List<ShiftReservationDTO> listUpcomingForRider(long riderId) {
        Rider rider = riderDao.findById(riderId).orElseThrow(NotFoundException::new);
        LocalDate from = PoolLocalClock.today(rider.getPool());
        return reservationDao.findUpcomingByRiderId(riderId, from).stream()
            .map(ShiftReservationService::toDto)
            .toList();
    }

    @Transactional(readOnly = true)
    public List<ShiftReservationEventDTO> historyForRider(long riderId, LocalDate from, LocalDate to) {
        validateDateRange(from, to);
        return eventDao.findHistoryForRider(riderId, from, to).stream()
            .map(ShiftReservationService::toEventDto)
            .toList();
    }

    @Transactional(readOnly = true)
    public List<ShiftReservationEventDTO> historyForPool(
        long poolId,
        LocalDate from,
        LocalDate to,
        Long riderId
    ) {
        poolDao.findById(poolId).orElseThrow(NotFoundException::new);
        validateDateRange(from, to);
        return eventDao.findHistoryForPool(poolId, from, to, riderId).stream()
            .map(ShiftReservationService::toEventDto)
            .toList();
    }

    @Transactional
    public void cancelAllForRider(long riderId) {
        if (reservationDao.hasOpenCheckIn(riderId)) {
            throw new IllegalArgumentException("Finalizá el turno activo antes de abandonar el pool.");
        }
        for (ShiftReservation reservation : reservationDao.findAllByRiderId(riderId)) {
            cancelInternal(reservation, false);
        }
    }

    @Transactional
    public ShiftReservationDTO create(long poolId, ShiftReservationCreateDTO dto, Authentication authentication) {
        poolDao.findById(poolId).orElseThrow(NotFoundException::new);
        Rider rider = resolveTargetRider(poolId, dto.riderId(), authentication);
        assertRiderInPool(rider, poolId);
        return toDto(reserveInternal(rider, dto.slotId(), dto.serviceDate()));
    }

    @Transactional
    public List<ShiftReservation> reserveAllForJoin(
        Rider rider,
        Pool pool,
        List<ShiftReservationRequestDTO> requests
    ) {
        List<ShiftReservation> created = new ArrayList<>();
        for (ShiftReservationRequestDTO req : requests) {
            PoolShiftSlot slot = slotDao.findById(req.slotId()).orElseThrow(NotFoundException::new);
            if (!slot.getPool().getId().equals(pool.getId())) {
                throw new IllegalArgumentException("El slot no pertenece al pool de la invitación.");
            }
            created.add(reserveInternal(rider, req.slotId(), req.serviceDate()));
        }
        return created;
    }

    @Transactional
    public ShiftReservationEventDTO cancel(long reservationId, Authentication authentication) {
        ShiftReservation reservation = reservationDao.findById(reservationId).orElseThrow(NotFoundException::new);
        assertCanCancel(reservation, authentication);
        return cancelInternal(reservation, true);
    }

    @Transactional
    public ShiftReservationDTO checkIn(long reservationId, Authentication authentication) {
        ShiftReservation reservation = reservationDao.findById(reservationId).orElseThrow(NotFoundException::new);
        assertCanCheckInOut(reservation, authentication);
        if (reservation.getCheckedInAt() != null) {
            throw new ConflictException("Ya registraste check-in en este turno.");
        }

        Pool pool = reservation.getSlot().getPool();
        LocalDateTime now = PoolLocalClock.now(pool);
        if (!ShiftReservationTiming.isWithinCheckInWindow(
            reservation.getSlot(),
            reservation.getServiceDate(),
            now,
            shiftsProperties.getCheckInWindowMinutesBeforeStart()
        )) {
            LocalDateTime slotStart = slotStartAt(reservation.getSlot(), reservation.getServiceDate());
            if (now.isBefore(slotStart.minusMinutes(shiftsProperties.getCheckInWindowMinutesBeforeStart()))) {
                throw new ConflictException("Check-in disponible desde "
                    + shiftsProperties.getCheckInWindowMinutesBeforeStart()
                    + " min antes del inicio del turno.");
            }
            throw new ConflictException("El turno ya finalizó.");
        }

        applyCheckIn(reservation, reservation.getRider(), now);
        return toDto(reservation);
    }

    @Transactional
    public ShiftReservationDTO checkOut(long reservationId, Authentication authentication) {
        ShiftReservation reservation = reservationDao.findById(reservationId).orElseThrow(NotFoundException::new);
        assertCanCheckInOut(reservation, authentication);
        if (reservation.getCheckedInAt() == null) {
            throw new ConflictException("Debés hacer check-in antes de finalizar el turno.");
        }
        if (reservation.getCheckedOutAt() != null) {
            throw new ConflictException("Ya registraste check-out en este turno.");
        }

        LocalDateTime now = LocalDateTime.now();
        reservation.setCheckedOutAt(now);
        reservationDao.merge(reservation);
        recordEvent(reservation, ShiftReservationEventType.CHECK_OUT, now, null);
        recordEvent(reservation, ShiftReservationEventType.COMPLETED, now, null);

        reservationDao.delete(reservation);

        return toDto(reservation);
    }

    @Transactional
    public ShiftReservationEventDTO markNoShow(ShiftReservation reservation) {
        LocalDateTime now = LocalDateTime.now();
        ShiftReservationEvent event = recordEvent(reservation, ShiftReservationEventType.NO_SHOW, now, null);
        long reservationId = reservation.getId();
        reservationDao.delete(reservation);
        complianceService.recordShiftNoShow(reservation.getRider(), reservation.getSlot().getPool(), reservationId, event.getId());
        honorarioAdjustmentService.recordShiftNoShow(
            reservation.getRider(),
            reservation.getSlot().getPool(),
            reservationId
        );
        return toEventDto(event);
    }

    private ShiftReservation reserveInternal(Rider rider, long slotId, LocalDate serviceDate) {
        PoolShiftSlot slot = slotDao.findById(slotId).orElseThrow(NotFoundException::new);
        if (!Boolean.TRUE.equals(slot.getActive())) {
            throw new IllegalArgumentException("El slot no está activo.");
        }
        validateServiceDateForSlot(slot, serviceDate);

        if (reservationDao.existsForRider(rider.getId(), slotId, serviceDate)) {
            throw new ConflictException("Ya tenés una reserva activa para este turno.");
        }

        long active = reservationDao.countActive(slotId, serviceDate);
        if (active >= slot.getMaxMotorcycles()) {
            throw new SlotFullException();
        }

        ShiftReservation reservation = new ShiftReservation();
        reservation.setRider(rider);
        reservation.setSlot(slot);
        reservation.setServiceDate(serviceDate);
        reservationDao.save(reservation);
        Pool pool = slot.getPool();
        LocalDateTime now = PoolLocalClock.now(pool);
        recordEvent(reservation, ShiftReservationEventType.BOOKED, now, null);

        if (shiftsProperties.isAutoCheckInOnLateJoin()
            && ShiftReservationTiming.isWithinCheckInWindow(
                slot,
                serviceDate,
                now,
                shiftsProperties.getCheckInWindowMinutesBeforeStart()
            )) {
            applyCheckIn(reservation, rider, now);
        }
        return reservation;
    }

    private void applyCheckIn(ShiftReservation reservation, Rider rider, LocalDateTime at) {
        reservation.setCheckedInAt(at);
        reservationDao.merge(reservation);
        recordEvent(reservation, ShiftReservationEventType.CHECK_IN, at, null);
        Pool pool = reservation.getSlot().getPool();
        if (pool != null) {
            planningTriggerPublisher.triggerForPool(pool.getId());
        }
    }

    private ShiftReservationEventDTO cancelInternal(ShiftReservation reservation, boolean applyLatePenalties) {
        LocalDateTime startAt = slotStartAt(reservation.getSlot(), reservation.getServiceDate());
        LocalDateTime deadline = startAt.minusHours(shiftsProperties.getCancelNoticeHours());
        LocalDateTime now = LocalDateTime.now();
        boolean late = !now.isBefore(deadline);

        if (late && !shiftsProperties.isAllowLateCancel()) {
            throw new ConflictException(
                "Cancelación fuera de plazo: mínimo "
                    + shiftsProperties.getCancelNoticeHours()
                    + " h antes del inicio del turno."
            );
        }

        ShiftReservationEventType eventType = late
            ? ShiftReservationEventType.LATE_CANCEL
            : ShiftReservationEventType.CANCELLED;
        String metadata = late ? "{\"late_cancel\":true}" : null;
        ShiftReservationEvent event = recordEvent(reservation, eventType, now, metadata);
        long reservationId = reservation.getId();
        Pool pool = reservation.getSlot().getPool();
        Rider rider = reservation.getRider();
        reservationDao.delete(reservation);

        if (applyLatePenalties && late) {
            complianceService.recordShiftLateCancel(rider, pool, reservationId, event.getId());
            honorarioAdjustmentService.recordShiftLateCancel(rider, pool, reservationId);
        }
        return toEventDto(event);
    }

    private ShiftReservationEvent recordEvent(
        ShiftReservation reservation,
        ShiftReservationEventType type,
        LocalDateTime occurredAt,
        String metadataJson
    ) {
        ShiftReservationEvent event = new ShiftReservationEvent();
        event.setRider(reservation.getRider());
        event.setSlot(reservation.getSlot());
        event.setServiceDate(reservation.getServiceDate());
        event.setReservationId(reservation.getId());
        event.setEventType(type);
        event.setOccurredAt(occurredAt);
        event.setMetadataJson(metadataJson);
        return eventDao.save(event);
    }

    static void validateDateRange(LocalDate from, LocalDate to) {
        if (from == null || to == null) {
            throw new IllegalArgumentException("from y to son obligatorios (ISO date).");
        }
        if (to.isBefore(from)) {
            throw new IllegalArgumentException("to debe ser >= from.");
        }
        if (from.plusDays(31).isBefore(to)) {
            throw new IllegalArgumentException("Rango máximo 31 días.");
        }
    }

    static void validateServiceDateForSlot(PoolShiftSlot slot, LocalDate serviceDate) {
        if (serviceDate == null) {
            throw new IllegalArgumentException("service_date es obligatorio.");
        }
        if (slot.getLocalDate() != null && !slot.getLocalDate().equals(serviceDate)) {
            throw new IllegalArgumentException("service_date no coincide con la fecha del slot.");
        }
        if (slot.getDayOfWeek() != null && !slot.getDayOfWeek().equals(serviceDate.getDayOfWeek())) {
            throw new IllegalArgumentException("service_date no coincide con el día de la semana del slot.");
        }
    }

    static boolean slotAppliesOnDate(PoolShiftSlot slot, LocalDate date) {
        if (slot.getLocalDate() != null) {
            return slot.getLocalDate().equals(date);
        }
        return slot.getDayOfWeek() != null && slot.getDayOfWeek().equals(date.getDayOfWeek());
    }

    static LocalDateTime slotStartAt(PoolShiftSlot slot, LocalDate serviceDate) {
        validateServiceDateForSlot(slot, serviceDate);
        return LocalDateTime.of(serviceDate, slot.getStartTime());
    }

    private Rider resolveTargetRider(long poolId, Long riderId, Authentication authentication) {
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")
            || poolAuthorization.canUpdatePool(authentication, poolId)) {
            if (riderId != null) {
                return riderDao.findById(riderId).orElseThrow(NotFoundException::new);
            }
        }
        String sub = AuthUserIds.jwtSubject(authentication).orElseThrow(NotFoundException::new);
        return riderDao.findByAuthUserId(sub).orElseThrow(NotFoundException::new);
    }

    private void assertRiderInPool(Rider rider, long poolId) {
        if (rider.getPool() == null || !rider.getPool().getId().equals(poolId)) {
            throw new NotFoundException();
        }
    }

    private void assertCanCheckInOut(ShiftReservation reservation, Authentication authentication) {
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            return;
        }
        long poolId = reservation.getSlot().getPool().getId();
        if (poolAuthorization.canUpdatePool(authentication, poolId)) {
            return;
        }
        String sub = AuthUserIds.jwtSubject(authentication).orElseThrow(NotFoundException::new);
        Rider rider = riderDao.findByAuthUserId(sub).orElseThrow(NotFoundException::new);
        if (!rider.getId().equals(reservation.getRider().getId())) {
            throw new NotFoundException();
        }
    }

    private void assertCanCancel(ShiftReservation reservation, Authentication authentication) {
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            return;
        }
        long poolId = reservation.getSlot().getPool().getId();
        if (poolAuthorization.canUpdatePool(authentication, poolId)) {
            return;
        }
        String sub = AuthUserIds.jwtSubject(authentication).orElseThrow(NotFoundException::new);
        Rider rider = riderDao.findByAuthUserId(sub).orElseThrow(NotFoundException::new);
        if (!rider.getId().equals(reservation.getRider().getId())) {
            throw new NotFoundException();
        }
    }

    static ShiftReservationDTO toDto(ShiftReservation reservation) {
        Rider rider = reservation.getRider();
        PoolShiftSlot slot = reservation.getSlot();
        String riderName = DisplayNames.rider(rider);
        return new ShiftReservationDTO(
            reservation.getId(),
            rider.getId(),
            riderName.trim(),
            slot.getPool().getId(),
            slot.getId(),
            reservation.getServiceDate(),
            slot.getStartTime(),
            slot.getEndTime(),
            slot.getLabel(),
            reservation.getCheckedInAt() != null,
            reservation.getCheckedInAt(),
            reservation.getCheckedOutAt()
        );
    }

    static ShiftReservationEventDTO toEventDto(ShiftReservationEvent event) {
        Rider rider = event.getRider();
        PoolShiftSlot slot = event.getSlot();
        String riderName = DisplayNames.rider(rider);
        return new ShiftReservationEventDTO(
            event.getId(),
            event.getReservationId(),
            rider.getId(),
            riderName.trim(),
            slot.getPool().getId(),
            slot.getId(),
            event.getServiceDate(),
            slot.getStartTime(),
            slot.getEndTime(),
            slot.getLabel(),
            event.getEventType(),
            event.getOccurredAt(),
            event.getMetadataJson()
        );
    }

    public static boolean isSlotActiveNow(ShiftReservation reservation, LocalDateTime now) {
        var slot = reservation.getSlot();
        LocalDateTime start = LocalDateTime.of(reservation.getServiceDate(), slot.getStartTime());
        LocalDateTime end = LocalDateTime.of(reservation.getServiceDate(), slot.getEndTime());
        return !now.isBefore(start) && now.isBefore(end);
    }
}
