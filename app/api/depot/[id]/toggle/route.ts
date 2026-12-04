import { NextRequest, NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { db } from "@/db"
import { pointDeVente } from "@/db/schema"
import { invalidateOnPointChange } from "@/lib/server-cache"
import { getProUser } from "@/lib/session"
import { hasVendorAccess } from "@/lib/vendor-access"
import { vendorOwnsDepot } from "@/lib/vendor-depot-access"
import { isBuildPhase } from "@/lib/env"

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 401 })
    }
    const { user, role } = auth
    if (role !== "vendor") {
      return NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 403 })
    }

    if (!(await hasVendorAccess(user.id))) {
      return NextResponse.json(
        { error: "Accès au dashboard restreint. Abonnement ou accès promotionnel requis." },
        { status: 403 }
      )
    }

    const { id } = await params

    // Verify ownership côté serveur, jamais à partir du navigateur.
    const [point] = await db
      .select({ id: pointDeVente.id, isActive: pointDeVente.isActive, vendorId: pointDeVente.vendorId })
      .from(pointDeVente)
      .where(eq(pointDeVente.id, id))
      .limit(1)

    if (!vendorOwnsDepot(point, user.id)) {
      return NextResponse.json({ error: "Dépôt introuvable" }, { status: 404 })
    }

    const body = (await req.json().catch(() => null)) as { isActive?: boolean } | null
    if (!body || typeof body.isActive !== "boolean") {
      return NextResponse.json({ error: "isActive booléen requis" }, { status: 400 })
    }

    const newIsActive = body.isActive

    await db
      .update(pointDeVente)
      .set({ isActive: newIsActive, updatedAt: new Date() })
      .where(and(eq(pointDeVente.id, id), eq(pointDeVente.vendorId, user.id)))

    const updated = await db
      .select()
      .from(pointDeVente)
      .where(eq(pointDeVente.id, id))
      .limit(1)

    await invalidateOnPointChange(user.id)
    return NextResponse.json({ point: updated[0] })
  } catch (err) {
    console.error("[depot/toggle] error:", err)

    const isDev = !isBuildPhase && process.env.NODE_ENV !== "production"
    
    let errorMessage = "Erreur lors du changement de statut"
    let errorDetails: Record<string, unknown> | undefined

    if (isDev && err instanceof Error) {
      errorMessage = err.message
      errorDetails = {
        name: err.name,
        stack: err.stack,
        cause: err.cause,
      }

      const pgError = err as unknown as { code?: string; constraint?: string; detail?: string; table?: string; column?: string }
      if (pgError.code) {
        errorDetails.pgCode = pgError.code
        errorDetails.pgConstraint = pgError.constraint
        errorDetails.pgDetail = pgError.detail
        errorDetails.pgTable = pgError.table
        errorDetails.pgColumn = pgError.column

        switch (pgError.code) {
          case "23505":
            errorMessage = "Conflit lors du changement de statut"
            break
          case "23503":
            errorMessage = "Référence invalide (point introuvable)"
            break
          case "08006":
          case "08001":
            errorMessage = "Perte de connexion à la base de données. Réessayez."
            break
        }
      }
    }

    return NextResponse.json(
      { error: errorMessage, details: errorDetails },
      { status: 500 }
    )
  }
}