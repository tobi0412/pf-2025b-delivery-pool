-- Histórico de corridas del optimizador para métricas de espera READY por período.
CREATE TABLE IF NOT EXISTS planning_run_snapshots (
    id BIGSERIAL PRIMARY KEY,
    pool_id BIGINT NOT NULL,
    completed_at TIMESTAMP NOT NULL,
    wait_p50_minutes DOUBLE PRECISION NOT NULL,
    wait_p95_minutes DOUBLE PRECISION NOT NULL,
    ready_total INT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_planning_run_snapshots_pool_completed
    ON planning_run_snapshots (pool_id, completed_at);
