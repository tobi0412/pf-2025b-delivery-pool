package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.dto.ShiftBookingCreateDTO;
import ar.edu.itba.backend.exception.SlotFullException;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.ShiftBookingStatus;
import ar.edu.itba.backend.model.VehicleType;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.PoolShiftSlotService;
import ar.edu.itba.backend.service.RiderShiftBookingService;
import ar.edu.itba.backend.shifts.config.ShiftsProperties;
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
class ShiftBookingIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolShiftSlotService poolShiftSlotService;

    @Autowired
    private RiderShiftBookingService riderShiftBookingService;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private ShiftsProperties shiftsProperties;

    @Autowired
    private EntityManager entityManager;

    @Test
    void twoRidersBookSameSlotThirdGetsSlotFull() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var slot = poolShiftSlotService.create(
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
        Rider r2 = fixture.addSecondRider(scenario.poolId(), PlanningIntegrationFixture.POOL_LAT, PlanningIntegrationFixture.POOL_LON);
        Rider r3 = addThirdRider(scenario.poolId());
        entityManager.flush();

        LocalDate monday = nextMonday();
        var adminAuth = auth("admin-sub", "ROLE_ADMIN");

        riderShiftBookingService.create(
            scenario.poolId(),
            new ShiftBookingCreateDTO(scenario.riderId(), slot.id(), monday),
            adminAuth
        );
        riderShiftBookingService.create(
            scenario.poolId(),
            new ShiftBookingCreateDTO(r2.getId(), slot.id(), monday),
            adminAuth
        );

        assertThrows(
            SlotFullException.class,
            () -> riderShiftBookingService.create(
                scenario.poolId(),
                new ShiftBookingCreateDTO(r3.getId(), slot.id(), monday),
                adminAuth
            )
        );
    }

    @Test
    void cancelWithEnoughNoticeFreesSpot() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(
                DayOfWeek.FRIDAY,
                null,
                LocalTime.of(18, 0),
                LocalTime.of(20, 0),
                null,
                1,
                true
            )
        );
        entityManager.flush();

        LocalDate farFriday = LocalDate.now().plusDays(14);
        while (farFriday.getDayOfWeek() != DayOfWeek.FRIDAY) {
            farFriday = farFriday.plusDays(1);
        }

        var adminAuth = auth("admin-sub", "ROLE_ADMIN");
        var created = riderShiftBookingService.create(
            scenario.poolId(),
            new ShiftBookingCreateDTO(scenario.riderId(), slot.id(), farFriday),
            adminAuth
        );

        var cancelled = riderShiftBookingService.cancel(created.id(), adminAuth);
        assertEquals(ShiftBookingStatus.CANCELLED, cancelled.status());
        assertFalse(cancelled.lateCancel());

        var availability = riderShiftBookingService.availability(
            scenario.poolId(),
            farFriday,
            farFriday,
            null
        );
        assertTrue(availability.stream().anyMatch(a -> a.slotId() == slot.id() && a.spotsRemaining() > 0));
    }

    @Test
    void availabilityListsOnlyOpenSlots() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var slot = poolShiftSlotService.create(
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
        entityManager.flush();

        LocalDate tuesday = nextTuesday();
        var adminAuth = auth("admin-sub", "ROLE_ADMIN");
        riderShiftBookingService.create(
            scenario.poolId(),
            new ShiftBookingCreateDTO(scenario.riderId(), slot.id(), tuesday),
            adminAuth
        );

        var availability = riderShiftBookingService.availability(
            scenario.poolId(),
            tuesday,
            tuesday,
            null
        );
        assertTrue(availability.stream().noneMatch(a -> a.slotId() == slot.id()));
    }

    @Test
    void createRejectsExactDuplicateWeeklySlot() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(
                DayOfWeek.THURSDAY,
                null,
                LocalTime.of(10, 0),
                LocalTime.of(12, 0),
                "Motos fijo",
                1,
                true
            )
        );
        assertThrows(
            ar.edu.itba.backend.exception.ConflictException.class,
            () -> poolShiftSlotService.create(
                scenario.poolId(),
                new PoolShiftSlotCreateDTO(
                    DayOfWeek.THURSDAY,
                    null,
                    LocalTime.of(10, 0),
                    LocalTime.of(12, 0),
                    "Motos fijo",
                    1,
                    true
                )
            )
        );
    }

    @Test
    void createAllowsSameScheduleWithDifferentLabel() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(
                DayOfWeek.THURSDAY,
                null,
                LocalTime.of(10, 0),
                LocalTime.of(12, 0),
                "Motos fijo",
                1,
                true
            )
        );
        var second = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(
                DayOfWeek.THURSDAY,
                null,
                LocalTime.of(10, 0),
                LocalTime.of(12, 0),
                "Motos temporada alta",
                1,
                true
            )
        );
        assertNotNull(second.id());
    }

    private Rider addThirdRider(long poolId) {
        var pool = poolDao.findById(poolId).orElseThrow();
        Rider rider = new Rider();
        rider.setFirstName("Carlos");
        rider.setSurname("Rider");
        rider.setEmail("carlos-rider-it@test.local");
        rider.setPhone("666");
        rider.setIdentification("IT-3");
        rider.setType(VehicleType.BIKE);
        rider.setLicensePlate("IT003");
        rider.setAvailable(true);
        rider.setActive(true);
        rider.setPool(pool);
        riderDao.create(rider);
        return rider;
    }

    private static LocalDate nextMonday() {
        LocalDate d = LocalDate.now().plusDays(1);
        while (d.getDayOfWeek() != DayOfWeek.MONDAY) {
            d = d.plusDays(1);
        }
        return d;
    }

    private static LocalDate nextTuesday() {
        LocalDate d = LocalDate.now().plusDays(1);
        while (d.getDayOfWeek() != DayOfWeek.TUESDAY) {
            d = d.plusDays(1);
        }
        return d;
    }

    private static UsernamePasswordAuthenticationToken auth(String sub, String role) {
        return new UsernamePasswordAuthenticationToken(
            sub,
            null,
            List.of(new SimpleGrantedAuthority(role))
        );
    }
}
