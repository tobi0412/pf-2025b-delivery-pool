package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.util.GeoUtils;

import java.util.ArrayList;
import java.util.List;

/**
 * Distancia nominal sobre una cadena de puntos WGS84 (§6.8.3 haversine).
 */
public final class NominalRouteHaversine {

    private NominalRouteHaversine() {
    }

    public static double chainDistanceMeters(List<double[]> nodesLatLon) {
        if (nodesLatLon == null || nodesLatLon.size() < 2) {
            return 0;
        }
        double sum = 0;
        for (int i = 1; i < nodesLatLon.size(); i++) {
            double[] a = nodesLatLon.get(i - 1);
            double[] b = nodesLatLon.get(i);
            sum += GeoUtils.distanceMeters(a[0], a[1], b[0], b[1]);
        }
        return sum;
    }

    /**
     * Distancia mínima del punto P al trazo polyline (segmentos consecutivos).
     */
    public static double minDistancePointToPolylineMeters(double plat, double plon, List<double[]> polylineLatLon) {
        if (polylineLatLon == null || polylineLatLon.size() < 2) {
            return Double.POSITIVE_INFINITY;
        }
        double best = Double.POSITIVE_INFINITY;
        for (int i = 1; i < polylineLatLon.size(); i++) {
            double[] a = polylineLatLon.get(i - 1);
            double[] b = polylineLatLon.get(i);
            best = Math.min(best, distancePointToSegmentMeters(plat, plon, a[0], a[1], b[0], b[1]));
        }
        return best;
    }

    /** Aproximación plana local en metros (suficiente para segmentos cortos urbanos). */
    static double distancePointToSegmentMeters(double plat, double plon, double alat, double alon, double blat, double blon) {
        double cosP = Math.cos(Math.toRadians(plat));
        double ax = 6371000.0 * Math.toRadians(alon - plon) * cosP;
        double ay = 6371000.0 * Math.toRadians(alat - plat);
        double bx = 6371000.0 * Math.toRadians(blon - plon) * cosP;
        double by = 6371000.0 * Math.toRadians(blat - plat);

        double abx = bx - ax;
        double aby = by - ay;
        double apx = -ax;
        double apy = -ay;
        double abLenSq = abx * abx + aby * aby;
        if (abLenSq < 1e-6) {
            return GeoUtils.distanceMeters(plat, plon, alat, alon);
        }
        double t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / abLenSq));
        double cx = ax + t * abx;
        double cy = ay + t * aby;
        return Math.hypot(apx - cx, apy - cy);
    }

    public static List<double[]> nominalNodesFromLegs(double riderLat, double riderLon, List<PlanningActiveLeg> legs) {
        List<double[]> nodes = new ArrayList<>();
        nodes.add(new double[] { riderLat, riderLon });
        if (legs == null) {
            return nodes;
        }
        for (PlanningActiveLeg leg : legs) {
            if (leg.pickupPending()) {
                nodes.add(new double[] { leg.pickupLat(), leg.pickupLon() });
            }
            if (leg.deliveryLat() != null && leg.deliveryLon() != null) {
                nodes.add(new double[] { leg.deliveryLat(), leg.deliveryLon() });
            }
        }
        return nodes;
    }
}
