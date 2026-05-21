package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.dto.RiderJoinPoolDTO;
import ar.edu.itba.backend.dto.ShiftBookingRequestDTO;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.PoolService;
import ar.edu.itba.backend.service.PoolShiftSlotService;
import ar.edu.itba.backend.service.RiderService;
import ar.edu.itba.backend.service.RiderShiftBookingService;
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
    private RiderShiftBookingService riderShiftBookingService;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void riderJoinsPoolWithBookings() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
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
                List.of(new ShiftBookingRequestDTO(slot.id(), wednesday)),
                "1",
                true
            ),
            riderAuth()
        );
        entityManager.flush();

        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        assertNotNull(rider.getPool());
        assertEquals(scenario.poolId(), rider.getPool().getId());

        var bookings = riderShiftBookingService.listUpcomingForRider(scenario.riderId());
        assertEquals(1, bookings.size());
        assertEquals(slot.id(), bookings.get(0).slotId());
        assertEquals(wednesday, bookings.get(0).serviceDate());
    }

    @Test
    void riderJoinReactivatesCancelledBookingForSameSlot() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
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
        var cancelled = riderShiftBookingService.create(
            scenario.poolId(),
            new ar.edu.itba.backend.dto.ShiftBookingCreateDTO(scenario.riderId(), slot.id(), thursday),
            adminAuth
        );
        riderShiftBookingService.cancel(cancelled.id(), adminAuth);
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
                List.of(new ShiftBookingRequestDTO(slot.id(), thursday)),
                "1",
                true
            ),
            riderAuth()
        );
        entityManager.flush();

        var bookings = riderShiftBookingService.listUpcomingForRider(scenario.riderId());
        assertEquals(1, bookings.size());
        assertEquals(cancelled.id(), bookings.get(0).id());
        assertEquals(ar.edu.itba.backend.model.ShiftBookingStatus.BOOKED, bookings.get(0).status());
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
            "pool-admin",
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
