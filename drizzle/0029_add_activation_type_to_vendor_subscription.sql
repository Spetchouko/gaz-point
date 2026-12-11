-- Add activation_type column to vendor_subscription to distinguish
-- paid subscriptions from promotional access.
-- Values: 'paid' (abonnement payé) | 'promo' (accès offert par l'admin) | null (legacy).
ALTER TABLE "vendor_subscription" ADD COLUMN "activation_type" text;

CREATE INDEX "vendor_subscription_activation_type_idx" ON "vendor_subscription" ("activation_type");
