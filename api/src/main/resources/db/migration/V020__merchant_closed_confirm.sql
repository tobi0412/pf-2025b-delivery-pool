ALTER TABLE orders ADD COLUMN IF NOT EXISTS merchant_closed_confirm_deadline_at TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_orders_merchant_closed_confirm_deadline
    ON orders (merchant_closed_confirm_deadline_at);
