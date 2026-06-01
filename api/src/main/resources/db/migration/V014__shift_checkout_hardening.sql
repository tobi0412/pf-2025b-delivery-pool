-- Hardening for weekly shift checkout: ensure varchar columns fit current enums.

ALTER TABLE IF EXISTS rider_honorario_adjustments
    ALTER COLUMN code TYPE VARCHAR(64);

ALTER TABLE IF EXISTS shift_reservations
    ALTER COLUMN status TYPE VARCHAR(32);

ALTER TABLE IF EXISTS shift_reservation_events
    ALTER COLUMN event_type TYPE VARCHAR(32);
