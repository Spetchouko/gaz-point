import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { userOnboardingProgress } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { withTransientRetry } from "@/lib/transient-retry";

type ResetBody = {
  pathId: string;
};

function isValidPathId(value: unknown): value is "public" | "client" | "vendor" | "admin" | "collaborateur" {
  return ["public", "client", "vendor", "admin", "collaborateur"].includes(value as string);
}

export async function POST(req: NextRequest) {
  const session = await withTransientRetry(() =>
    auth.api.getSession({ headers: req.headers })
  );

  if (!session?.user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  try {
    const rawBody = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    if (
      typeof rawBody.pathId !== "string" ||
      !isValidPathId(rawBody.pathId)
    ) {
      return NextResponse.json({ error: "Identifiant de parcours invalide" }, { status: 400 });
    }

    const body: ResetBody = {
      pathId: rawBody.pathId,
    };

    await withTransientRetry(() =>
      db
        .delete(userOnboardingProgress)
        .where(
          and(
            eq(userOnboardingProgress.userId, session.user.id),
            eq(userOnboardingProgress.path, body.pathId)
          )
        )
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[POST /api/onboarding/reset] Error:", error);
    return NextResponse.json(
      { error: "Erreur lors de la réinitialisation de la progression" },
      { status: 500 }
    );
  }
}
