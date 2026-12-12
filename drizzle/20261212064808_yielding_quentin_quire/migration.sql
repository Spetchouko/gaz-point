CREATE TABLE "account" (
	"id" text PRIMARY KEY,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_action" (
	"id" text PRIMARY KEY,
	"admin_id" text NOT NULL,
	"target_type" text,
	"target_id" text,
	"action" text,
	"details" text,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "avis" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"author_name" text NOT NULL,
	"author_role" text NOT NULL,
	"author_image" text,
	"city" text,
	"quote" text NOT NULL,
	"rating" integer,
	"status" text DEFAULT 'pending' NOT NULL,
	"reservation_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brand" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "collaborateur_permission" (
	"id" text PRIMARY KEY,
	"collaborator_id" text NOT NULL,
	"module" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "disponibilite" (
	"id" text PRIMARY KEY,
	"point_id" text NOT NULL,
	"vendor_id" text,
	"status" text NOT NULL,
	"note" text,
	"quantity" integer,
	"reserved_quantity" integer DEFAULT 0 NOT NULL,
	"price" integer,
	"format" text,
	"brand" text,
	"weight_kg" text,
	"expires_at" timestamp,
	"phone" text,
	"reported_by" text,
	"reported_by_name" text NOT NULL,
	"source" text NOT NULL,
	"delivery" boolean DEFAULT false NOT NULL,
	"exchange" boolean DEFAULT false NOT NULL,
	"gas_sale" boolean DEFAULT false NOT NULL,
	"consigne" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gas_format" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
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
--> statement-breakpoint
CREATE TABLE "notification" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"link" text,
	"read" boolean DEFAULT false NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_transaction" (
	"id" text PRIMARY KEY,
	"vendor_id" text NOT NULL,
	"geniuspay_reference" text NOT NULL UNIQUE,
	"geniuspay_id" integer,
	"amount" integer NOT NULL,
	"currency" text DEFAULT 'XAF' NOT NULL,
	"fees" integer,
	"net_amount" integer,
	"status" text NOT NULL,
	"payment_method" text,
	"payment_provider" text,
	"customer_name" text,
	"customer_email" text,
	"customer_phone" text,
	"checkout_url" text,
	"success_url" text,
	"error_url" text,
	"metadata" text,
	"environment" text NOT NULL,
	"initiated_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp,
	"webhook_received_at" timestamp,
	"webhook_verified" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "point_de_vente" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"district" text NOT NULL,
	"address" text NOT NULL,
	"phone" text,
	"brands" text[],
	"formats" text[],
	"delivery_enabled" boolean DEFAULT false NOT NULL,
	"delivery_fee" integer DEFAULT 0 NOT NULL,
	"delivery_description" text,
	"exchange_enabled" boolean DEFAULT false NOT NULL,
	"exchange_fee" integer,
	"exchange_brands" text[] DEFAULT '{}'::text[],
	"exchange_formats" text[] DEFAULT '{}'::text[],
	"gas_sale_enabled" boolean DEFAULT false NOT NULL,
	"gas_sale_fee" integer,
	"gas_sale_brands" text[] DEFAULT '{}'::text[],
	"gas_sale_formats" text[] DEFAULT '{}'::text[],
	"consigne_enabled" boolean DEFAULT false NOT NULL,
	"consigne_fee" integer,
	"consigne_brands" text[] DEFAULT '{}'::text[],
	"consigne_formats" text[] DEFAULT '{}'::text[],
	"rating_average" integer,
	"rating_count" integer DEFAULT 0 NOT NULL,
	"badge" text DEFAULT 'none' NOT NULL,
	"vendor_id" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "point_de_vente_bouteille" (
	"id" text PRIMARY KEY,
	"point_de_vente_id" text NOT NULL,
	"brand_id" text NOT NULL,
	"format" text NOT NULL,
	"quantity" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "point_de_vente_rating" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"point_id" text NOT NULL,
	"reservation_id" text NOT NULL,
	"rating" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "point_de_vente_tarif" (
	"id" text PRIMARY KEY,
	"point_de_vente_id" text NOT NULL,
	"service_type" text NOT NULL,
	"brand" text NOT NULL,
	"format" text NOT NULL,
	"brand_key" text NOT NULL,
	"format_key" text NOT NULL,
	"price" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "publicite" (
	"id" text PRIMARY KEY,
	"title" text NOT NULL,
	"description" text,
	"image" text,
	"price" integer,
	"price_label" text,
	"location" text,
	"phone" text,
	"link_url" text,
	"slot" text DEFAULT 'home_hero' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"start_at" timestamp,
	"end_at" timestamp,
	"duration" integer,
	"priority" integer DEFAULT 0,
	"display_order" integer DEFAULT 0,
	"mode" text DEFAULT 'composed' NOT NULL,
	"text_align" text DEFAULT 'left',
	"text_color" text DEFAULT '#FFFFFF',
	"background_overlay" text DEFAULT 'rgba(0,0,0,0.3)',
	"image_fit" text DEFAULT 'cover',
	"title_position" text DEFAULT 'top-left',
	"description_position" text DEFAULT 'bottom-left',
	"title_h_align" text DEFAULT 'left',
	"title_v_align" text DEFAULT 'top',
	"title_font_size" integer DEFAULT 28,
	"title_color" text DEFAULT '#FFFFFF',
	"title_visible" boolean DEFAULT true,
	"desc_h_align" text DEFAULT 'left',
	"desc_v_align" text DEFAULT 'bottom',
	"desc_font_size" integer DEFAULT 18,
	"desc_color" text DEFAULT '#FFFFFF',
	"desc_visible" boolean DEFAULT true,
	"cta_text" text DEFAULT 'En savoir plus',
	"cta_h_align" text DEFAULT 'left',
	"cta_v_align" text DEFAULT 'bottom',
	"cta_bg_color" text DEFAULT '#22C55E',
	"cta_text_color" text DEFAULT '#FFFFFF',
	"cta_visible" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "publicite_event" (
	"id" text PRIMARY KEY,
	"publicite_id" text NOT NULL,
	"event_type" text NOT NULL,
	"conversion_type" text,
	"slot" text,
	"source_category" text,
	"referrer_host" text,
	"utm_source" text,
	"utm_medium" text,
	"utm_campaign" text,
	"path" text,
	"visitor_id" text,
	"session_id" text,
	"attribution_window_days" integer,
	"consented" boolean DEFAULT false NOT NULL,
	"event_key" text NOT NULL UNIQUE,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recharge" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"point_id" text,
	"point_name" text NOT NULL,
	"format" text NOT NULL,
	"price" integer NOT NULL,
	"purchased_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reservation" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"client_name" text NOT NULL,
	"client_phone" text,
	"vendor_id" text NOT NULL,
	"point_id" text NOT NULL,
	"disponibilite_id" text,
	"brand" text NOT NULL,
	"format" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"reservation_code" text NOT NULL UNIQUE,
	"amount" integer DEFAULT 500 NOT NULL,
	"depot_amount" integer,
	"reservation_fee" integer DEFAULT 500 NOT NULL,
	"delivery_fee" integer,
	"gas_price" integer,
	"exchange_fee" integer,
	"gas_sale_fee" integer,
	"delivery_mode" text,
	"estimated_pickup_date" timestamp,
	"cancellation_deadline" timestamp,
	"amount_type" text DEFAULT 'reservation' NOT NULL,
	"status" text DEFAULT 'confirmed' NOT NULL,
	"reserved_at" timestamp DEFAULT now() NOT NULL,
	"collected_at" timestamp,
	"cancelled_at" timestamp,
	"expires_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL UNIQUE,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "traffic_event" (
	"id" text PRIMARY KEY,
	"event_type" text NOT NULL,
	"path" text,
	"referrer" text,
	"utm_source" text,
	"utm_medium" text,
	"utm_campaign" text,
	"user_id" text,
	"consented" boolean DEFAULT false NOT NULL,
	"session_id" text,
	"metadata" jsonb,
	"user_agent" text,
	"screen_width" integer,
	"screen_height" integer,
	"viewport_width" integer,
	"viewport_height" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"email" text NOT NULL UNIQUE,
	"email_verified" boolean DEFAULT false NOT NULL,
	"phone_number" text,
	"phone_verified" boolean DEFAULT false,
	"phone_number_verified" boolean DEFAULT false,
	"role" text DEFAULT 'client' NOT NULL,
	"image" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"must_change_password" boolean DEFAULT false NOT NULL,
	"approval_status" text DEFAULT 'none' NOT NULL,
	"approval_requested_at" timestamp,
	"approval_processed_at" timestamp,
	"approval_processed_by" text,
	"rejection_reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"last_login_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "user_preference" (
	"user_id" text PRIMARY KEY,
	"notify_reservations" boolean DEFAULT true NOT NULL,
	"notify_availability" boolean DEFAULT true NOT NULL,
	"notify_system" boolean DEFAULT true NOT NULL,
	"notify_marketing" boolean DEFAULT false NOT NULL,
	"theme_preference" text DEFAULT 'system' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vendor_onboarding" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL UNIQUE,
	"point_name" text NOT NULL,
	"district" text NOT NULL,
	"address" text NOT NULL,
	"phone" text,
	"brands" text[] DEFAULT '{}'::text[] NOT NULL,
	"inventory" jsonb DEFAULT '[]' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"point_de_vente_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vendor_promo_access" (
	"id" text PRIMARY KEY,
	"vendor_id" text NOT NULL,
	"granted_by" text NOT NULL,
	"revoked_by" text,
	"status" text DEFAULT 'active' NOT NULL,
	"period_start" timestamp NOT NULL,
	"period_end" timestamp NOT NULL,
	"duration_days" integer DEFAULT 30 NOT NULL,
	"reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"revoked_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "vendor_subscription" (
	"id" text PRIMARY KEY,
	"vendor_id" text NOT NULL UNIQUE,
	"status" text DEFAULT 'inactive' NOT NULL,
	"current_period_start" timestamp,
	"current_period_end" timestamp,
	"cancelled_at" timestamp,
	"last_payment_at" timestamp,
	"last_payment_reference" text,
	"amount" integer DEFAULT 5000 NOT NULL,
	"currency" text DEFAULT 'XAF' NOT NULL,
	"activation_source" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" ("user_id");--> statement-breakpoint
CREATE INDEX "admin_action_admin_id_idx" ON "admin_action" ("admin_id");--> statement-breakpoint
CREATE INDEX "admin_action_created_at_idx" ON "admin_action" ("created_at");--> statement-breakpoint
CREATE INDEX "avis_status_created_idx" ON "avis" ("status","created_at");--> statement-breakpoint
CREATE INDEX "avis_user_id_idx" ON "avis" ("user_id");--> statement-breakpoint
CREATE INDEX "avis_reservation_id_idx" ON "avis" ("reservation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "avis_vendor_reservation_unique_idx" ON "avis" ("user_id","reservation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_name_key_idx" ON "brand" ("name_key");--> statement-breakpoint
CREATE INDEX "collaborateur_permission_collab_idx" ON "collaborateur_permission" ("collaborator_id");--> statement-breakpoint
CREATE UNIQUE INDEX "collaborateur_permission_module_idx" ON "collaborateur_permission" ("collaborator_id","module");--> statement-breakpoint
CREATE INDEX "disponibilite_point_id_idx" ON "disponibilite" ("point_id");--> statement-breakpoint
CREATE INDEX "disponibilite_vendor_id_idx" ON "disponibilite" ("vendor_id");--> statement-breakpoint
CREATE INDEX "disponibilite_status_created_idx" ON "disponibilite" ("status","created_at");--> statement-breakpoint
CREATE INDEX "disponibilite_brand_format_idx" ON "disponibilite" ("brand","format");--> statement-breakpoint
CREATE INDEX "disponibilite_point_id_created_at_idx" ON "disponibilite" ("point_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "gas_format_name_key_idx" ON "gas_format" ("name_key");--> statement-breakpoint
CREATE INDEX "manual_subscription_request_vendor_id_idx" ON "manual_subscription_request" ("vendor_id");--> statement-breakpoint
CREATE INDEX "manual_subscription_request_status_idx" ON "manual_subscription_request" ("status");--> statement-breakpoint
CREATE INDEX "notification_user_id_idx" ON "notification" ("user_id");--> statement-breakpoint
CREATE INDEX "notification_read_idx" ON "notification" ("read");--> statement-breakpoint
CREATE INDEX "notification_archived_idx" ON "notification" ("archived");--> statement-breakpoint
CREATE INDEX "notification_user_created_idx" ON "notification" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "payment_transaction_vendor_id_idx" ON "payment_transaction" ("vendor_id");--> statement-breakpoint
CREATE INDEX "payment_transaction_geniuspay_reference_idx" ON "payment_transaction" ("geniuspay_reference");--> statement-breakpoint
CREATE INDEX "payment_transaction_status_idx" ON "payment_transaction" ("status");--> statement-breakpoint
CREATE INDEX "payment_transaction_created_at_idx" ON "payment_transaction" ("created_at");--> statement-breakpoint
CREATE INDEX "payment_transaction_deleted_at_idx" ON "payment_transaction" ("deleted_at");--> statement-breakpoint
CREATE INDEX "point_de_vente_vendor_id_idx" ON "point_de_vente" ("vendor_id");--> statement-breakpoint
CREATE INDEX "point_de_vente_is_active_idx" ON "point_de_vente" ("is_active");--> statement-breakpoint
CREATE INDEX "point_de_vente_rating_idx" ON "point_de_vente" ("rating_average");--> statement-breakpoint
CREATE UNIQUE INDEX "point_de_vente_bouteille_unique_idx" ON "point_de_vente_bouteille" ("point_de_vente_id","brand_id","format");--> statement-breakpoint
CREATE INDEX "point_de_vente_bouteille_point_idx" ON "point_de_vente_bouteille" ("point_de_vente_id");--> statement-breakpoint
CREATE INDEX "point_de_vente_bouteille_brand_idx" ON "point_de_vente_bouteille" ("brand_id");--> statement-breakpoint
CREATE INDEX "rating_user_id_idx" ON "point_de_vente_rating" ("user_id");--> statement-breakpoint
CREATE INDEX "rating_point_id_idx" ON "point_de_vente_rating" ("point_id");--> statement-breakpoint
CREATE INDEX "rating_reservation_id_idx" ON "point_de_vente_rating" ("reservation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rating_user_reservation_unique_idx" ON "point_de_vente_rating" ("user_id","reservation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "point_de_vente_tarif_unique_idx" ON "point_de_vente_tarif" ("point_de_vente_id","service_type","brand","format");--> statement-breakpoint
CREATE UNIQUE INDEX "point_de_vente_tarif_key_unique_idx" ON "point_de_vente_tarif" ("point_de_vente_id","service_type","brand_key","format_key");--> statement-breakpoint
CREATE INDEX "point_de_vente_tarif_point_idx" ON "point_de_vente_tarif" ("point_de_vente_id");--> statement-breakpoint
CREATE INDEX "point_de_vente_tarif_service_idx" ON "point_de_vente_tarif" ("service_type");--> statement-breakpoint
CREATE INDEX "point_de_vente_tarif_is_active_idx" ON "point_de_vente_tarif" ("is_active");--> statement-breakpoint
CREATE INDEX "publicite_slot_status_idx" ON "publicite" ("slot","status");--> statement-breakpoint
CREATE INDEX "publicite_slot_order_idx" ON "publicite" ("slot","display_order","priority");--> statement-breakpoint
CREATE INDEX "publicite_mode_idx" ON "publicite" ("mode");--> statement-breakpoint
CREATE INDEX "publicite_event_publicite_id_idx" ON "publicite_event" ("publicite_id");--> statement-breakpoint
CREATE INDEX "publicite_event_created_at_idx" ON "publicite_event" ("created_at");--> statement-breakpoint
CREATE INDEX "publicite_event_type_created_idx" ON "publicite_event" ("event_type","created_at");--> statement-breakpoint
CREATE INDEX "publicite_event_conversion_type_idx" ON "publicite_event" ("conversion_type");--> statement-breakpoint
CREATE INDEX "publicite_event_source_category_idx" ON "publicite_event" ("source_category");--> statement-breakpoint
CREATE INDEX "recharge_user_id_idx" ON "recharge" ("user_id");--> statement-breakpoint
CREATE INDEX "reservation_user_id_idx" ON "reservation" ("user_id");--> statement-breakpoint
CREATE INDEX "reservation_vendor_id_idx" ON "reservation" ("vendor_id");--> statement-breakpoint
CREATE INDEX "reservation_point_id_idx" ON "reservation" ("point_id");--> statement-breakpoint
CREATE INDEX "reservation_code_idx" ON "reservation" ("reservation_code");--> statement-breakpoint
CREATE INDEX "reservation_status_idx" ON "reservation" ("status");--> statement-breakpoint
CREATE INDEX "reservation_reserved_at_idx" ON "reservation" ("reserved_at");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" ("user_id");--> statement-breakpoint
CREATE INDEX "traffic_event_created_at_idx" ON "traffic_event" ("created_at");--> statement-breakpoint
CREATE INDEX "traffic_event_user_agent_idx" ON "traffic_event" ("user_agent");--> statement-breakpoint
CREATE INDEX "traffic_event_path_type_idx" ON "traffic_event" ("path","event_type");--> statement-breakpoint
CREATE INDEX "traffic_event_user_id_idx" ON "traffic_event" ("user_id");--> statement-breakpoint
CREATE INDEX "traffic_event_created_at_path_idx" ON "traffic_event" ("created_at","path");--> statement-breakpoint
CREATE INDEX "traffic_event_session_id_idx" ON "traffic_event" ("session_id");--> statement-breakpoint
CREATE INDEX "traffic_event_event_type_created_idx" ON "traffic_event" ("event_type","created_at");--> statement-breakpoint
CREATE INDEX "user_role_created_at_idx" ON "user" ("role","created_at");--> statement-breakpoint
CREATE INDEX "vendor_onboarding_status_idx" ON "vendor_onboarding" ("status");--> statement-breakpoint
CREATE INDEX "vendor_onboarding_point_id_idx" ON "vendor_onboarding" ("point_de_vente_id");--> statement-breakpoint
CREATE INDEX "vendor_promo_access_vendor_id_idx" ON "vendor_promo_access" ("vendor_id");--> statement-breakpoint
CREATE INDEX "vendor_promo_access_status_idx" ON "vendor_promo_access" ("status");--> statement-breakpoint
CREATE INDEX "vendor_promo_access_period_end_idx" ON "vendor_promo_access" ("period_end");--> statement-breakpoint
CREATE INDEX "vendor_subscription_vendor_id_idx" ON "vendor_subscription" ("vendor_id");--> statement-breakpoint
CREATE INDEX "vendor_subscription_status_idx" ON "vendor_subscription" ("status");--> statement-breakpoint
CREATE INDEX "vendor_subscription_activation_source_idx" ON "vendor_subscription" ("activation_source");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" ("identifier");--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "admin_action" ADD CONSTRAINT "admin_action_admin_id_user_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "avis" ADD CONSTRAINT "avis_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "avis" ADD CONSTRAINT "avis_reservation_id_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservation"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "collaborateur_permission" ADD CONSTRAINT "collaborateur_permission_collaborator_id_user_id_fkey" FOREIGN KEY ("collaborator_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "disponibilite" ADD CONSTRAINT "disponibilite_point_id_point_de_vente_id_fkey" FOREIGN KEY ("point_id") REFERENCES "point_de_vente"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "disponibilite" ADD CONSTRAINT "disponibilite_vendor_id_user_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "disponibilite" ADD CONSTRAINT "disponibilite_reported_by_user_id_fkey" FOREIGN KEY ("reported_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD CONSTRAINT "manual_subscription_request_vendor_id_user_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD CONSTRAINT "manual_subscription_request_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "manual_subscription_request" ADD CONSTRAINT "manual_subscription_request_CHWWDK7JxGJr_fkey" FOREIGN KEY ("subscription_id") REFERENCES "vendor_subscription"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "payment_transaction" ADD CONSTRAINT "payment_transaction_vendor_id_user_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "point_de_vente" ADD CONSTRAINT "point_de_vente_vendor_id_user_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "point_de_vente_bouteille" ADD CONSTRAINT "point_de_vente_bouteille_wifd8mvuvuRz_fkey" FOREIGN KEY ("point_de_vente_id") REFERENCES "point_de_vente"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "point_de_vente_bouteille" ADD CONSTRAINT "point_de_vente_bouteille_brand_id_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brand"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "point_de_vente_rating" ADD CONSTRAINT "point_de_vente_rating_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "point_de_vente_rating" ADD CONSTRAINT "point_de_vente_rating_point_id_point_de_vente_id_fkey" FOREIGN KEY ("point_id") REFERENCES "point_de_vente"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "point_de_vente_rating" ADD CONSTRAINT "point_de_vente_rating_reservation_id_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservation"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "point_de_vente_tarif" ADD CONSTRAINT "point_de_vente_tarif_point_de_vente_id_point_de_vente_id_fkey" FOREIGN KEY ("point_de_vente_id") REFERENCES "point_de_vente"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "publicite_event" ADD CONSTRAINT "publicite_event_publicite_id_publicite_id_fkey" FOREIGN KEY ("publicite_id") REFERENCES "publicite"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recharge" ADD CONSTRAINT "recharge_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recharge" ADD CONSTRAINT "recharge_point_id_point_de_vente_id_fkey" FOREIGN KEY ("point_id") REFERENCES "point_de_vente"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_vendor_id_user_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_point_id_point_de_vente_id_fkey" FOREIGN KEY ("point_id") REFERENCES "point_de_vente"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_disponibilite_id_disponibilite_id_fkey" FOREIGN KEY ("disponibilite_id") REFERENCES "disponibilite"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "traffic_event" ADD CONSTRAINT "traffic_event_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "user_preference" ADD CONSTRAINT "user_preference_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "vendor_onboarding" ADD CONSTRAINT "vendor_onboarding_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "vendor_onboarding" ADD CONSTRAINT "vendor_onboarding_point_de_vente_id_point_de_vente_id_fkey" FOREIGN KEY ("point_de_vente_id") REFERENCES "point_de_vente"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "vendor_promo_access" ADD CONSTRAINT "vendor_promo_access_vendor_id_user_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "vendor_promo_access" ADD CONSTRAINT "vendor_promo_access_granted_by_user_id_fkey" FOREIGN KEY ("granted_by") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "vendor_promo_access" ADD CONSTRAINT "vendor_promo_access_revoked_by_user_id_fkey" FOREIGN KEY ("revoked_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "vendor_subscription" ADD CONSTRAINT "vendor_subscription_vendor_id_user_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "user"("id") ON DELETE CASCADE;