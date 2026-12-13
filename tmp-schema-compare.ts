/* Lecture seule : comparer public.* vs neon_auth.* pour l'admin. */
import fs from "node:fs";
import { neon } from "@neondatabase/serverless";

const env = fs.readFileSync(".env", "utf8");
const url = env.match(/^DATABASE_URL=(.*)$/m)![1].trim().replace(/^["']|["']$/g, "");
const sql = neon(url);
const rows = (r: unknown) => (Array.isArray(r) ? r : ((r as { rows?: unknown[] }).rows ?? []));

async function main() {
  const state = JSON.parse(
    fs.readFileSync("/mnt/c/Users/Solomon/AppData/Local/Temp/opencode/state-admin.json", "utf8")
  );
  const tok = state.cookies[0].value as string;

  const a = rows(await sql.query(`select count(*)::int as n from neon_auth.session`));
  const b = rows(await sql.query(`select count(*)::int as n from public.session`));
  console.log("neon_auth.session count:", JSON.stringify(a), "public.session count:", JSON.stringify(b));

  const n1 = rows(await sql.query(`select left(token,8) as p, "expiresAt", "userId" from neon_auth.session order by "createdAt" desc limit 5`));
  console.log("neon_auth recent:", JSON.stringify(n1));
  const n2 = rows(await sql.query(`select left(token,8) as p, expires_at from public.session order by created_at desc limit 5`));
  console.log("public recent:", JSON.stringify(n2));

  const u1 = rows(await sql.query(`select email, role from neon_auth.user order by "createdAt" desc limit 10`));
  console.log("neon_auth users:", JSON.stringify(u1));
  const match = rows(await sql.query(`select count(*)::int as n from neon_auth.session where token = $1`, [tok]));
  console.log("token in neon_auth:", JSON.stringify(match));
}

main().catch((e) => console.error("ERR", e.message));
