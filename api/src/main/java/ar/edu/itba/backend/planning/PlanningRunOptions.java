package ar.edu.itba.backend.planning;

import java.time.LocalDateTime;
import java.util.Map;

/**
 * Opciones puntuales para una corrida manual de planificación (bench).
 */
public record PlanningRunOptions(
    String optimizerOverride,
    String runId,
    Map<String, Object> policyOverrides,
    LocalDateTime simulationNow
) {
    public static PlanningRunOptions ofOptimizer(String optimizer) {
        return new PlanningRunOptions(optimizer, null, Map.of(), null);
    }

    public static PlanningRunOptions empty() {
        return new PlanningRunOptions(null, null, Map.of(), null);
    }

    public boolean hasPolicyOverrides() {
        return policyOverrides != null && !policyOverrides.isEmpty();
    }
}
