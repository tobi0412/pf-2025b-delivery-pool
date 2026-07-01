-- Permite estados de flujo de incidencias (RETURNING, AWAITING_*).
-- Sin esto, reportar WRONG_ADDRESS u otras incidencias falla con orders_status_check.

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;

ALTER TABLE orders ADD CONSTRAINT orders_status_check
  CHECK (status IN (
    'PENDING',
    'READY',
    'ASSIGNED',
    'IN_TRAVEL',
    'DELIVERED',
    'CANCELLED',
    'RETURNING',
    'AWAITING_ADDRESS_FIX',
    'AWAITING_MERCHANT_REMEDIATION',
    'AWAITING_MERCHANT_CLOSED_CONFIRM'
  ));
