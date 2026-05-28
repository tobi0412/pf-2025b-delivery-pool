package ar.edu.itba.backend.planning;

import java.util.List;

/**
 * Puerto §7.1 opcional: geometría de calle para mapas (no usado en la heurística inicial).
 */
public interface RouteLegGeometryProvider {

    /** Lista vacía si no hay geometría disponible. */
    List<double[]> legCoordinates(double fromLat, double fromLon, double toLat, double toLon);
}
