-- Manual subscription request table for manual payment validation flow
CREATE TABLE "manual_subscription_request" (
	"id" text PRIMARY KEY,
	"vendor_id" text NOT NULL,
	"amount" integer NOT NULL,
	"currency" text DEFAULT 'XAF' NOT NULL,
	"duration_days" integer DEFAULT 30 NOT NULL,
	"payment_provider" text DEFAULT 'manual' NOT NULL,
	"mobile_money_number" text NOT NULL,
	"mobile_money_operator" text NOT NULL,
	"beneficiary_name" text,
	"whatsapp_number" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"submitted_at" timestamp DEFAULT now() NOT NULL,
	"reviewed_at" timestamp,
	"reviewed_by" text,
	"rejection_reason" text,
	"subscription_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX "manual_subscription_request_vendor_id_idx" ON "manual_subscription_request" ("vendor_id");
CREATE INDEX "manual_subscription_request_status_idx" ON "manual_subscription_request" ("status");

ALTER TABLE "manual_subscription_request" ADD CONSTRAINT "manual_subscription_request_vendor_id_user_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "user"("id") ON DELETE CASCADE;
ALTER TABLE "manual_subscription_request" ADD CONSTRAINT "manual_subscription_request_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "user"("id") ON DELETE SET NULL;
ALTER TABLE "manual_subscription_request" ADD CONSTRAINT "manual_subscription_request_subscription_id_vendor_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "vendor_subscription"("id") ON DELETE SET NULL;