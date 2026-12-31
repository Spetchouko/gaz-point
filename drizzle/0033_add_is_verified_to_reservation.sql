-- Migration 0033: Add is_verified column to reservation table
-- This field tracks whether a reservation code has been verified by the vendor.
-- Default is false. A reservation with is_verified = false appears in "Réservations reçues".
-- After vendor verification, is_verified is set to true, and the reservation moves to "Réservations vérifiées".

ALTER TABLE "reservation"
ADD COLUMN IF NOT EXISTS "is_verified" boolean DEFAULT false NOT NULL;

COMMENT ON COLUMN "reservation"."is_verified" IS
'Indique si le code de réservation a été vérifié par le vendeur.';
'Valeur par défaut : false';
'false = Réservation dans "Réservations reçues" (attente vérification)';
'true = Réservation dans "Réservations vérifiées" (code vérifié)';
