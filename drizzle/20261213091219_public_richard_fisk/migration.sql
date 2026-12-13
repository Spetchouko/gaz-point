CREATE TABLE "vendor_promo_offer" (
	"id" text PRIMARY KEY,
	"title" text NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"start_at" timestamp NOT NULL,
	"duration_days" integer DEFAULT 30 NOT NULL,
	"end_at" timestamp NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "vendor_promo_access" ADD COLUMN "source" text DEFAULT 'individual' NOT NULL;--> statement-breakpoint
ALTER TABLE "vendor_promo_access" ADD COLUMN "offer_id" text;--> statement-breakpoint
CREATE INDEX "vendor_promo_access_source_idx" ON "vendor_promo_access" ("source");--> statement-breakpoint
CREATE INDEX "vendor_promo_access_offer_id_idx" ON "vendor_promo_access" ("offer_id");--> statement-breakpoint
CREATE INDEX "vendor_promo_offer_is_active_idx" ON "vendor_promo_offer" ("is_active");--> statement-breakpoint
CREATE INDEX "vendor_promo_offer_start_end_idx" ON "vendor_promo_offer" ("start_at","end_at");--> statement-breakpoint
ALTER TABLE "vendor_promo_access" ADD CONSTRAINT "vendor_promo_access_offer_id_vendor_promo_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "vendor_promo_offer"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "vendor_promo_offer" ADD CONSTRAINT "vendor_promo_offer_created_by_user_id_fkey" FOREIGN KEY ("created_by") REFERENCES "user"("id") ON DELETE CASCADE;