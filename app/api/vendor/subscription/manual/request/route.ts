import { NextResponse } from "next/server"
import { getProUser } from "@/lib/session"
import { createManualSubscriptionRequest } from "@/lib/manual-subscription"

export const dynamic = "force-dynamic"

/**
 * Crée une demande d'abonnement manuel pour le vendeur connecté.
 * Retourne les infos pour la modale (numéro Mobile Money, lien WhatsApp, message prérempli).
 */
export async function POST() {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const { user: currentUser, role } = auth
    if (role !== "vendor") {
      return NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 403 })
    }

    const result = await createManualSubscriptionRequest({
      vendorId: currentUser.id,
      vendorName: currentUser.name,
      vendorEmail: currentUser.email,
      vendorPhone: currentUser.phoneNumber ?? null,
    })

    return NextResponse.json({
      id: result.id,
      status: result.status,
      submittedAt: result.submittedAt.toISOString(),
      config: {
        mobileMoneyNumber: result.config.mobileMoneyNumber,
        mobileMoneyOperator: result.config.mobileMoneyOperator,
        beneficiaryName: result.config.beneficiaryName,
        whatsappNumber: result.config.whatsappNumber,
        amount: result.config.amount,
        currency: result.config.currency,
        durationDays: result.config.durationDays,
      },
      whatsappUrl: result.whatsappUrl,
      whatsappMessage: result.whatsappMessage,
    })
  } catch (err) {
    console.error("[vendor/subscription/manual/request] error:", err)
    const message = err instanceof Error ? err.message : "Erreur lors de la création de la demande"
    const status = message.includes("déjà en cours") ? 409 : 500
    return NextResponse.json({ error: message }, { status })
  }
}