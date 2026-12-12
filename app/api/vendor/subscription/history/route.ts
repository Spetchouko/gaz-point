import { NextResponse } from "next/server"
import { db } from "@/db"
import { paymentTransaction, user, vendorSubscription } from "@/db/schema"
import { desc, eq, and, isNull } from "drizzle-orm"
import { getProUser } from "@/lib/session"
import { checkVendorAccess } from "@/lib/vendor-access"
import { withTransientRetry } from "@/lib/transient-retry"

const NO_STORE_HEADERS = { "Cache-Control": "no-store" }

type SubscriptionApiStatus =
  | "active"
  | "inactive"
  | "past_due"
  | "cancelled"
  | "missing"

/**
 * Historique d'abonnement du vendeur.
 *
 * Les paiements et les champs détaillés de la ligne payante restent lus
 * ici, mais le statut affiché (`display`, `promo`, `hasAccess`) vient de
 * la vérification centrale `checkVendorAccess` : un vendeur en accès
 * promotionnel n'y est jamais présenté comme un abonné payant expiré ou
 * sans abonnement. Réponse en `no-store` pour toujours refléter Neon.
 *
 * Suppression logique : un vendeur peut masquer un paiement de son
 * historique personnel (champ `deletedAt`). La preuve de transaction reste
 * physiquement conservée et reste accessible côté administrateur.
 */
export async function GET() {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json(
        { error: "Non authentifié" },
        { status: 401, headers: NO_STORE_HEADERS }
      )
    }
    const { user: authUser, role } = auth
    if (role !== "vendor") {
      return NextResponse.json(
        { error: "Accès réservé aux vendeurs" },
        { status: 403, headers: NO_STORE_HEADERS }
      )
    }

    const [access, subRows, payments] = await Promise.all([
      withTransientRetry(() => checkVendorAccess(authUser.id), {
        attempts: 2,
        delayMs: 150,
        retryOnTimeout: true,
      }),
      db
        .select({
          id: vendorSubscription.id,
          currentPeriodEnd: vendorSubscription.currentPeriodEnd,
          cancelledAt: vendorSubscription.cancelledAt,
          lastPaymentAt: vendorSubscription.lastPaymentAt,
          lastPaymentReference: vendorSubscription.lastPaymentReference,
          amount: vendorSubscription.amount,
          currency: vendorSubscription.currency,
          createdAt: vendorSubscription.createdAt,
          updatedAt: vendorSubscription.updatedAt,
        })
        .from(vendorSubscription)
        .where(eq(vendorSubscription.vendorId, authUser.id))
        .limit(1),
      db
        .select({
          id: paymentTransaction.id,
          geniuspayReference: paymentTransaction.geniuspayReference,
          geniuspayId: paymentTransaction.geniuspayId,
          amount: paymentTransaction.amount,
          currency: paymentTransaction.currency,
          fees: paymentTransaction.fees,
          netAmount: paymentTransaction.netAmount,
          status: paymentTransaction.status,
          paymentMethod: paymentTransaction.paymentMethod,
          paymentProvider: paymentTransaction.paymentProvider,
          customerName: paymentTransaction.customerName,
          customerEmail: paymentTransaction.customerEmail,
          customerPhone: paymentTransaction.customerPhone,
          initiatedAt: paymentTransaction.initiatedAt,
          completedAt: paymentTransaction.completedAt,
          webhookReceivedAt: paymentTransaction.webhookReceivedAt,
          webhookVerified: paymentTransaction.webhookVerified,
          environment: paymentTransaction.environment,
          deletedAt: paymentTransaction.deletedAt,
          vendorName: user.name,
        })
        .from(paymentTransaction)
        .innerJoin(user, eq(paymentTransaction.vendorId, user.id))
        .where(
          and(
            eq(paymentTransaction.vendorId, authUser.id),
            isNull(paymentTransaction.deletedAt)
          )
        )
        .orderBy(desc(paymentTransaction.initiatedAt))
        .limit(50),
    ])

    const sub = subRows[0]
    const paid = access.subscription
    const now = new Date()

    let status: SubscriptionApiStatus
    if (!paid) {
      status = "missing"
    } else if (access.display.kind === "paid_active") {
      status = "active"
    } else if (paid.status === "cancelled") {
      status = "cancelled"
    } else if (paid.status === "past_due") {
      status = "past_due"
    } else if (paid.status === "active") {
      status = "past_due"
    } else {
      status = "inactive"
    }

    const promo = access.promo
    const promoStatus = !promo
      ? null
      : promo.isActive
        ? "active"
        : promo.periodEnd && promo.periodEnd <= now
          ? "expired"
          : promo.status

    return NextResponse.json(
      {
        hasAccess: access.hasAccess,
        accessSource: access.accessSource,
        display: access.display,
        promo: promo
          ? {
              status: promoStatus,
              periodStart: promo.periodStart?.toISOString() ?? null,
              periodEnd: promo.periodEnd?.toISOString() ?? null,
              durationDays: promo.durationDays,
              daysRemaining:
                promo.periodEnd && promo.isActive
                  ? Math.ceil(
                      (promo.periodEnd.getTime() - now.getTime()) /
                        (1000 * 60 * 60 * 24)
                    )
                  : null,
            }
          : null,
        subscription: sub
          ? {
              id: sub.id,
              status,
              currentPeriodStart: paid?.currentPeriodStart?.toISOString() ?? null,
              currentPeriodEnd: paid?.currentPeriodEnd?.toISOString() ?? null,
              cancelledAt: sub.cancelledAt?.toISOString() ?? null,
              lastPaymentAt: sub.lastPaymentAt?.toISOString() ?? null,
              lastPaymentReference: sub.lastPaymentReference ?? null,
              amount: sub.amount,
              currency: sub.currency,
              createdAt: sub.createdAt.toISOString(),
              updatedAt: sub.updatedAt.toISOString(),
              daysRemaining:
                access.display.kind === "paid_active"
                  ? access.display.daysRemaining
                  : null,
            }
          : null,
        payments: payments.map((p) => ({
          id: p.id,
          geniuspayReference: p.geniuspayReference,
          geniuspayId: p.geniuspayId,
          amount: p.amount,
          currency: p.currency,
          fees: p.fees,
          netAmount: p.netAmount,
          status: p.status,
          paymentMethod: p.paymentMethod,
          paymentProvider: p.paymentProvider,
          customerName: p.customerName,
          customerEmail: p.customerEmail,
          customerPhone: p.customerPhone,
          vendorName: p.vendorName,
          initiatedAt: p.initiatedAt.toISOString(),
          completedAt: p.completedAt?.toISOString() ?? null,
          webhookReceivedAt: p.webhookReceivedAt?.toISOString() ?? null,
          webhookVerified: p.webhookVerified,
          environment: p.environment,
          deletedAt: p.deletedAt?.toISOString() ?? null,
        })),
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    console.error("[vendor/subscription/history] GET error:", err)
    return NextResponse.json(
      { error: "Erreur serveur" },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}

/**
 * DELETE /api/vendor/subscription/history
 *
 * Suppression logique d'un paiement de l'historique personnel du vendeur.
 * Le vendeur ne peut masquer que ses propres paiements. La preuve de
 * transaction reste physiquement conservée (champ `deletedAt` positionné)
 * et reste accessible côté administrateur.
 *
 * Body: { paymentId: string }
 */
export async function DELETE(req: Request) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json(
        { error: "Non authentifié" },
        { status: 401, headers: NO_STORE_HEADERS }
      )
    }
    const { user: authUser, role } = auth
    if (role !== "vendor") {
      return NextResponse.json(
        { error: "Accès réservé aux vendeurs" },
        { status: 403, headers: NO_STORE_HEADERS }
      )
    }

    const { paymentId } = (await req.json()) as { paymentId?: string }
    if (!paymentId) {
      return NextResponse.json(
        { error: "ID de paiement manquant" },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }

    // Vérifier que le paiement appartient bien à ce vendeur et n'est pas déjà supprimé
    const [existing] = await db
      .select({ id: paymentTransaction.id })
      .from(paymentTransaction)
      .where(
        and(
          eq(paymentTransaction.id, paymentId),
          eq(paymentTransaction.vendorId, authUser.id),
          isNull(paymentTransaction.deletedAt)
        )
      )
      .limit(1)

    if (!existing) {
      return NextResponse.json(
        { error: "Paiement introuvable ou déjà supprimé" },
        { status: 404, headers: NO_STORE_HEADERS }
      )
    }

    // Suppression logique : positionner deletedAt
    await db
      .update(paymentTransaction)
      .set({ deletedAt: new Date() })
      .where(eq(paymentTransaction.id, paymentId))

    return NextResponse.json(
      { ok: true, message: "Paiement masqué de l'historique" },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    console.error("[vendor/subscription/history] DELETE error:", err)
    return NextResponse.json(
      { error: "Erreur serveur" },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
