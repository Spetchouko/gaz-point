import { NextResponse } from "next/server"
import { getProUser } from "@/lib/session"
import { createManualSubscriptionRequest } from "@/lib/manual-subscription"
import { sendNewManualSubscriptionPaymentEmail } from "@/lib/email"
import { z } from "zod"
import { resolvePublicURL } from "@/lib/site"

export const dynamic = "force-dynamic"

const CreateRequestSchema = z.object({
  businessName: z.string().trim().min(1, "Le nom commercial est obligatoire").optional(),
  subscriptionType: z.string().trim().min(1, "Le type d'abonnement est obligatoire").optional(),
  amountPaid: z.coerce.number().int().positive("Le montant payé doit être positif").optional(),
  paymentOperator: z.enum(["MTN", "ORANGE"]).optional(),
  senderPhone: z.string().trim().min(1, "Le numéro expéditeur est obligatoire").optional(),
  transactionReference: z.string().trim().min(1, "La référence de transaction est obligatoire").optional(),
  paymentDateTime: z.string().datetime("Date de paiement invalide").optional(),
  proofOfPaymentUrl: z.string().url("URL de justificatif invalide").optional().or(z.literal("")),
})

/**
 * Crée une demande d'abonnement manuel pour le vendeur connecté.
 * La demande est enregistrée en base AVANT le retour du lien WhatsApp.
 * Body: { businessName?, subscriptionType?, amountPaid?, paymentOperator?, senderPhone?,
 *         transactionReference?, paymentDateTime?, proofOfPaymentUrl? }
 */
export async function POST(request: Request) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const { user: currentUser, role } = auth
    if (role !== "vendor") {
      return NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 403 })
    }

    const body = await request.json().catch(() => null)
    if (!body) {
      return NextResponse.json({ error: "Corps invalide" }, { status: 400 })
    }

    const parsed = CreateRequestSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données invalides", details: parsed.error.format() },
        { status: 400 }
      )
    }

    const { data } = parsed

    const result = await createManualSubscriptionRequest({
      vendorId: currentUser.id,
      vendorName: currentUser.name,
      vendorEmail: currentUser.email,
      vendorPhone: currentUser.phoneNumber ?? null,
      businessName: data.businessName ?? undefined,
      subscriptionType: data.subscriptionType ?? undefined,
      amountPaid: data.amountPaid ?? undefined,
      paymentOperator: data.paymentOperator ?? undefined,
      senderPhone: data.senderPhone ?? undefined,
      transactionReference: data.transactionReference ?? undefined,
      paymentDateTime: data.paymentDateTime ? new Date(data.paymentDateTime) : undefined,
      proofOfPaymentUrl: data.proofOfPaymentUrl || undefined,
    })

    // Notifier l'équipe GazPoints par email (non bloquant).
    try {
      const adminDashboardUrl = `${resolvePublicURL()}/dashboard/admin/abonnements/manuels`
      await sendNewManualSubscriptionPaymentEmail({
        vendorName: currentUser.name,
        vendorEmail: currentUser.email,
        vendorPhone: currentUser.phoneNumber ?? null,
        requestId: result.id,
        amount: result.config.amount,
        currency: result.config.currency,
        durationDays: result.config.durationDays,
        paymentOperator: data.paymentOperator ?? null,
        senderPhone: data.senderPhone ?? null,
        transactionReference: data.transactionReference ?? null,
        paymentDateTime: data.paymentDateTime ? new Date(data.paymentDateTime) : null,
        businessName: data.businessName ?? null,
        adminDashboardUrl,
      })
    } catch {
      // Ignorer les erreurs d'envoi d'email : la demande est déjà enregistrée en base
    }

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
