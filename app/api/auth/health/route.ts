import { NextResponse } from "next/server";
import { db } from "@/db";
import { sql } from "drizzle-orm";

export async function GET() {
  try {
    const start = Date.now();
    await db.execute(sql`SELECT 1`);
    const dbLatency = Date.now() - start;

    return NextResponse.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      database: {
        connected: true,
        latencyMs: dbLatency,
      },
      auth: {
        secretConfigured: !!process.env.BETTER_AUTH_SECRET,
        baseUrl: process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_SITE_URL,
        nodeEnv: process.env.NODE_ENV,
      },
    });
  } catch (error) {
    return NextResponse.json({
      status: "error",
      timestamp: new Date().toISOString(),
      database: {
        connected: false,
        error: error instanceof Error ? error.message : String(error),
      },
      auth: {
        secretConfigured: !!process.env.BETTER_AUTH_SECRET,
        baseUrl: process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_SITE_URL,
        nodeEnv: process.env.NODE_ENV,
      },
    }, { status: 503 });
  }
}