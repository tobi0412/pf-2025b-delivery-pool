package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.planning.config.PlanningProperties;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class PlanningPolicyOverrideApplierTest {

    @Test
    void appliesWhitelistedOverrides() {
        var props = new PlanningProperties();
        var applied = PlanningPolicyOverrideApplier.apply(
            props,
            Map.of("weightWait", 3.0, "plannerBatchMax", 30)
        );
        assertEquals(3.0, applied.weightWait());
        assertEquals(30, applied.plannerBatchMax());
    }

    @Test
    void rejectsUnknownKey() {
        var props = new PlanningProperties();
        assertThrows(
            IllegalArgumentException.class,
            () -> PlanningPolicyOverrideApplier.apply(props, Map.of("unknownKey", 1))
        );
    }
}
