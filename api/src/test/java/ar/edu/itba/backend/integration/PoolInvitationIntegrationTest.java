package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.RiderJoinPoolDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.PoolInviteeType;
import ar.edu.itba.backend.persistence.PoolInvitationJpaDao;
import ar.edu.itba.backend.service.PoolInvitationService;
import ar.edu.itba.backend.service.PoolService;
import ar.edu.itba.backend.service.RiderService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PoolInvitationIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolService poolService;

    @Autowired
    private PoolInvitationService poolInvitationService;

    @Autowired
    private PoolInvitationJpaDao poolInvitationJpaDao;

    @Autowired
    private RiderService riderService;

    @Autowired
    private EntityManager entityManager;

    @Test
    void preview_rejectsConsumedInvitation() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var invite = poolService.createInvitation(
            scenario.poolId(),
            PoolInviteeType.BUSINESS,
            null,
            adminAuth()
        );
        poolInvitationService.consume(poolInvitationService.loadValidForBusinessJoin(invite.token()));

        assertThrows(IllegalArgumentException.class, () -> poolService.joinPreview(invite.token()));
    }

    @Test
    void preview_rejectsExpiredInvitation() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var invite = poolService.createInvitation(
            scenario.poolId(),
            PoolInviteeType.RIDER,
            null,
            adminAuth()
        );
        var inv = poolInvitationJpaDao.findByToken(invite.token()).orElseThrow();
        inv.setExpiresAt(LocalDateTime.now().minusMinutes(1));
        poolInvitationJpaDao.merge(inv);
        entityManager.flush();

        assertThrows(IllegalArgumentException.class, () -> poolService.joinPreview(invite.token()));
    }

    @Test
    void businessJoin_rejectsRiderInvitation() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var invite = poolService.createInvitation(
            scenario.poolId(),
            PoolInviteeType.RIDER,
            null,
            adminAuth()
        );

        var ex = assertThrows(
            IllegalArgumentException.class,
            () -> poolInvitationService.loadValidForBusinessJoin(invite.token())
        );
        assertTrue(ex.getMessage().contains("repartidores"));
    }

    @Test
    void riderJoin_rejectsBusinessInvitation() {
        var scenario = fixture.seedPoolWithRiderAndBusinessWithoutCheckIn();
        var rider = entityManager.find(ar.edu.itba.backend.model.Rider.class, scenario.riderId());
        rider.setPool(null);
        rider.setAuthUserId("invite-rider-sub");
        entityManager.merge(rider);
        entityManager.flush();

        var invite = poolService.createInvitation(
            scenario.poolId(),
            PoolInviteeType.BUSINESS,
            null,
            adminAuth()
        );

        var ex = assertThrows(
            IllegalArgumentException.class,
            () -> riderService.joinPool(
                new RiderJoinPoolDTO(invite.token(), List.of(), "1", true),
                riderAuth("invite-rider-sub")
            )
        );
        assertTrue(ex.getMessage().contains("comercios"));
    }

    @Test
    void preview_unknownTokenNotFound() {
        assertThrows(NotFoundException.class, () -> poolService.joinPreview("no-such-token"));
    }

    private static UsernamePasswordAuthenticationToken adminAuth() {
        return new UsernamePasswordAuthenticationToken(
            PlanningIntegrationFixture.DEFAULT_ADMIN_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );
    }

    private static UsernamePasswordAuthenticationToken riderAuth(String sub) {
        return new UsernamePasswordAuthenticationToken(
            sub,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_RIDER"))
        );
    }
}
