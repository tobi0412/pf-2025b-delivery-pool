-- Ejecutar una vez en Supabase SQL Editor (o psql contra la misma DB del backend).
-- Sin esto, crear invitaciones falla con 500 (column invitee_type does not exist).

ALTER TABLE pool_invitations
  ADD COLUMN IF NOT EXISTS invitee_type VARCHAR(16);

UPDATE pool_invitations
SET invitee_type = 'BUSINESS'
WHERE invitee_type IS NULL;

ALTER TABLE pool_invitations
  ALTER COLUMN invitee_type SET NOT NULL;

ALTER TABLE pool_invitations
  ALTER COLUMN invitee_type SET DEFAULT 'BUSINESS';
