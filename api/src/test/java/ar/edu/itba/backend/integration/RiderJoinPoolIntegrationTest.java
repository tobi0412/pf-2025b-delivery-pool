package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.dto.RiderJoinPoolDTO;
import ar.edu.itba.backend.dto.ShiftReservationCreateDTO;
import ar.edu.itba.backend.dto.ShiftReservationRequestDTO;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.PoolService;
import ar.edu.itba.backend.service.PoolShiftSlotService;
import ar.edu.itba.backend.service.RiderService;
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
class RiderJoinPoolIntegrationTest {

    private static final String RIDER_SUB = "join-pool-rider-sub";

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolService poolService;

    @Autowired
    private PoolShiftSlotService poolShiftSlotService;

    @Autowired
    private RiderService riderService;

    @Autowired
    private ShiftReservationService shiftReservationService;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void riderJoinsPoolWithReservations() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        Rider riderBefore = riderDao.findById(scenario.riderId()).orElseThrow();
        riderBefore.setPool(null);
        linkRiderAuth(scenario.riderId());

        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(
                DayOfWeek.WEDNESDAY,
                null,
                LocalTime.of(12, 0),
                LocalTime.of(14, 0),
                "MID",
                2,
                true
            )
        );
        entityManager.flush();

        var invite = poolService.createInvitation(
            scenario.poolId(),
            PoolInviteeType.RIDER,
            null,
            adminAuth()
        );

        LocalDate wednesday = nextWednesday();
        riderService.joinPool(
            new RiderJoinPoolDTO(
                invite.token(),
                List.of(new ShiftReservationRequestDTO(slot.id())),
                "1",
                true
            ),
            riderAuth()
        );
        entityManager.flush();

        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        assertNotNull(rider.getPool());
        assertEquals(scenario.poolId(), rider.getPool().getId());

        Pool pool = poolDao.findById(scenario.poolId()).orElseThrow();
        if (pool.getCashLimitDefault() != null) {
            assertEquals(0, pool.getCashLimitDefault().compareTo(rider.getCashLimit()));
        }

        var reservations = shiftReservationService.listUpcomingForRider(scenario.riderId());
        assertEquals(1, reservations.size());
        assertEquals(slot.id(), reservations.get(0).slotId());
        assertEquals(wednesday, reservations.get(0).serviceDate());
    }

    @Test
    void riderJoinAfterCancelCreatesNewReservation() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        Rider riderBefore = riderDao.findById(scenario.riderId()).orElseThrow();
        riderBefore.setPool(entityManager.getReference(
            ar.edu.itba.backend.model.Pool.class,
            scenario.poolId()
        ));
        linkRiderAuth(scenario.riderId());

        var slot = poolShiftSlotService.create(
            scenario.poolId(),
            new PoolShiftSlotCreateDTO(
                DayOfWeek.THURSDAY,
                null,
                LocalTime.of(9, 0),
                LocalTime.of(11, 0),
                "AM",
                2,
                true
            )
        );
        entityManager.flush();

        LocalDate thursday = LocalDate.now().plusDays(1);
        while (thursday.getDayOfWeek() != DayOfWeek.THURSDAY) {
            thursday = thursday.plusDays(1);
        }

        var adminAuth = adminAuth();
        var cancelled = shiftReservationService.create(
            scenario.poolId(),
            new ShiftReservationCreateDTO(scenario.riderId(), slot.id()),
            adminAuth
        );
        shiftReservationService.cancel(cancelled.id(), adminAuth);
        riderBefore.setPool(null);
        entityManager.merge(riderBefore);
        entityManager.flush();

        var invite = poolService.createInvitation(
            scenario.poolId(),
            PoolInviteeType.RIDER,
            null,
            adminAuth
        );

        riderService.joinPool(
            new RiderJoinPoolDTO(
                invite.token(),
                List.of(new ShiftReservationRequestDTO(slot.id())),
                "1",
                true
            ),
            riderAuth()
        );
        entityManager.flush();

        var reservations = shiftReservationService.listUpcomingForRider(scenario.riderId());
        assertEquals(1, reservations.size());
        assertNotEquals(cancelled.id(), reservations.get(0).id());
    }

    private void linkRiderAuth(long riderId) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        rider.setAuthUserId(RIDER_SUB);
        entityManager.merge(rider);
    }

    private static LocalDate nextWednesday() {
        LocalDate d = LocalDate.now().plusDays(1);
        while (d.getDayOfWeek() != DayOfWeek.WEDNESDAY) {
            d = d.plusDays(1);
        }
        return d;
    }

    private static UsernamePasswordAuthenticationToken adminAuth() {
        return new UsernamePasswordAuthenticationToken(
            PlanningIntegrationFixture.DEFAULT_ADMIN_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );
    }

    private static UsernamePasswordAuthenticationToken riderAuth() {
        return new UsernamePasswordAuthenticationToken(
            RIDER_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_RIDER"))
        );
    }
}
