package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotPatchDTO;
import ar.edu.itba.backend.exception.ConflictException;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.persistence.RiderShiftBookingJpaDao;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolShiftSlot;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.PoolShiftSlotJpaDao;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Comparator;
import java.util.List;

@Service
public class PoolShiftSlotService {

    private final PoolShiftSlotJpaDao slotDao;
    private final PoolJpaDao poolDao;
    private final RiderShiftBookingJpaDao bookingDao;

    public PoolShiftSlotService(
        PoolShiftSlotJpaDao slotDao,
        PoolJpaDao poolDao,
        RiderShiftBookingJpaDao bookingDao
    ) {
        this.slotDao = slotDao;
        this.poolDao = poolDao;
        this.bookingDao = bookingDao;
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
        validateSchedule(day, localDate, start, end);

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
        if (bookingDao.countBySlotId(slotId) > 0) {
            throw new ConflictException(
                "No se puede borrar la franja: tiene reservas asociadas. Podés pausarla en su lugar."
            );
        }
        slotDao.deleteById(slotId);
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
        if (!startTime.isBefore(endTime)) {
            throw new IllegalArgumentException("start_time debe ser anterior a end_time.");
        }
    }

    private static String normalizeLabel(String label) {
        if (label == null) {
            return null;
        }
        String trimmed = label.trim();
        return trimmed.isEmpty() ? null : trimmed;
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

    private static Comparator<PoolShiftSlot> shiftSlotDisplayOrder() {
        return Comparator
            .comparing(PoolShiftSlot::getLocalDate, Comparator.nullsFirst(Comparator.naturalOrder()))
            .thenComparing(PoolShiftSlot::getDayOfWeek, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(PoolShiftSlot::getStartTime);
    }
}
