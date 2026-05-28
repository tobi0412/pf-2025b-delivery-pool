package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.Optional;

/**
 * Completa y persiste coordenadas faltantes necesarias para la planificación (forward geocoding).
 * Debe ejecutarse dentro de la misma transacción que {@link PoolAutoAssignmentService#assignForPool}.
 */
@Service
public class PlanningCoordinatesHydrationService {

    private static final Logger log = LoggerFactory.getLogger(PlanningCoordinatesHydrationService.class);

    private final GeoapifyGeocodeService geocodeService;
    private final PoolService poolService;

    public PlanningCoordinatesHydrationService(GeoapifyGeocodeService geocodeService, PoolService poolService) {
        this.geocodeService = geocodeService;
        this.poolService = poolService;
    }

    /**
     * Si el comercio no tiene lat/lon pero sí dirección y hay API key, geocodifica y guarda en la entidad gestionada.
     *
     * @return coordenadas efectivas {@code [lat, lon]} tras hidratar, o vacío si no se pudo
     */
    public Optional<double[]> hydrateBusinessPickupIfNeeded(Business business) {
        if (business == null) {
            return Optional.empty();
        }
        Double lat = business.getLatitude();
        Double lon = business.getLongitude();
        if (lat != null && lon != null) {
            return Optional.of(new double[] { lat, lon });
        }
        if (!geocodeService.isConfigured()) {
            return Optional.empty();
        }
        String address = business.getAddress();
        if (address == null || address.isBlank()) {
            return Optional.empty();
        }
        Optional<double[]> resolved = geocodeService.geocodeFirstLatLon(address);
        if (resolved.isEmpty()) {
            log.debug("Planning: geocode sin resultado para business id={}", business.getId());
            return Optional.empty();
        }
        double[] ll = resolved.get();
        try {
            poolService.assertCoordinatesInsidePoolGeofence(business.getPool(), ll[0], ll[1]);
        } catch (IllegalArgumentException ex) {
            log.warn(
                "Planning: geocode para business id={} quedó fuera de geofence o pool sin ancla; no se persisten coords: {}",
                business.getId(),
                ex.getMessage()
            );
            return Optional.empty();
        }
        business.setLatitude(ll[0]);
        business.setLongitude(ll[1]);
        log.info("Planning: coords persistidas por geocode para business id={}", business.getId());
        return Optional.of(ll);
    }

    /**
     * Geocodifica destino del pedido si faltan coords (§4.1 missing_geo degradado).
     */
    public Optional<double[]> hydrateOrderDestinationIfNeeded(Order order) {
        if (order == null) {
            return Optional.empty();
        }
        if (order.getDestinationLatitude() != null && order.getDestinationLongitude() != null) {
            return Optional.of(new double[] { order.getDestinationLatitude(), order.getDestinationLongitude() });
        }
        if (!geocodeService.isConfigured()) {
            return Optional.empty();
        }
        String address = order.getDestinationAddress();
        if (address == null || address.isBlank()) {
            return Optional.empty();
        }
        Optional<double[]> resolved = geocodeService.geocodeFirstLatLon(address);
        if (resolved.isEmpty()) {
            return Optional.empty();
        }
        double[] ll = resolved.get();
        Business business = order.getBusiness();
        if (business != null && business.getPool() != null) {
            try {
                poolService.assertCoordinatesInsidePoolGeofence(business.getPool(), ll[0], ll[1]);
            } catch (IllegalArgumentException ex) {
                log.warn("Planning: destino geocode order id={} fuera de geofence: {}", order.getId(), ex.getMessage());
                return Optional.empty();
            }
        }
        order.setDestinationLatitude(ll[0]);
        order.setDestinationLongitude(ll[1]);
        log.info("Planning: destino persistido por geocode order id={}", order.getId());
        return Optional.of(ll);
    }
}
