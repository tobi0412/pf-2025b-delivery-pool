package ar.edu.itba.backend.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;

@Entity
@Table(name = "liquidations")
public class Liquidation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "pool_id")
    private Pool pool;

    @Column(name = "period_start", nullable = false)
    private LocalDateTime periodStart;

    @Column(name = "period_end", nullable = false)
    private LocalDateTime periodEnd;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private LiquidationStatus status;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "closed_at")
    private LocalDateTime closedAt;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "honorario_snapshot", columnDefinition = "jsonb")
    private HonorarioSnapshot honorarioSnapshot;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "cash_balance_snapshot", columnDefinition = "jsonb")
    private CashBalanceSnapshot cashBalanceSnapshot;

    @PrePersist
    void onCreate() {
        createdAt = LocalDateTime.now();
        if (status == null) {
            status = LiquidationStatus.OPEN;
        }
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Pool getPool() {
        return pool;
    }

    public void setPool(Pool pool) {
        this.pool = pool;
    }

    public LocalDateTime getPeriodStart() {
        return periodStart;
    }

    public void setPeriodStart(LocalDateTime periodStart) {
        this.periodStart = periodStart;
    }

    public LocalDateTime getPeriodEnd() {
        return periodEnd;
    }

    public void setPeriodEnd(LocalDateTime periodEnd) {
        this.periodEnd = periodEnd;
    }

    public LiquidationStatus getStatus() {
        return status;
    }

    public void setStatus(LiquidationStatus status) {
        this.status = status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getClosedAt() {
        return closedAt;
    }

    public void setClosedAt(LocalDateTime closedAt) {
        this.closedAt = closedAt;
    }

    public HonorarioSnapshot getHonorarioSnapshot() {
        return honorarioSnapshot;
    }

    public void setHonorarioSnapshot(HonorarioSnapshot honorarioSnapshot) {
        this.honorarioSnapshot = honorarioSnapshot;
    }

    public CashBalanceSnapshot getCashBalanceSnapshot() {
        return cashBalanceSnapshot;
    }

    public void setCashBalanceSnapshot(CashBalanceSnapshot cashBalanceSnapshot) {
        this.cashBalanceSnapshot = cashBalanceSnapshot;
    }
}
