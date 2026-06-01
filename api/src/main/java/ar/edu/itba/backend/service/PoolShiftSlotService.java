package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotPatchDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotExceptionCreateDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotExceptionDTO;
import ar.edu.itba.backend.exception.ConflictException;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.persistence.ShiftReservationEventJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolShiftSlot;
import ar.edu.itba.backend.model.PoolShiftSlotException;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.PoolShiftSlotJpaDao;
import ar.edu.itba.backend.persistence.PoolShiftSlotExceptionJpaDao;
import ar.edu.itba.backend.shifts.PoolLocalClock;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Comparator;
import java.util.List;

@Service
public class PoolShiftSlotService {

    private final PoolShiftSlotJpaDao slotDao;
    private final PoolJpaDao poolDao;
    private final ShiftReservationJpaDao reservationDao;
    private final ShiftReservationEventJpaDao eventDao;
    private final PoolShiftSlotExceptionJpaDao exceptionDao;

    public PoolShiftSlotService(
        PoolShiftSlotJpaDao slotDao,
        PoolJpaDao poolDao,
        ShiftReservationJpaDao reservationDao,
        ShiftReservationEventJpaDao eventDao,
        PoolShiftSlotExceptionJpaDao exceptionDao
    ) {
        this.slotDao = slotDao;
        this.poolDao = poolDao;
        this.reservationDao = reservationDao;
        this.eventDao = eventDao;
        this.exceptionDao = exceptionDao;
    }

    @Transactional(readOnly = true)
    public List<PoolShiftSlotDTO> listByPool(long poolId) {
        poolDao.findById(poolId).orElseThrow(NotFoundException::new);
        return slotDao.findByPoolId(poolId).stream()
            .sorted(shiftSlotDisplayOrder())
            .map(PoolShiftSlotService::toDto)
            .toList();
    }

    @Transactional(readOnly = true)
    public long poolIdForSlot(long slotId) {
        return getSlot(slotId).getPool().getId();
    }

    @Transactional
    public PoolShiftSlotDTO create(long poolId, PoolShiftSlotCreateDTO dto) {
        Pool pool = poolDao.findById(poolId).orElseThrow(NotFoundException::new);
        validateSchedule(dto.dayOfWeek(), dto.localDate(), dto.startTime(), dto.endTime());
        if (dto.localDate() != null) {
            assertAtLeast48HoursAhead(dto.localDate(), dto.startTime());
        }
        assertNoExactDuplicate(
            poolId,
            dto.dayOfWeek(),
            dto.localDate(),
            dto.startTime(),
            dto.endTime(),
            normalizeLabel(dto.label()),
            dto.maxMotorcycles(),
            null
        );

        PoolShiftSlot slot = new PoolShiftSlot();
        slot.setPool(pool);
        slot.setDayOfWeek(dto.dayOfWeek());
        slot.setLocalDate(dto.localDate());
        slot.setStartTime(dto.startTime());
        slot.setEndTime(dto.endTime());
        slot.setLabel(normalizeLabel(dto.label()));
        slot.setMaxMotorcycles(dto.maxMotorcycles());
        slot.setActive(dto.active() != null ? dto.active() : Boolean.TRUE);
        slotDao.save(slot);
        return toDto(slot);
    }

    @Transactional
    public PoolShiftSlotDTO patch(long slotId, PoolShiftSlotPatchDTO dto) {
        PoolShiftSlot slot = getSlot(slotId);
        DayOfWeek day = dto.dayOfWeek() != null ? dto.dayOfWeek() : slot.getDayOfWeek();
        var localDate = dto.localDate() != null ? dto.localDate() : slot.getLocalDate();
        var start = dto.startTime() != null ? dto.startTime() : slot.getStartTime();
        var end = dto.endTime() != null ? dto.endTime() : slot.getEndTime();
        var label = dto.label() != null ? normalizeLabel(dto.label()) : slot.getLabel();
        var max = dto.maxMotorcycles() != null ? dto.maxMotorcycles() : slot.getMaxMotorcycles();
        validateSchedule(day, localDate, start, end);
        if (localDate != null) {
            assertAtLeast48HoursAhead(localDate, start);
        }
        assertNoExactDuplicate(slot.getPool().getId(), day, localDate, start, end, label, max, slotId);

        if (dto.dayOfWeek() != null) {
            slot.setDayOfWeek(dto.dayOfWeek());
        }
        if (dto.localDate() != null) {
            slot.setLocalDate(dto.localDate());
        }
        if (dto.startTime() != null) {
            slot.setStartTime(dto.startTime());
        }
        if (dto.endTime() != null) {
            slot.setEndTime(dto.endTime());
        }
        if (dto.label() != null) {
            slot.setLabel(normalizeLabel(dto.label()));
        }
        if (dto.maxMotorcycles() != null) {
            slot.setMaxMotorcycles(dto.maxMotorcycles());
        }
        if (dto.active() != null) {
            slot.setActive(dto.active());
        }
        slotDao.merge(slot);
        return toDto(slot);
    }

    @Transactional
    public void delete(long slotId) {
        if (!slotDao.findById(slotId).isPresent()) {
            throw new NotFoundException();
        }
        PoolShiftSlot slot = getSlot(slotId);
        reservationDao.deleteAllBySlotId(slotId);
        slot.setActive(false);
        slotDao.merge(slot);
    }

    @Transactional(readOnly = true)
    public List<PoolShiftSlotExceptionDTO> listExceptions(long slotId) {
        getSlot(slotId);
        return exceptionDao.findBySlotId(slotId).stream().map(PoolShiftSlotService::toExceptionDto).toList();
    }

    @Transactional
    public PoolShiftSlotExceptionDTO createException(long slotId, PoolShiftSlotExceptionCreateDTO dto) {
        PoolShiftSlot slot = getSlot(slotId);
        if (slot.getDayOfWeek() == null) {
            throw new IllegalArgumentException("Solo las franjas semanales admiten excepciones.");
        }
        if (dto.serviceDate().getDayOfWeek() != slot.getDayOfWeek()) {
            throw new IllegalArgumentException("La fecha no corresponde al día semanal de la franja.");
        }
        if (exceptionDao.findBySlotIdAndDate(slotId, dto.serviceDate()).isPresent()) {
            throw new ConflictException("Ya existe una excepción para esa fecha.");
        }
        LocalTime start = dto.startTime() != null ? dto.startTime() : slot.getStartTime();
        LocalTime end = dto.endTime() != null ? dto.endTime() : slot.getEndTime();
        assertAtLeast48HoursAhead(dto.serviceDate(), start);
        if (!Boolean.TRUE.equals(dto.cancelled())) {
            validateSchedule(null, dto.serviceDate(), start, end);
        }
        PoolShiftSlotException exception = new PoolShiftSlotException();
        exception.setSlot(slot);
        exception.setServiceDate(dto.serviceDate());
        exception.setCancelled(Boolean.TRUE.equals(dto.cancelled()));
        exception.setStartTime(dto.startTime());
        exception.setEndTime(dto.endTime());
        exception.setLabel(normalizeLabel(dto.label()));
        exception.setMaxMotorcycles(dto.maxMotorcycles());
        exceptionDao.save(exception);
        applyToUpcomingSubscriptions(slot, exception);
        return toExceptionDto(exception);
    }

    private void applyToUpcomingSubscriptions(PoolShiftSlot slot, PoolShiftSlotException exception) {
        for (var reservation : reservationDao.findBySlotId(slot.getId())) {
            if (!reservation.getServiceDate().equals(exception.getServiceDate())
                || reservation.getCheckedInAt() != null) {
                continue;
            }
            if (Boolean.TRUE.equals(exception.getCancelled())) {
                reservation.setServiceDate(reservation.getServiceDate().plusWeeks(1));
                while (isCancelledByException(slot, reservation.getServiceDate())) {
                    reservation.setServiceDate(reservation.getServiceDate().plusWeeks(1));
                }
                snapshotSchedule(reservation, slot);
            } else {
                reservation.setScheduledStartTime(exception.getStartTime() != null ? exception.getStartTime() : slot.getStartTime());
                reservation.setScheduledEndTime(exception.getEndTime() != null ? exception.getEndTime() : slot.getEndTime());
                reservation.setScheduledLabel(exception.getLabel() != null ? exception.getLabel() : slot.getLabel());
            }
            reservationDao.merge(reservation);
        }
    }

    private boolean isCancelledByException(PoolShiftSlot slot, LocalDate serviceDate) {
        return exceptionDao.findBySlotIdAndDate(slot.getId(), serviceDate)
            .map(e -> Boolean.TRUE.equals(e.getCancelled()))
            .orElse(false);
    }

    private void snapshotSchedule(ar.edu.itba.backend.model.ShiftReservation reservation, PoolShiftSlot slot) {
        var exception = exceptionDao.findBySlotIdAndDate(slot.getId(), reservation.getServiceDate());
        reservation.setScheduledStartTime(
            exception.map(e -> e.getStartTime() != null ? e.getStartTime() : slot.getStartTime())
                .orElse(slot.getStartTime())
        );
        reservation.setScheduledEndTime(
            exception.map(e -> e.getEndTime() != null ? e.getEndTime() : slot.getEndTime())
                .orElse(slot.getEndTime())
        );
        reservation.setScheduledLabel(
            exception.map(e -> e.getLabel() != null ? e.getLabel() : slot.getLabel())
                .orElse(slot.getLabel())
        );
    }

    private static void assertAtLeast48HoursAhead(LocalDate date, LocalTime start) {
        if (LocalDateTime.of(date, start).isBefore(PoolLocalClock.now(null).plusHours(48))) {
            throw new ConflictException("Las excepciones deben programarse con al menos 48 h de anticipación.");
        }
    }

    private PoolShiftSlot getSlot(long slotId) {
        return slotDao.findById(slotId).orElseThrow(NotFoundException::new);
    }

    static void validateSchedule(
        DayOfWeek dayOfWeek,
        LocalDate localDate,
        LocalTime startTime,
        LocalTime endTime
    ) {
        if (dayOfWeek == null && localDate == null) {
            throw new IllegalArgumentException("Indicá day_of_week (plantilla) o local_date (excepción).");
        }
        if (dayOfWeek != null && localDate != null) {
            throw new IllegalArgumentException("Usá day_of_week o local_date, no ambos.");
        }
        if (startTime.equals(endTime)) {
            throw new IllegalArgumentException("El turno debe tener una duración mayor a cero.");
        }
    }

    private static String normalizeLabel(String label) {
        if (label == null) {
            return null;
        }
        String trimmed = label.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private void assertNoExactDuplicate(
        long poolId,
        DayOfWeek dayOfWeek,
        LocalDate localDate,
        LocalTime startTime,
        LocalTime endTime,
        String label,
        int maxMotorcycles,
        Long excludeId
    ) {
        if (slotDao.existsExactDuplicate(
            poolId, dayOfWeek, localDate, startTime, endTime, label, maxMotorcycles, excludeId
        )) {
            throw new ConflictException(
                "Ya existe una franja idéntica (mismo día, horario, nombre y cupo) en este pool."
            );
        }
    }

    static PoolShiftSlotDTO toDto(PoolShiftSlot slot) {
        return new PoolShiftSlotDTO(
            slot.getId(),
            slot.getPool().getId(),
            slot.getDayOfWeek(),
            slot.getLocalDate(),
            slot.getStartTime(),
            slot.getEndTime(),
            slot.getLabel(),
            slot.getMaxMotorcycles(),
            Boolean.TRUE.equals(slot.getActive())
        );
    }

    static PoolShiftSlotExceptionDTO toExceptionDto(PoolShiftSlotException exception) {
        return new PoolShiftSlotExceptionDTO(
            exception.getId(),
            exception.getSlot().getId(),
            exception.getServiceDate(),
            Boolean.TRUE.equals(exception.getCancelled()),
            exception.getStartTime(),
            exception.getEndTime(),
            exception.getLabel(),
            exception.getMaxMotorcycles()
        );
    }

    private static Comparator<PoolShiftSlot> shiftSlotDisplayOrder() {
        return Comparator
            .comparing(PoolShiftSlot::getLocalDate, Comparator.nullsFirst(Comparator.naturalOrder()))
            .thenComparing(PoolShiftSlot::getDayOfWeek, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(PoolShiftSlot::getStartTime);
    }
}
