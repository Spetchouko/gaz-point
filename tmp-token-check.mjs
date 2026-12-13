/* Lecture seule : vérifie la session admin exportée + schéma session. */
import fs from "node:fs";
import { neon } from "@neondatabase/serverless";

const env = fs.readFileSync(".env", "utf8");
const url = env.match(/^DATABASE_URL=(.*)$/m)[1].trim().replace(/^[\"']|[\"']$/g, "");
const sql = neon(url);
const rows = (r) => (Array.isArray(r) ? r : r.rows || []);

const state = JSON.parse(
  fs.readFileSync("/mnt/c/Users/Solomon/AppData/Local/Temp/opencode/state-admin.json", "utf8")
);
const tok = state.cookies.find((c) => c.name === "better-auth.session_token").value;

try {
  const found = rows(
    await sql.query(
      `select token, expires_at, "expiresAt", created_at, "createdAt", user_id, "userId", updated_at, "updatedAt"
         from session where token = $1`,
      [tok]
    )
  );
  console.log("exact match rows:", found.length, JSON.stringify(found));
  const pref = rows(
    await sql.query(`select left(token,8) as p, expires_at from session order by expires_at desc limit 5`)
  );
  console.log("recent tokens:", JSON.stringify(pref));
  const cols = rows(
    await sql.query(
      `select column_name, data_type from information_schema.columns where table_name='session' order by ordinal_position`
    )
  );
  console.log("session cols:", cols.map((c) => c.column_name + ":" + c.data_type).join(", "));
} catch (e) {
  console.error("ERR", e.message);
}
