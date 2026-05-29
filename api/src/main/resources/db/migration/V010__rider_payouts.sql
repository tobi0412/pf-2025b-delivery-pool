CREATE TABLE IF NOT EXISTS rider_payouts (
    id BIGSERIAL PRIMARY KEY,
    liquidation_id BIGINT NOT NULL REFERENCES liquidations(id) ON DELETE CASCADE,
    rider_id BIGINT NOT NULL REFERENCES riders(id),
    amount NUMERIC(14, 2) NOT NULL,
    status VARCHAR(32) NOT NULL,
    paid_at TIMESTAMP,
    paid_by_auth_user_id VARCHAR(128),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_rider_payout_liq_rider UNIQUE (liquidation_id, rider_id)
);

CREATE INDEX IF NOT EXISTS idx_rider_payouts_liquidation ON rider_payouts(liquidation_id);
CREATE INDEX IF NOT EXISTS idx_rider_payouts_rider ON rider_payouts(rider_id);
