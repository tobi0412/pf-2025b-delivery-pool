package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolJoinRequestCompleteDTO;
import ar.edu.itba.backend.dto.PoolJoinRequestCreateDTO;
import ar.edu.itba.backend.dto.PoolJoinRequestResolveDTO;
import ar.edu.itba.backend.dto.PoolShiftSlotCreateDTO;
import ar.edu.itba.backend.dto.ShiftReservationRequestDTO;
import ar.edu.itba.backend.model.PoolJoinRequestStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.PoolJoinRequestService;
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
class PoolJoinRequestRiderCompleteIntegrationTest {

    private static final String RIDER_SUB = "join-complete-rider-sub";
    private static final String ADMIN_SUB = "join-complete-admin-sub";

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolJoinRequestService joinRequestService;

    @Autowired
    private PoolShiftSlotService poolShiftSlotService;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void riderPendingAcceptedCompleteSetsPoolId() {
        var scenario = fixture.seedLoneRiderNearPool();
        linkRiderAuth(scenario.riderId());
        linkAdminAuth(scenario.businessId());
        entityManager.flush();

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

        var created = joinRequestService.create(
            scenario.poolId(),
            new PoolJoinRequestCreateDTO(null, null, "1", true),
            riderAuth()
        );
        assertEquals(PoolJoinRequestStatus.PENDING.name(), created.status());

        var accepted = joinRequestService.resolve(
            scenario.poolId(),
            created.id(),
            new PoolJoinRequestResolveDTO("APPROVED", null),
            adminAuth()
        );
        assertEquals(PoolJoinRequestStatus.ACCEPTED.name(), accepted.status());

        Rider beforeComplete = riderDao.findById(scenario.riderId()).orElseThrow();
        assertNull(beforeComplete.getPool());

        LocalDate wednesday = nextWednesday();
        var completed = joinRequestService.completeRiderJoin(
            scenario.poolId(),
            created.id(),
            new PoolJoinRequestCompleteDTO(
                List.of(new ShiftReservationRequestDTO(slot.id()))
            ),
            riderAuth()
        );
        assertEquals(PoolJoinRequestStatus.APPROVED.name(), completed.status());

        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        assertNotNull(rider.getPool());
        assertEquals(scenario.poolId(), rider.getPool().getId());
    }

    private void linkRiderAuth(long riderId) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        rider.setAuthUserId(RIDER_SUB);
        entityManager.merge(rider);
    }

    private void linkAdminAuth(long businessId) {
        var business = entityManager.find(ar.edu.itba.backend.model.Business.class, businessId);
        business.getPool().setAdminAuthUserId(ADMIN_SUB);
        var profile = new ar.edu.itba.backend.model.AdminProfile();
        profile.setAuthUserId(ADMIN_SUB);
        profile.setEmail("join-complete-admin@test.local");
        profile.setName("Join Complete Admin");
        entityManager.persist(profile);
        entityManager.merge(business.getPool());
    }

    private static LocalDate nextWednesday() {
        LocalDate d = LocalDate.now().plusDays(1);
        while (d.getDayOfWeek() != DayOfWeek.WEDNESDAY) {
            d = d.plusDays(1);
        }
        return d;
    }

    private static UsernamePasswordAuthenticationToken riderAuth() {
        return new UsernamePasswordAuthenticationToken(
            RIDER_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_RIDER"))
        );
    }

    private static UsernamePasswordAuthenticationToken adminAuth() {
        return new UsernamePasswordAuthenticationToken(
            ADMIN_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );
    }
}
