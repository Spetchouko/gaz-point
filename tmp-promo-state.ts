/* Lecture seule : état actuel des tables promo/abonnement. */
import fs from "node:fs";
import { neon } from "@neondatabase/serverless";

const env = fs.readFileSync(".env", "utf8");
const url = env.match(/^DATABASE_URL=(.*)$/m)![1].trim().replace(/^["']|["']$/g, "");
const sql = neon(url);
const rows = (r: unknown) => (Array.isArray(r) ? r : ((r as { rows?: unknown[] }).rows ?? []));

async function main() {
  for (const t of ["vendor_promo_access", "vendor_subscription", "admin_action", "vendor_onboarding"]) {
    try {
      const cols = rows(
        await sql.query(
          `select column_name, data_type, is_nullable, column_default
             from information_schema.columns
            where table_schema='public' and table_name=$1 order by ordinal_position`,
          [t]
        )
      );
      console.log(`\n== ${t} ==`);
      for (const c of cols) console.log(`  ${c.column_name}: ${c.data_type} ${c.is_nullable === "NO" ? "NOT NULL" : ""} ${c.column_default ?? ""}`);
      const count = rows(await sql.query(`select count(*)::int as n from ${t}`));
      console.log(`  rows: ${JSON.stringify(count)}`);
    } catch (e) {
      console.log(`\n== ${t} == ERR ${(e as Error).message}`);
    }
  }
  // échantillons
  try {
    const promo = rows(await sql.query(`select * from vendor_promo_access order by created_at desc limit 5`));
    console.log("\nvendor_promo_access sample:", JSON.stringify(promo, null, 1).slice(0, 1500));
  } catch (e) { console.log("sample ERR", (e as Error).message); }
  try {
    const sub = rows(await sql.query(`select * from vendor_subscription order by created_at desc limit 3`));
    console.log("\nvendor_subscription sample:", JSON.stringify(sub, null, 1).slice(0, 1200));
  } catch (e) { console.log("sub ERR", (e as Error).message); }
  try {
    const act = rows(await sql.query(`select * from admin_action order by created_at desc limit 3`));
    console.log("\nadmin_action sample:", JSON.stringify(act, null, 1).slice(0, 900));
  } catch (e) { console.log("admin_action ERR", (e as Error).message); }
}

main().catch((e) => console.error("FATAL", e));
