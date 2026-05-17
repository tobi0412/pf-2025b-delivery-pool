package ar.edu.itba.backend.planning;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class NominalRouteHaversineTest {

    @Test
    void chainDistanceEmptyOrSingleIsZero() {
        assertEquals(0, NominalRouteHaversine.chainDistanceMeters(null));
        assertEquals(0, NominalRouteHaversine.chainDistanceMeters(List.of()));
        assertEquals(0, NominalRouteHaversine.chainDistanceMeters(List.of(new double[] { -34.6, -58.38 })));
    }

    @Test
    void chainDistanceSumsSegments() {
        var nodes = List.of(
            new double[] { -34.60, -58.38 },
            new double[] { -34.601, -58.381 },
            new double[] { -34.602, -58.382 }
        );
        double d = NominalRouteHaversine.chainDistanceMeters(nodes);
        assertTrue(d > 100 && d < 500);
    }

    @Test
    void pointAtPolylineVertexHasNearZeroDistance() {
        var poly = List.of(
            new double[] { -34.60, -58.38 },
            new double[] { -34.605, -58.385 }
        );
        double dist = NominalRouteHaversine.minDistancePointToPolylineMeters(-34.60, -58.38, poly);
        assertTrue(dist < 1.0);
    }

    @Test
    void farPointHasLargePerpendicularDistance() {
        var poly = List.of(
            new double[] { -34.60, -58.38 },
            new double[] { -34.605, -58.385 }
        );
        double dist = NominalRouteHaversine.minDistancePointToPolylineMeters(-34.80, -58.60, poly);
        assertTrue(dist > 1000);
    }

    @Test
    void nominalNodesFromLegsIncludesPickupAndDelivery() {
        var legs = List.of(PlanningTestFixtures.assignedLeg(-34.601, -58.381, -34.605, -58.385));
        var nodes = NominalRouteHaversine.nominalNodesFromLegs(-34.60, -58.38, legs);
        assertEquals(3, nodes.size());
    }
}
