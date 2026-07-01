package ar.edu.itba.backend.service.incident;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.util.GeoUtils;
import org.springframework.stereotype.Component;

@Component
public class IncidentLocationValidator {

    public void assertRiderAtBusiness(Order order, Double riderLatitude, Double riderLongitude, int maxDistanceMeters) {
        if (riderLatitude == null || riderLongitude == null) {
            throw new IllegalArgumentException("Se requiere tu ubicación actual para reportar esta incidencia.");
        }
        Business business = order.getBusiness();
        if (business == null) {
            throw new IllegalArgumentException("El pedido no tiene comercio asociado.");
        }
        Double businessLat = business.getLatitude();
        Double businessLon = business.getLongitude();
        if (businessLat == null || businessLon == null) {
            throw new IllegalArgumentException(
                "El comercio no tiene ubicación registrada; no se puede validar la proximidad."
            );
        }
        double distance = GeoUtils.distanceMeters(
            riderLatitude,
            riderLongitude,
            businessLat,
            businessLon
        );
        if (distance > maxDistanceMeters) {
            throw new IllegalArgumentException(
                "Tenés que estar en el local del comercio para reportar esta incidencia."
            );
        }
    }
}
