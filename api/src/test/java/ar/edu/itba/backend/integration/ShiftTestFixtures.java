package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.ShiftReservationCreateDTO;
import ar.edu.itba.backend.model.ShiftReservationEvent;
import ar.edu.itba.backend.model.ShiftReservationEventType;
import ar.edu.itba.backend.persistence.ShiftReservationEventJpaDao;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

@Component
public class ShiftTestFixtures {

    private final ShiftReservationEventJpaDao eventDao;
    private final EntityManager entityManager;

    public ShiftTestFixtures(ShiftReservationEventJpaDao eventDao, EntityManager entityManager) {
        this.eventDao = eventDao;
        this.entityManager = entityManager;
    }

    public void addCompletedShiftEvent(
        long riderId,
        long slotId,
        LocalDate serviceDate,
        LocalTime start,
        LocalTime end
    ) {
        ShiftReservationEvent event = new ShiftReservationEvent();
        event.setRider(entityManager.getReference(ar.edu.itba.backend.model.Rider.class, riderId));
        event.setSlot(entityManager.getReference(ar.edu.itba.backend.model.PoolShiftSlot.class, slotId));
        event.setServiceDate(serviceDate);
        event.setEventType(ShiftReservationEventType.COMPLETED);
        event.setOccurredAt(LocalDateTime.of(serviceDate, end));
        eventDao.save(event);
    }
}
