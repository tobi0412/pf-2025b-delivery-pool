-- Daily cash compensation is always on for active pools
ALTER TABLE pools ALTER COLUMN daily_cash_compensation_enabled SET DEFAULT true;
UPDATE pools SET daily_cash_compensation_enabled = true
WHERE daily_cash_compensation_enabled IS NULL OR daily_cash_compensation_enabled = false;
