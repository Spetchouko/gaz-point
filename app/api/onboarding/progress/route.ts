import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { userOnboardingProgress } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { withTransientRetry } from "@/lib/transient-retry";

type ProgressBody = {
  pathId: string;
  currentStepIndex: number;
  completedStepIds: string[];
  status: "in_progress" | "completed" | "dismissed" | "closed";
};

function isValidPathId(value: unknown): value is "public" | "client" | "vendor" | "admin" | "collaborateur" {
  return [
    "public",
    "client",
    "vendor",
    "admin",
    "collaborateur",
  ].includes(value as string);
}

function isValidStatus(value: unknown): value is "in_progress" | "completed" | "dismissed" | "closed" {
  return [
    "in_progress",
    "completed",
    "dismissed",
    "closed",
  ].includes(value as string);
}

export async function GET(req: NextRequest) {
  const session = await withTransientRetry(() =>
    auth.api.getSession({ headers: req.headers })
  );

  if (!session?.user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const pathId = searchParams.get("pathId");

  if (!pathId || !isValidPathId(pathId)) {
    return NextResponse.json({ error: "Identifiant de parcours invalide" }, { status: 400 });
  }

  try {
    const [row] = await withTransientRetry(() =>
      db
        .select({
          id: userOnboardingProgress.id,
          currentStep: userOnboardingProgress.currentStep,
          completedSteps: userOnboardingProgress.completedSteps,
          status: userOnboardingProgress.status,
          lastStepAt: userOnboardingProgress.lastStepAt,
          updatedAt: userOnboardingProgress.updatedAt,
        })
        .from(userOnboardingProgress)
        .where(
          and(
            eq(userOnboardingProgress.userId, session.user.id),
            eq(userOnboardingProgress.path, pathId)
          )
        )
        .limit(1)
    );

    if (!row) {
      return NextResponse.json({
        found: false,
        pathId,
        currentStepIndex: 0,
        completedStepIds: [],
        status: "in_progress",
      });
    }

    return NextResponse.json({
      found: true,
      pathId,
      currentStepIndex: row.currentStep,
      completedStepIds: row.completedSteps ?? [],
      status: row.status,
    });
  } catch (error) {
    console.error("[GET /api/onboarding/progress] Error:", error);
    return NextResponse.json(
      { error: "Erreur lors du chargement de la progression" },
      { status: 500 }
    );
  }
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

    if (typeof rawBody.currentStepIndex !== "number" || rawBody.currentStepIndex < 0) {
      return NextResponse.json(
        { error: "currentStepIndex invalide" },
        { status: 400 }
      );
    }

    if (!Array.isArray(rawBody.completedStepIds) || !rawBody.completedStepIds.every((id) => typeof id === "string")) {
      return NextResponse.json(
        { error: "completedStepIds invalide" },
        { status: 400 }
      );
    }

    if (!isValidStatus(rawBody.status)) {
      return NextResponse.json({ error: "Statut invalide" }, { status: 400 });
    }

    const body: ProgressBody = {
      pathId: rawBody.pathId,
      currentStepIndex: rawBody.currentStepIndex,
      completedStepIds: rawBody.completedStepIds,
      status: rawBody.status,
    };

    const now = new Date();

    await withTransientRetry(() =>
      db
        .insert(userOnboardingProgress)
        .values({
          id: crypto.randomUUID(),
          userId: session.user.id,
          path: body.pathId,
          currentStep: body.currentStepIndex,
          completedSteps: body.completedStepIds,
          status: body.status,
          lastStepAt: now,
        })
        .onConflictDoUpdate({
          target: [userOnboardingProgress.userId, userOnboardingProgress.path],
          set: {
            currentStep: body.currentStepIndex,
            completedSteps: body.completedStepIds,
            status: body.status,
            lastStepAt: now,
            updatedAt: now,
          },
        })
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[POST /api/onboarding/progress] Error:", error);
    return NextResponse.json(
      { error: "Erreur lors de l'enregistrement de la progression" },
      { status: 500 }
    );
  }
}
