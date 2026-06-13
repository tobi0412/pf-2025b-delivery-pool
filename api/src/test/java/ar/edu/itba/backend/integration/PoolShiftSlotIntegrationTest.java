package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotPatchDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.security.PoolAuthorization;
import ar.edu.itba.backend.service.PoolShiftSlotService;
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
class PoolShiftSlotIntegrationTest {

    private static final String POOL_ADMIN_SUB = "shift-slot-admin-sub";
    private static final String POOL_MEMBER_SUB = "shift-slot-member-sub";
    private static final String OUTSIDER_SUB = "shift-slot-outsider-sub";

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolShiftSlotService poolShiftSlotService;

    @Autowired
    private PoolAuthorization poolAuthorization;

    @Autowired
    private EntityManager entityManager;

    @Test
    void adminCreatesSlotAndLists() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        linkAuth(scenario.businessId(), POOL_ADMIN_SUB);
        entityManager.flush();

        var created = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(
                DayOfWeek.MONDAY,
                null,
                LocalTime.of(12, 0),
                LocalTime.of(14, 0),
                "LUNCH",
                2,
                true
            )
        );

        assertEquals(DayOfWeek.MONDAY, created.dayOfWeek());
        assertEquals(LocalTime.of(12, 0), created.startTime());
        assertEquals(2, created.maxMotorcycles());
        assertTrue(created.active());

        var list = poolShiftSlotService.listByPool(scenario.poolId());
        assertEquals(1, list.size());
        assertEquals(created.id(), list.get(0).id());
    }

    @Test
    void deleteSlotWithoutBookingsDeactivatesIt() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        var created = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(
                DayOfWeek.THURSDAY,
                null,
                LocalTime.of(15, 0),
                LocalTime.of(17, 0),
                null,
                2,
                true
            )
        );

        poolShiftSlotService.delete(created.id());

        var listed = poolShiftSlotService.listByPool(scenario.poolId());
        assertEquals(1, listed.size());
        assertFalse(listed.getFirst().active());
    }

    @Test
    void patchDeactivatesSlot() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        var created = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(
                DayOfWeek.TUESDAY,
                null,
                LocalTime.of(10, 0),
                LocalTime.of(12, 0),
                null,
                1,
                true
            )
        );

        var patched = poolShiftSlotService.patch(
            created.id(),
            new PoolShiftSlotPatchDTO(null, null, null, null, null, null, false)
        );

        assertFalse(patched.active());
    }

    @Test
    void rejectsScheduleWithoutDayOrDate() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        assertThrows(
            IllegalArgumentException.class,
            () -> poolShiftSlotService.create(
                scenario.poolId(),
                new PoolShiftSlotCreateDTO(
                    null,
                    null,
                    LocalTime.of(9, 0),
                    LocalTime.of(11, 0),
                    null,
                    1,
                    true
                )
            )
        );
    }

    @Test
    void rejectsDateSpecificExtraWithout48HoursNotice() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();

        assertThrows(
            ar.edu.itba.backend.exception.ConflictException.class,
            () -> poolShiftSlotService.create(
                scenario.poolId(),
                new PoolShiftSlotCreateDTO(
                    null,
                    LocalDate.now().plusDays(1),
                    LocalTime.of(9, 0),
                    LocalTime.of(11, 0),
                    "Refuerzo",
                    1,
                    true
                )
            )
        );
    }

    @Test
    void allowsOvernightWeeklySlot() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();

        var created = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(
                DayOfWeek.TUESDAY,
                null,
                LocalTime.of(20, 0),
                LocalTime.of(2, 0),
                "Noche",
                1,
                true
            )
        );

        assertEquals(DayOfWeek.TUESDAY, created.dayOfWeek());
        assertEquals(LocalTime.of(2, 0), created.endTime());
    }

    @Test
    void listUnknownPoolThrowsNotFound() {
        assertThrows(NotFoundException.class, () -> poolShiftSlotService.listByPool(999_999L));
    }

    @Test
    void poolAdminCanManageShiftSlot() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        linkAuth(scenario.businessId(), POOL_ADMIN_SUB);
        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(
                DayOfWeek.WEDNESDAY,
                null,
                LocalTime.of(18, 0),
                LocalTime.of(20, 0),
                null,
                3,
                true
            )
        );
        entityManager.flush();

        var adminAuth = auth(POOL_ADMIN_SUB, "ROLE_ADMIN");
        assertTrue(poolAuthorization.canUpdatePool(adminAuth, scenario.poolId()));
        assertTrue(poolAuthorization.canViewPoolRoster(adminAuth, scenario.poolId()));
        assertTrue(poolAuthorization.canManageShiftSlot(adminAuth, slot.id()));
    }

    @Test
    void poolMemberCanViewButNotManageSlots() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        linkAuth(scenario.businessId(), POOL_ADMIN_SUB);
        long memberBizId = addMemberBusiness(scenario.poolId());
        linkAuth(memberBizId, POOL_MEMBER_SUB);

        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(
                DayOfWeek.FRIDAY,
                null,
                LocalTime.of(12, 0),
                LocalTime.of(14, 0),
                null,
                2,
                true
            )
        );
        entityManager.flush();

        var memberAuth = auth(POOL_MEMBER_SUB, "ROLE_BUSINESS");
        assertTrue(poolAuthorization.canViewPoolRoster(memberAuth, scenario.poolId()));
        assertFalse(poolAuthorization.canUpdatePool(memberAuth, scenario.poolId()));
        assertFalse(poolAuthorization.canManageShiftSlot(memberAuth, slot.id()));
    }

    @Test
    void outsiderCannotViewOrManagePoolSlots() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        linkAuth(scenario.businessId(), POOL_ADMIN_SUB);
        long outsiderBizId = addOutsiderBusiness();
        linkAuth(outsiderBizId, OUTSIDER_SUB);

        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(
                DayOfWeek.SATURDAY,
                null,
                LocalTime.of(19, 0),
                LocalTime.of(21, 0),
                null,
                2,
                true
            )
        );
        entityManager.flush();

        var outsiderAuth = auth(OUTSIDER_SUB, "ROLE_BUSINESS");
        assertFalse(poolAuthorization.canViewPoolRoster(outsiderAuth, scenario.poolId()));
        assertFalse(poolAuthorization.canUpdatePool(outsiderAuth, scenario.poolId()));
        assertFalse(poolAuthorization.canManageShiftSlot(outsiderAuth, slot.id()));
    }

    private long addMemberBusiness(long poolId) {
        Pool pool = entityManager.find(Pool.class, poolId);
        Business member = new Business("Miembro IT", "member@it.test", "777", "Av Miembro 1");
        member.setActive(true);
        member.setPool(pool);
        entityManager.persist(member);
        return member.getId();
    }

    private long addOutsiderBusiness() {
        Business outsider = new Business("Externo IT", "out@it.test", "888", "Av Externo 1");
        outsider.setActive(true);
        entityManager.persist(outsider);
        return outsider.getId();
    }

    private void linkAuth(long businessId, String sub) {
        Business business = entityManager.find(Business.class, businessId);
        business.setAuthUserId(sub);
        if (POOL_ADMIN_SUB.equals(sub) && business.getPool() != null) {
            business.getPool().setAdminAuthUserId(sub);
            entityManager.merge(business.getPool());
        }
        entityManager.merge(business);
    }

    private static UsernamePasswordAuthenticationToken auth(String sub, String role) {
        return new UsernamePasswordAuthenticationToken(
            sub,
            null,
            List.of(new SimpleGrantedAuthority(role))
        );
    }
}
