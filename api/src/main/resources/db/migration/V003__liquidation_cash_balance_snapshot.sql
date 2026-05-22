-- Spec 021: snapshot de balances inter-comercio al cerrar liquidación

ALTER TABLE liquidations ADD COLUMN IF NOT EXISTS cash_balance_snapshot JSONB;
