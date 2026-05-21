package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.RiderShiftBookingDTO;
import ar.edu.itba.backend.dto.ShiftBookingCreateDTO;
import ar.edu.itba.backend.dto.ShiftBookingRequestDTO;
import ar.edu.itba.backend.dto.ShiftSlotAvailabilityDTO;
import ar.edu.itba.backend.exception.ConflictException;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.exception.SlotFullException;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolShiftSlot;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.RiderShiftBooking;
import ar.edu.itba.backend.model.ShiftBookingStatus;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.PoolShiftSlotJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.persistence.RiderShiftBookingJpaDao;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.shifts.config.ShiftsProperties;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
public class RiderShiftBookingService {

    private final RiderShiftBookingJpaDao bookingDao;
    private final PoolShiftSlotJpaDao slotDao;
    private final PoolJpaDao poolDao;
    private final RiderJpaDao riderDao;
    private final PoolAuthorization poolAuthorization;
    private final ShiftsProperties shiftsProperties;
    private final HonorarioAdjustmentService honorarioAdjustmentService;
    private final RiderComplianceService complianceService;

    public RiderShiftBookingService(
        RiderShiftBookingJpaDao bookingDao,
        PoolShiftSlotJpaDao slotDao,
        PoolJpaDao poolDao,
        RiderJpaDao riderDao,
        PoolAuthorization poolAuthorization,
        ShiftsProperties shiftsProperties,
        HonorarioAdjustmentService honorarioAdjustmentService,
        RiderComplianceService complianceService
    ) {
        this.bookingDao = bookingDao;
        this.slotDao = slotDao;
        this.poolDao = poolDao;
        this.riderDao = riderDao;
        this.poolAuthorization = poolAuthorization;
        this.shiftsProperties = shiftsProperties;
        this.honorarioAdjustmentService = honorarioAdjustmentService;
        this.complianceService = complianceService;
    }

    @Transactional(readOnly = true)
    public List<ShiftSlotAvailabilityDTO> availability(
        long poolId,
        LocalDate from,
        LocalDate to,
        String invitationToken
    ) {
        poolDao.findById(poolId).orElseThrow(NotFoundException::new);
        if (from == null || to == null) {
            throw new IllegalArgumentException("from y to son obligatorios (ISO date).");
        }
        if (to.isBefore(from)) {
            throw new IllegalArgumentException("to debe ser >= from.");
        }
        if (from.plusDays(31).isBefore(to)) {
            throw new IllegalArgumentException("Rango máximo 31 días.");
        }

        List<PoolShiftSlot> slots = slotDao.findByPoolId(poolId).stream()
            .filter(s -> Boolean.TRUE.equals(s.getActive()))
            .toList();
        var bookedCounts = bookingDao.countBookedByPoolAndDateRange(poolId, from, to);

        List<ShiftSlotAvailabilityDTO> result = new ArrayList<>();
        for (LocalDate date = from; !date.isAfter(to); date = date.plusDays(1)) {
            for (PoolShiftSlot slot : slots) {
                if (!slotAppliesOnDate(slot, date)) {
                    continue;
                }
                int booked = bookedCounts
                    .getOrDefault(RiderShiftBookingJpaDao.slotDateKey(slot.getId(), date), 0L)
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
    public List<RiderShiftBookingDTO> listByPool(long poolId) {
        poolDao.findById(poolId).orElseThrow(NotFoundException::new);
        return bookingDao.findByPoolId(poolId).stream().map(RiderShiftBookingService::toDto).toList();
    }

    @Transactional(readOnly = true)
    public List<RiderShiftBookingDTO> listUpcomingForRider(long riderId) {
        return bookingDao.findUpcomingByRiderId(riderId, LocalDate.now()).stream()
            .map(RiderShiftBookingService::toDto)
            .toList();
    }

    /**
     * Cancela reservas BOOKED y valida que no haya check-in abierto (al abandonar pool).
     */
    @Transactional
    public void cancelAllBookedForRider(long riderId) {
        if (bookingDao.hasOpenCheckIn(riderId)) {
            throw new IllegalArgumentException("Finalizá el turno activo antes de abandonar el pool.");
        }
        for (RiderShiftBooking booking : bookingDao.findAllBookedByRiderId(riderId)) {
            booking.setStatus(ShiftBookingStatus.CANCELLED);
            booking.setLateCancel(false);
            bookingDao.merge(booking);
        }
    }

    @Transactional
    public RiderShiftBookingDTO create(long poolId, ShiftBookingCreateDTO dto, Authentication authentication) {
        poolDao.findById(poolId).orElseThrow(NotFoundException::new);
        Rider rider = resolveTargetRider(poolId, dto.riderId(), authentication);
        assertRiderInPool(rider, poolId);
        return toDto(bookInternal(rider, dto.slotId(), dto.serviceDate()));
    }

    @Transactional
    public List<RiderShiftBooking> bookAllForJoin(Rider rider, Pool pool, List<ShiftBookingRequestDTO> requests) {
        List<RiderShiftBooking> created = new ArrayList<>();
        for (ShiftBookingRequestDTO req : requests) {
            PoolShiftSlot slot = slotDao.findById(req.slotId()).orElseThrow(NotFoundException::new);
            if (!slot.getPool().getId().equals(pool.getId())) {
                throw new IllegalArgumentException("El slot no pertenece al pool de la invitación.");
            }
            created.add(bookInternal(rider, req.slotId(), req.serviceDate()));
        }
        return created;
    }

    @Transactional
    public RiderShiftBookingDTO cancel(long bookingId, Authentication authentication) {
        RiderShiftBooking booking = bookingDao.findById(bookingId).orElseThrow(NotFoundException::new);
        assertCanCancel(booking, authentication);
        if (booking.getStatus() != ShiftBookingStatus.BOOKED) {
            throw new ConflictException("La reserva ya no está activa.");
        }

        LocalDateTime startAt = slotStartAt(booking.getSlot(), booking.getServiceDate());
        LocalDateTime deadline = startAt.minusHours(shiftsProperties.getCancelNoticeHours());
        boolean late = LocalDateTime.now().isAfter(deadline) || LocalDateTime.now().equals(deadline);

        if (late && !shiftsProperties.isAllowLateCancel()) {
            throw new ConflictException(
                "Cancelación fuera de plazo: mínimo "
                    + shiftsProperties.getCancelNoticeHours()
                    + " h antes del inicio del turno."
            );
        }

        booking.setStatus(ShiftBookingStatus.CANCELLED);
        booking.setLateCancel(late);
        bookingDao.merge(booking);
        if (late) {
            Pool pool = booking.getSlot().getPool();
            Rider rider = booking.getRider();
            complianceService.recordShiftLateCancel(rider, pool, booking.getId());
            honorarioAdjustmentService.recordShiftLateCancel(rider, pool, booking.getId());
        }
        return toDto(booking);
    }

    @Transactional
    public RiderShiftBookingDTO checkIn(long bookingId, Authentication authentication) {
        RiderShiftBooking booking = bookingDao.findById(bookingId).orElseThrow(NotFoundException::new);
        assertCanCheckInOut(booking, authentication);
        if (booking.getStatus() != ShiftBookingStatus.BOOKED) {
            throw new ConflictException("La reserva no está activa para check-in.");
        }
        if (booking.getCheckedInAt() != null) {
            throw new ConflictException("Ya registraste check-in en este turno.");
        }

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime slotStart = slotStartAt(booking.getSlot(), booking.getServiceDate());
        LocalDateTime earliestCheckIn = slotStart.minusMinutes(shiftsProperties.getCheckInWindowMinutesBeforeStart());
        LocalDateTime slotEnd = LocalDateTime.of(booking.getServiceDate(), booking.getSlot().getEndTime());

        if (now.isBefore(earliestCheckIn)) {
            throw new ConflictException("Check-in disponible desde "
                + shiftsProperties.getCheckInWindowMinutesBeforeStart()
                + " min antes del inicio del turno.");
        }
        if (!now.isBefore(slotEnd)) {
            throw new ConflictException("El turno ya finalizó.");
        }

        booking.setCheckedInAt(now);
        bookingDao.merge(booking);

        Rider rider = booking.getRider();
        if (!Boolean.TRUE.equals(rider.getAvailable())) {
            rider.setAvailable(true);
        }

        return toDto(booking);
    }

    @Transactional
    public RiderShiftBookingDTO checkOut(long bookingId, Authentication authentication) {
        RiderShiftBooking booking = bookingDao.findById(bookingId).orElseThrow(NotFoundException::new);
        assertCanCheckInOut(booking, authentication);
        if (booking.getCheckedInAt() == null) {
            throw new ConflictException("Debés hacer check-in antes de finalizar el turno.");
        }
        if (booking.getCheckedOutAt() != null) {
            throw new ConflictException("Ya registraste check-out en este turno.");
        }

        LocalDateTime now = LocalDateTime.now();
        booking.setCheckedOutAt(now);
        booking.setStatus(ShiftBookingStatus.COMPLETED);
        bookingDao.merge(booking);

        booking.getRider().setAvailable(false);

        return toDto(booking);
    }

    private RiderShiftBooking bookInternal(Rider rider, long slotId, LocalDate serviceDate) {
        PoolShiftSlot slot = slotDao.findById(slotId).orElseThrow(NotFoundException::new);
        if (!Boolean.TRUE.equals(slot.getActive())) {
            throw new IllegalArgumentException("El slot no está activo.");
        }
        validateServiceDateForSlot(slot, serviceDate);

        var existing = bookingDao.findAnyByRiderSlotAndDate(rider.getId(), slotId, serviceDate);
        if (existing.isPresent()) {
            RiderShiftBooking booking = existing.get();
            if (booking.getStatus() == ShiftBookingStatus.BOOKED) {
                throw new ConflictException("Ya tenés una reserva activa para este turno.");
            }
            long booked = bookingDao.countBooked(slotId, serviceDate);
            if (booked >= slot.getMaxMotorcycles()) {
                throw new SlotFullException();
            }
            reactivateBooking(booking);
            bookingDao.merge(booking);
            return booking;
        }

        long booked = bookingDao.countBooked(slotId, serviceDate);
        if (booked >= slot.getMaxMotorcycles()) {
            throw new SlotFullException();
        }

        RiderShiftBooking booking = new RiderShiftBooking();
        booking.setRider(rider);
        booking.setSlot(slot);
        booking.setServiceDate(serviceDate);
        booking.setStatus(ShiftBookingStatus.BOOKED);
        booking.setLateCancel(false);
        bookingDao.save(booking);
        return booking;
    }

    private static void reactivateBooking(RiderShiftBooking booking) {
        booking.setStatus(ShiftBookingStatus.BOOKED);
        booking.setLateCancel(false);
        booking.setCheckedInAt(null);
        booking.setCheckedOutAt(null);
        booking.setCheckInReminderSentAt(null);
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

    private void assertCanCheckInOut(RiderShiftBooking booking, Authentication authentication) {
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            return;
        }
        long poolId = booking.getSlot().getPool().getId();
        if (poolAuthorization.canUpdatePool(authentication, poolId)) {
            return;
        }
        String sub = AuthUserIds.jwtSubject(authentication).orElseThrow(NotFoundException::new);
        Rider rider = riderDao.findByAuthUserId(sub).orElseThrow(NotFoundException::new);
        if (!rider.getId().equals(booking.getRider().getId())) {
            throw new NotFoundException();
        }
    }

    private void assertCanCancel(RiderShiftBooking booking, Authentication authentication) {
        if (AuthUserIds.hasAuthority(authentication, "ROLE_ADMIN")) {
            return;
        }
        long poolId = booking.getSlot().getPool().getId();
        if (poolAuthorization.canUpdatePool(authentication, poolId)) {
            return;
        }
        String sub = AuthUserIds.jwtSubject(authentication).orElseThrow(NotFoundException::new);
        Rider rider = riderDao.findByAuthUserId(sub).orElseThrow(NotFoundException::new);
        if (!rider.getId().equals(booking.getRider().getId())) {
            throw new NotFoundException();
        }
    }

    static RiderShiftBookingDTO toDto(RiderShiftBooking booking) {
        Rider rider = booking.getRider();
        PoolShiftSlot slot = booking.getSlot();
        String riderName = rider.getFirstName() + " " + rider.getSurname();
        return new RiderShiftBookingDTO(
            booking.getId(),
            rider.getId(),
            riderName.trim(),
            slot.getPool().getId(),
            slot.getId(),
            booking.getServiceDate(),
            slot.getStartTime(),
            slot.getEndTime(),
            slot.getLabel(),
            booking.getStatus(),
            Boolean.TRUE.equals(booking.getLateCancel()),
            booking.getCheckedInAt(),
            booking.getCheckedOutAt()
        );
    }
}
