-- Migration 0030: Rename activation_type to activation_source
-- Distinguish paid subscriptions (payment) from promotional access (promotion)
-- Values: 'payment' (abonnement payé) | 'promotion' (accès offert par l'admin) | null (legacy)

-- Rename the column
ALTER TABLE "vendor_subscription" RENAME COLUMN "activation_type" TO "activation_source";

-- Migrate existing values to the new vocabulary
UPDATE "vendor_subscription" SET "activation_source" = 'payment' WHERE "activation_source" = 'paid';
UPDATE "vendor_subscription" SET "activation_source" = 'promotion' WHERE "activation_source" = 'promo';

-- Recreate the index under the new name
DROP INDEX IF EXISTS "vendor_subscription_activation_type_idx";
CREATE INDEX "vendor_subscription_activation_source_idx" ON "vendor_subscription" ("activation_source");
