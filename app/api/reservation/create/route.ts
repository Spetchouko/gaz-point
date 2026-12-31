import { NextRequest, NextResponse } from "next/server"
import { db, getNeonSql } from "@/db"
import {
  disponibilite,
  pointDeVente,
  pointDeVenteTarif,
  reservation,
  user,
} from "@/db/schema"
import { eq, and, or, sql } from "drizzle-orm"
import { z } from "zod"
import { randomUUID } from "node:crypto"
import { getCurrentUser } from "@/lib/session"
import {
  AD_ATTRIBUTION_COOKIE,
  recordConversionFromRequest,
} from "@/lib/publicite-attribution"
import {
  RESERVATION_CODE_LENGTH,
  randomReservationCodeSuffix,
} from "@/lib/reservation-code"
import {
  buildNotificationLink,
  createNotification,
} from "@/lib/notifications"
import { calculateDepotTotal, DELIVERY_FEE_PER_ORDER, type ReservationServiceType } from "@/lib/reservation-amount"
import { invalidateOnReservationChange, invalidateOnAvailabilityChange } from "@/lib/server-cache"
import { sendNewConsignationEmail } from "@/lib/email"

const RESERVATION_EXPIRY_MINUTES = 1440 // 24 heures
const MAX_RESERVATION_QUANTITY = 20

/** Schéma de validation strict pour le corps de la requête de création de réservation. */
const reservationCreateSchema = z.object({
  disponibiliteId: z.string().trim().min(1).max(100).optional(),
  pointId: z.string().trim().min(1).max(100).optional(),
  brand: z.string().trim().min(1).max(80).optional(),
  format: z.string().trim().min(1).max(80).optional(),
  quantity: z.number().int().min(1).max(MAX_RESERVATION_QUANTITY).optional(),
  amountType: z.enum(["reservation", "consigne", "mixed"]).optional(),
  serviceType: z.enum(["recharge", "exchange", "gasSale"]).optional(),
  deliveryRequested: z.boolean().optional(),
})

/**
 * Génère le préfixe lisible GP + DDMMYY + 2 premières lettres du dépôt.
 * Le suffixe aléatoire est ajouté ensuite pour atteindre 12 caractères.
 */
function buildBaseReservationCode(depotName: string): string {
  const now = new Date()
  const day = String(now.getDate()).padStart(2, "0")
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const year = String(now.getFullYear()).slice(-2)
  const datePart = `${day}${month}${year}` // DDMMYY (6 caractères)

  const depotLetters = depotName
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, 2)
    .padEnd(2, "X") // 2 lettres, padding avec X si besoin

  return `GP${datePart}${depotLetters}` // Préfixe de 10 caractères
}

async function ensureUniqueCode(baseCode: string): Promise<string> {
  const suffixLength = RESERVATION_CODE_LENGTH - baseCode.length
  let attempts = 0
  while (attempts < 20) {
    const code = `${baseCode}${randomReservationCodeSuffix(suffixLength)}`
    const existing = await db
      .select({ id: reservation.id })
      .from(reservation)
      .where(eq(reservation.reservationCode, code))
      .limit(1)
    if (!existing || existing.length === 0) return code
    attempts++
  }
  throw new Error("Impossible de générer un code de réservation unique")
}

export async function POST(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const body = (await req.json().catch(() => null)) as {
      disponibiliteId?: string
      pointId?: string
      brand?: string
      format?: string
      quantity?: number
      amountType?: "reservation" | "consigne" | "mixed"
      serviceType?: "recharge" | "exchange" | "gasSale"
    } | null

    if (!body) {
      return NextResponse.json({ error: "Requête invalide" }, { status: 400 })
    }

    // Validation stricte des entrées via Zod
    const validationResult = reservationCreateSchema.safeParse(body)
    if (!validationResult.success) {
      return NextResponse.json(
        {
          error: "Données de réservation invalides",
          details: validationResult.error.flatten().fieldErrors,
        },
        { status: 400 }
      )
    }
    const {
      disponibiliteId: validatedDisponibiliteId,
      pointId: validatedPointId,
      brand: validatedBrand,
      format: validatedFormat,
      quantity: validatedQuantity,
      amountType: validatedAmountType,
      serviceType: validatedServiceType,
      deliveryRequested: validatedDeliveryRequested,
    } = validationResult.data

    const disponibiliteId = validatedDisponibiliteId
    const pointId = validatedPointId
    const requestedBrand = validatedBrand
    const requestedFormat = validatedFormat
    const rawQuantity = validatedQuantity ?? 1
    const amountType =
      validatedAmountType === "consigne" || validatedAmountType === "mixed"
        ? validatedAmountType
        : "reservation"
    let brand: string | null = null
    let format: string | null = null
    const quantity = rawQuantity
    // Type de service principal (détermine quel prix utiliser)
    const serviceType: ReservationServiceType =
      validatedServiceType === "gasSale" || validatedServiceType === "exchange"
        ? validatedServiceType
        : "recharge"
    // Prix du gaz (récupéré depuis la disponibilité plus bas)
    let gasPrice: number | null = null
    // Frais de réservation (plateforme) - 500 FCFA par bouteille
    const reservationFee = 500 * quantity
    // Le montant total à payer au dépôt est calculé plus bas, une fois
    // que gasPrice et les frais du point de vente sont connus.
    let deliveryFee: number | null = null
    let exchangeFee: number | null = null
    let gasSaleFee: number | null = null
    let deliveryMode: "pickup" | "delivery" | null = null

    const dispoColumns = {
      id: disponibilite.id,
      pointId: disponibilite.pointId,
      quantity: disponibilite.quantity,
      reservedQuantity: disponibilite.reservedQuantity,
      brand: disponibilite.brand,
      format: disponibilite.format,
      status: disponibilite.status,
      expiresAt: disponibilite.expiresAt,
      price: disponibilite.price, // Prix du gaz sur la disponibilité
    }

    let targetDisponibiliteId: string | null = null
    let targetPointId: string | null = null

    if (disponibiliteId) {
      const [dispo] = await db
        .select(dispoColumns)
        .from(disponibilite)
        .where(eq(disponibilite.id, disponibiliteId))
        .limit(1)

      if (!dispo) {
        return NextResponse.json(
          { error: "Disponibilité introuvable" },
          { status: 404 }
        )
      }

      targetPointId = dispo.pointId
      targetDisponibiliteId = dispo.id
      gasPrice = dispo.price ?? null

      if (dispo.expiresAt && new Date(dispo.expiresAt) < new Date()) {
        return NextResponse.json(
          { error: "Cette disponibilité a expiré" },
          { status: 400 }
        )
      }

      /* Autoriser la réservation pour les disponibilités en statut "disponible"
       ou "a_confirmer" tant qu'elles ne sont pas expirées et qu'il y a du stock.
       Le statut "a_confirmer" indique que le vendeur demande une confirmation,
       mais cela ne doit pas bloquer la réservation client lorsqu'il y a du stock.
    */ if (dispo.status !== "disponible" && dispo.status !== "a_confirmer") {
        return NextResponse.json(
          { error: "Cette disponibilité n'est plus disponible" },
          { status: 400 }
        )
      }

      // La marque et le format proviennent toujours de la disponibilité
      // sélectionnée. Les valeurs envoyées par le navigateur ne sont pas
      // utilisées pour décrire le stock réservé.
      brand = dispo.brand
      format = dispo.format
      if (!brand || !format) {
        return NextResponse.json(
          { error: "Cette disponibilité ne précise pas la marque et le format" },
          { status: 400 }
        )
      }

      // Vérifie le stock uniquement si le vendeur a renseigné une quantité.
      if (dispo.quantity !== null && dispo.quantity !== undefined) {
        const available = (dispo.quantity ?? 0) - (dispo.reservedQuantity ?? 0)
        if (available < quantity) {
          return NextResponse.json(
            { error: "Stock insuffisant pour cette réservation" },
            { status: 400 }
          )
        }
      }
    } else if (pointId) {
      const pointConditions = [
        eq(disponibilite.pointId, pointId),
        or(
          eq(disponibilite.status, "disponible"),
          eq(disponibilite.status, "a_confirmer"),
        ),
      ]
      if (requestedBrand) {
        pointConditions.push(eq(disponibilite.brand, requestedBrand))
      }
      if (requestedFormat) {
        pointConditions.push(eq(disponibilite.format, requestedFormat))
      }

      const [dispo] = await db
        .select(dispoColumns)
        .from(disponibilite)
        .where(and(...pointConditions))
        .orderBy(sql`${disponibilite.createdAt} DESC`)
        .limit(1)

      if (!dispo) {
        return NextResponse.json(
          { error: "Aucune disponibilité correspondante pour ce dépôt" },
          { status: 404 }
        )
      }

      if (dispo.expiresAt && new Date(dispo.expiresAt) < new Date()) {
        return NextResponse.json(
          { error: "Cette disponibilité a expiré" },
          { status: 400 }
        )
      }

      brand = dispo.brand
      format = dispo.format
      if (!brand || !format) {
        return NextResponse.json(
          { error: "Cette disponibilité ne précise pas la marque et le format" },
          { status: 400 }
        )
      }

      // Vérifie le stock uniquement si renseigné.
      if (dispo.quantity !== null && dispo.quantity !== undefined) {
        const available = (dispo.quantity ?? 0) - (dispo.reservedQuantity ?? 0)
        if (available < quantity) {
          return NextResponse.json(
            { error: "Stock insuffisant pour cette réservation" },
            { status: 400 }
          )
        }
      }

      targetPointId = dispo.pointId
      targetDisponibiliteId = dispo.id
      gasPrice = dispo.price ?? null
    } else {
      return NextResponse.json(
        { error: "Disponibilité ou dépôt requis" },
        { status: 400 }
      )
    }

    if (!brand || !format) {
      return NextResponse.json(
        { error: "La disponibilité sélectionnée est incomplète" },
        { status: 400 }
      )
    }

    if (!targetPointId) {
      return NextResponse.json(
        { error: "Dépôt introuvable pour cette disponibilité" },
        { status: 404 }
      )
    }

    const [point] = await db
      .select({
        name: pointDeVente.name,
        district: pointDeVente.district,
        vendorId: pointDeVente.vendorId,
        deliveryEnabled: pointDeVente.deliveryEnabled,
        deliveryFee: pointDeVente.deliveryFee,
        exchangeFee: pointDeVente.exchangeFee,
        gasSaleFee: pointDeVente.gasSaleFee,
      })
      .from(pointDeVente)
      .where(eq(pointDeVente.id, targetPointId))
      .limit(1)

    if (!point || !point.vendorId) {
      return NextResponse.json(
        { error: "Point de vente introuvable" },
        { status: 404 }
      )
    }

    // RÈGLE MÉTIER : un vendeur ne peut pas réserver une bouteille publiée
    // depuis l'un de ses propres points de vente.
    // Vérification côté serveur : l'utilisateur connecté ne doit pas être
    // le propriétaire du point de vente associé à cette disponibilité.
    if (
      currentUser.role === "vendor" &&
      currentUser.id === point.vendorId
    ) {
      return NextResponse.json(
        {
          error:
            "Vous ne pouvez pas réserver une bouteille depuis votre propre point de vente.",
        },
        { status: 403 }
      )
    }

    // Calculer le montant total à payer au dépôt (gaz + frais réservation 500×qty + services)
    // Le serviceType détermine quel prix commercial utiliser :
    // - gasSale : tarif gas_sale pour le (brand, format) de la disponibilité, PAS gasPrice
    // - exchange : gasPrice + tarif consigne pour le (brand, format) de la disponibilité
    // - recharge (défaut) : gasPrice
    // Livraison : optionnelle, prise en compte uniquement si demandée et proposée par le point.
    const hasDelivery = validatedDeliveryRequested === true && point.deliveryEnabled === true

    // Recherche les tarifs par marque + grammage pour ce point de vente.
    // Seuls les tarifs ACTIFS servent au calcul côté client : un tarif masqué
    // par le vendeur n'est plus proposé (on retombe sur les prix uniques
    // legacy exchangeFee / gasSaleFee, comme avant l'introduction des tarifs).
    // Les réservations existantes ne sont pas impactées (prix figé à la
    // réservation, stocké sur la ligne de réservation).
    // Si aucun tarif n'est trouvé pour le grammage sélectionné, on revient
    // aux prix uniques legacy (exchangeFee / gasSaleFee) pour compatibilité.
    const [exchangeTarif, gasSaleTarif] = await Promise.all([
      db
        .select({ price: pointDeVenteTarif.price })
        .from(pointDeVenteTarif)
        .where(
          and(
            eq(pointDeVenteTarif.pointDeVenteId, targetPointId),
            eq(pointDeVenteTarif.serviceType, "consigne"),
            eq(pointDeVenteTarif.brand, brand),
            eq(pointDeVenteTarif.format, format),
            eq(pointDeVenteTarif.isActive, true)
          )
        )
        .limit(1),
      db
        .select({ price: pointDeVenteTarif.price })
        .from(pointDeVenteTarif)
        .where(
          and(
            eq(pointDeVenteTarif.pointDeVenteId, targetPointId),
            eq(pointDeVenteTarif.serviceType, "gas_sale"),
            eq(pointDeVenteTarif.brand, brand),
            eq(pointDeVenteTarif.format, format),
            eq(pointDeVenteTarif.isActive, true)
          )
        )
        .limit(1),
    ])

    const resolvedExchangeFee =
      exchangeTarif?.[0]?.price ?? (point.exchangeFee ?? null)
    const resolvedGasSaleFee =
      gasSaleTarif?.[0]?.price ?? (point.gasSaleFee ?? null)

    const depotTotal = calculateDepotTotal({
      serviceType,
      gasPrice,
      quantity,
      exchangeFee: resolvedExchangeFee,
      gasSaleFee: resolvedGasSaleFee,
      deliveryFee: hasDelivery ? DELIVERY_FEE_PER_ORDER : null,
    })

    // Déterminer le mode de retrait/livraison (optionnel, jamais imposé)
    deliveryMode = hasDelivery ? "delivery" : "pickup"
    deliveryFee = hasDelivery ? DELIVERY_FEE_PER_ORDER : null
    exchangeFee = resolvedExchangeFee
    gasSaleFee = resolvedGasSaleFee

    // Génération du code de réservation au format GP + DDMMYY + 2 lettres du dépôt
    const baseCode = buildBaseReservationCode(point.name)
    const reservationCode = await ensureUniqueCode(baseCode)
    const expiresAt = new Date(Date.now() + RESERVATION_EXPIRY_MINUTES * 60 * 1000)
    const reservationId = randomUUID()
    // Date limite d'annulation : jusqu'à l'expiration de la réservation (24h)
    const cancellationDeadline = expiresAt

    // Transaction atomique : réservation de stock + insertion de réservation
    // dans une seule opération tout ou rien. Le driver Neon HTTP expose
    // sql.transaction() pour cela, contrairement à db.transaction() qui n'est
    // pas supporté par drizzle-orm/neon-http.
    const neonSql = getNeonSql()
    try {
      await neonSql.transaction([
        neonSql`
          UPDATE disponibilite
          SET reserved_quantity = reserved_quantity + ${quantity},
              updated_at = NOW()
          WHERE id = ${targetDisponibiliteId}
            AND (quantity IS NULL OR COALESCE(quantity, 0) - reserved_quantity >= ${quantity})
        `,
        neonSql`
          INSERT INTO reservation (
            id, user_id, client_name, client_phone, vendor_id, point_id,
            disponibilite_id, brand, format, quantity, reservation_code,
            amount, depot_amount, reservation_fee, delivery_fee, gas_price,
            exchange_fee, gas_sale_fee, delivery_mode,
            cancellation_deadline, amount_type, status, is_verified,
            verified_at, verified_by, reserved_at, expires_at, updated_at
          )
          VALUES (
            ${reservationId}, ${currentUser.id}, ${currentUser.name},
            ${currentUser.phoneNumber ?? null}, ${point.vendorId},
            ${targetPointId}, ${targetDisponibiliteId}, ${brand}, ${format},
            ${quantity}, ${reservationCode}, ${reservationFee},
            ${depotTotal ?? null}, ${reservationFee}, ${deliveryFee ?? null},
            ${gasPrice ?? null}, ${exchangeFee ?? null}, ${gasSaleFee ?? null},
            ${deliveryMode}, ${cancellationDeadline}, ${amountType},
            'pending', false, NULL, NULL, ${new Date()}, ${expiresAt}, NOW()
          )
        `,
      ])
    } catch (txError) {
      // La transaction a échoué (stock insuffisant ou autre erreur)
      console.error("[reservation/create] transaction failed:", txError)
      return NextResponse.json(
        { error: "Stock insuffisant pour cette réservation" },
        { status: 409 }
      )
    }

    // Attribution publicitaire : réservation faite dans les 30 jours après un clic.
    if (req.cookies.get(AD_ATTRIBUTION_COOKIE)) {
      await recordConversionFromRequest(req, "reservation", { userId: currentUser.id })
    }

    // Le mécanisme de notification existant est déclenché dès l'enregistrement,
    // puisque la confirmation ne dépend plus d'un paiement en ligne.
    await createNotification({
      userId: currentUser.id,
      type: "reservation",
      title: "Réservation enregistrée",
      message: `Votre réservation ${reservationCode} est enregistrée. Montant total à payer au dépôt : ${depotTotal ?? "à confirmer"} FCFA (incluant frais de réservation ${reservationFee.toLocaleString("fr-FR")} FCFA).`,
      link: buildNotificationLink("reservation", reservationId, "client-reservations"),
    })

    await createNotification({
      userId: point.vendorId,
      type: "reservation",
      title: "Nouvelle réservation",
      message: `Réservation ${reservationCode} — ${quantity} bouteille${quantity > 1 ? "s" : ""} — À payer au dépôt : ${depotTotal ?? "à confirmer"} FCFA.`,
      link: buildNotificationLink("reservation", reservationId, "vendor-reservations"),
    })

    // Envoi d'e-mail automatique au vendeur (infrastructure existante OTP)
    // Cet envoi ne bloque pas la confirmation de réservation
    try {
      // Récupérer l'adresse e-mail du vendeur depuis la table user
      let vendorEmail: string | null = null
      if (point.vendorId) {
        const [vendorUser] = await db
          .select({ email: user.email })
          .from(user)
          .where(eq(user.id, point.vendorId))
          .limit(1)
        vendorEmail = vendorUser?.email ?? null
      }

      if (vendorEmail) {
        await sendNewConsignationEmail({
          vendorEmail,
          reservationCode,
          reservationId,
          pointName: point.name,
          brand,
          format,
          reservedAt: new Date(),
          clientName: currentUser?.name ?? null,
        })
      }
    } catch (emailError) {
      // L'envoi d'e-mail n'empêche jamais la réservation d'être enregistrée
      console.error("[reservation/create] Erreur envoi e-mail:", emailError)
    }

    // Invalidate related caches
    await invalidateOnReservationChange(currentUser.id, point.vendorId)
    await invalidateOnAvailabilityChange(point.vendorId)

    return NextResponse.json({
      ok: true,
      reservation: {
        id: reservationId,
        code: reservationCode,
        status: "confirmed",
        expiresAt: expiresAt.toISOString(),
        amount: reservationFee, // Frais de réservation plateforme (500 FCFA par bouteille)
        depotAmount: depotTotal ?? null, // Montant total à payer au dépôt (gaz + frais réservation 500×qty + services)
        reservationFee,
        deliveryFee,
        gasPrice,
        exchangeFee,
        gasSaleFee,
        deliveryMode,
        cancellationDeadline: cancellationDeadline.toISOString(),
        amountType,
        brand,
        format,
        quantity,
        pointName: point.name,
        pointDistrict: point.district ?? "",
        reservedAt: new Date().toISOString(),
      },
    })
  } catch (err) {
    console.error("[reservation/create] error:", err)
    const message =
      err instanceof Error ? err.message : "Erreur lors de la réservation"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
