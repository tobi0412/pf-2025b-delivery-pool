package ar.edu.itba.backend.planning;

import java.util.List;

public record PlanningResult(
    List<PlanningProposal> proposals,
    PlanningRunStats stats,
    String primaryClusterCell
) {

    public PlanningResult(List<PlanningProposal> proposals) {
        this(proposals, PlanningRunStats.empty(), null);
    }

    public PlanningResult(List<PlanningProposal> proposals, PlanningRunStats stats) {
        this(proposals, stats, null);
    }

    public PlanningResult {
        proposals = proposals == null ? List.of() : List.copyOf(proposals);
        stats = stats == null ? PlanningRunStats.empty() : stats;
    }
}
