import { NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import { db } from "@/db"
import { manualSubscriptionRequest, manualSubscriptionEvent } from "@/db/schema"
import { eq } from "drizzle-orm"

const NO_STORE = { "Cache-Control": "no-store" }

export const dynamic = "force-dynamic"

/**
 * DELETE /api/admin/subscriptions/manual/[id]/delete
 * Supprime une demande d'abonnement manuel et ses événements d'audit associés.
 * Le vendorSubscription lié est mis en set null (intégrité référentielle préservée).
 * Le compte vendeur n'est jamais supprimé.
 */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("vendeurs")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const { id } = await params

    // Vérifier que la demande existe
    const [existing] = await db
      .select({ id: manualSubscriptionRequest.id, status: manualSubscriptionRequest.status })
      .from(manualSubscriptionRequest)
      .where(eq(manualSubscriptionRequest.id, id))
      .limit(1)

    if (!existing) {
      return NextResponse.json({ error: "Demande introuvable" }, { status: 404 })
    }

    // Supprimer les événements d'audit (cascade définie dans le schéma, mais explicite ici pour clarté)
    await db
      .delete(manualSubscriptionEvent)
      .where(eq(manualSubscriptionEvent.requestId, id))

    // Supprimer la demande d'abonnement (vendorSubscription en set null via le schéma)
    await db
      .delete(manualSubscriptionRequest)
      .where(eq(manualSubscriptionRequest.id, id))

    return NextResponse.json(
      { ok: true, message: "Demande supprimée avec succès" },
      { headers: NO_STORE }
    )
  } catch (err) {
    console.error("[admin/subscriptions/manual/[id]/delete] error:", err)
    const message = err instanceof Error ? err.message : "Erreur serveur"
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE })
  }
}
