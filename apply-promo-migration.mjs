import { neon } from "@neondatabase/serverless";
import dotenv from "dotenv";
import fs from "fs";

dotenv.config({ path: ".env.local" });
const sql = neon(process.env.DATABASE_URL);

const migration = fs.readFileSync("./drizzle/0023_vendor_promo_access.sql", "utf-8");
console.log("Applying migration...");
await sql.unsafe(migration);
console.log("Migration applied successfully!");