/**
 * Services officiels présentés sur les pages de consultation d'un point de
 * vente (fiche vendeur « Informations du point de vente » et fiche publique).
 *
 * Source unique de vérité pour les intitulés : il n'existe que trois
 * services — « Livraison à domicile », « Échange de bouteilles (consigne) »
 * et « Achat de bouteille avec gaz complet ». L'ancien libellé générique
 * du service de consigne (frais unique legacy) ne désigne pas un service
 * distinct : il ne sert plus qu'en repli, sans créer de carte supplémentaire.
 *
 * Seuls les services réellement activés pour le point consulté sont
 * retournés. La configuration d'un service désactivé reste conservée en
 * base mais n'est jamais présentée comme disponible. Aucun tarif fictif
 * n'est inventé : en l'absence de tarifs par marque + grammage, on retombe
 * uniquement sur les anciennes valeurs enregistrées (frais unique et
 * listes de marques/grammages legacy), le cas échéant.
 */

export type DepotInfoServiceKey = "delivery" | "exchangeConsigne" | "gasSaleComplete"

export type DepotInfoTarif = {
  brand: string
  format: string
  price: number
  /** false = tarif masqué : configuré mais non proposé aux clients. */
  isActive?: boolean
}

export type DepotInfoService = {
  key: DepotInfoServiceKey
  /** Intitulé officiel unique du service. */
  title: string
  /**
   * Frais unique configuré (livraison, ou repli legacy échange/vente).
   * `undefined` quand des tarifs marque + grammage portent les prix.
   */
  fee?: number | null
  /** Conditions de livraison saisies par le vendeur (livraison uniquement). */
  description?: string | null
  /** Tarifs actifs par marque + grammage. */
  tarifs?: DepotInfoTarif[]
  /** Marques/grammages legacy, uniquement en repli sans tarifs. */
  details?: string[]
}

/**
 * Forme minimale commune aux DTO vendeur (`VendorDepotDto`) et public
 * (`pointDeVente` de `/api/disponibilite/[id]`). Tous les champs legacy
 * sont optionnels : les deux formes alimentent le même helper.
 */
export type DepotInfoServicesInput = {
  deliveryEnabled?: boolean
  deliveryFee?: number | null
  deliveryDescription?: string | null
  exchangeEnabled?: boolean
  consigneEnabled?: boolean
  exchangeFee?: number | null
  consigneFee?: number | null
  exchangeBrands?: string[] | null
  consigneBrands?: string[] | null
  exchangeFormats?: string[] | null
  consigneFormats?: string[] | null
  consigneTarifs?: DepotInfoTarif[] | null
  gasSaleEnabled?: boolean
  gasSaleFee?: number | null
  gasSaleBrands?: string[] | null
  gasSaleFormats?: string[] | null
  gasSaleTarifs?: DepotInfoTarif[] | null
}

export const DEPOT_INFO_SERVICE_TITLES: Record<DepotInfoServiceKey, string> = {
  delivery: "Livraison à domicile",
  exchangeConsigne: "Échange de bouteilles (consigne)",
  gasSaleComplete: "Achat de bouteille avec gaz complet",
}

function activeTarifs(tarifs: DepotInfoTarif[] | null | undefined): DepotInfoTarif[] {
  return (tarifs ?? []).filter((t) => t.isActive !== false)
}

function dedupeDetails(values: Array<string[] | null | undefined>): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const list of values) {
    for (const raw of list ?? []) {
      const value = raw.trim()
      if (!value) continue
      const key = value.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      result.push(value)
    }
  }
  return result
}

/**
 * Retourne, dans un ordre stable, les seuls services activés du point de
 * vente consulté, avec leurs tarifs réels (marque + grammage + prix).
 *
 * Correspondances avec les anciens enregistrements :
 * - l'échange est actif si `exchangeEnabled` OU `consigneEnabled` (les deux
 *   interrupteurs historiques désignent le même service) ;
 * - sans tarif actif, les frais/marques/grammages legacy (`exchange*` /
 *   `consigne*` / `gasSale*`) sont réutilisés tels qu'enregistrés.
 */
export function getActiveDepotInfoServices(
  depot: DepotInfoServicesInput,
): DepotInfoService[] {
  const services: DepotInfoService[] = []

  if (depot.deliveryEnabled) {
    services.push({
      key: "delivery",
      title: DEPOT_INFO_SERVICE_TITLES.delivery,
      fee: depot.deliveryFee ?? null,
      description: depot.deliveryDescription?.trim() || null,
    })
  }

  const exchangeActive = Boolean(depot.exchangeEnabled || depot.consigneEnabled)
  if (exchangeActive) {
    const tarifs = activeTarifs(depot.consigneTarifs)
    if (tarifs.length > 0) {
      services.push({
        key: "exchangeConsigne",
        title: DEPOT_INFO_SERVICE_TITLES.exchangeConsigne,
        tarifs,
      })
    } else {
      const fee = depot.exchangeFee ?? depot.consigneFee ?? null
      const details = dedupeDetails([
        depot.exchangeBrands,
        depot.consigneBrands,
        depot.exchangeFormats,
        depot.consigneFormats,
      ])
      services.push({
        key: "exchangeConsigne",
        title: DEPOT_INFO_SERVICE_TITLES.exchangeConsigne,
        fee,
        details: details.length > 0 ? details : undefined,
      })
    }
  }

  if (depot.gasSaleEnabled) {
    const tarifs = activeTarifs(depot.gasSaleTarifs)
    if (tarifs.length > 0) {
      services.push({
        key: "gasSaleComplete",
        title: DEPOT_INFO_SERVICE_TITLES.gasSaleComplete,
        tarifs,
      })
    } else {
      const details = dedupeDetails([depot.gasSaleBrands, depot.gasSaleFormats])
      services.push({
        key: "gasSaleComplete",
        title: DEPOT_INFO_SERVICE_TITLES.gasSaleComplete,
        fee: depot.gasSaleFee ?? null,
        details: details.length > 0 ? details : undefined,
      })
    }
  }

  return services
}
