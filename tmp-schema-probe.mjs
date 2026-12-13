/* Lecture seule : schémas contenant une table "session"/"user". */
import fs from "node:fs";
import { neon } from "@neondatabase/serverless";

const env = fs.readFileSync(".env", "utf8");
const url = env.match(/^DATABASE_URL=(.*)$/m)[1].trim().replace(/^[\"']|[\"']$/g, "");
const sql = neon(url);
const rows = (r) => (Array.isArray(r) ? r : r.rows || []);

try {
  const tabs = rows(
    await sql.query(
      `select table_schema, table_name from information_schema.tables
        where table_name in ('session','user','account') order by table_schema, table_name`
    )
  );
  console.log("tables:", JSON.stringify(tabs));
  for (const t of tabs) {
    const cols = rows(
      await sql.query(
        `select column_name from information_schema.columns
          where table_schema=$1 and table_name=$2 order by ordinal_position`,
        [t.table_schema, t.table_name]
      )
    );
    console.log(`${t.table_schema}.${t.table_name}: ${cols.map((c) => c.column_name).join(", ")}`);
  }
  const sp = rows(await sql.query(`show search_path`));
  console.log("search_path:", JSON.stringify(sp));
} catch (e) {
  console.error("ERR", e.message);
}
