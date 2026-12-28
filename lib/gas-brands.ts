/**
 * Source unique des marques de gaz proposées dans les outils de recherche.
 *
 * Les quatorze marques ci-dessous sont la liste officielle. Aucune autre
 * valeur n'est proposée à la sélection dans les formulaires de recherche.
 */
export const OFFICIAL_GAS_BRANDS = [
  "Tradex",
  "SCTM",
  "TotalEnergies",
  "Bocom",
  "Green Oil",
  "AfriGaz",
  "Neptune Oil",
  "Ola Gaz",
  "MRS",
  "PleinGaz",
  "CamGaz",
  "Glocal Gaz",
  "Blessing",
  "Petrolex",
] as const

export type OfficialGasBrand = (typeof OFFICIAL_GAS_BRANDS)[number]

/** Libellé de l'option qui désactive le filtre marque. */
export const ALL_BRANDS_LABEL = "Toutes les marques"

/** Valeur envoyée au moteur de recherche quand aucune marque n'est filtrée. */
export const ALL_BRANDS_VALUE = ""

/** Clé de comparaison insensible à la casse et aux espaces superflus. */
export function normalizeGasBrandKey(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase()
}

/**
 * Anciennes dénominations encore présentes dans les disponibilités
 * enregistrées. Elles ne sont jamais proposées dans l'interface, mais
 * permettent au moteur de recherche de continuer à retrouver les
 * signalements existants sous leurs anciens noms.
 */
const LEGACY_BRAND_ALIASES: Record<string, OfficialGasBrand> = {
  tradex: "Tradex",
  "tradex gaz": "Tradex",
  sctm: "SCTM",
  "sctm gaz": "SCTM",
  total: "TotalEnergies",
  totalenergies: "TotalEnergies",
  bocom: "Bocom",
  "green oil": "Green Oil",
  afrigaz: "AfriGaz",
  "afri gaz": "AfriGaz",
  "neptune oil": "Neptune Oil",
  "neptune gaz": "Neptune Oil",
  neptune: "Neptune Oil",
  "ola energy": "Ola Gaz",
  ola: "Ola Gaz",
  "ola gaz": "Ola Gaz",
  mrs: "MRS",
  pleingaz: "PleinGaz",
  "plein gaz": "PleinGaz",
  camgaz: "CamGaz",
  "cam gaz": "CamGaz",
  "glocal gaz": "Glocal Gaz",
  glocal: "Glocal Gaz",
  blessing: "Blessing",
  petrolex: "Petrolex",
}

/** Marque officielle exacte saisie, ou null si la saisie n'est pas exacte. */
export function exactOfficialBrand(value: string): OfficialGasBrand | null {
  const key = normalizeGasBrandKey(value)
  if (!key) return null
  return OFFICIAL_GAS_BRANDS.find((brand) => normalizeGasBrandKey(brand) === key) ?? null
}

/**
 * Résout une valeur vers une marque officielle, y compris pour les anciennes
 * dénominations enregistrées en base. Utilisé uniquement côté moteur.
 */
export function resolveOfficialGasBrand(
  value: string | null | undefined
): OfficialGasBrand | null {
  if (!value) return null
  const key = normalizeGasBrandKey(value)
  if (!key) return null
  if (LEGACY_BRAND_ALIASES[key]) return LEGACY_BRAND_ALIASES[key]
  return exactOfficialBrand(key)
}

/**
 * Comparaison entre la marque d'une disponibilité et le filtre choisi.
 * Une marque officielle reconnaît ses anciennes dénominations. Une valeur
 * non officielle conserve l'ancien comportement (égalité insensible à la
 * casse), afin de ne pas exclure les marques personnalisées déjà enregistrées.
 */
export function gasBrandMatches(
  availabilityBrand: string | null | undefined,
  selectedBrand: string | null | undefined
): boolean {
  if (!selectedBrand) return true
  const selected = resolveOfficialGasBrand(selectedBrand)
  if (selected) {
    return resolveOfficialGasBrand(availabilityBrand) === selected
  }
  return normalizeGasBrandKey(availabilityBrand ?? "") === normalizeGasBrandKey(selectedBrand)
}

/**
 * Suggestions commençant par la saisie, insensible aux majuscules.
 * Une saisie vide ne renvoie aucune marque : les dix marques ne sont jamais
 * affichées en une seule fois.
 */
export function suggestGasBrands(query: string): readonly OfficialGasBrand[] {
  const key = normalizeGasBrandKey(query)
  if (!key) return []
  return OFFICIAL_GAS_BRANDS.filter((brand) => normalizeGasBrandKey(brand).startsWith(key))
}

/**
 * Normalise un format de bouteille pour la comparaison entre la création
 * (formulaire vendeur) et la recherche (filtre format).
 *
 * - Remplace les points décimaux par des virgules : "12.5 kg" → "12,5 kg"
 * - Normalise les espaces multiples en un seul
 * - Passe en minuscules pour la comparaison
 *
 * Retourne null pour une valeur vide ou absente.
 */
export function normalizeGasFormat(value: string | null | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed
    .replace(/\s+/g, " ")
    .replace(/\./g, ",")
    .toLowerCase()
}

/**
 * Retourne les variantes d'un format pour la recherche en base de données.
 * Inclut la valeur originale, la version normalisée (virgule) et, le cas
 * échéant, la version point, afin de retrouver les disponibilités stockées
 * sous l'un ou l'autre format (ex: "12,5 kg" et "12.5 kg").
 */
export function gasFormatVariations(value: string | null | undefined): string[] {
  if (!value) return []
  const trimmed = value.trim()
  if (!trimmed) return []
  const variations = new Set<string>()
  variations.add(trimmed)
  const normalized = normalizeGasFormat(trimmed)
  if (normalized) variations.add(normalized)
  // Ajouter la version avec point si la normalisation a produit une virgule
  if (normalized && normalized.includes(",")) {
    variations.add(normalized.replace(/,/g, "."))
  }
  return Array.from(variations)
}
