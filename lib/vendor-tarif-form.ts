/**
 * Logique pure du formulaire « Mes services » (propositions tarifaires).
 *
 * Séparée du composant React pour être testable sans navigateur :
 *  - les prix restent des chaînes pendant toute la saisie (aucune conversion
 *    à la frappe) et ne sont validés qu'au moment de la sauvegarde ;
 *  - chaque proposition possède une clé locale stable (jamais l'index) ;
 *  - la réconciliation après sauvegarde adopte les identifiants renvoyés par
 *    le serveur sans écraser les valeurs que le vendeur est en train de saisir.
 */

import type { VendorDepotTarifDto } from "@/lib/vendor-dashboard"

/**
 * Clé d'unicité d'un tarif (marque + grammage), insensible à la casse.
 *
 * Définie ici (module pur, sans dépendance serveur) car elle sert à la fois
 * au formulaire client et à la synchronisation en base : une seule définition,
 * aucun risque de divergences entre les deux côtés.
 */
export function depotTarifKey(brand: string, format: string): string {
  const normalize = (value: string) =>
    value.trim().replace(/\s+/g, " ").toLowerCase()
  return `${normalize(brand)}|${normalize(format)}`
}

export type TarifPropositionDraft = {
  /** Identifiant local stable, utilisé comme clé React. */
  key: string
  /** Identifiant DB si la proposition est déjà enregistrée. */
  id?: string
  brand: string
  format: string
  /** Prix saisi par le vendeur, toujours sous forme de chaîne. */
  price: string
  /** Visibilité côté client (badge Actif / Masqué). */
  isActive: boolean
}

export type TarifPayloadRow = {
  id?: string
  brand: string
  format: string
  price: number
  isActive: boolean
}

export type TarifPayloadErrorKind = "incomplete" | "price" | "duplicate"

export type TarifPayloadResult =
  | { ok: true; tarifs: TarifPayloadRow[] }
  | { ok: false; kind: TarifPayloadErrorKind; message: string }

let propositionSequence = 0

/** Identifiant local unique et croissant (stabilité des clés React). */
export function newPropositionKey(): string {
  propositionSequence += 1
  return `prop-${propositionSequence}`
}

export function emptyProposition(): TarifPropositionDraft {
  return { key: newPropositionKey(), brand: "", format: "", price: "", isActive: true }
}

function toProposition(tarif: VendorDepotTarifDto): TarifPropositionDraft {
  return {
    key: newPropositionKey(),
    id: tarif.id,
    brand: tarif.brand,
    format: tarif.format,
    price: String(tarif.price ?? ""),
    isActive: tarif.isActive !== false,
  }
}

/**
 * Construit la liste de départ à partir des tarifs enregistrés.
 * Il y a toujours au moins une proposition (vide) pour que le formulaire soit
 * utilisable immédiatement.
 */
export function initPropositions(
  existing: VendorDepotTarifDto[] | null | undefined,
): TarifPropositionDraft[] {
  const items = (existing ?? []).map(toProposition)
  if (items.length === 0) items.push(emptyProposition())
  return items
}

/**
 * Normalise un prix saisi avant enregistrement.
 * Accepte les espaces (y compris insécables) et la virgule décimale, exige un
 * montant entier entre 0 et 10 000 000 FCFA. Retourne null si invalide.
 *
 * Cette fonction n'est appelée qu'à la sauvegarde : pendant la frappe, la
 * valeur reste la chaîne exacte tapée par le vendeur (il peut saisir, effacer
 * et corriger librement).
 */
export function normalizePriceInput(raw: string): number | null {
  const cleaned = raw.replace(/[\s\u00a0\u202f']/g, "").replace(",", ".")
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null
  const value = Number(cleaned)
  if (!Number.isInteger(value) || value < 0 || value > 10_000_000) return null
  return value
}

/**
 * Valide la liste des propositions et la convertit pour l'API.
 *
 * - une proposition entièrement vide est un brouillon ignoré ;
 * - une proposition partiellement remplie bloque la sauvegarde avec un message
 *   précis (mieux que de l'enregistrer à moitié ou de la perdre en silence) ;
 * - les doublons marque + grammage sont refusés.
 */
export function buildTarifPayload(
  rows: TarifPropositionDraft[],
  serviceLabel: string,
): TarifPayloadResult {
  const seen = new Set<string>()
  const tarifs: TarifPayloadRow[] = []

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]
    const brand = row.brand.trim()
    const format = row.format.trim()
    const priceText = row.price.trim()

    if (!brand && !format && !priceText) continue

    if (!brand || !format || !priceText) {
      return {
        ok: false,
        kind: "incomplete",
        message: `Proposition ${index + 1} (${serviceLabel}) incomplète : la marque, le grammage et le prix sont requis.`,
      }
    }

    const price = normalizePriceInput(priceText)
    if (price === null) {
      return {
        ok: false,
        kind: "price",
        message: `Proposition ${index + 1} (${serviceLabel}) : le prix « ${priceText} » n'est pas un montant entier valide en FCFA.`,
      }
    }

    const key = depotTarifKey(brand, format)
    if (seen.has(key)) {
      return {
        ok: false,
        kind: "duplicate",
        message: `Proposition ${index + 1} (${serviceLabel}) : doublon de marque + grammage déjà présente dans ce service.`,
      }
    }
    seen.add(key)

    tarifs.push({
      id: row.id,
      brand,
      format,
      price,
      isActive: row.isActive !== false,
    })
  }

  return { ok: true, tarifs }
}

/**
 * Adopte les identifiants renvoyés par le serveur après une sauvegarde, sans
 * écraser les valeurs locales en cours d'édition.
 *
 * Seul l'`id` est repris : le prix et le drapeau `isActive` locaux restent
 * faisant foi (le vendeur vient de les envoyer, ou il est en train de les
 * modifier). Réadopter `isActive` depuis le serveur risquerait de réactiver
 * par accident une proposition que le vendeur vient de masquer.
 */
export function reconcilePropositionIds(
  local: TarifPropositionDraft[],
  saved: VendorDepotTarifDto[] | null | undefined,
): TarifPropositionDraft[] {
  const byKey = new Map(
    (saved ?? []).map((tarif) => [depotTarifKey(tarif.brand, tarif.format), tarif] as const),
  )

  return local.map((row) => {
    const brand = row.brand.trim()
    const format = row.format.trim()
    if (!brand || !format) return row
    const match = byKey.get(depotTarifKey(brand, format))
    if (!match?.id) return row
    return { ...row, id: match.id }
  })
}

/**
 * Signature des valeurs (sans les clés React) : permet de détecter un
 * changement réel des données serveur sans régénérer les clés à chaque
 * rendu — les focus et les valeurs en cours de saisie sont préservés.
 */
export function propositionValuesSignature(rows: TarifPropositionDraft[]): string {
  return JSON.stringify(rows.map((row) => [row.id ?? null, row.brand, row.format, row.price, row.isActive]))
}
