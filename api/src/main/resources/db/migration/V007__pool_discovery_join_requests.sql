ALTER TABLE pools ADD COLUMN IF NOT EXISTS open_for_requests BOOLEAN DEFAULT true;
ALTER TABLE pools ADD COLUMN IF NOT EXISTS max_riders INT;
ALTER TABLE pools ADD COLUMN IF NOT EXISTS max_businesses INT;

ALTER TABLE riders ADD COLUMN IF NOT EXISTS pool_join_blocked BOOLEAN DEFAULT false;
ALTER TABLE riders ADD COLUMN IF NOT EXISTS pool_join_blocked_reason VARCHAR(64);
ALTER TABLE riders ADD COLUMN IF NOT EXISTS pool_join_blocked_at TIMESTAMP;
ALTER TABLE riders ADD COLUMN IF NOT EXISTS pool_join_blocked_pool_id BIGINT;

ALTER TABLE businesses ADD COLUMN IF NOT EXISTS pool_join_blocked BOOLEAN DEFAULT false;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS pool_join_blocked_reason VARCHAR(64);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS pool_join_blocked_at TIMESTAMP;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS pool_join_blocked_pool_id BIGINT;

CREATE TABLE IF NOT EXISTS pool_join_requests (
    id BIGSERIAL PRIMARY KEY,
    pool_id BIGINT NOT NULL,
    requester_type VARCHAR(16) NOT NULL,
    rider_id BIGINT,
    business_id BIGINT,
    status VARCHAR(32) NOT NULL,
    message TEXT,
    terms_version VARCHAR(32),
    terms_accepted_at TIMESTAMP,
    rejection_reason VARCHAR(64),
    resolved_by_auth_user_id VARCHAR(64),
    created_at TIMESTAMP NOT NULL,
    resolved_at TIMESTAMP,
    expires_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pool_join_requests_pool_status ON pool_join_requests(pool_id, status);
CREATE INDEX IF NOT EXISTS idx_pool_join_requests_rider ON pool_join_requests(rider_id);
CREATE INDEX IF NOT EXISTS idx_pool_join_requests_business ON pool_join_requests(business_id);
