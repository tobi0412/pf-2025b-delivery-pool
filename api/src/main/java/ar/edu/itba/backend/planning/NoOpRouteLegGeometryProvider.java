package ar.edu.itba.backend.planning;

import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class NoOpRouteLegGeometryProvider implements RouteLegGeometryProvider {

    @Override
    public List<double[]> legCoordinates(double fromLat, double fromLon, double toLat, double toLon) {
        return List.of();
    }
}
