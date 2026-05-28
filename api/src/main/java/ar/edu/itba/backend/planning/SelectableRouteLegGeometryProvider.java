package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.planning.config.PlanningProperties;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
@Primary
public class SelectableRouteLegGeometryProvider implements RouteLegGeometryProvider {

    private final PlanningProperties props;
    private final GeoapifyRouteLegGeometryProvider geoapify;
    private final NoOpRouteLegGeometryProvider noOp;

    public SelectableRouteLegGeometryProvider(
        PlanningProperties props,
        GeoapifyRouteLegGeometryProvider geoapify,
        NoOpRouteLegGeometryProvider noOp
    ) {
        this.props = props;
        this.geoapify = geoapify;
        this.noOp = noOp;
    }

    @Override
    public List<double[]> legCoordinates(double fromLat, double fromLon, double toLat, double toLon) {
        if ("geoapify".equalsIgnoreCase(props.getPlanningRouteGeometryProvider()) && geoapify.isConfigured()) {
            List<double[]> geom = geoapify.legCoordinates(fromLat, fromLon, toLat, toLon);
            if (!geom.isEmpty()) {
                return geom;
            }
        }
        return noOp.legCoordinates(fromLat, fromLon, toLat, toLon);
    }
}
