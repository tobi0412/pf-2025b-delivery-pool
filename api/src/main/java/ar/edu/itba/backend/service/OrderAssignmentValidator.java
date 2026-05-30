package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.util.GeoUtils;
import org.springframework.stereotype.Component;

@Component
public class OrderAssignmentValidator {

    public void enforceOperationRadius(Business business, Rider rider) {
        var pool = business.getPool();
        if (pool == null || pool.getOperationRadiusMeters() == null) {
            return;
        }
        if (business.getLatitude() == null || business.getLongitude() == null
            || rider.getLatitude() == null || rider.getLongitude() == null) {
            return;
        }
        double d = GeoUtils.distanceMeters(
            business.getLatitude(),
            business.getLongitude(),
            rider.getLatitude(),
            rider.getLongitude()
        );
        if (d > pool.getOperationRadiusMeters()) {
            throw new IllegalArgumentException(
                "El rider está fuera del radio operativo del pool (" + pool.getOperationRadiusMeters() + " m)"
            );
        }
    }
}
