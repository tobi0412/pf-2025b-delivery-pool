package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.PoolGeoDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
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
    private final GeoapifyGeocodeService geoapifyGeocodeService;

    public PoolGeoService(
        PoolJpaDao poolJpaDao,
        BusinessJpaDao businessJpaDao,
        GeoapifyGeocodeService geoapifyGeocodeService
    ) {
        this.poolJpaDao = poolJpaDao;
        this.businessJpaDao = businessJpaDao;
        this.geoapifyGeocodeService = geoapifyGeocodeService;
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
                "El pool no tiene centro geográfico: cargá coordenadas en el comercio administrador "
                    + "o en cualquier local del pool, o definí centro/radio del pool. Si sos admin, completá la ubicación del local en el mapa."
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

    private void persistAdminCoordsFromGeocodeIfNeeded(Pool pool) {
        if (!geoapifyGeocodeService.isConfigured()) {
            return;
        }
        Long adminId = pool.getAdminBusinessId();
        if (adminId == null) {
            return;
        }
        Business admin = businessJpaDao.findById(adminId).orElse(null);
        if (admin == null || (admin.getLatitude() != null && admin.getLongitude() != null)) {
            return;
        }
        String address = admin.getAddress();
        if (address == null || address.isBlank()) {
            return;
        }
        geoapifyGeocodeService.geocodeFirstLatLon(address).ifPresent(latLon -> {
            admin.setLatitude(latLon[0]);
            admin.setLongitude(latLon[1]);
            if (pool.getCenterLatitude() == null || pool.getCenterLongitude() == null) {
                pool.setCenterLatitude(latLon[0]);
                pool.setCenterLongitude(latLon[1]);
            }
        });
    }

    private Optional<GeoAnchor> resolveGeoAnchor(Pool pool) {
        persistAdminCoordsFromGeocodeIfNeeded(pool);
        if (pool.getCenterLatitude() != null && pool.getCenterLongitude() != null) {
            return Optional.of(new GeoAnchor(pool.getCenterLatitude(), pool.getCenterLongitude()));
        }
        Long adminId = pool.getAdminBusinessId();
        if (adminId != null) {
            Business admin = businessJpaDao.findById(adminId).orElse(null);
            if (admin != null && admin.getLatitude() != null && admin.getLongitude() != null) {
                return Optional.of(new GeoAnchor(admin.getLatitude(), admin.getLongitude()));
            }
        }
        for (Business b : businessJpaDao.findByPoolIdOrdered(pool.getId())) {
            if (b.getLatitude() != null && b.getLongitude() != null) {
                return Optional.of(new GeoAnchor(b.getLatitude(), b.getLongitude()));
            }
        }
        return Optional.empty();
    }
}
