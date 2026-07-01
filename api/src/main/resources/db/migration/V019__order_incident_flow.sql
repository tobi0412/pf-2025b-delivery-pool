ALTER TABLE orders ADD COLUMN IF NOT EXISTS return_required BOOLEAN;
UPDATE orders SET return_required = FALSE WHERE return_required IS NULL;
ALTER TABLE orders ALTER COLUMN return_required SET DEFAULT FALSE;
ALTER TABLE orders ALTER COLUMN return_required SET NOT NULL;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS return_confirmed_at TIMESTAMP;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS active_incident_id BIGINT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS address_correction_deadline_at TIMESTAMP;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS merchant_remediation_deadline_at TIMESTAMP;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS pre_incident_status VARCHAR(32);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS return_marked_at_merchant_at TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_orders_address_correction_deadline
    ON orders (address_correction_deadline_at);

CREATE INDEX IF NOT EXISTS idx_orders_merchant_remediation_deadline
    ON orders (merchant_remediation_deadline_at);

CREATE INDEX IF NOT EXISTS idx_orders_return_required
    ON orders (return_required);
