import type { AvailabilityStatus } from "@/db/schema"
import { availabilityLabel, formatDateTime, formatPrice } from "@/lib/gaz"

/** Forme minimale d'un résultat de recherche (cf. /api/recherche). */
export type DisponibiliteItem = {
  id: string
  name: string
  district: string
  address: string
  phone: string | null
  brands?: string[] | null
  formats?: string[] | null
  status: AvailabilityStatus | null | string
  note: string | null
  price: number | null
  format: string | null
  brand: string | null
  expiresAt: string | null
  updatedAt: string | null
  updatedBy: string | null
  source: string | null
  stale: boolean
  expired: boolean
  disponibiliteId: string
  /** Identifiant du vendeur propriétaire, lorsqu'il est transmis par l'API. */
  vendorId?: string | null
}

export type DisponibiliteTarif = {
  brand?: string
  format: string
  price: number
}

export type DisponibiliteService = {
  delivery: boolean
  exchange: boolean
  gasSale: boolean
  deliveryFeeLabel: string | null
  exchangeTarifs: DisponibiliteTarif[]
  gasSaleTarifs: DisponibiliteTarif[]
}

export type DisponibiliteServiceKey = "delivery" | "exchange" | "gasSale"

export type DisponibiliteServiceOption = {
  key: DisponibiliteServiceKey
  label: string
  detail?: string | null
  tarifs?: DisponibiliteTarif[]
}

export type DisponibiliteView = {
  disponibiliteId: string
  depotName: string
  localisation: string
  vendorId: string | null
  status: string | null
  statusLabel: string
  isReservable: boolean
  brand: string | null
  format: string | null
  priceLabel: string | null
  expiresAtLabel: string | null
  updatedAtLabel: string | null
  phone: string | null
  note: string | null
  reportedByName: string | null
  sourceLabel: string | null
  services: DisponibiliteService
  /** Prix et conditions réellement renseignés, sans jamais inventer de valeur. */
  conditions: string[]
}

const SERVICE_LABELS = {
  delivery: "Livraison à domicile",
  exchange: "Échange de bouteilles (consigne)",
  gasSale: "Achat d'une bouteille avec gaz complet",
} as const

function readDateLabel(value: string | null): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return formatDateTime(date)
}

function readServices(item: DisponibiliteItem): DisponibiliteService {
  // Les services et tarifs ne sont affichés que s'ils sont effectivement
  // transmis par le serveur : aucune valeur n'est inventée côté client.
  const raw = (item as DisponibiliteItem & {
    services?: {
      delivery?: boolean
      exchange?: boolean
      gasSale?: boolean
      deliveryFee?: number | null
      exchangeTarifs?: DisponibiliteTarif[] | null
      gasSaleTarifs?: DisponibiliteTarif[] | null
    } | null
  }).services

  const exchangeEnabled = Boolean(raw?.exchange)
  const gasSaleEnabled = Boolean(raw?.gasSale)
  const deliveryEnabled = Boolean(raw?.delivery)

  return {
    delivery: deliveryEnabled,
    exchange: exchangeEnabled,
    gasSale: gasSaleEnabled,
    deliveryFeeLabel:
      deliveryEnabled && raw?.deliveryFee != null
        ? formatPrice(raw.deliveryFee)
        : null,
    exchangeTarifs: exchangeEnabled ? (raw?.exchangeTarifs ?? []) : [],
    gasSaleTarifs: gasSaleEnabled ? (raw?.gasSaleTarifs ?? []) : [],
  }
}

/**
 * Construit la vue affichée dans la fenêtre de disponibilité à partir du
 * résultat de recherche sélectionné. Aucune valeur d'une autre disponibilité
 * ne peut fuir dans cette vue.
 */
export function buildDisponibiliteView(item: DisponibiliteItem): DisponibiliteView {
  const status = item.status
  const expired = item.expired || item.stale
  const localisation = [item.district, item.address]
    .filter((part) => Boolean(part && part.trim()))
    .join(" — ")
  const statusLabel =
    availabilityLabel[status as AvailabilityStatus] ??
    (expired ? "Expirée" : "Statut inconnu")
  const expiresAtLabel = readDateLabel(item.expiresAt)
  const updatedAtLabel = readDateLabel(item.updatedAt)
  const services = readServices(item)

  const conditions: string[] = []
  if (item.note?.trim()) conditions.push(`Note du vendeur : ${item.note.trim()}`)
  if (item.price != null) conditions.push(`Prix affiché : ${formatPrice(item.price)}`)
  if (services.delivery && services.deliveryFeeLabel) {
    conditions.push(`Livraison à domicile : ${services.deliveryFeeLabel}`)
  }
  if (services.exchange && services.exchangeTarifs.length > 0) {
    conditions.push(
      `Échange (consigne) : ${services.exchangeTarifs
        .map((t) => `${t.format} : ${formatPrice(t.price)}`)
        .join(", ")}`
    )
  }
  if (services.gasSale && services.gasSaleTarifs.length > 0) {
    conditions.push(
      `Vente bouteille complète : ${services.gasSaleTarifs
        .map((t) => `${t.format} : ${formatPrice(t.price)}`)
        .join(", ")}`
    )
  }
  if (expiresAtLabel) conditions.push(`Valable jusqu'au : ${expiresAtLabel}`)
  if (item.updatedBy?.trim()) conditions.push(`Signalé par : ${item.updatedBy.trim()}`)
  if (item.source?.trim()) conditions.push(`Source : ${item.source.trim()}`)

  return {
    disponibiliteId: item.disponibiliteId,
    depotName: item.name,
    localisation,
    vendorId: item.vendorId ?? null,
    status,
    statusLabel,
    isReservable:
      status === "disponible" &&
      !item.expired &&
      !item.stale &&
      Boolean(item.disponibiliteId),
    brand: item.brand,
    format: item.format,
    priceLabel: item.price != null ? formatPrice(item.price) : null,
    expiresAtLabel,
    updatedAtLabel,
    phone: item.phone ?? null,
    note: item.note ?? null,
    reportedByName: item.updatedBy ?? null,
    sourceLabel: item.source ?? null,
    services,
    conditions,
  }
}

/** Liste uniquement les services réellement activés, dans un ordre stable. */
export function listDisponibiliteServices(
  view: DisponibiliteView
): DisponibiliteServiceOption[] {
  const services: DisponibiliteServiceOption[] = []

  if (view.services.delivery) {
    services.push({
      key: "delivery",
      label: SERVICE_LABELS.delivery,
      detail: view.services.deliveryFeeLabel,
    })
  }
  if (view.services.exchange) {
    services.push({
      key: "exchange",
      label: SERVICE_LABELS.exchange,
      tarifs: view.services.exchangeTarifs,
    })
  }
  if (view.services.gasSale) {
    services.push({
      key: "gasSale",
      label: SERVICE_LABELS.gasSale,
      tarifs: view.services.gasSaleTarifs,
    })
  }

  return services
}

export function phoneHref(phone: string | null): string | null {
  if (!phone) return null
  const digits = phone.replace(/[^\d+]/g, "")
  return digits ? `tel:${digits}` : null
}
