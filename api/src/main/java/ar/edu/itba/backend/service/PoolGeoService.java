package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.PoolGeoDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.PoolJpaDao;
import ar.edu.itba.backend.util.GeoUtils;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Component
public class PoolGeoService {

    private record GeoAnchor(double lat, double lon) {}

    private final PoolJpaDao poolJpaDao;
    private final BusinessJpaDao businessJpaDao;

    public PoolGeoService(
        PoolJpaDao poolJpaDao,
        BusinessJpaDao businessJpaDao
    ) {
        this.poolJpaDao = poolJpaDao;
        this.businessJpaDao = businessJpaDao;
    }

    public Optional<PoolGeoDTO> getPublicGeoForPool(long poolId) {
        Pool pool;
        try {
            pool = poolJpaDao.findById(poolId).orElseThrow(NotFoundException::new);
        } catch (NotFoundException e) {
            return Optional.empty();
        }
        if (!Boolean.TRUE.equals(pool.getActive())) {
            return Optional.empty();
        }
        return resolveGeoAnchor(pool)
            .map(a -> new PoolGeoDTO(a.lat(), a.lon(), pool.getOperationRadiusMeters()));
    }

    public Optional<double[]> resolveCenterCoordinates(Pool pool) {
        return resolveGeoAnchor(pool).map(a -> new double[] { a.lat(), a.lon() });
    }

    public void assertCoordinatesInsidePoolGeofence(Pool pool, Double latitude, Double longitude) {
        if (pool == null) {
            return;
        }
        if (latitude == null || longitude == null) {
            throw new IllegalArgumentException(
                "Para operar dentro de una cooperativa necesitás una dirección ubicada en el mapa (elegila del autocompletado)."
            );
        }
        GeoAnchor anchor = resolveGeoAnchor(pool)
            .orElseThrow(() -> new IllegalArgumentException(
                "El pool no tiene centro geográfico: definí centro/radio del pool o cargá coordenadas en algún comercio miembro."
            ));
        Integer radius = pool.getOperationRadiusMeters();
        if (radius == null || radius <= 0) {
            return;
        }
        double meters = GeoUtils.distanceMeters(latitude, longitude, anchor.lat(), anchor.lon());
        if (meters > radius) {
            throw new IllegalArgumentException(
                "La ubicación queda fuera del radio operativo del pool (" + radius + " m desde el centro de la zona)."
            );
        }
    }

    private Optional<GeoAnchor> resolveGeoAnchor(Pool pool) {
        if (pool.getCenterLatitude() != null && pool.getCenterLongitude() != null) {
            return Optional.of(new GeoAnchor(pool.getCenterLatitude(), pool.getCenterLongitude()));
        }
        for (var b : businessJpaDao.findByPoolIdOrdered(pool.getId())) {
            if (b.getLatitude() != null && b.getLongitude() != null) {
                return Optional.of(new GeoAnchor(b.getLatitude(), b.getLongitude()));
            }
        }
        return Optional.empty();
    }
}
