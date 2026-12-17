CREATE TABLE "manual_subscription_event" (
	"id" text PRIMARY KEY,
	"request_id" text NOT NULL,
	"event_type" text NOT NULL,
	"actor_id" text,
	"actor_name" text,
	"actor_role" text,
	"details" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_onboarding_progress" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"path" text NOT NULL,
	"current_step" integer DEFAULT 0 NOT NULL,
	"completed_steps" jsonb DEFAULT '[]' NOT NULL,
	"status" text DEFAULT 'in_progress' NOT NULL,
	"last_step_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD COLUMN "business_name" text;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD COLUMN "subscription_type" text;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD COLUMN "amount_paid" integer;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD COLUMN "payment_operator" text;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD COLUMN "sender_phone" text;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD COLUMN "transaction_reference" text;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD COLUMN "payment_date_time" timestamp;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD COLUMN "proof_of_payment_url" text;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD COLUMN "whatsapp_redirected_at" timestamp;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD COLUMN "whatsapp_send_declared_at" timestamp;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD COLUMN "whatsapp_send_declared_by" text;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD COLUMN "admin_confirmed_receipt_at" timestamp;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD COLUMN "admin_confirmed_receipt_by" text;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD COLUMN "additional_info_requested_at" timestamp;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD COLUMN "additional_info_requested_by" text;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD COLUMN "additional_info_requested_note" text;--> statement-breakpoint
CREATE INDEX "manual_subscription_event_request_id_idx" ON "manual_subscription_event" ("request_id");--> statement-breakpoint
CREATE INDEX "manual_subscription_event_type_idx" ON "manual_subscription_event" ("event_type");--> statement-breakpoint
CREATE INDEX "manual_subscription_event_created_idx" ON "manual_subscription_event" ("created_at");--> statement-breakpoint
CREATE INDEX "manual_subscription_request_created_idx" ON "manual_subscription_request" ("created_at");--> statement-breakpoint
CREATE INDEX "user_onboarding_progress_user_id_idx" ON "user_onboarding_progress" ("user_id");--> statement-breakpoint
CREATE INDEX "user_onboarding_progress_path_idx" ON "user_onboarding_progress" ("path");--> statement-breakpoint
CREATE UNIQUE INDEX "user_onboarding_progress_user_path_unique_idx" ON "user_onboarding_progress" ("user_id","path");--> statement-breakpoint
ALTER TABLE "manual_subscription_event" ADD CONSTRAINT "manual_subscription_event_EXdYSSHvnKEW_fkey" FOREIGN KEY ("request_id") REFERENCES "manual_subscription_request"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD CONSTRAINT "manual_subscription_request_97vOUPujCI8R_fkey" FOREIGN KEY ("admin_confirmed_receipt_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD CONSTRAINT "manual_subscription_request_5S9vXLqFPqIY_fkey" FOREIGN KEY ("additional_info_requested_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "user_onboarding_progress" ADD CONSTRAINT "user_onboarding_progress_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;