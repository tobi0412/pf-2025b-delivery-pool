package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.AdminProfilePatchDTO;
import ar.edu.itba.backend.dto.PayoutDetailsPatchDTO;
import ar.edu.itba.backend.model.AdminProfile;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import ar.edu.itba.backend.service.AdminProfileService;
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

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PayoutDetailsIntegrationTest {

    private static final String ADMIN_SUB = "payout-admin-sub";
    private static final String RIDER_SUB = "payout-rider-sub";
    private static final String CBU = "0170077120000004705445";

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private AdminProfileService adminProfileService;

    @Autowired
    private RiderService riderService;

    @Autowired
    private PoolService poolService;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private RiderJpaDao riderDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void adminPatchCreatesProfileWhenRegistrationDataIsMissing() {
        var profile = adminProfileService.patch(
            "missing-admin-profile-sub",
            "missing-admin-profile@test.local",
            new AdminProfilePatchDTO("Admin Nuevo", CBU, "admin.nuevo")
        );

        assertEquals("missing-admin-profile-sub", profile.authUserId());
        assertEquals("missing-admin-profile@test.local", profile.email());
        assertEquals("Admin Nuevo", profile.name());
        assertEquals(CBU, profile.payoutCbu());
        assertEquals("admin.nuevo", profile.payoutAlias());
    }

    @Test
    void adminSetsCbu_businessMemberSeesAdminCbu() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        Business adminBiz = businessDao.findById(scenario.businessId()).orElseThrow();
        linkAdmin(scenario.businessId());
        Pool pool = adminBiz.getPool();
        Business member = new Business("Miembro", "member@t.local", "1", "Addr");
        member.setActive(true);
        member.setPool(pool);
        businessDao.create(member);
        entityManager.flush();

        adminProfileService.patch(ADMIN_SUB, new AdminProfilePatchDTO(null, CBU, "admin.alias"));
        member.setAuthUserId("member-sub");
        entityManager.flush();

        var memberAuth = businessAuth("member-sub");
        var info = poolService.getPayoutInfo(scenario.poolId(), memberAuth);
        assertEquals(CBU, info.adminPayoutCbu());
        assertEquals("admin.alias", info.adminPayoutAlias());
        assertTrue(info.riderPayouts().isEmpty());
    }

    @Test
    void poolAdminSeesRiderCbus() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        linkAdmin(scenario.businessId());
        linkRider(scenario.riderId());
        entityManager.flush();

        riderService.updatePayoutDetails(RIDER_SUB, new PayoutDetailsPatchDTO("0170077120000004705446", null));
        entityManager.flush();

        var adminAuth = adminAuth();
        var info = poolService.getPayoutInfo(scenario.poolId(), adminAuth);
        assertFalse(info.riderPayouts().isEmpty());
        assertEquals("0170077120000004705446", info.riderPayouts().getFirst().payoutCbu());
    }

    private void linkAdmin(long businessId) {
        Business b = businessDao.findById(businessId).orElseThrow();
        b.getPool().setAdminAuthUserId(ADMIN_SUB);
        AdminProfile profile = new AdminProfile();
        profile.setAuthUserId(ADMIN_SUB);
        profile.setEmail("payout-admin@test.local");
        profile.setName("Payout Admin");
        entityManager.persist(profile);
        entityManager.merge(b.getPool());
    }

    private void linkRider(long riderId) {
        Rider rider = riderDao.findById(riderId).orElseThrow();
        rider.setAuthUserId(RIDER_SUB);
    }

    private UsernamePasswordAuthenticationToken businessAuth(String sub) {
        return new UsernamePasswordAuthenticationToken(
            sub,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_BUSINESS"))
        );
    }

    private UsernamePasswordAuthenticationToken adminAuth() {
        return new UsernamePasswordAuthenticationToken(
            ADMIN_SUB,
            null,
            List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );
    }
}
