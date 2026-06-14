package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolShiftSlotPatchDTO;
import ar.edu.itba.backend.integration.PlanningIntegrationFixture;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.service.PoolShiftSlotService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.LocalTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PoolShiftSlotServiceExtendedIntegrationTest {

    @Autowired
    private PoolShiftSlotService poolShiftSlotService;

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void patchSlot_updatesCapacityAndDelete() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        Pool pool = poolDao.findById(scenario.poolId()).orElseThrow();
        pool.setAdminAuthUserId(PlanningIntegrationFixture.DEFAULT_ADMIN_SUB);
        entityManager.merge(pool);
        entityManager.flush();

        var created = poolShiftSlotService.create(
            scenario.poolId(),
            new ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO(
                DayOfWeek.TUESDAY,
                null,
                LocalTime.of(10, 0),
                LocalTime.of(12, 0),
                "LUNCH",
                2,
                true
            )
        );

        var patched = poolShiftSlotService.patch(
            created.id(),
            new PoolShiftSlotPatchDTO(null, null, null, null, null, 5, null)
        );
        assertEquals(5, patched.maxMotorcycles());

        poolShiftSlotService.delete(created.id());
        var slots = poolShiftSlotService.listByPool(scenario.poolId());
        var deleted = slots.stream().filter(s -> s.id() == created.id()).findFirst();
        org.junit.jupiter.api.Assertions.assertTrue(deleted.isPresent());
        org.junit.jupiter.api.Assertions.assertFalse(deleted.get().active());
    }
}
