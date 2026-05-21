package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.dto.ShiftReservationCreateDTO;
import ar.edu.itba.backend.model.PoolShiftSlot;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.PoolShiftSlotJpaDao;
import ar.edu.itba.backend.service.PoolShiftSlotCleanupService;
import ar.edu.itba.backend.service.PoolShiftSlotService;
import ar.edu.itba.backend.service.ShiftReservationService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PoolShiftSlotCleanupIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolShiftSlotService poolShiftSlotService;

    @Autowired
    private PoolShiftSlotCleanupService cleanupService;

    @Autowired
    private PoolShiftSlotJpaDao slotDao;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private ShiftReservationService shiftReservationService;

    @Autowired
    private EntityManager entityManager;

    @Test
    void removesExactDuplicateSlotsAndBookings() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var first = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(
                DayOfWeek.MONDAY,
                null,
                LocalTime.of(12, 0),
                LocalTime.of(14, 0),
                "Almuerzo",
                2,
                true
            )
        );
        var pool = poolDao.findById(scenario.poolId()).orElseThrow();
        PoolShiftSlot duplicate = new PoolShiftSlot();
        duplicate.setPool(pool);
        duplicate.setDayOfWeek(DayOfWeek.MONDAY);
        duplicate.setStartTime(LocalTime.of(12, 0));
        duplicate.setEndTime(LocalTime.of(14, 0));
        duplicate.setLabel("Almuerzo");
        duplicate.setMaxMotorcycles(2);
        duplicate.setActive(true);
        slotDao.save(duplicate);
        entityManager.flush();

        LocalDate monday = LocalDate.now().plusDays(1);
        while (monday.getDayOfWeek() != DayOfWeek.MONDAY) {
            monday = monday.plusDays(1);
        }
        var adminAuth = new UsernamePasswordAuthenticationToken(
            "admin-sub",
            null,
            List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );
        shiftReservationService.create(
            scenario.poolId(),
            new ShiftReservationCreateDTO(scenario.riderId(), duplicate.getId(), monday),
            adminAuth
        );
        entityManager.flush();
        entityManager.clear();

        int removed = cleanupService.removeExactDuplicateSlots();
        assertEquals(1, removed);
        assertTrue(slotDao.findById(first.id()).isPresent());
        assertTrue(slotDao.findById(duplicate.getId()).isEmpty());
    }
}
