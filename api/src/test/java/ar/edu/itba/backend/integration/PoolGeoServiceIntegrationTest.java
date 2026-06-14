package ar.edu.itba.backend.integration;

import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.service.PoolGeoService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Transactional
class PoolGeoServiceIntegrationTest {

    @Autowired
    private PlanningIntegrationFixture fixture;

    @Autowired
    private PoolGeoService poolGeoService;

    @Autowired
    private PoolJpaDao poolDao;

    @Test
    void getPublicGeoForPool_returnsCenterForActivePool() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        var geo = poolGeoService.getPublicGeoForPool(scenario.poolId()).orElseThrow();
        assertEquals(PlanningIntegrationFixture.POOL_LAT, geo.centerLatitude(), 0.0001);
        assertEquals(PlanningIntegrationFixture.POOL_LON, geo.centerLongitude(), 0.0001);
        assertEquals(50_000, geo.operationRadiusMeters());
    }

    @Test
    void getPublicGeoForPool_emptyForInactivePool() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        Pool pool = poolDao.findById(scenario.poolId()).orElseThrow();
        pool.setActive(false);
        poolDao.merge(pool);

        assertTrue(poolGeoService.getPublicGeoForPool(scenario.poolId()).isEmpty());
    }

    @Test
    void assertCoordinatesInsidePoolGeofence_rejectsFarLocation() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        Pool pool = poolDao.findById(scenario.poolId()).orElseThrow();

        assertThrows(
            IllegalArgumentException.class,
            () -> poolGeoService.assertCoordinatesInsidePoolGeofence(pool, -34.0, -58.0)
        );
    }

    @Test
    void resolveCenterCoordinates_usesPoolCenter() {
        var scenario = fixture.seedPoolWithRiderAndBusiness();
        Pool pool = poolDao.findById(scenario.poolId()).orElseThrow();
        double[] coords = poolGeoService.resolveCenterCoordinates(pool).orElseThrow();
        assertEquals(PlanningIntegrationFixture.POOL_LAT, coords[0], 0.0001);
        assertEquals(PlanningIntegrationFixture.POOL_LON, coords[1], 0.0001);
    }

    @Test
    void getPublicGeoForPool_emptyForUnknownPool() {
        assertFalse(poolGeoService.getPublicGeoForPool(999_999L).isPresent());
    }
}
