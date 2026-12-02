import { neon } from "@neondatabase/serverless";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
const sql = neon(process.env.DATABASE_URL);

try {
  const tables = await sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'vendor_promo_access'`;
  console.log("Tables found:", tables);
  
  if (tables.length > 0) {
    const columns = await sql`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'vendor_promo_access' ORDER BY ordinal_position`;
    console.log("Columns:", columns);
    
    const indexes = await sql`SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'vendor_promo_access'`;
    console.log("Indexes:", indexes);
  }
} catch (error) {
  console.error("Error:", error);
}