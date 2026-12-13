/* Read-only helper: list active sessions + user roles (no writes). */
import fs from "node:fs";
import { neon } from "@neondatabase/serverless";

const env = fs.readFileSync(".env", "utf8");
const url = env.match(/^DATABASE_URL=(.*)$/m)[1].trim().replace(/^["']|["']$/g, "");
const sql = neon(url);

const rows = (r) => (Array.isArray(r) ? r : r.rows || []);

try {
  const sessions = rows(
    await sql.query(
      `select s.token, s.expires_at, u.email, u.role, u.name
         from session s join "user" u on u.id = s.user_id
        where s.expires_at > now()
        order by s.expires_at desc limit 15`
    )
  );
  console.log("active sessions:", sessions.length);
  for (const s of sessions) {
    console.log(` ${s.email} | role=${s.role} | expires=${s.expires_at} | token=${String(s.token).slice(0, 8)}…`);
  }
  const users = rows(
    await sql.query(`select email, role from "user" order by email limit 40`)
  );
  console.log("users:", users.length);
  for (const u of users) console.log(` ${u.email} | ${u.role}`);
} catch (e) {
  console.error("ERR", e.message);
}
