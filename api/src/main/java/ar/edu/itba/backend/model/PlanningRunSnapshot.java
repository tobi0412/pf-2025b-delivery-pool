package ar.edu.itba.backend.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "planning_run_snapshots")
public class PlanningRunSnapshot {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "pool_id", nullable = false)
    private Long poolId;

    @Column(name = "completed_at", nullable = false)
    private LocalDateTime completedAt;

    @Column(name = "wait_p50_minutes", nullable = false)
    private double waitP50Minutes;

    @Column(name = "wait_p95_minutes", nullable = false)
    private double waitP95Minutes;

    @Column(name = "ready_total", nullable = false)
    private int readyTotal;

    protected PlanningRunSnapshot() {}

    public PlanningRunSnapshot(
        Long poolId,
        LocalDateTime completedAt,
        double waitP50Minutes,
        double waitP95Minutes,
        int readyTotal
    ) {
        this.poolId = poolId;
        this.completedAt = completedAt;
        this.waitP50Minutes = waitP50Minutes;
        this.waitP95Minutes = waitP95Minutes;
        this.readyTotal = readyTotal;
    }
}
