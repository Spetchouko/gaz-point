/* Diagnostic : pourquoi getSession renvoie null avec un token pourtant valide ? */
import fs from "node:fs";

async function main() {
  const env = fs.readFileSync(".env", "utf8");
  const url = env.match(/^DATABASE_URL=(.*)$/m)![1].trim().replace(/^["']|["']$/g, "");
  process.env.DATABASE_URL = url;

  const { auth } = await import("@/lib/auth");
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(url);
  const rows = (r: unknown) => (Array.isArray(r) ? r : ((r as { rows?: unknown[] }).rows ?? []));

  const state = JSON.parse(
    fs.readFileSync("/mnt/c/Users/Solomon/AppData/Local/Temp/opencode/state-admin.json", "utf8")
  );
  const tok = state.cookies[0].value as string;
  console.log("token prefix:", tok.slice(0, 8));

  const dbRows = rows(
    await sql.query(`select token, expires_at, user_id from session where token = $1`, [tok])
  );
  console.log("db row:", JSON.stringify(dbRows));

  const names = [
    "better-auth.session_token",
    "__Secure-better-auth.session_token",
    "better-auth-session_token",
    "__Secure-better-auth-session_token",
  ];
  for (const n of names) {
    try {
      const res = await auth.api.getSession({ headers: { cookie: `${n}=${tok}` } });
      console.log(`getSession(${n}) ->`, res ? `OK user=${res.user.email}` : "NULL");
    } catch (e) {
      console.log(`getSession(${n}) ERROR:`, (e as Error).message);
    }
  }

  try {
    const res2 = await auth.api.getSession({
      headers: { cookie: `better-auth.session_token=${tok}` },
      query: { disableCookieCache: true },
    });
    console.log("getSession(noCache) ->", res2 ? "OK" : "NULL");
  } catch (e) {
    console.log("getSession(noCache) ERROR:", (e as Error).message);
  }
}

main().catch((e) => {
  console.error("FATAL", e);
  process.exit(1);
});
