-- Shift reservations are recurrent weekly subscriptions.
-- Existing shift data is intentionally discarded: the previous date-based model is incompatible.

DROP TABLE IF EXISTS pool_shift_slot_exceptions;
DROP TABLE IF EXISTS shift_reservation_events;
DROP TABLE IF EXISTS shift_reservations;

CREATE TABLE shift_reservations (
    id BIGSERIAL PRIMARY KEY,
    rider_id BIGINT NOT NULL REFERENCES riders(id),
    slot_id BIGINT NOT NULL REFERENCES pool_shift_slots(id),
    service_date DATE NOT NULL,
    scheduled_start_time TIME NOT NULL,
    scheduled_end_time TIME NOT NULL,
    scheduled_label VARCHAR(64),
    status VARCHAR(16) NOT NULL DEFAULT 'RESERVED',
    checked_in_at TIMESTAMP,
    check_in_reminder_sent_at TIMESTAMP,
    checked_out_at TIMESTAMP,
    end_overrun_penalty_applied BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP,
    updated_at TIMESTAMP,
    CONSTRAINT uk_shift_reservation UNIQUE (rider_id, slot_id)
);

CREATE INDEX idx_shift_reservations_slot ON shift_reservations (slot_id);
CREATE INDEX idx_shift_reservations_service_date ON shift_reservations (service_date);

CREATE TABLE shift_reservation_events (
    id BIGSERIAL PRIMARY KEY,
    rider_id BIGINT NOT NULL REFERENCES riders(id),
    pool_id BIGINT NOT NULL REFERENCES pools(id),
    slot_id BIGINT REFERENCES pool_shift_slots(id),
    service_date DATE NOT NULL,
    reservation_id BIGINT,
    event_type VARCHAR(16) NOT NULL,
    occurred_at TIMESTAMP WITH TIME ZONE NOT NULL,
    scheduled_start_time TIME NOT NULL,
    scheduled_end_time TIME NOT NULL,
    scheduled_label VARCHAR(64),
    presence_started_at TIMESTAMP WITH TIME ZONE,
    presence_ended_at TIMESTAMP WITH TIME ZONE,
    metadata_json TEXT
);

CREATE INDEX idx_shift_reservation_events_pool_date
    ON shift_reservation_events (pool_id, service_date);

CREATE INDEX idx_shift_reservation_events_rider_date
    ON shift_reservation_events (rider_id, service_date);

CREATE TABLE pool_shift_slot_exceptions (
    id BIGSERIAL PRIMARY KEY,
    slot_id BIGINT NOT NULL REFERENCES pool_shift_slots(id),
    service_date DATE NOT NULL,
    cancelled BOOLEAN NOT NULL DEFAULT FALSE,
    start_time TIME,
    end_time TIME,
    label VARCHAR(64),
    max_motorcycles INTEGER,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uk_shift_slot_exception UNIQUE (slot_id, service_date)
);
