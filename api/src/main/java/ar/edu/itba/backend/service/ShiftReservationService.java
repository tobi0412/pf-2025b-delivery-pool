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
import ar.edu.itba.backend.model.PoolShiftSlotException;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.ShiftReservation;
import ar.edu.itba.backend.model.ShiftReservationEvent;
import ar.edu.itba.backend.model.ShiftReservationEventType;
import ar.edu.itba.backend.model.ShiftReservationStatus;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.PoolShiftSlotJpaDao;
import ar.edu.itba.backend.persistence.PoolShiftSlotExceptionJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationEventJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.shifts.PoolLocalClock;
import ar.edu.itba.backend.shifts.ShiftReservationTiming;
import ar.edu.itba.backend.shifts.config.ShiftsProperties;
import ar.edu.itba.backend.util.DisplayNames;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Cada ShiftReservation activa representa una suscripción semanal.
 * serviceDate y los campos scheduled* describen su próxima ocurrencia o la que está en curso.
 */
@Service
public class ShiftReservationService {

    private static final Logger log = LoggerFactory.getLogger(ShiftReservationService.class);

    private final ShiftReservationJpaDao reservationDao;
    private final ShiftReservationEventJpaDao eventDao;
    private final PoolShiftSlotJpaDao slotDao;
    private final PoolShiftSlotExceptionJpaDao exceptionDao;
    private final PoolJpaDao poolDao;
    private final RiderJpaDao riderDao;
    private final OrderJpaDao orderDao;
    private final PoolAuthorization poolAuthorization;
    private final ShiftsProperties shiftsProperties;
    private final RiderPayAdjustmentService honorarioAdjustmentService;
    private final RiderComplianceService complianceService;
    private final PoolPlanningTriggerPublisher planningTriggerPublisher;
    private final PoolGeoService poolGeoService;

    public ShiftReservationService(
        ShiftReservationJpaDao reservationDao,
        ShiftReservationEventJpaDao eventDao,
        PoolShiftSlotJpaDao slotDao,
        PoolShiftSlotExceptionJpaDao exceptionDao,
        PoolJpaDao poolDao,
        RiderJpaDao riderDao,
        OrderJpaDao orderDao,
        PoolAuthorization poolAuthorization,
        ShiftsProperties shiftsProperties,
        RiderPayAdjustmentService honorarioAdjustmentService,
        RiderComplianceService complianceService,
        PoolPlanningTriggerPublisher planningTriggerPublisher,
        PoolGeoService poolGeoService
    ) {
        this.reservationDao = reservationDao;
        this.eventDao = eventDao;
        this.slotDao = slotDao;
        this.exceptionDao = exceptionDao;
        this.poolDao = poolDao;
        this.riderDao = riderDao;
        this.orderDao = orderDao;
        this.poolAuthorization = poolAuthorization;
        this.shiftsProperties = shiftsProperties;
        this.honorarioAdjustmentService = honorarioAdjustmentService;
        this.complianceService = complianceService;
        this.planningTriggerPublisher = planningTriggerPublisher;
        this.poolGeoService = poolGeoService;
    }

    @Transactional(readOnly = true)
    public List<ShiftSlotAvailabilityDTO> availability(long poolId, LocalDate from, LocalDate to) {
        Pool pool = poolDao.findById(poolId).orElseThrow(NotFoundException::new);
        validateDateRange(from, to);
        LocalDateTime now = PoolLocalClock.now(pool);
        // Prefetch: contra Supabase, 1 query/slot (counts + excepciones por día) era muy lento.
        Map<Long, Long> bookedBySlot = reservationDao.countActiveByPoolId(poolId);
        LocalDate exceptionFrom = now.toLocalDate().minusDays(1);
        LocalDate exceptionTo = now.toLocalDate().plusWeeks(2);
        ExceptionIndex exceptions = ExceptionIndex.from(
            exceptionDao.findByPoolIdAndDateBetween(poolId, exceptionFrom, exceptionTo)
        );
        List<ShiftSlotAvailabilityDTO> result = new ArrayList<>();
        for (PoolShiftSlot slot : slotDao.findByPoolId(poolId)) {
            if (!Boolean.TRUE.equals(slot.getActive())) {
                continue;
            }
            Optional<LocalDate> serviceDate = nextSubscriptionStartDate(slot, now, exceptions);
            if (serviceDate.isEmpty()) {
                continue;
            }
            int booked = Math.toIntExact(bookedBySlot.getOrDefault(slot.getId(), 0L));
            int capacity = effectiveCapacity(slot, serviceDate.get(), exceptions);
            int remaining = capacity - booked;
            if (remaining <= 0) {
                continue;
            }
            result.add(new ShiftSlotAvailabilityDTO(
                slot.getId(),
                poolId,
                serviceDate.get(),
                slot.getDayOfWeek(),
                slot.getStartTime(),
                slot.getEndTime(),
                slot.getLabel(),
                capacity,
                booked,
                remaining
            ));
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
        return reservationDao.findUpcomingByRiderId(riderId, PoolLocalClock.today(rider.getPool())).stream()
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
    public List<ShiftReservationEventDTO> historyForPool(long poolId, LocalDate from, LocalDate to, Long riderId) {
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
        PoolShiftSlot slot = loadSlotInPool(dto.slotId(), poolId);
        return toDto(subscribe(rider, slot));
    }

    @Transactional
    public List<ShiftReservationDTO> createAll(
        long poolId,
        List<ShiftReservationCreateDTO> requests,
        Authentication authentication
    ) {
        if (requests == null || requests.isEmpty()) {
            throw new IllegalArgumentException("Elegí al menos un turno semanal.");
        }
        poolDao.findById(poolId).orElseThrow(NotFoundException::new);
        Rider rider = resolveTargetRider(poolId, requests.getFirst().riderId(), authentication);
        assertRiderInPool(rider, poolId);
        List<ShiftReservationDTO> result = new ArrayList<>();
        for (ShiftReservationCreateDTO request : requests) {
            if (request.riderId() != null && !request.riderId().equals(rider.getId())) {
                throw new IllegalArgumentException("Todas las suscripciones deben pertenecer al mismo rider.");
            }
            result.add(toDto(subscribe(rider, loadSlotInPool(request.slotId(), poolId))));
        }
        return result;
    }

    @Transactional
    public List<ShiftReservation> reserveAllForJoin(Rider rider, Pool pool, List<ShiftReservationRequestDTO> requests) {
        if (requests == null || requests.isEmpty()) {
            throw new IllegalArgumentException("Elegí al menos un turno semanal.");
        }
        List<ShiftReservation> created = new ArrayList<>();
        for (ShiftReservationRequestDTO req : requests) {
            PoolShiftSlot slot = loadSlotInPool(req.slotId(), pool.getId());
            if (slot.getDayOfWeek() == null) {
                throw new IllegalArgumentException("Para ingresar al pool elegí turnos semanales.");
            }
            created.add(subscribe(rider, slot));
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
        return checkIn(reservationId, null, null, authentication);
    }

    @Transactional
    public ShiftReservationDTO checkIn(
        long reservationId,
        Double latitude,
        Double longitude,
        Authentication authentication
    ) {
        ShiftReservation reservation = reservationDao.findById(reservationId).orElseThrow(NotFoundException::new);
        assertCanCheckInOut(reservation, authentication);
        assertManualCheckInGeofence(reservation, latitude, longitude, authentication);
        if (reservation.getCheckedInAt() != null) {
            throw new ConflictException("Ya registraste check-in en este turno.");
        }
        LocalDateTime now = PoolLocalClock.now(reservation.getSlot().getPool());
        if (!ShiftReservationTiming.isWithinCheckInWindow(
            reservation,
            now,
            shiftsProperties.getCheckInWindowMinutesBeforeStart()
        )) {
            if (now.isBefore(ShiftReservationTiming.slotStart(reservation)
                .minusMinutes(shiftsProperties.getCheckInWindowMinutesBeforeStart()))) {
                throw new ConflictException("Check-in disponible desde "
                    + shiftsProperties.getCheckInWindowMinutesBeforeStart()
                    + " min antes del inicio del turno.");
            }
            throw new ConflictException("El turno ya finalizó.");
        }
        applyCheckIn(reservation, now);
        return toDto(reservation);
    }

    @Transactional
    public ShiftReservationDTO checkOut(long reservationId, Authentication authentication) {
        ShiftReservation reservation = reservationDao.findById(reservationId).orElseThrow(NotFoundException::new);
        assertCanCheckInOut(reservation, authentication);
        if (reservation.getCheckedInAt() == null) {
            throw new ConflictException("Debés hacer check-in antes de finalizar el turno.");
        }
        assertNoActiveOrders(reservation);
        ShiftReservationDTO completed = toDto(reservation);
        finishOccurrence(reservation, PoolLocalClock.now(reservation.getSlot().getPool()), true, true);
        return completed;
    }

    @Transactional
    public ShiftReservationEventDTO markNoShow(ShiftReservation reservation) {
        Instant now = PoolLocalClock.instant();
        ShiftReservationEvent event = recordEvent(reservation, ShiftReservationEventType.NO_SHOW, now, null);
        long reservationId = reservation.getId();
        reservationDao.delete(reservation);
        complianceService.recordShiftNoShow(reservation.getRider(), reservation.getSlot().getPool(), reservationId, event.getId());
        honorarioAdjustmentService.recordShiftNoShow(reservation.getRider(), reservation.getSlot().getPool(), reservation);
        return toEventDto(event);
    }

    @Transactional
    public int closeEndedOccurrences() {
        LocalDateTime now = PoolLocalClock.now(null);
        int closed = 0;
        for (ShiftReservation reservation : reservationDao.findEndingBefore(now)) {
            if (orderDao.countActiveOrdersForRider(reservation.getRider().getId()) > 0) {
                if (!Boolean.TRUE.equals(reservation.getEndOverrunPenaltyApplied())) {
                    reservation.setEndOverrunPenaltyApplied(true);
                    reservationDao.merge(reservation);
                    honorarioAdjustmentService.recordShiftActiveOrdersAtEnd(
                        reservation.getRider(),
                        reservation.getSlot().getPool(),
                        reservation
                    );
                }
                continue;
            }
            finishOccurrence(reservation, now, false, true);
            closed++;
        }
        return closed;
    }

    private ShiftReservation subscribe(Rider rider, PoolShiftSlot slot) {
        rider = riderDao.findByIdForUpdate(rider.getId()).orElseThrow(NotFoundException::new);
        slot = slotDao.findByIdForUpdate(slot.getId()).orElseThrow(NotFoundException::new);
        if (!Boolean.TRUE.equals(slot.getActive())) {
            throw new IllegalArgumentException("El slot no está activo.");
        }
        if (reservationDao.existsForRider(rider.getId(), slot.getId())) {
            throw new ConflictException("Ya estás suscripto a este turno semanal.");
        }
        assertNoOverlap(rider, slot);
        LocalDateTime now = PoolLocalClock.now(slot.getPool());
        LocalDate serviceDate = nextSubscriptionStartDate(slot, now)
            .orElseThrow(() -> new ConflictException("El turno puntual ya finalizó."));
        if (reservationDao.countActive(slot.getId()) >= effectiveCapacity(slot, serviceDate)) {
            throw new SlotFullException();
        }

        ShiftReservation reservation = new ShiftReservation();
        reservation.setRider(rider);
        reservation.setSlot(slot);
        reservation.setServiceDate(serviceDate);
        snapshotSchedule(reservation, slot);
        reservationDao.save(reservation);
        recordEvent(reservation, ShiftReservationEventType.BOOKED, PoolLocalClock.instant(), null);

        if (ShiftReservationTiming.isInProgress(reservation, now)
            && minutesRemaining(reservation, now) >= shiftsProperties.getLateJoinMinimumRemainingMinutes()) {
            applyCheckIn(reservation, now);
        }
        return reservation;
    }

    private void applyCheckIn(ShiftReservation reservation, LocalDateTime at) {
        reservation.setCheckedInAt(at);
        reservation.setStatus(ShiftReservationStatus.CHECKED_IN);
        reservationDao.merge(reservation);
        recordEvent(reservation, ShiftReservationEventType.CHECK_IN, PoolLocalClock.toInstant(at), null);
        planningTriggerPublisher.triggerForPool(reservation.getSlot().getPool().getId());
    }

    private void finishOccurrence(
        ShiftReservation reservation,
        LocalDateTime at,
        boolean applyEarlyPenalty,
        boolean keepWeeklySubscription
    ) {
        snapshotSchedule(reservation, reservation.getSlot());
        reservation.setCheckedOutAt(at);
        recordEvent(reservation, ShiftReservationEventType.CHECK_OUT, PoolLocalClock.toInstant(at), null);
        recordEvent(reservation, ShiftReservationEventType.COMPLETED, PoolLocalClock.toInstant(at), null);
        if (applyEarlyPenalty && at.isBefore(ShiftReservationTiming.slotEnd(reservation))) {
            honorarioAdjustmentService.recordShiftEarlyCheckout(
                reservation.getRider(),
                reservation.getSlot().getPool(),
                reservation
            );
        }
        planningTriggerPublisher.triggerForPool(reservation.getSlot().getPool().getId());
        if (keepWeeklySubscription && reservation.getSlot().getDayOfWeek() != null) {
            advanceOneWeek(reservation);
        } else {
            reservationDao.delete(reservation);
        }
    }

    private ShiftReservationEventDTO cancelInternal(ShiftReservation reservation, boolean applyPenalties) {
        LocalDateTime now = PoolLocalClock.now(reservation.getSlot().getPool());
        if (reservation.getCheckedInAt() != null) {
            assertNoActiveOrders(reservation);
            finishOccurrence(reservation, now, applyPenalties, false);
            return toEventDto(recordDetachedCancelEvent(reservation, now, true));
        }

        boolean late = !now.isBefore(ShiftReservationTiming.slotStart(reservation)
            .minusHours(shiftsProperties.getCancelNoticeHours()));
        ShiftReservationEventType eventType = late
            ? ShiftReservationEventType.LATE_CANCEL
            : ShiftReservationEventType.CANCELLED;
        ShiftReservationEvent event = recordEvent(
            reservation,
            eventType,
            PoolLocalClock.toInstant(now),
            late ? "{\"late_cancel\":true}" : null
        );
        reservationDao.delete(reservation);
        if (applyPenalties && late) {
            complianceService.recordShiftLateCancel(
                reservation.getRider(),
                reservation.getSlot().getPool(),
                reservation.getId(),
                event.getId()
            );
            honorarioAdjustmentService.recordShiftLateCancel(
                reservation.getRider(),
                reservation.getSlot().getPool(),
                reservation
            );
        }
        return toEventDto(event);
    }

    private ShiftReservationEvent recordDetachedCancelEvent(
        ShiftReservation reservation,
        LocalDateTime now,
        boolean late
    ) {
        return recordEvent(
            reservation,
            late ? ShiftReservationEventType.LATE_CANCEL : ShiftReservationEventType.CANCELLED,
            PoolLocalClock.toInstant(now),
            late ? "{\"late_cancel\":true}" : null
        );
    }

    private ShiftReservationEvent recordEvent(
        ShiftReservation reservation,
        ShiftReservationEventType type,
        Instant occurredAt,
        String metadataJson
    ) {
        ShiftReservationEvent event = new ShiftReservationEvent();
        event.setRider(reservation.getRider());
        event.setPoolId(reservation.getSlot().getPool().getId());
        event.setSlot(reservation.getSlot());
        event.setServiceDate(reservation.getServiceDate());
        event.setReservationId(reservation.getId());
        event.setEventType(type);
        event.setOccurredAt(occurredAt);
        ensureScheduledSnapshot(reservation);
        event.setScheduledStartTime(reservation.getScheduledStartTime());
        event.setScheduledEndTime(reservation.getScheduledEndTime());
        event.setScheduledLabel(reservation.getScheduledLabel());
        if (reservation.getCheckedInAt() != null) {
            event.setPresenceStartedAt(PoolLocalClock.toInstant(reservation.getCheckedInAt()));
        }
        if (reservation.getCheckedOutAt() != null) {
            event.setPresenceEndedAt(PoolLocalClock.toInstant(reservation.getCheckedOutAt()));
        }
        event.setMetadataJson(metadataJson);
        return eventDao.save(event);
    }

    private void advanceOneWeek(ShiftReservation reservation) {
        reservation.setServiceDate(reservation.getServiceDate().plusWeeks(1));
        while (isCancelledByException(reservation.getSlot(), reservation.getServiceDate())) {
            reservation.setServiceDate(reservation.getServiceDate().plusWeeks(1));
        }
        snapshotSchedule(reservation, reservation.getSlot());
        reservation.setCheckedInAt(null);
        reservation.setCheckedOutAt(null);
        reservation.setCheckInReminderSentAt(null);
        reservation.setEndOverrunPenaltyApplied(false);
        reservation.setStatus(ShiftReservationStatus.RESERVED);
        reservationDao.merge(reservation);
    }

    private void snapshotSchedule(ShiftReservation reservation, PoolShiftSlot slot) {
        var exception = exceptionDao.findBySlotIdAndDate(slot.getId(), reservation.getServiceDate());
        reservation.setScheduledStartTime(exception.map(e -> e.getStartTime() != null ? e.getStartTime() : slot.getStartTime()).orElse(slot.getStartTime()));
        reservation.setScheduledEndTime(exception.map(e -> e.getEndTime() != null ? e.getEndTime() : slot.getEndTime()).orElse(slot.getEndTime()));
        reservation.setScheduledLabel(exception.map(e -> e.getLabel() != null ? e.getLabel() : slot.getLabel()).orElse(slot.getLabel()));
    }

    private void ensureScheduledSnapshot(ShiftReservation reservation) {
        if (reservation.getScheduledStartTime() != null && reservation.getScheduledEndTime() != null) {
            return;
        }
        snapshotSchedule(reservation, reservation.getSlot());
    }

    private void assertNoActiveOrders(ShiftReservation reservation) {
        long riderId = reservation.getRider().getId();
        long active = orderDao.countActiveOrdersForRider(riderId);
        if (active > 0) {
            throw new ConflictException(active == 1
                ? "Tenés 1 pedido asignado o en camino. Finalizalo antes de cerrar el turno."
                : "Tenés " + active + " pedidos asignados o en camino. Finalizalos antes de cerrar el turno.");
        }
    }

    private void assertNoOverlap(Rider rider, PoolShiftSlot candidate) {
        for (ShiftReservation existing : reservationDao.findAllByRiderId(rider.getId())) {
            if (overlaps(existing.getSlot(), candidate)) {
                throw new ConflictException("El turno se superpone con otra suscripción activa.");
            }
        }
    }

    static boolean overlaps(PoolShiftSlot left, PoolShiftSlot right) {
        if (left.getLocalDate() != null && right.getLocalDate() != null) {
            return intervalsOverlapOnDates(left, left.getLocalDate(), right, right.getLocalDate());
        }
        if (left.getLocalDate() != null) {
            return recurringOverlapsDateSpecific(right, left);
        }
        if (right.getLocalDate() != null) {
            return recurringOverlapsDateSpecific(left, right);
        }
        LocalDate monday = LocalDate.of(2026, 1, 5);
        LocalDate leftDate = monday.with(TemporalAdjusters.nextOrSame(left.getDayOfWeek()));
        LocalDate rightDate = monday.with(TemporalAdjusters.nextOrSame(right.getDayOfWeek()));
        return intervalsOverlap(
            LocalDateTime.of(leftDate, left.getStartTime()),
            ShiftReservationTiming.slotEnd(left, leftDate),
            LocalDateTime.of(rightDate, right.getStartTime()),
            ShiftReservationTiming.slotEnd(right, rightDate)
        ) || intervalsOverlap(
            LocalDateTime.of(leftDate.plusWeeks(1), left.getStartTime()),
            ShiftReservationTiming.slotEnd(left, leftDate.plusWeeks(1)),
            LocalDateTime.of(rightDate, right.getStartTime()),
            ShiftReservationTiming.slotEnd(right, rightDate)
        ) || intervalsOverlap(
            LocalDateTime.of(leftDate, left.getStartTime()),
            ShiftReservationTiming.slotEnd(left, leftDate),
            LocalDateTime.of(rightDate.plusWeeks(1), right.getStartTime()),
            ShiftReservationTiming.slotEnd(right, rightDate.plusWeeks(1))
        );
    }

    private static boolean recurringOverlapsDateSpecific(PoolShiftSlot recurring, PoolShiftSlot specific) {
        LocalDate specificDate = specific.getLocalDate();
        for (int offset = -1; offset <= 1; offset++) {
            LocalDate recurringDate = specificDate.plusDays(offset);
            if (slotAppliesOnDate(recurring, recurringDate)
                && intervalsOverlapOnDates(recurring, recurringDate, specific, specificDate)) {
                return true;
            }
        }
        return false;
    }

    private static boolean intervalsOverlapOnDates(
        PoolShiftSlot left,
        LocalDate leftDate,
        PoolShiftSlot right,
        LocalDate rightDate
    ) {
        return intervalsOverlap(
            ShiftReservationTiming.slotStart(left, leftDate),
            ShiftReservationTiming.slotEnd(left, leftDate),
            ShiftReservationTiming.slotStart(right, rightDate),
            ShiftReservationTiming.slotEnd(right, rightDate)
        );
    }

    private static boolean intervalsOverlap(
        LocalDateTime leftStart,
        LocalDateTime leftEnd,
        LocalDateTime rightStart,
        LocalDateTime rightEnd
    ) {
        return leftStart.isBefore(rightEnd) && rightStart.isBefore(leftEnd);
    }

    static Optional<LocalDate> nextOccurrenceDate(PoolShiftSlot slot, LocalDateTime now) {
        LocalDate yesterday = now.toLocalDate().minusDays(1);
        if (slotAppliesOnDate(slot, yesterday)
            && ShiftReservationTiming.isSlotInProgress(slot, yesterday, now)) {
            return Optional.of(yesterday);
        }
        LocalDate today = now.toLocalDate();
        if (slotAppliesOnDate(slot, today)
            && ShiftReservationTiming.isSlotInProgress(slot, today, now)) {
            return Optional.of(today);
        }
        if (slot.getLocalDate() != null) {
            return ShiftReservationTiming.slotEnd(slot, slot.getLocalDate()).isAfter(now)
                ? Optional.of(slot.getLocalDate())
                : Optional.empty();
        }
        for (int days = 0; days <= 7; days++) {
            LocalDate date = today.plusDays(days);
            if (slotAppliesOnDate(slot, date) && ShiftReservationTiming.slotStart(slot, date).isAfter(now)) {
                return Optional.of(date);
            }
        }
        return Optional.empty();
    }

    private Optional<LocalDate> nextOperationalOccurrenceDate(
        PoolShiftSlot slot,
        LocalDateTime now,
        ExceptionIndex exceptions
    ) {
        LocalDate yesterday = now.toLocalDate().minusDays(1);
        if (slotAppliesOnDate(slot, yesterday)
            && !isCancelledByException(slot, yesterday, exceptions)
            && effectiveStart(slot, yesterday, exceptions).compareTo(now) <= 0
            && effectiveEnd(slot, yesterday, exceptions).isAfter(now)) {
            return Optional.of(yesterday);
        }
        LocalDate today = now.toLocalDate();
        for (int days = 0; days <= 8; days++) {
            LocalDate date = today.plusDays(days);
            if (!slotAppliesOnDate(slot, date) || isCancelledByException(slot, date, exceptions)) {
                continue;
            }
            if (effectiveEnd(slot, date, exceptions).isAfter(now)) {
                return Optional.of(date);
            }
        }
        return Optional.empty();
    }

    private Optional<LocalDate> nextSubscriptionStartDate(PoolShiftSlot slot, LocalDateTime now) {
        return nextSubscriptionStartDate(slot, now, null);
    }

    private Optional<LocalDate> nextSubscriptionStartDate(
        PoolShiftSlot slot,
        LocalDateTime now,
        ExceptionIndex exceptions
    ) {
        Optional<LocalDate> occurrence = nextOperationalOccurrenceDate(slot, now, exceptions);
        if (occurrence.isEmpty() || slot.getDayOfWeek() == null) {
            return occurrence;
        }
        LocalDate serviceDate = occurrence.get();
        if (effectiveStart(slot, serviceDate, exceptions).isAfter(now)
            || !effectiveEnd(slot, serviceDate, exceptions).isAfter(now)
            || Duration.between(now, effectiveEnd(slot, serviceDate, exceptions)).toMinutes()
                >= shiftsProperties.getLateJoinMinimumRemainingMinutes()) {
            return occurrence;
        }
        serviceDate = serviceDate.plusWeeks(1);
        while (isCancelledByException(slot, serviceDate, exceptions)) {
            serviceDate = serviceDate.plusWeeks(1);
        }
        return Optional.of(serviceDate);
    }

    private boolean isCancelledByException(PoolShiftSlot slot, LocalDate serviceDate) {
        return isCancelledByException(slot, serviceDate, null);
    }

    private boolean isCancelledByException(
        PoolShiftSlot slot,
        LocalDate serviceDate,
        ExceptionIndex exceptions
    ) {
        return findException(slot.getId(), serviceDate, exceptions)
            .map(e -> Boolean.TRUE.equals(e.getCancelled()))
            .orElse(false);
    }

    private int effectiveCapacity(PoolShiftSlot slot, LocalDate serviceDate) {
        return effectiveCapacity(slot, serviceDate, null);
    }

    private int effectiveCapacity(PoolShiftSlot slot, LocalDate serviceDate, ExceptionIndex exceptions) {
        return findException(slot.getId(), serviceDate, exceptions)
            .map(e -> e.getMaxMotorcycles() != null ? e.getMaxMotorcycles() : slot.getMaxMotorcycles())
            .orElse(slot.getMaxMotorcycles());
    }

    private LocalDateTime effectiveStart(PoolShiftSlot slot, LocalDate serviceDate, ExceptionIndex exceptions) {
        LocalTime time = findException(slot.getId(), serviceDate, exceptions)
            .map(e -> e.getStartTime() != null ? e.getStartTime() : slot.getStartTime())
            .orElse(slot.getStartTime());
        return LocalDateTime.of(serviceDate, time);
    }

    private LocalDateTime effectiveEnd(PoolShiftSlot slot, LocalDate serviceDate, ExceptionIndex exceptions) {
        Optional<PoolShiftSlotException> exception = findException(slot.getId(), serviceDate, exceptions);
        LocalTime start = exception
            .map(e -> e.getStartTime() != null ? e.getStartTime() : slot.getStartTime())
            .orElse(slot.getStartTime());
        LocalTime end = exception
            .map(e -> e.getEndTime() != null ? e.getEndTime() : slot.getEndTime())
            .orElse(slot.getEndTime());
        LocalDateTime result = LocalDateTime.of(serviceDate, end);
        return end.isAfter(start) ? result : result.plusDays(1);
    }

    private Optional<PoolShiftSlotException> findException(
        long slotId,
        LocalDate serviceDate,
        ExceptionIndex exceptions
    ) {
        if (exceptions != null) {
            return exceptions.get(slotId, serviceDate);
        }
        return exceptionDao.findBySlotIdAndDate(slotId, serviceDate);
    }

    private static long minutesRemaining(ShiftReservation reservation, LocalDateTime now) {
        return Duration.between(now, ShiftReservationTiming.slotEnd(reservation)).toMinutes();
    }

    /** Índice en memoria de excepciones para evitar N+1 contra Supabase. */
    private static final class ExceptionIndex {
        private final Map<String, PoolShiftSlotException> bySlotAndDate;

        private ExceptionIndex(Map<String, PoolShiftSlotException> bySlotAndDate) {
            this.bySlotAndDate = bySlotAndDate;
        }

        static ExceptionIndex from(List<PoolShiftSlotException> rows) {
            Map<String, PoolShiftSlotException> map = new HashMap<>();
            for (PoolShiftSlotException row : rows) {
                map.put(key(row.getSlot().getId(), row.getServiceDate()), row);
            }
            return new ExceptionIndex(map);
        }

        Optional<PoolShiftSlotException> get(long slotId, LocalDate serviceDate) {
            return Optional.ofNullable(bySlotAndDate.get(key(slotId, serviceDate)));
        }

        private static String key(long slotId, LocalDate serviceDate) {
            return slotId + "|" + serviceDate;
        }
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

    static boolean slotAppliesOnDate(PoolShiftSlot slot, LocalDate date) {
        if (slot.getLocalDate() != null) {
            return slot.getLocalDate().equals(date);
        }
        return slot.getDayOfWeek() != null && slot.getDayOfWeek().equals(date.getDayOfWeek());
    }

    static LocalDateTime slotStartAt(PoolShiftSlot slot, LocalDate serviceDate) {
        return ShiftReservationTiming.slotStart(slot, serviceDate);
    }

    private PoolShiftSlot loadSlotInPool(long slotId, long poolId) {
        PoolShiftSlot slot = slotDao.findById(slotId).orElseThrow(NotFoundException::new);
        if (!slot.getPool().getId().equals(poolId)) {
            throw new NotFoundException();
        }
        return slot;
    }

    private Rider resolveTargetRider(long poolId, Long riderId, Authentication authentication) {
        if (poolAuthorization.canUpdatePool(authentication, poolId)) {
            if (riderId != null) {
                return riderDao.findById(riderId).orElseThrow(NotFoundException::new);
            }
        }
        String sub = AuthUserIds.jwtSubject(authentication).orElseThrow(NotFoundException::new);
        return riderDao.findByAuthUserId(sub).orElseThrow(NotFoundException::new);
    }

    private static void assertRiderInPool(Rider rider, long poolId) {
        if (rider.getPool() == null || !rider.getPool().getId().equals(poolId)) {
            throw new NotFoundException();
        }
    }

    private void assertCanCheckInOut(ShiftReservation reservation, Authentication authentication) {
        assertCanAccessReservation(reservation, authentication);
    }

    private void assertManualCheckInGeofence(
        ShiftReservation reservation,
        Double latitude,
        Double longitude,
        Authentication authentication
    ) {
        if (poolAuthorization.canUpdatePool(authentication, reservation.getSlot().getPool().getId())) {
            return;
        }
        if (latitude == null || longitude == null) {
            throw new ConflictException("Necesitamos tu ubicación actual para iniciar el turno.");
        }
        poolGeoService.assertCoordinatesInsidePoolGeofence(
            reservation.getSlot().getPool(),
            latitude,
            longitude
        );
    }

    private void assertCanCancel(ShiftReservation reservation, Authentication authentication) {
        assertCanAccessReservation(reservation, authentication);
    }

    private void assertCanAccessReservation(ShiftReservation reservation, Authentication authentication) {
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
        return new ShiftReservationDTO(
            reservation.getId(),
            rider.getId(),
            DisplayNames.rider(rider).trim(),
            reservation.getSlot().getPool().getId(),
            reservation.getSlot().getId(),
            reservation.getServiceDate(),
            reservation.getSlot().getDayOfWeek(),
            reservation.getScheduledStartTime(),
            reservation.getScheduledEndTime(),
            reservation.getScheduledLabel(),
            reservation.getCheckedInAt() != null,
            reservation.getCheckedInAt(),
            reservation.getCheckedOutAt()
        );
    }

    static ShiftReservationEventDTO toEventDto(ShiftReservationEvent event) {
        Rider rider = event.getRider();
        return new ShiftReservationEventDTO(
            event.getId(),
            event.getReservationId(),
            rider.getId(),
            DisplayNames.rider(rider).trim(),
            event.getPoolId(),
            event.getSlot() != null ? event.getSlot().getId() : 0,
            event.getServiceDate(),
            event.getScheduledStartTime(),
            event.getScheduledEndTime(),
            event.getScheduledLabel(),
            event.getEventType(),
            event.getOccurredAt(),
            event.getMetadataJson()
        );
    }

    public static boolean isSlotActiveNow(ShiftReservation reservation, LocalDateTime now) {
        return ShiftReservationTiming.isInProgress(reservation, now);
    }
}
