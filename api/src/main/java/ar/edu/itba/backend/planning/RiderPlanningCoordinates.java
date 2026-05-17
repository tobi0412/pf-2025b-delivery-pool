package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

/**
 * Posición del rider para planificación: solo GPS reciente (§6.8.5), sin inventar centro de pool.
 */
public final class RiderPlanningCoordinates {

    private RiderPlanningCoordinates() {
    }

    public static Optional<double[]> resolvePlanningLatLon(Rider r, long maxStaleSeconds, boolean trustLegacyWithoutTimestamp) {
        if (r.getLatitude() == null || r.getLongitude() == null) {
            return Optional.empty();
        }
        LocalDateTime ts = r.getLocationUpdatedAt();
        if (ts == null) {
            return trustLegacyWithoutTimestamp
                ? Optional.of(new double[] { r.getLatitude(), r.getLongitude() })
                : Optional.empty();
        }
        long secs = Duration.between(ts, LocalDateTime.now()).getSeconds();
        if (secs < 0) {
            secs = 0;
        }
        if (secs > maxStaleSeconds) {
            return Optional.empty();
        }
        return Optional.of(new double[] { r.getLatitude(), r.getLongitude() });
    }

    public static boolean isFreshForRefill(Rider r, long maxStaleSeconds, boolean trustLegacyWithoutTimestamp) {
        return resolvePlanningLatLon(r, maxStaleSeconds, trustLegacyWithoutTimestamp).isPresent();
    }

    /**
     * Punto desde el cual medir distancia al próximo pickup: destino del pedido en curso si aplica, si no GPS reciente.
     */
    public static Optional<double[]> resolveEffectiveStartLatLon(
        Rider r,
        List<Order> activeOrders,
        long maxStaleSeconds,
        boolean trustLegacyWithoutTimestamp
    ) {
        Optional<double[]> gps = resolvePlanningLatLon(r, maxStaleSeconds, trustLegacyWithoutTimestamp);
        if (gps.isEmpty()) {
            return Optional.empty();
        }
        if (activeOrders == null || activeOrders.isEmpty()) {
            return gps;
        }
        Optional<Order> inTravel = activeOrders.stream()
            .filter(o -> o.getStatus() == OrderStatus.IN_TRAVEL)
            .max(Comparator.comparing(Order::getId));
        if (inTravel.isPresent()) {
            Optional<double[]> dest = destinationOf(inTravel.get());
            if (dest.isPresent()) {
                return dest;
            }
        }
        Optional<Order> assigned = activeOrders.stream()
            .filter(o -> o.getStatus() == OrderStatus.ASSIGNED)
            .max(Comparator.comparing(Order::getId));
        if (assigned.isPresent()) {
            Optional<double[]> dest = destinationOf(assigned.get());
            if (dest.isPresent()) {
                return dest;
            }
        }
        return gps;
    }

    private static Optional<double[]> destinationOf(Order o) {
        if (o.getDestinationLatitude() != null && o.getDestinationLongitude() != null) {
            return Optional.of(new double[] { o.getDestinationLatitude(), o.getDestinationLongitude() });
        }
        return Optional.empty();
    }
}
