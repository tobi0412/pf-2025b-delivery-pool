-- Spec 023: gracia de rendición en próximo local antes de exclusión

ALTER TABLE riders ADD COLUMN IF NOT EXISTS settlement_due_business_id BIGINT;
ALTER TABLE riders ADD COLUMN IF NOT EXISTS settlement_due_deadline_at TIMESTAMP;

ALTER TABLE pools ADD COLUMN IF NOT EXISTS settlement_grace_hours INT;
