package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

public record PoolPlanningDiagnosticsDTO(
    @JsonProperty("pool_id") long poolId,
    @JsonProperty("ready_orders") long readyOrders,
    @JsonProperty("riders_in_pool") int ridersInPool,
    @JsonProperty("riders_available") int ridersAvailable,
    @JsonProperty("riders_eligible") int ridersEligible,
    @JsonProperty("riders_plannable") int ridersPlannable,
    @JsonProperty("shift_enforcement_enabled") boolean shiftEnforcementEnabled,
    @JsonProperty("can_assign") boolean canAssign,
    @JsonProperty("hints") List<String> hints
) {}
