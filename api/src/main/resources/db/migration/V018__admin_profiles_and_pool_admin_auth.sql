CREATE TABLE IF NOT EXISTS admin_profiles (
    id BIGSERIAL PRIMARY KEY,
    auth_user_id VARCHAR(64) NOT NULL UNIQUE,
    email VARCHAR(255),
    name VARCHAR(255),
    payout_cbu VARCHAR(22),
    payout_alias VARCHAR(64),
    created_at TIMESTAMP,
    updated_at TIMESTAMP
);

ALTER TABLE pools ADD COLUMN IF NOT EXISTS admin_auth_user_id VARCHAR(64);

ALTER TABLE pools DROP COLUMN IF EXISTS admin_business_id;
