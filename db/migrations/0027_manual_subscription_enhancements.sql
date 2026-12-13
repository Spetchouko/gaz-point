-- Migration 0027 : Améliorations des demandes d'abonnement manuel
--
-- 1. Ajout de colonnes sur manual_subscription_request :
--    - business_name (nom commercial du vendeur)
--    - subscription_type (type d'abonnement souscrit)
--    - amount_paid (montant réellement payé en FCFA)
--    - payment_operator (opérateur utilisé pour l'envoi : MTN | ORANGE)
--    - sender_phone (numéro de la personne qui a envoyé l'argent)
--    - transaction_reference (référence de transaction Mobile Money)
--    - payment_date_time (date et heure du paiement)
--    - proof_of_payment_url (URL du justificatif de paiement)
--    - whatsapp_redirected_at (timestamp de redirection vers WhatsApp)
--    - whatsapp_send_declared_at (timestamp déclaration d'envoi WhatsApp)
--    - whatsapp_send_declared_by (qui a déclaré l'envoi)
--    - admin_confirmed_receipt_at (confirmation de réception par l'admin)
--    - admin_confirmed_receipt_by (qui a confirmé la réception)
--    - additional_info_requested_at (demande d'infos complémentaires)
--    - additional_info_requested_by (qui a demandé les infos)
--    - additional_info_requested_note (motif de la demande)
-- 2. Création de la table manual_subscription_event (journal d'audit)
--    avec index sur request_id, event_type et created_at.
-- Non destructif : seules des colonnes nulables sont ajoutées et une table
-- nouvelle est créée. Aucune donnée existante n'est modifiée ni supprimée.

ALTER TABLE "manual_subscription_request"
  ADD COLUMN IF NOT EXISTS "business_name" text;

ALTER TABLE "manual_subscription_request"
  ADD COLUMN IF NOT EXISTS "subscription_type" text;

ALTER TABLE "manual_subscription_request"
  ADD COLUMN IF NOT EXISTS "amount_paid" integer;

ALTER TABLE "manual_subscription_request"
  ADD COLUMN IF NOT EXISTS "payment_operator" text;

ALTER TABLE "manual_subscription_request"
  ADD COLUMN IF NOT EXISTS "sender_phone" text;

ALTER TABLE "manual_subscription_request"
  ADD COLUMN IF NOT EXISTS "transaction_reference" text;

ALTER TABLE "manual_subscription_request"
  ADD COLUMN IF NOT EXISTS "payment_date_time" timestamp;

ALTER TABLE "manual_subscription_request"
  ADD COLUMN IF NOT EXISTS "proof_of_payment_url" text;

ALTER TABLE "manual_subscription_request"
  ADD COLUMN IF NOT EXISTS "whatsapp_redirected_at" timestamp;

ALTER TABLE "manual_subscription_request"
  ADD COLUMN IF NOT EXISTS "whatsapp_send_declared_at" timestamp;

ALTER TABLE "manual_subscription_request"
  ADD COLUMN IF NOT EXISTS "whatsapp_send_declared_by" text;

ALTER TABLE "manual_subscription_request"
  ADD COLUMN IF NOT EXISTS "admin_confirmed_receipt_at" timestamp;

ALTER TABLE "manual_subscription_request"
  ADD COLUMN IF NOT EXISTS "admin_confirmed_receipt_by" text
    REFERENCES "user" ("id") ON DELETE SET NULL;

ALTER TABLE "manual_subscription_request"
  ADD COLUMN IF NOT EXISTS "additional_info_requested_at" timestamp;

ALTER TABLE "manual_subscription_request"
  ADD COLUMN IF NOT EXISTS "additional_info_requested_by" text
    REFERENCES "user" ("id") ON DELETE SET NULL;

ALTER TABLE "manual_subscription_request"
  ADD COLUMN IF NOT EXISTS "additional_info_requested_note" text;

CREATE INDEX IF NOT EXISTS "manual_subscription_request_created_idx"
  ON "manual_subscription_request" ("created_at");

CREATE TABLE IF NOT EXISTS "manual_subscription_event" (
  "id" text PRIMARY KEY NOT NULL,
  "request_id" text NOT NULL REFERENCES "manual_subscription_request" ("id") ON DELETE CASCADE,
  "event_type" text NOT NULL,
  "actor_id" text,
  "actor_name" text,
  "actor_role" text,
  "details" jsonb,
  "created_at" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "manual_subscription_event_request_id_idx"
  ON "manual_subscription_event" ("request_id");

CREATE INDEX IF NOT EXISTS "manual_subscription_event_type_idx"
  ON "manual_subscription_event" ("event_type");

CREATE INDEX IF NOT EXISTS "manual_subscription_event_created_idx"
  ON "manual_subscription_event" ("created_at");
