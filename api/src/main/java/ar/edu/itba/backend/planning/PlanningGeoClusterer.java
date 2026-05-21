package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.util.GeoUtils;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Clustering geográfico liviano por celda de grilla (§13.4).
 */
@Component
public class PlanningGeoClusterer {

    public record ClusterPick(String cellKey, int shipmentCount) {}

    public ClusterPick pickPrimaryCluster(
        List<PlanningShipmentSnapshot> shipments,
        List<PlanningAgentSnapshot> agents,
        double cellDegrees
    ) {
        if (shipments.isEmpty() || cellDegrees <= 0) {
            return new ClusterPick(null, 0);
        }
        Map<String, Integer> counts = new HashMap<>();
        Map<String, double[]> centroids = new HashMap<>();
        for (PlanningShipmentSnapshot s : shipments) {
            String key = cellKey(s.pickupLatitude(), s.pickupLongitude(), cellDegrees);
            counts.merge(key, 1, Integer::sum);
            centroids.putIfAbsent(key, new double[] { s.pickupLatitude(), s.pickupLongitude() });
        }
        String best = null;
        int bestScore = -1;
        for (var e : counts.entrySet()) {
            double[] c = centroids.get(e.getKey());
            int ridersNear = countAgentsNear(c[0], c[1], agents, 5000);
            int score = e.getValue() * 10 + ridersNear;
            if (score > bestScore) {
                bestScore = score;
                best = e.getKey();
            }
        }
        return new ClusterPick(best, counts.getOrDefault(best, 0));
    }

    public List<PlanningShipmentSnapshot> filterToCluster(
        List<PlanningShipmentSnapshot> shipments,
        String cellKey,
        double cellDegrees
    ) {
        if (cellKey == null || cellKey.isBlank()) {
            return shipments;
        }
        return shipments.stream()
            .filter(s -> cellKey.equals(cellKey(s.pickupLatitude(), s.pickupLongitude(), cellDegrees)))
            .toList();
    }

    public static String cellKey(double lat, double lon, double cellDegrees) {
        long latCell = (long) Math.floor(lat / cellDegrees);
        long lonCell = (long) Math.floor(lon / cellDegrees);
        return latCell + ":" + lonCell;
    }

    private static int countAgentsNear(double lat, double lon, List<PlanningAgentSnapshot> agents, double maxMeters) {
        int n = 0;
        for (PlanningAgentSnapshot a : agents) {
            if (GeoUtils.distanceMeters(lat, lon, a.latitude(), a.longitude()) <= maxMeters) {
                n++;
            }
        }
        return n;
    }
}
