CREATE TABLE IF NOT EXISTS business_service_payments (
    id BIGSERIAL PRIMARY KEY,
    liquidation_id BIGINT NOT NULL REFERENCES liquidations(id) ON DELETE CASCADE,
    business_id BIGINT NOT NULL REFERENCES businesses(id),
    amount NUMERIC(14, 2) NOT NULL,
    status VARCHAR(32) NOT NULL,
    proof_storage_key VARCHAR(512),
    proof_content_type VARCHAR(128),
    proof_uploaded_at TIMESTAMP,
    proof_uploaded_by_auth_user_id VARCHAR(128),
    reviewed_at TIMESTAMP,
    reviewed_by_auth_user_id VARCHAR(128),
    rejection_reason TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_business_service_payment_liq_biz UNIQUE (liquidation_id, business_id)
);

CREATE INDEX IF NOT EXISTS idx_business_service_payments_liquidation ON business_service_payments(liquidation_id);

ALTER TABLE rider_payouts ADD COLUMN IF NOT EXISTS proof_storage_key VARCHAR(512);
ALTER TABLE rider_payouts ADD COLUMN IF NOT EXISTS proof_content_type VARCHAR(128);
ALTER TABLE rider_payouts ADD COLUMN IF NOT EXISTS proof_uploaded_at TIMESTAMP;
