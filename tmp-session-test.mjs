/* Test direct : auth.api.getSession avec le token de la session admin. */
import fs from "node:fs";

const env = fs.readFileSync(".env", "utf8");
const url = env.match(/^DATABASE_URL=(.*)$/m)[1].trim().replace(/^["']|["']$/g, "");
process.env.DATABASE_URL = url;

const { auth } = await import("./lib/auth.ts");

const { neon } = await import("@neondatabase/serverless");
const sql = neon(url);
const rows = (r) => (Array.isArray(r) ? r : r.rows || []);
const sessions = rows(
  await sql.query(
    `select s.token, s.expires_at, u.email, u.role
       from session s join "user" u on u.id = s.user_id
      where s.expires_at > now() order by s.expires_at desc limit 5`
  )
);
console.log(
  "sessions:",
  sessions.map((s) => `${s.email}/${s.role} exp=${s.expires_at} tok=${s.token.slice(0, 6)}`)
);

for (const s of sessions) {
  try {
    const res = await auth.api.getSession({ headers: { cookie: `better-auth.session_token=${s.token}` } });
    console.log(`getSession(${s.email}) ->`, res ? `OK role=${res.user.role}` : "NULL");
  } catch (e) {
    console.log(`getSession(${s.email}) -> ERROR ${e.message}`);
  }
}
