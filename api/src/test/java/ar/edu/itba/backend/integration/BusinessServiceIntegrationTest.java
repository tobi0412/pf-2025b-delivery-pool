package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.dto.BusinessCreateDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.service.BusinessService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class BusinessServiceIntegrationTest {

    private static final String VALID_CBU = "0000000000000000000001";

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private BusinessService businessService;

    @Autowired
    private BusinessJpaDao businessDao;

    @Autowired
    private EntityManager entityManager;

    @Test
    void getById_returnsSeededBusiness() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var business = businessService.getById(scenario.businessId());
        assertEquals(scenario.businessId(), business.getId());
        assertNotNull(business.getName());
        assertEquals(scenario.poolId(), business.getPool().getId());
    }

    @Test
    void create_persistsBusinessWithPoolAndCoordinates() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        businessService.create(new BusinessCreateDTO(
            "Nuevo Comercio IT",
            "Av Nueva 1",
            "nuevo-it@test.local",
            "555",
            true,
            PlanningIntegrationFixture.POOL_LAT + 0.001,
            PlanningIntegrationFixture.POOL_LON + 0.001,
            scenario.poolId(),
            VALID_CBU,
            "alias.nuevo"
        ));
        var created = businessDao.getAll(0, 100).stream()
            .filter(b -> "nuevo-it@test.local".equals(b.getEmail()))
            .findFirst()
            .orElseThrow();
        assertEquals(scenario.poolId(), created.getPool().getId());
        assertEquals(VALID_CBU, created.getPayoutCbu());
    }

    @Test
    void leavePool_detachesBusinessFromPool() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var business = businessDao.findById(scenario.businessId()).orElseThrow();
        business.setAuthUserId("biz-leave-sub");
        entityManager.merge(business);

        businessService.leavePool(Optional.of("biz-leave-sub"), scenario.businessId());

        var updated = businessDao.findById(scenario.businessId()).orElseThrow();
        assertNull(updated.getPool());
    }

    @Test
    void getByIdForAuthUser_throwsWhenAuthMismatch() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        assertThrows(
            NotFoundException.class,
            () -> businessService.getByIdForAuthUser(scenario.businessId(), Optional.of("wrong-sub"))
        );
    }
}
