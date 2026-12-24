import { neon } from "@neondatabase/serverless";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
const sql = neon(process.env.DATABASE_URL);

try {
  console.log("Creating vendor_promo_access table...");
  await sql`CREATE TABLE IF NOT EXISTS vendor_promo_access (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    granted_by TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    revoked_by TEXT REFERENCES "user"(id) ON DELETE SET NULL,
    status TEXT DEFAULT 'active' NOT NULL,
    period_start TIMESTAMP NOT NULL,
    period_end TIMESTAMP NOT NULL,
    duration_days INTEGER DEFAULT 30 NOT NULL,
    reason TEXT,
    created_at TIMESTAMP DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMP DEFAULT NOW() NOT NULL,
    revoked_at TIMESTAMP
  )`;
  console.log("Table created");
  
  console.log("Creating indexes...");
  await sql`CREATE INDEX IF NOT EXISTS vendor_promo_access_vendor_id_idx ON vendor_promo_access(vendor_id)`;
  await sql`CREATE INDEX IF NOT EXISTS vendor_promo_access_status_idx ON vendor_promo_access(status)`;
  await sql`CREATE INDEX IF NOT EXISTS vendor_promo_access_period_end_idx ON vendor_promo_access(period_end)`;
  console.log("Indexes created");
  
  console.log("Creating trigger function...");
  await sql`CREATE OR REPLACE FUNCTION update_vendor_promo_access_updated_at()
  RETURNS TRIGGER AS $$
  BEGIN
      NEW.updated_at = NOW();
      RETURN NEW;
  END;
  $$ LANGUAGE plpgsql`;
  console.log("Trigger function created");
  
  console.log("Creating trigger...");
  await sql`DROP TRIGGER IF EXISTS trigger_vendor_promo_access_updated_at ON vendor_promo_access`;
  await sql`CREATE TRIGGER trigger_vendor_promo_access_updated_at
      BEFORE UPDATE ON vendor_promo_access
      FOR EACH ROW
      EXECUTE FUNCTION update_vendor_promo_access_updated_at()`;
  console.log("Trigger created");
  
  console.log("All done!");
} catch (error) {
  console.error("Error:", error);
}