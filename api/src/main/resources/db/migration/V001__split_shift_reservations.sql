-- Idempotent migration: rider_shift_bookings -> shift_reservations + shift_reservation_events
-- Run once in Supabase (prod has ~3 historical rows, 0 active BOOKED).

CREATE TABLE IF NOT EXISTS shift_reservations (
    id BIGSERIAL PRIMARY KEY,
    rider_id BIGINT NOT NULL REFERENCES riders(id),
    slot_id BIGINT NOT NULL REFERENCES pool_shift_slots(id),
    service_date DATE NOT NULL,
    checked_in_at TIMESTAMP,
    check_in_reminder_sent_at TIMESTAMP,
    checked_out_at TIMESTAMP,
    created_at TIMESTAMP,
    updated_at TIMESTAMP,
    CONSTRAINT uk_shift_reservation UNIQUE (rider_id, slot_id, service_date)
);

CREATE TABLE IF NOT EXISTS shift_reservation_events (
    id BIGSERIAL PRIMARY KEY,
    rider_id BIGINT NOT NULL REFERENCES riders(id),
    slot_id BIGINT NOT NULL REFERENCES pool_shift_slots(id),
    service_date DATE NOT NULL,
    reservation_id BIGINT,
    event_type VARCHAR(16) NOT NULL,
    occurred_at TIMESTAMP NOT NULL,
    metadata_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_shift_reservation_events_pool_date
    ON shift_reservation_events (slot_id, service_date);

CREATE INDEX IF NOT EXISTS idx_shift_reservation_events_rider_date
    ON shift_reservation_events (rider_id, service_date);

-- Active BOOKED rows -> shift_reservations (preserve ids when possible)
INSERT INTO shift_reservations (
    id, rider_id, slot_id, service_date,
    checked_in_at, check_in_reminder_sent_at, checked_out_at,
    created_at, updated_at
)
SELECT
    b.id, b.rider_id, b.slot_id, b.service_date,
    b.checked_in_at, b.check_in_reminder_sent_at, b.checked_out_at,
    b.created_at, b.updated_at
FROM rider_shift_bookings b
WHERE b.status = 'BOOKED'
ON CONFLICT (rider_id, slot_id, service_date) DO NOTHING;

-- Historical / terminal rows -> events
INSERT INTO shift_reservation_events (
    rider_id, slot_id, service_date, reservation_id,
    event_type, occurred_at, metadata_json
)
SELECT
    b.rider_id, b.slot_id, b.service_date, b.id,
    'BOOKED', COALESCE(b.created_at, NOW()), NULL
FROM rider_shift_bookings b
WHERE NOT EXISTS (
    SELECT 1 FROM shift_reservation_events e
    WHERE e.reservation_id = b.id AND e.event_type = 'BOOKED'
);

INSERT INTO shift_reservation_events (
    rider_id, slot_id, service_date, reservation_id,
    event_type, occurred_at, metadata_json
)
SELECT
    b.rider_id, b.slot_id, b.service_date, b.id,
    'CHECK_IN', b.checked_in_at, NULL
FROM rider_shift_bookings b
WHERE b.checked_in_at IS NOT NULL;

INSERT INTO shift_reservation_events (
    rider_id, slot_id, service_date, reservation_id,
    event_type, occurred_at, metadata_json
)
SELECT
    b.rider_id, b.slot_id, b.service_date, b.id,
    'CHECK_OUT', b.checked_out_at, NULL
FROM rider_shift_bookings b
WHERE b.checked_out_at IS NOT NULL;

INSERT INTO shift_reservation_events (
    rider_id, slot_id, service_date, reservation_id,
    event_type, occurred_at, metadata_json
)
SELECT
    b.rider_id, b.slot_id, b.service_date, b.id,
    CASE b.status
        WHEN 'CANCELLED' THEN CASE WHEN COALESCE(b.late_cancel, false) THEN 'LATE_CANCEL' ELSE 'CANCELLED' END
        WHEN 'NO_SHOW' THEN 'NO_SHOW'
        WHEN 'COMPLETED' THEN 'COMPLETED'
        ELSE NULL
    END,
    COALESCE(b.updated_at, b.created_at, NOW()),
    CASE WHEN COALESCE(b.late_cancel, false) THEN '{"late_cancel":true}' ELSE NULL END
FROM rider_shift_bookings b
WHERE b.status IN ('CANCELLED', 'NO_SHOW', 'COMPLETED');

-- Update compliance metadata booking_id -> reservation_id + shift_event_id where possible
UPDATE rider_compliance_events c
SET metadata_json = regexp_replace(
    c.metadata_json,
    '"booking_id":(\d+)',
    '"reservation_id":\1,"shift_event_id":null'
)
WHERE c.metadata_json LIKE '%booking_id%';

-- Drop legacy table (only if migration ran)
DROP TABLE IF EXISTS rider_shift_bookings;

SELECT setval(
    pg_get_serial_sequence('shift_reservations', 'id'),
    COALESCE((SELECT MAX(id) FROM shift_reservations), 1)
);
