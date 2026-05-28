package ar.edu.itba.backend.planning;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PlanningGeoClustererTest {

    private final PlanningGeoClusterer clusterer = new PlanningGeoClusterer();

    @Test
    void picksClusterWithMoreShipmentsAndNearbyRider() {
        double cellDeg = 0.01;
        var nearRider = PlanningTestFixtures.agent(1, -34.601, -58.381, 0, true);
        var farRider = PlanningTestFixtures.agent(2, -34.80, -58.60, 0, true);

        var clusterA = List.of(
            PlanningTestFixtures.shipmentNear(1, 1, -34.601, -58.381, 10),
            PlanningTestFixtures.shipmentNear(2, 1, -34.602, -58.382, 9),
            PlanningTestFixtures.shipmentNear(3, 1, -34.603, -58.383, 8)
        );
        var clusterB = List.of(
            PlanningTestFixtures.shipmentNear(4, 2, -34.80, -58.60, 5)
        );
        var all = new java.util.ArrayList<PlanningShipmentSnapshot>();
        all.addAll(clusterA);
        all.addAll(clusterB);

        var pick = clusterer.pickPrimaryCluster(all, List.of(nearRider, farRider), cellDeg);

        assertEquals(3, pick.shipmentCount());
        String expectedKey = PlanningGeoClusterer.cellKey(-34.601, -58.381, cellDeg);
        assertEquals(expectedKey, pick.cellKey());
    }

    @Test
    void filterToClusterKeepsOnlyMatchingCell() {
        double cellDeg = 0.01;
        var near = PlanningTestFixtures.shipmentNear(1, 1, -34.601, -58.381, 5);
        var far = PlanningTestFixtures.shipmentNear(2, 2, -34.80, -58.60, 5);
        String key = PlanningGeoClusterer.cellKey(-34.601, -58.381, cellDeg);

        var filtered = clusterer.filterToCluster(List.of(near, far), key, cellDeg);

        assertEquals(1, filtered.size());
        assertEquals(1L, filtered.getFirst().orderId());
    }

    @Test
    void emptyShipmentsReturnsNullCluster() {
        var pick = clusterer.pickPrimaryCluster(List.of(), List.of(PlanningTestFixtures.agent(1, -34.6, -58.38, 0, true)), 0.01);
        assertTrue(pick.cellKey() == null);
    }
}
