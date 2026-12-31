-- Migration 0032: Add client_hidden_at column to reservation table
-- This field tracks when a client hides a reservation from their personal dashboard.
-- It is a logical hide, not a physical deletion. The reservation data is preserved
-- for vendors and administrators.

ALTER TABLE "reservation"
ADD COLUMN IF NOT EXISTS "client_hidden_at" TIMESTAMP;

COMMENT ON COLUMN "reservation"."client_hidden_at" IS
'Timestamp when the client hid this reservation from their personal dashboard. '
'Null means the reservation is still visible to the client. '
'This is a soft/hide marker, not a deletion.';

