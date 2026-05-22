-- Spec 022: compensación diaria de efectivo con comprobantes

ALTER TABLE pools ADD COLUMN IF NOT EXISTS daily_cash_compensation_enabled BOOLEAN DEFAULT false;
ALTER TABLE pools ADD COLUMN IF NOT EXISTS daily_cash_compensation_time TIME DEFAULT '23:00';
ALTER TABLE pools ADD COLUMN IF NOT EXISTS daily_cash_compensation_timezone VARCHAR(64) DEFAULT 'America/Argentina/Buenos_Aires';
ALTER TABLE pools ADD COLUMN IF NOT EXISTS daily_compensation_grace_hours INT DEFAULT 24;
ALTER TABLE pools ADD COLUMN IF NOT EXISTS require_all_inbound_before_payout BOOLEAN DEFAULT true;

CREATE TABLE IF NOT EXISTS cash_compensation_cycles (
    id BIGSERIAL PRIMARY KEY,
    pool_id BIGINT NOT NULL REFERENCES pools(id),
    period_start TIMESTAMP NOT NULL,
    period_end TIMESTAMP NOT NULL,
    status VARCHAR(32) NOT NULL,
    balance_snapshot JSONB,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    closed_at TIMESTAMP,
    CONSTRAINT uq_cash_comp_cycle_pool_period_end UNIQUE (pool_id, period_end)
);

CREATE INDEX IF NOT EXISTS idx_cash_comp_cycles_pool ON cash_compensation_cycles(pool_id, period_end DESC);

CREATE TABLE IF NOT EXISTS cash_compensation_transfers (
    id BIGSERIAL PRIMARY KEY,
    cycle_id BIGINT NOT NULL REFERENCES cash_compensation_cycles(id) ON DELETE CASCADE,
    business_id BIGINT NOT NULL REFERENCES businesses(id),
    direction VARCHAR(32) NOT NULL,
    amount NUMERIC(14, 2) NOT NULL,
    status VARCHAR(32) NOT NULL,
    proof_storage_key VARCHAR(512),
    proof_content_type VARCHAR(128),
    proof_uploaded_at TIMESTAMP,
    proof_uploaded_by_auth_user_id VARCHAR(128),
    reviewed_at TIMESTAMP,
    reviewed_by_auth_user_id VARCHAR(128),
    rejection_reason TEXT,
    admin_notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cash_comp_transfers_cycle ON cash_compensation_transfers(cycle_id);
CREATE INDEX IF NOT EXISTS idx_cash_comp_transfers_business ON cash_compensation_transfers(business_id);
