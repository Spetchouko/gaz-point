import { neon } from "@neondatabase/serverless";

async function applyMigration() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL not set");
    process.exit(1);
  }
  
  // Parser l'URL pour manipuler les paramètres
  const parsedUrl = new URL(url);
  parsedUrl.searchParams.delete("channel_binding");
  parsedUrl.searchParams.set("sslmode", "require");
  parsedUrl.searchParams.set("uselibpqcompat", "true");
  const finalUrl = parsedUrl.toString();
  
  const sql = neon(finalUrl);
  
  const migration = `
-- Migration : ajout des champs de positionnement avancé pour les publicités (mode composed)
ALTER TABLE "publicite" ADD COLUMN IF NOT EXISTS "title_h_align" text DEFAULT 'left';
ALTER TABLE "publicite" ADD COLUMN IF NOT EXISTS "title_v_align" text DEFAULT 'top';
ALTER TABLE "publicite" ADD COLUMN IF NOT EXISTS "title_font_size" integer DEFAULT 28;
ALTER TABLE "publicite" ADD COLUMN IF NOT EXISTS "title_color" text DEFAULT '#FFFFFF';
ALTER TABLE "publicite" ADD COLUMN IF NOT EXISTS "title_visible" boolean DEFAULT true;

ALTER TABLE "publicite" ADD COLUMN IF NOT EXISTS "desc_h_align" text DEFAULT 'left';
ALTER TABLE "publicite" ADD COLUMN IF NOT EXISTS "desc_v_align" text DEFAULT 'bottom';
ALTER TABLE "publicite" ADD COLUMN IF NOT EXISTS "desc_font_size" integer DEFAULT 18;
ALTER TABLE "publicite" ADD COLUMN IF NOT EXISTS "desc_color" text DEFAULT '#FFFFFF';
ALTER TABLE "publicite" ADD COLUMN IF NOT EXISTS "desc_visible" boolean DEFAULT true;

ALTER TABLE "publicite" ADD COLUMN IF NOT EXISTS "cta_text" text DEFAULT 'En savoir plus';
ALTER TABLE "publicite" ADD COLUMN IF NOT EXISTS "cta_h_align" text DEFAULT 'left';
ALTER TABLE "publicite" ADD COLUMN IF NOT EXISTS "cta_v_align" text DEFAULT 'bottom';
ALTER TABLE "publicite" ADD COLUMN IF NOT EXISTS "cta_bg_color" text DEFAULT '#22C55E';
ALTER TABLE "publicite" ADD COLUMN IF NOT EXISTS "cta_text_color" text DEFAULT '#FFFFFF';
ALTER TABLE "publicite" ADD COLUMN IF NOT EXISTS "cta_visible" boolean DEFAULT true;
  `;
  
  try {
    console.log("Applying migration 0024...");
    await sql.unsafe(migration);
    console.log("Migration 0024 applied successfully!");
  } catch (error) {
    console.error("Migration failed:", error);
    process.exit(1);
  }
}

applyMigration();