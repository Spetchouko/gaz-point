export const MAX_VENDOR_BRANDS = 30
export const MAX_VENDOR_FORMATS = 30

/**
 * Marques de gaz domestique comercialisées au Cameroun.
 *
 * La liste couvre les marques nationales et les distributeurs actuellement
 * visibles sur le marché camerounais. Une marque absente reste possible via
 * la saisie « Ajouter une marque » dans le composant BrandSelect.
 */
export const CAMEROON_GAS_BRANDS = [
  "TotalEnergies",
  "Tradex",
  "Bocom",
  "Ola Gaz",
  "AfriGaz",
  "CamGaz",
  "Glocal Gaz",
  "SCTM",
  "Blessing",
  "MRS",
  "Green Oil",
  "Petrolex",
  "Neptune Oil",
  "PleinGaz",
] as const

/**
 * Grammages les plus courants au Cameroun. Le formulaire accepte aussi un
 * format personnalisé afin de ne pas bloquer un nouveau format commercial.
 */
export const GAS_BOTTLE_FORMATS = [
  "6 kg",
  "12,5 kg",
  "15 kg",
  "25 kg",
  "32 kg",
  "35 kg",
  "50 kg",
] as const

export function normalizeCatalogValue(value: string): string {
  return value.trim().toLowerCase()
}

export function cleanCatalogValues(
  values: unknown,
  max: number
): string[] {
  if (!Array.isArray(values)) return []

  const seen = new Set<string>()
  const cleaned: string[] = []

  for (const value of values) {
    if (typeof value !== "string") continue
    const trimmed = value.trim()
    if (!trimmed) continue

    const key = normalizeCatalogValue(trimmed)
    if (seen.has(key)) continue
    seen.add(key)
    cleaned.push(trimmed)

    if (cleaned.length >= max) break
  }

  return cleaned
}

export function catalogValueIsSelected(
  values: string[],
  candidate: string
): boolean {
  const candidateKey = normalizeCatalogValue(candidate)
  return values.some((value) => normalizeCatalogValue(value) === candidateKey)
}
