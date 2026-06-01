package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.PoolShiftSlot;
import ar.edu.itba.backend.persistence.PoolShiftSlotJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationEventJpaDao;
import ar.edu.itba.backend.persistence.ShiftReservationJpaDao;
import ar.edu.itba.backend.shifts.config.ShiftsProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Elimina plantillas de franja duplicadas exactas (mismo pool, día/fecha, horario, etiqueta y cupo).
 * Conserva el registro de menor id y desactiva duplicados sin destruir historial.
 */
@Service
public class PoolShiftSlotCleanupService {

    private static final Logger log = LoggerFactory.getLogger(PoolShiftSlotCleanupService.class);

    private final PoolShiftSlotJpaDao slotDao;
    private final ShiftReservationJpaDao reservationDao;
    private final ShiftReservationEventJpaDao eventDao;
    private final ShiftsProperties shiftsProperties;

    public PoolShiftSlotCleanupService(
        PoolShiftSlotJpaDao slotDao,
        ShiftReservationJpaDao reservationDao,
        ShiftReservationEventJpaDao eventDao,
        ShiftsProperties shiftsProperties
    ) {
        this.slotDao = slotDao;
        this.reservationDao = reservationDao;
        this.eventDao = eventDao;
        this.shiftsProperties = shiftsProperties;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void onStartup() {
        if (!shiftsProperties.isCleanupDuplicatesOnStartup()) {
            return;
        }
        int removed = removeExactDuplicateSlots();
        if (removed > 0) {
            log.info("Limpieza de franjas duplicadas: {} slot(s) eliminados", removed);
        }
    }

    @Transactional
    public int removeExactDuplicateSlots() {
        List<PoolShiftSlot> all = slotDao.findAllOrderedById();
        Map<String, List<PoolShiftSlot>> groups = new LinkedHashMap<>();
        for (PoolShiftSlot slot : all) {
            if (!Boolean.TRUE.equals(slot.getActive())) {
                continue;
            }
            groups.computeIfAbsent(exactDuplicateKey(slot), k -> new ArrayList<>()).add(slot);
        }

        int removed = 0;
        for (List<PoolShiftSlot> duplicates : groups.values()) {
            if (duplicates.size() <= 1) {
                continue;
            }
            duplicates.sort(Comparator.comparing(PoolShiftSlot::getId));
            for (int i = 1; i < duplicates.size(); i++) {
                PoolShiftSlot duplicate = duplicates.get(i);
                reservationDao.deleteAllBySlotId(duplicate.getId());
                duplicate.setActive(false);
                slotDao.merge(duplicate);
                removed++;
            }
        }
        return removed;
    }

    static String exactDuplicateKey(PoolShiftSlot slot) {
        String label = slot.getLabel() != null ? slot.getLabel().trim() : "";
        return slot.getPool().getId()
            + "|"
            + (slot.getDayOfWeek() != null ? slot.getDayOfWeek().name() : "")
            + "|"
            + (slot.getLocalDate() != null ? slot.getLocalDate() : "")
            + "|"
            + slot.getStartTime()
            + "|"
            + slot.getEndTime()
            + "|"
            + label
            + "|"
            + slot.getMaxMotorcycles();
    }
}
