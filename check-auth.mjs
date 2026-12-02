import { neon } from "@neondatabase/serverless";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const sql = neon(process.env.DATABASE_URL);

async function checkAuth() {
  try {
    console.log("=== Checking Database Connection ===");
    await sql`SELECT 1`;
    console.log("✓ Database connected successfully");

    console.log("\n=== Checking Users Table ===");
    const users = await sql`
      SELECT id, email, name, role, is_active, email_verified, phone_number, approval_status, created_at
      FROM "user"
      ORDER BY created_at DESC
      LIMIT 20
    `;
    
    console.log(`Found ${users.length} users:`);
    users.forEach((u, i) => {
      console.log(`\n${i + 1}. ${u.name} (${u.email})`);
      console.log(`   ID: ${u.id}`);
      console.log(`   Role: ${u.role}`);
      console.log(`   is_active: ${u.is_active}`);
      console.log(`   email_verified: ${u.email_verified}`);
      console.log(`   approval_status: ${u.approval_status}`);
      console.log(`   phone_number: ${u.phone_number}`);
      console.log(`   created_at: ${u.created_at}`);
    });

    console.log("\n=== Checking Sessions Table ===");
    const sessions = await sql`
      SELECT id, user_id, expires_at, created_at
      FROM session
      ORDER BY created_at DESC
      LIMIT 10
    `;
    console.log(`Found ${sessions.length} sessions:`);
    sessions.forEach((s, i) => {
      console.log(`${i + 1}. userId: ${s.user_id}, expires: ${s.expires_at}`);
    });

    console.log("\n=== Checking Accounts Table ===");
    const accounts = await sql`
      SELECT id, user_id, provider_id, account_id, password
      FROM account
      ORDER BY created_at DESC
      LIMIT 10
    `;
    console.log(`Found ${accounts.length} accounts:`);
    accounts.forEach((a, i) => {
      console.log(`${i + 1}. userId: ${a.user_id}, provider: ${a.provider_id}, hasPassword: ${!!a.password}`);
    });

    console.log("\n=== Checking Verification Table ===");
    const verifications = await sql`
      SELECT identifier, value, expires_at
      FROM verification
      ORDER BY expires_at DESC
      LIMIT 10
    `;
    console.log(`Found ${verifications.length} verifications:`);
    verifications.forEach((v, i) => {
      console.log(`${i + 1}. ${v.identifier} (expires: ${v.expires_at})`);
    });

    console.log("\n=== Checking vendor_subscription Table ===");
    const subs = await sql`
      SELECT id, vendor_id, status, current_period_end, amount
      FROM vendor_subscription
      ORDER BY created_at DESC
      LIMIT 10
    `;
    console.log(`Found ${subs.length} subscriptions:`);
    subs.forEach((s, i) => {
      console.log(`${i + 1}. vendorId: ${s.vendor_id}, status: ${s.status}, ends: ${s.current_period_end}`);
    });

    console.log("\n=== Checking vendor_promo_access Table ===");
    const promos = await sql`
      SELECT id, vendor_id, status, period_start, period_end
      FROM vendor_promo_access
      ORDER BY created_at DESC
      LIMIT 10
    `;
    console.log(`Found ${promos.length} promo accesses:`);
    promos.forEach((p, i) => {
      console.log(`${i + 1}. vendorId: ${p.vendor_id}, status: ${p.status}, period: ${p.period_start} to ${p.period_end}`);
    });

    // Test password verification logic
    console.log("\n=== Testing Password Hash Format (from account table) ===");
    if (accounts.length > 0) {
      accounts.forEach((a, i) => {
        if (a.password) {
          console.log(`\nAccount ${i + 1} (${a.provider_id}):`);
          console.log("  Hash preview:", a.password.substring(0, 50) + "...");
          console.log("  Hash length:", a.password.length);
          console.log("  Starts with $2b$ (bcrypt):", a.password.startsWith("$2b$"));
          console.log("  Starts with $2a$ (bcrypt):", a.password.startsWith("$2a$"));
          console.log("  Starts with $2y$ (bcrypt):", a.password.startsWith("$2y$"));
        }
      });
    }

    console.log("\n=== Environment Variables ===");
    console.log("BETTER_AUTH_SECRET:", process.env.BETTER_AUTH_SECRET ? "SET (" + process.env.BETTER_AUTH_SECRET.length + " chars)" : "NOT SET");
    console.log("BETTER_AUTH_URL:", process.env.BETTER_AUTH_URL);
    console.log("NEXT_PUBLIC_SITE_URL:", process.env.NEXT_PUBLIC_SITE_URL);
    console.log("DATABASE_URL:", process.env.DATABASE_URL ? "SET" : "NOT SET");
    console.log("NODE_ENV:", process.env.NODE_ENV);

  } catch (error) {
    console.error("Error:", error);
  }
}

checkAuth();