package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.PoolJoinRequestCreateDTO;
import ar.edu.itba.backend.dto.PoolJoinRequestResolveDTO;
import ar.edu.itba.backend.exception.ConflictException;
import ar.edu.itba.backend.model.AdminProfile;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.PoolJoinRequestStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.PoolJoinRequestService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PoolJoinRequestIntegrationTest {

    private static final String RIDER_SUB = "join-req-rider-sub";
    private static final String BIZ_SUB = "join-req-biz-sub";
    private static final String ADMIN_SUB = "join-req-admin-sub";

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolJoinRequestService joinRequestService;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private PoolJpaDao poolDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void riderCreatesPendingRequest() {
        var scenario = fixture.seedLoneRiderNearPool();
        linkRiderAuth(scenario.riderId());
        entityManager.flush();

        var dto = joinRequestService.create(
            scenario.poolId(),
            new PoolJoinRequestCreateDTO(null, "Hola", "1", true),
            riderAuth()
        );

        assertEquals(PoolJoinRequestStatus.PENDING.name(), dto.status());
    }

    @Test
    void businessApproveJoinsPoolDirectly() {
        var scenario = fixture.seedLoneRiderNearPool();
        Business outsider = fixture.addOutsiderBusinessNearPool(
            PlanningIntegrationFixture.POOL_LAT + 0.001,
            PlanningIntegrationFixture.POOL_LON + 0.001
        );
        outsider.setAuthUserId(BIZ_SUB);
        entityManager.merge(outsider);
        linkAdminAuth(scenario.businessId());
        entityManager.flush();

        var created = joinRequestService.create(
            scenario.poolId(),
            new PoolJoinRequestCreateDTO(outsider.getId(), null, "1", true),
            businessAuth(BIZ_SUB)
        );
        assertEquals(PoolJoinRequestStatus.PENDING.name(), created.status());

        var resolved = joinRequestService.resolve(
            scenario.poolId(),
            created.id(),
            new PoolJoinRequestResolveDTO("APPROVED", null),
            adminAuth()
        );
        assertEquals(PoolJoinRequestStatus.APPROVED.name(), resolved.status());

        Business refreshed = businessDao.findById(outsider.getId()).orElseThrow();
        assertNotNull(refreshed.getPool());
        assertEquals(scenario.poolId(), refreshed.getPool().getId());
    }

    @Test
    void autoRejectWhenPoolFull() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        Pool pool = poolDao.findById(scenario.poolId()).orElseThrow();
        pool.setOpenForRequests(true);
        pool.setMaxRiders(1);
        poolDao.merge(pool);

        Rider outsider = fixture.addSecondRider(scenario.poolId(), PlanningIntegrationFixture.POOL_LAT, PlanningIntegrationFixture.POOL_LON);
        outsider.setPool(null);
        entityManager.merge(outsider);
        linkRiderAuth(outsider.getId());
        entityManager.flush();

        var dto = joinRequestService.create(
            scenario.poolId(),
            new PoolJoinRequestCreateDTO(null, null, "1", true),
            riderAuth()
        );
        assertEquals(PoolJoinRequestStatus.AUTO_REJECTED.name(), dto.status());
    }

    @Test
    void duplicatePendingRejected() {
        var scenario = fixture.seedLoneRiderNearPool();
        linkRiderAuth(scenario.riderId());
        entityManager.flush();

        joinRequestService.create(
            scenario.poolId(),
            new PoolJoinRequestCreateDTO(null, null, "1", true),
            riderAuth()
        );

        assertThrows(
            ConflictException.class,
            () -> joinRequestService.create(
                scenario.poolId(),
                new PoolJoinRequestCreateDTO(null, null, "1", true),
                riderAuth()
            )
        );
    }

    @Test
    void geofenceRejectsRiderOutsideRadius() {
        var scenario = fixture.seedLoneRiderNearPool();
        Rider rider = riderDao.findById(scenario.riderId()).orElseThrow();
        rider.setLatitude(PlanningIntegrationFixture.POOL_LAT + 5.0);
        rider.setLongitude(PlanningIntegrationFixture.POOL_LON + 5.0);
        entityManager.merge(rider);
        linkRiderAuth(scenario.riderId());
        entityManager.flush();

        assertThrows(
            IllegalArgumentException.class,
            () -> joinRequestService.create(
                scenario.poolId(),
                new PoolJoinRequestCreateDTO(null, null, "1", true),
                riderAuth()
            )
        );
    }

    private void linkRiderAuth(long riderId) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        rider.setAuthUserId(RIDER_SUB);
        entityManager.merge(rider);
    }

    private void linkAdminAuth(long businessId) {
        Business business = businessDao.findById(businessId).orElseThrow();
        business.getPool().setAdminAuthUserId(ADMIN_SUB);
        AdminProfile profile = new AdminProfile();
        profile.setAuthUserId(ADMIN_SUB);
        profile.setEmail("join-req-admin@test.local");
        profile.setName("Join Admin");
        entityManager.persist(profile);
        entityManager.merge(business.getPool());
    }

    private static UsernamePasswordAuthenticationToken riderAuth() {
        return new UsernamePasswordAuthenticationToken(
            RIDER_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_RIDER"))
        );
    }

    private static UsernamePasswordAuthenticationToken businessAuth(String sub) {
        return new UsernamePasswordAuthenticationToken(
            sub,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_BUSINESS"))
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
