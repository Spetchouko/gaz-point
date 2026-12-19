/**
 * Configuration partagée des publicités GazPoints.
 *
 * Ce module est volontairement sans dépendance serveur : il est importé à la
 * fois par les Server Actions (validation) et par les composants client
 * (formulaire, aperçus). Les emplacements, les statuts et les limites y sont
 * définis une seule fois pour éviter toute divergence.
 */

/**
 * Emplacements réellement affichés sur la landing page — EXACTEMENT 4 SLOTS.
 * Source de vérité unique : admin, API, frontend, base de données.
 */
export const PUBLICITE_SLOTS = [
  {
    value: "home_hero",
    label: "Accueil — sous la bannière d'accueil",
    short: "Sous la bannière d'accueil",
    hint: "Juste sous la section d'accueil, en haut de la page.",
  },
  {
    value: "home_search",
    label: "Accueil — au-dessus de « Trouver mon Gaz »",
    short: "Au-dessus de « Trouver mon Gaz »",
    hint: "Juste avant la recherche de points de vente.",
  },
  {
    value: "PUBLIC_ABOVE_BENEFITS",
    label: "Au-dessus de « Ce que cela vous apporte »",
    short: "Au-dessus de Ce que cela vous apporte",
    hint: "Juste avant la section Ce que cela vous apporte.",
  },
  {
    value: "PUBLIC_ABOVE_SUBSCRIPTION_PLANS",
    label: "Au-dessus de « Nos profils d'abonnement »",
    short: "Au-dessus de Nos profils d'abonnement",
    hint: "Juste avant la section Nos profils d'abonnement.",
  },
] as const

export type PubliciteSlot = (typeof PUBLICITE_SLOTS)[number]["value"]

export const PUBLICITE_SLOT_VALUES: readonly string[] = PUBLICITE_SLOTS.map(
  (slot) => slot.value
)

/** Anciens emplacements conservés en base mais plus jamais affichés. */
const LEGACY_SLOT_LABELS: Record<string, string> = {
  apropos: "À propos (emplacement retiré)",
  PUBLIC_ABOVE_CURRENT_SITUATION: "Au-dessus de Situation courante (retiré)",
  PUBLIC_ABOVE_RELIABILITY: "Au-dessus de Fiabilité des informations (retiré)",
}

export function isPubliciteSlot(value: string): value is PubliciteSlot {
  return PUBLICITE_SLOT_VALUES.includes(value)
}

export function publiciteSlotLabel(value: string): string {
  const slot = PUBLICITE_SLOTS.find((item) => item.value === value)
  return slot?.label ?? LEGACY_SLOT_LABELS[value] ?? value
}

export function publiciteSlotShort(value: string): string {
  const slot = PUBLICITE_SLOTS.find((item) => item.value === value)
  return slot?.short ?? LEGACY_SLOT_LABELS[value] ?? value
}

/**
 * Recommandations d'image selon le mode et le slot.
 * Utilisé pour guider l'admin avant l'import.
 */
export interface ImageRecommendation {
  dimensions: string
  ratio: string
  description: string
  minWidth: number
  minHeight: number
}

/** Largeur obligatoire de l'image publicitaire (pixels). */
export const PUBLICITE_IMAGE_WIDTH = 1000

/** Hauteur obligatoire de l'image publicitaire (pixels). */
export const PUBLICITE_IMAGE_HEIGHT = 200

/** Ratio obligatoire de l'image publicitaire. */
export const PUBLICITE_IMAGE_RATIO = "5:1"

/** Poids recommandé minimum (octets). */
export const PUBLICITE_IMAGE_RECOMMENDED_MIN_BYTES = 100 * 1024

/** Poids recommandé maximum (octets). */
export const PUBLICITE_IMAGE_RECOMMENDED_MAX_BYTES = 500 * 1024

export function getImageRecommendation(_mode: "composed" | "full_banner", _slot: PubliciteSlot): ImageRecommendation {
  // Toutes les publicités utilisent le même format horizontal 1000 × 200 (ratio 5:1),
  // quel que soit le mode ou l'emplacement.
  return {
    dimensions: `${PUBLICITE_IMAGE_WIDTH} × ${PUBLICITE_IMAGE_HEIGHT} px`,
    ratio: PUBLICITE_IMAGE_RATIO,
    description: `Bannière horizontale obligatoire de ${PUBLICITE_IMAGE_WIDTH} × ${PUBLICITE_IMAGE_HEIGHT} px (ratio ${PUBLICITE_IMAGE_RATIO}). Poids recommandé : 100–500 Ko. Maximum : 1 Mo.`,
    minWidth: PUBLICITE_IMAGE_WIDTH,
    minHeight: PUBLICITE_IMAGE_HEIGHT,
  }
}

/** Validation stricte d'URL — partagée client/serveur. */
export const DANGEROUS_PROTOCOLS = ["javascript:", "data:", "vbscript:", "file:", "blob:"] as const

export function validatePubliciteUrl(url: string | null | undefined): string | null {
  if (!url || url.trim() === "") return null
  try {
    const parsed = new URL(url.trim())
    if (DANGEROUS_PROTOCOLS.some((p) => parsed.protocol.startsWith(p.replace(":", "")))) {
      return "Protocole non autorisé (javascript:, data:, etc.)"
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "Seuls les protocoles http:// et https:// sont acceptés"
    }
    if (!parsed.hostname || parsed.hostname === "localhost" || parsed.hostname.startsWith("127.") || parsed.hostname.startsWith("192.168.") || parsed.hostname.startsWith("10.")) {
      return "Nom de domaine invalide (localhost et IPs privées refusées)"
    }
    return null
  } catch {
    return "URL invalide"
  }
}

/** Validation de l'image (taille, type) — côté client. */
export function validatePubliciteImageFile(file: File): string | null {
  const acceptedTypes = ["image/jpeg", "image/png", "image/webp"]
  if (!acceptedTypes.includes(file.type)) {
    return "Format non pris en charge. Formats acceptés : JPG, PNG, WebP."
  }
  if (file.size > PUBLICITE_IMAGE_MAX_BYTES) {
    return `L'image dépasse 1 Mo (${formatBytes(file.size)}). Poids maximum : 1 Mo.`
  }
  // Avertissement si l'image est trop petite (recommandation 1000x200)
  if (file.size < 50 * 1024) {
    return `L'image est très légère (${formatBytes(file.size)}). Recommandation : 100–500 Ko pour une qualité optimale.`
  }
  return null
}

/** Validation des dimensions image — warning seulement (Promise). */
export function validatePubliciteImageDimensions(file: File): Promise<{ warning: string | null; width: number; height: number }> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve({ warning: null, width: 0, height: 0 })
      return
    }
    const img = new window.Image()
    img.onload = () => {
      const { width, height } = img
      let warning: string | null = null
      if (width < 200 || height < 200) {
        warning = `Dimensions trop petites (${width}×${height}px). Minimum recommandé : 200×200px.`
      }
      resolve({ warning, width, height })
    }
    img.onerror = () => resolve({ warning: "Impossible de lire les dimensions de l'image", width: 0, height: 0 })
    img.src = URL.createObjectURL(file)
  })
}

/** Validation stricte des dimensions image — côté client.
 * Vérifie que l'image a EXACTEMENT les dimensions requises (1000 × 200).
 * Aucun redimensionnement automatique n'est appliqué.
 */
export function validatePubliciteImageDimensionsStrict(file: File): Promise<{ ok: boolean; width: number; height: number; error: string | null }> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve({ ok: false, width: 0, height: 0, error: "Impossible de valider les dimensions côté serveur" })
      return
    }
    const img = new window.Image()
    img.onload = () => {
      const { width, height } = img
      if (width !== PUBLICITE_IMAGE_WIDTH || height !== PUBLICITE_IMAGE_HEIGHT) {
        resolve({
          ok: false,
          width,
          height,
          error: `Dimensions invalides : ${width}×${height}px. Dimensions obligatoires : ${PUBLICITE_IMAGE_WIDTH} × ${PUBLICITE_IMAGE_HEIGHT} px (ratio ${PUBLICITE_IMAGE_RATIO}).`,
        })
        return
      }
      resolve({ ok: true, width, height, error: null })
    }
    img.onerror = () => resolve({ ok: false, width: 0, height: 0, error: "Impossible de lire les dimensions de l'image" })
    img.src = URL.createObjectURL(file)
  })
}

/** Validation du texte de description d'une publicité. */
export function validatePubliciteDescription(
  description: string | null | undefined
): string | null {
  if (description == null || description.trim() === "") {
    return null
  }
  if (typeof description !== "string") {
    return "La description doit être une chaîne de caractères"
  }
  if (description.trim().length > 500) {
    return "La description ne doit pas dépasser 500 caractères"
  }
  return null
}

/** Validation de l'ordre d'affichage d'une publicité. */
export function validatePubliciteDisplayOrder(
  displayOrder: number | null | undefined
): string | null {
  if (displayOrder == null || displayOrder === undefined) {
    return null
  }
  if (typeof displayOrder !== "number") {
    return "L'ordre d'affichage doit être un nombre"
  }
  if (!Number.isInteger(displayOrder)) {
    return "L'ordre d'affichage doit être un entier"
  }
  if (displayOrder < 1) {
    return "L'ordre d'affichage doit être supérieur ou égal à 1"
  }
  return null
}

/** Validation de la durée d'affichage d'une publicité (en secondes). */
export function validatePubliciteDuration(
  duration: number | null | undefined
): string | null {
  if (duration == null || duration === undefined) {
    return null
  }
  if (typeof duration !== "number") {
    return "La durée doit être un nombre"
  }
  if (!Number.isInteger(duration)) {
    return "La durée doit être un entier"
  }
  if (duration < 1) {
    return "La durée doit être supérieure ou égale à 1 seconde"
  }
  if (duration > 60) {
    return "La durée ne doit pas dépasser 60 secondes"
  }
  return null
}

/** Validation de l'image d'une publicité. */
export function validatePubliciteImage(
  image: string | null | undefined
): string | null {
  if (image == null || image === "") {
    return null
  }
  if (typeof image !== "string") {
    return "L'image doit être une chaîne de caractères"
  }
  if (!image.startsWith("http://") && !image.startsWith("https://")) {
    return "L'image doit être une URL valide (http:// ou https://)"
  }
  return null
}

/** Validation de la priorité d'une publicité. */
export function validatePublicitePriority(
  priority: number | null | undefined
): string | null {
  if (priority == null || priority === undefined) {
    return null
  }
  if (typeof priority !== "number") {
    return "La priorité doit être un nombre"
  }
  if (!Number.isInteger(priority)) {
    return "La priorité doit être un entier"
  }
  if (priority < 1) {
    return "La priorité doit être supérieure ou égale à 1"
  }
  if (priority > 10) {
    return "La priorité ne doit pas dépasser 10"
  }
  return null
}

/** Validation du titre d'une publicité. */
export function validatePubliciteTitle(
  title: string | null | undefined
): string | null {
  if (title == null || title === "") {
    return null
  }
  if (typeof title !== "string") {
    return "Le titre doit être une chaîne de caractères"
  }
  if (title.trim().length < 1) {
    return "Le titre ne peut pas être vide"
  }
  if (title.trim().length > 60) {
    return "Le titre ne doit pas dépasser 60 caractères"
  }
  return null
}

/** Statuts possibles pour une publicité. */
export const PUBLICITE_STATUSES = ["draft", "active", "scheduled", "suspended", "expired"] as const

export type PubliciteStatus = (typeof PUBLICITE_STATUSES)[number]

/** Limites de durée d'affichage (secondes). */
export const PUBLICITE_DURATION_MIN = 5
export const PUBLICITE_DURATION_MAX = 30
export const PUBLICITE_DURATION_DEFAULT = 8

/** Limites de priorité. */
export const PUBLICITE_PRIORITY_MIN = 0
export const PUBLICITE_PRIORITY_MAX = 100

/** Limites d'ordre d'affichage. */
export const PUBLICITE_DISPLAY_ORDER_MIN = 0
export const PUBLICITE_DISPLAY_ORDER_MAX = 1000

/** Taille maximale d'image autorisée (1 Mo). */
export const PUBLICITE_IMAGE_MAX_BYTES = 1024 * 1024

/** Formats d'image acceptés. */
export const PUBLICITE_ACCEPTED_MIME = ["image/jpeg", "image/png", "image/webp"]

/** Attribut d'acceptation pour les champs file input. */
export const PUBLICITE_ACCEPT_ATTRIBUTE = "accept='image/jpeg,image/png,image/webp'"

/** Formatage de la taille d'un fichier en lecture humaine. */
export function formatBytes(bytes: number, decimals: number = 2): string {
  if (!+bytes) return '0 Byte';
  const k = 1024
  const sizes = ['Octets', 'Ko', 'Mo', 'Go']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return Math.round(bytes / Math.pow(k, i)) + ' ' + sizes[i]
}