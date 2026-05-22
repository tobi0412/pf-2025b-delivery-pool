-- Spec 020: rendición bilateral — columnas adicionales en payments (idempotente)

ALTER TABLE payments ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMP;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS rejection_reason VARCHAR(500);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS confirmed_by_business_id BIGINT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS suggested_business_id BIGINT;
