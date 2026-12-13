/* Export des storage_states Playwright avec cookie de session SIGNÉ (Better Auth 1.7).
   Lecture seule sur la base : aucun jeton affiché, aucune écriture en base. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { neon } from "@neondatabase/serverless";

const OUT_DIR = "/mnt/c/Users/Solomon/AppData/Local/Temp/opencode";
const COOKIE_NAME = "better-auth.session_token";

const env = fs.readFileSync(".env", "utf8");
function envValue(key) {
  const m = env.match(new RegExp(`^${key}=(.*)$`, "m"));
  return m ? m[1].trim().replace(/^["']|["']$/g, "") : null;
}
const url = envValue("DATABASE_URL");
const secret = envValue("BETTER_AUTH_SECRET");
if (!url || !secret) {
  console.error("DATABASE_URL ou BETTER_AUTH_SECRET manquant");
  process.exit(1);
}

const sql = neon(url);
const rows = (r) => (Array.isArray(r) ? r : r.rows || []);

const sign = (value) =>
  encodeURIComponent(
    `${value}.${crypto.createHmac("sha256", secret).update(value).digest("base64")}`
  );

const sessions = rows(
  await sql.query(
    `select s.token, s.expires_at, u.email, u.role
       from session s join "user" u on u.id = s.user_id
      where s.expires_at > now()
      order by s.expires_at desc`
  )
);

const byRole = new Map();
for (const s of sessions) if (!byRole.has(s.role)) byRole.set(s.role, s);

const wanted = ["admin", "vendor", "client", "collaborateur"];
for (const role of wanted) {
  const s = byRole.get(role);
  if (!s) {
    console.log(`${role}: AUCUNE session active`);
    continue;
  }
  const expires = Math.floor(new Date(s.expires_at).getTime() / 1000);
  const state = {
    cookies: [
      {
        name: COOKIE_NAME,
        value: sign(s.token),
        domain: "localhost",
        path: "/",
        expires,
        httpOnly: true,
        secure: false,
        sameSite: "Lax",
      },
    ],
    origins: [],
  };
  const file = path.join(OUT_DIR, `state-${role}.json`);
  fs.writeFileSync(file, JSON.stringify(state, null, 2));
  console.log(`${role}: OK (${s.email}) -> ${file}`);
}
console.log("done");
