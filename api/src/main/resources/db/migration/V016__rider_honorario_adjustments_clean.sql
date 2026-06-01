-- Dev reset: rider_honorario_adjustments was created inconsistently by ddl-auto=update.
-- Safe to drop: pre-production, no honorario adjustments to preserve.

DROP TABLE IF EXISTS rider_honorario_adjustments CASCADE;

DROP SEQUENCE IF EXISTS rider_honorario_adjustments_id_seq;

CREATE TABLE rider_honorario_adjustments (
    id BIGSERIAL PRIMARY KEY,
    rider_id BIGINT NOT NULL REFERENCES riders(id),
    liquidation_id BIGINT REFERENCES liquidations(id),
    order_id BIGINT REFERENCES orders(id),
    type VARCHAR(16) NOT NULL,
    code VARCHAR(64) NOT NULL,
    amount NUMERIC(14, 2) NOT NULL,
    notes VARCHAR(2000),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_rider_honorario_adjustments_rider
    ON rider_honorario_adjustments(rider_id);

CREATE INDEX idx_rider_honorario_adjustments_liquidation
    ON rider_honorario_adjustments(liquidation_id);
