-- Spec 021 follow-up: timestamp when rider first exceeded cash_limit (overdue block scheduler)

ALTER TABLE riders ADD COLUMN IF NOT EXISTS cash_limit_exceeded_at TIMESTAMP;
