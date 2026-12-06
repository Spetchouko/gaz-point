-- Migration : ajout des champs de positionnement avancé pour les publicités (mode composed)
-- Champs pour le positionnement précis du titre, description et bouton CTA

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

-- Commentaires pour documenter les valeurs possibles
COMMENT ON COLUMN "publicite"."title_h_align" IS 'Alignement horizontal du titre : left | center | right';
COMMENT ON COLUMN "publicite"."title_v_align" IS 'Alignement vertical du titre : top | middle | bottom';
COMMENT ON COLUMN "publicite"."desc_h_align" IS 'Alignement horizontal de la description : left | center | right';
COMMENT ON COLUMN "publicite"."desc_v_align" IS 'Alignement vertical de la description : top | middle | bottom';
COMMENT ON COLUMN "publicite"."cta_h_align" IS 'Alignement horizontal du CTA : left | center | right';
COMMENT ON COLUMN "publicite"."cta_v_align" IS 'Alignement vertical du CTA : top | middle | bottom';