/**
 * Configuration partagée des publicités GazPoints.
 *
 * Module volontairement sans dépendance serveur : importable depuis les
 * composants client, les routes API et les tests. Source de vérité unique
 * pour les 6 emplacements GP-*, les statuts, les formats et les validateurs
 * d'URL / de médias.
 */

export const AD_SLOT_IDS = [
  "GP-PUBLIC-01",
  "GP-PUBLIC-02",
  "GP-PUBLIC-03",
  "GP-PUBLIC-04",
  "GP-CLIENT-01",
  "GP-VENDOR-01",
] as const

export type GpSlotId = (typeof AD_SLOT_IDS)[number]

/** Conservé pour compatibilité avec les imports existants. */
export type PublicSlotId = GpSlotId

export const GP_PUBLIC_SLOT_VALUES: readonly GpSlotId[] = AD_SLOT_IDS

export type AdFormat = "banner" | "card" | "grid" | "carousel"

export interface AdSlotDefinition {
  id: GpSlotId
  label: string
  short: string
  description: string
  /** Page sur laquelle l'emplacement est rendu. */
  surface: "public" | "client" | "vendor"
  /** Présentation responsive (rendu réel des composants publicitaires). */
  format: AdFormat
  /** true = affichage discret (dashboards). */
  discreet: boolean
  /** Dimensions recommandées (export visuel), basées sur le rendu réel. */
  recommended: {
    width: number
    height: number
    ratio: string
    ratioCss: string
    note: string
  }
}

export const AD_SLOTS: readonly AdSlotDefinition[] = [
  {
    id: "GP-PUBLIC-01",
    label: "Accueil — sous la zone de recherche",
    short: "Sous la recherche",
    description: "Après la zone principale de recherche (carrousel publicitaire).",
    surface: "public",
    format: "carousel",
    discreet: false,
    recommended: {
      width: 800,
      height: 300,
      ratio: "8:3",
      ratioCss: "8/3",
      note: "Carrousel publicitaire 800 × 300 px, ratio 8:3. Rendu réel : aspect 8:3, largeur max 800 px, object-contain sans recadrage ni déformation.",
    },
  },
  {
    id: "GP-PUBLIC-02",
    label: "Accueil — après résultats de recherche",
    short: "Après résultats",
    description: "Après la zone des résultats de recherche (carrousel publicitaire).",
    surface: "public",
    format: "carousel",
    discreet: false,
    recommended: {
      width: 800,
      height: 300,
      ratio: "8:3",
      ratioCss: "8/3",
      note: "Carrousel publicitaire 800 × 300 px, ratio 8:3. Rendu réel : aspect 8:3, largeur max 800 px, object-contain sans recadrage ni déformation.",
    },
  },
  {
    id: "GP-PUBLIC-03",
    label: "Entre sections informatives",
    short: "Entre sections",
    description: "Entre les sections informatives (carrousel publicitaire).",
    surface: "public",
    format: "carousel",
    discreet: false,
    recommended: {
      width: 800,
      height: 300,
      ratio: "8:3",
      ratioCss: "8/3",
      note: "Carrousel publicitaire 800 × 300 px, ratio 8:3. Rendu réel : aspect 8:3, largeur max 800 px, object-contain sans recadrage ni déformation.",
    },
  },
  {
    id: "GP-PUBLIC-04",
    label: "Accueil — avant le footer",
    short: "Avant le footer",
    description: "Avant le pied de page (carrousel publicitaire).",
    surface: "public",
    format: "carousel",
    discreet: false,
    recommended: {
      width: 800,
      height: 300,
      ratio: "8:3",
      ratioCss: "8/3",
      note: "Carrousel publicitaire 800 × 300 px, ratio 8:3. Rendu réel : aspect 8:3, largeur max 800 px, object-contain sans recadrage ni déformation.",
    },
  },
  {
    id: "GP-CLIENT-01",
    label: "Dashboard client",
    short: "Dashboard client",
    description: "Vue d'ensemble client — affichage discret.",
    surface: "client",
    format: "carousel",
    discreet: true,
    recommended: {
      width: 800,
      height: 300,
      ratio: "8:3",
      ratioCss: "8/3",
      note: "Carrousel publicitaire 800 × 300 px, ratio 8:3. Rendu réel : aspect 8:3, largeur max 800 px, object-contain sans recadrage ni déformation.",
    },
  },
  {
    id: "GP-VENDOR-01",
    label: "Dashboard vendeur",
    short: "Dashboard vendeur",
    description: "Vue d'ensemble vendeur — affichage discret.",
    surface: "vendor",
    format: "carousel",
    discreet: true,
    recommended: {
      width: 800,
      height: 300,
      ratio: "8:3",
      ratioCss: "8/3",
      note: "Carrousel publicitaire 800 × 300 px, ratio 8:3. Rendu réel : aspect 8:3, largeur max 800 px, object-contain sans recadrage ni déformation.",
    },
  },
] as const

export const AD_SLOT_MAP: Record<GpSlotId, AdSlotDefinition> = Object.fromEntries(
  AD_SLOTS.map((slot) => [slot.id, slot])
) as Record<GpSlotId, AdSlotDefinition>

/** Alias historiques (ancien nommage conservé pour les imports existants). */
export const PUBLICITE_SLOTS = AD_SLOTS
export type PubliciteSlot = GpSlotId
export const PUBLICITE_SLOT_VALUES: readonly string[] = AD_SLOT_IDS
export const ALL_PUBLICITE_SLOT_VALUES: readonly string[] = AD_SLOT_IDS

export function isPubliciteSlot(value: string): value is GpSlotId {
  return (AD_SLOT_IDS as readonly string[]).includes(value)
}

export function isValidSlotId(value: string): value is GpSlotId {
  return isPubliciteSlot(value)
}

export function isAnyPubliciteSlot(value: string): value is GpSlotId {
  return isPubliciteSlot(value)
}

export function publiciteSlotLabel(value: string): string {
  return AD_SLOT_MAP[value as GpSlotId]?.label ?? value
}

export function publiciteSlotShort(value: string): string {
  return AD_SLOT_MAP[value as GpSlotId]?.short ?? value
}

export const anyPubliciteSlotShort = publiciteSlotShort

export function getSlotInfo(slotId: string): AdSlotDefinition {
  return (
    AD_SLOT_MAP[slotId as GpSlotId] ?? {
      id: slotId as GpSlotId,
      label: slotId,
      short: slotId,
      description: "",
      surface: "public",
      format: "banner",
      discreet: false,
      recommended: {
        width: 1600,
        height: 500,
        ratio: "16:5",
        ratioCss: "16/5",
        note: "Format libre recommandé.",
      },
    }
  )
}

export function getSlotFormat(slotId: string): AdFormat {
  return getSlotInfo(slotId).format
}

/** Statuts d'une campagne. */
export const PUBLICITE_STATUSES = [
  "draft",
  "scheduled",
  "active",
  "suspended",
  "expired",
] as const
export const AD_CAMPAIGN_STATUSES = PUBLICITE_STATUSES
export type PubliciteStatus = (typeof PUBLICITE_STATUSES)[number]
export type AdCampaignStatus = PubliciteStatus

/** Statuts « publiés » par l'administration (hors suspension/brouillon). */
export function isPublishedStatus(status: string): boolean {
  return status === "active" || status === "scheduled"
}

/** Statut calculé à partir des dates de diffusion. */
export function computeCampaignStatus(
  startAt: Date | string | null | undefined,
  endAt: Date | string | null | undefined,
  now: Date = new Date()
): "scheduled" | "active" | "expired" {
  const nowMs = now.getTime()
  const startMs = startAt ? new Date(startAt).getTime() : null
  const endMs = endAt ? new Date(endAt).getTime() : null
  if (endMs !== null && Number.isFinite(endMs) && endMs <= nowMs) return "expired"
  if (startMs !== null && Number.isFinite(startMs) && startMs > nowMs) return "scheduled"
  return "active"
}

/** Types de média acceptés. */
export const AD_MEDIA_TYPES = ["image", "video"] as const
export type AdMediaType = (typeof AD_MEDIA_TYPES)[number]

/** Tailles maximales d'import. Aucune dimension imposée. */
export const PUBLICITE_IMAGE_MAX_BYTES = 5 * 1024 * 1024 // 5 Mo
export const PUBLICITE_VIDEO_MAX_BYTES = 20 * 1024 * 1024 // 20 Mo

export const PUBLICITE_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const
export const PUBLICITE_VIDEO_MIME_TYPES = [
  "video/mp4",
  "video/webm",
  "video/ogg",
] as const

/** Alias de compatibilité. */
export const PUBLICITE_ACCEPTED_MIME = PUBLICITE_IMAGE_MIME_TYPES
export const PUBLICITE_IMAGE_RECOMMENDED_MIN_BYTES = 50 * 1024
export const PUBLICITE_IMAGE_RECOMMENDED_MAX_BYTES = 1 * 1024 * 1024
export const PUBLICITE_ACCEPT_ATTRIBUTE =
  "accept='image/jpeg,image/png,image/webp,video/mp4,video/webm,video/ogg'"

export const AD_ACCEPTED_MIME_TYPES = [
  ...PUBLICITE_IMAGE_MIME_TYPES,
  ...PUBLICITE_VIDEO_MIME_TYPES,
] as const

export const AD_UPLOAD_ACCEPT = AD_ACCEPTED_MIME_TYPES.join(",")

export function isImageMime(mime: string): boolean {
  return (PUBLICITE_IMAGE_MIME_TYPES as readonly string[]).includes(mime)
}

export function isVideoMime(mime: string): boolean {
  return (PUBLICITE_VIDEO_MIME_TYPES as readonly string[]).includes(mime)
}

/** URL de redirection : http(s) publiques uniquement, pas de protocoles dangereux. */
export const DANGEROUS_PROTOCOLS = [
  "javascript:",
  "data:",
  "vbscript:",
  "file:",
  "blob:",
] as const

function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase()
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true
  }
  if (host.startsWith("127.") || host === "::1" || host === "[::1]") return true
  if (host.startsWith("10.") || host.startsWith("192.168.")) return true
  if (/^172.(1[6-9]|2d|3[01])./.test(host)) return true
  if (host.startsWith("169.254.")) return true
  return false
}

/**
 * Valide une URL de redirection publicitaire.
 * Retourne null si valide, un message d'erreur sinon.
 */
export function validatePubliciteUrl(url: string | null | undefined): string | null {
  if (url == null || url.trim() === "") return null
  const trimmed = url.trim()
  if (trimmed.length > 2048) return "URL trop longue"
  try {
    const parsed = new URL(trimmed)
    if (
      DANGEROUS_PROTOCOLS.some((p) =>
        parsed.protocol.toLowerCase().startsWith(p.replace(":", ""))
      )
    ) {
      return "Protocole non autorisé (javascript:, data:, etc.)"
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "Seuls les protocoles http:// et https:// sont acceptés"
    }
    if (!parsed.hostname || isPrivateHostname(parsed.hostname)) {
      return "Nom de domaine invalide (localhost et adresses privées refusées)"
    }
    return null
  } catch {
    return "URL invalide"
  }
}

/** URL sûre à rendre dans un lien (null si invalide/dangereuse). */
export function sanitizeCampaignUrl(url: string | null | undefined): string | null {
  if (!url) return null
  const trimmed = url.trim()
  return validatePubliciteUrl(trimmed) === null ? trimmed : null
}

/**
 * Valide le chemin/URL d'un média importé.
 * Accepte : URL http(s), chemin local `/uploads/publicite/...`, ou data-URL
 * d'image (héritage). Refuse tout le reste.
 */
export function validateMediaValue(
  value: string | null | undefined,
  mediaType: AdMediaType = "image"
): string | null {
  if (value == null || value.trim() === "") {
    return "Un visuel est requis"
  }
  const trimmed = value.trim()
  if (trimmed.startsWith("/uploads/publicite/")) {
    // Pas de traversée de chemin ni de caractères de contrôle.
    if (trimmed.includes("..") || /[\u0000-\u001f]/.test(trimmed)) {
      return "Chemin de média invalide"
    }
    return null
  }
  if (trimmed.startsWith("data:")) {
    if (mediaType === "video") return "Les vidéos ne peuvent pas être intégrées en data-URL"
    return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
      ? null
      : "Data-URL d'image invalide"
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return "URL de média invalide"
      }
      return null
    } catch {
      return "URL de média invalide"
    }
  }
  return "URL de média invalide"
}

export function inferMediaType(value: string | null | undefined): AdMediaType {
  if (!value) return "image"
  return /\.(mp4|webm|ogg)(\?|#|$)/i.test(value) ? "video" : "image"
}

/** Validation d'un fichier média côté client. */
export function validateMediaFile(file: File): string | null {
  if (!file || file.size === 0) return "Fichier vide"
  if (isImageMime(file.type)) {
    if (file.size > PUBLICITE_IMAGE_MAX_BYTES) {
      return `L'image dépasse ${formatBytes(PUBLICITE_IMAGE_MAX_BYTES)}.`
    }
    return null
  }
  if (isVideoMime(file.type)) {
    if (file.size > PUBLICITE_VIDEO_MAX_BYTES) {
      return `La vidéo dépasse ${formatBytes(PUBLICITE_VIDEO_MAX_BYTES)}.`
    }
    return null
  }
  return "Format non pris en charge. Images : JPEG, PNG, WebP. Vidéos : MP4, WebM, OGG."
}

/** Alias de compatibilité : aucune contrainte de dimensions n'est imposée. */
export function validatePubliciteImageFile(file: File): string | null {
  return validateMediaFile(file)
}

export interface ImageRecommendation {
  dimensions: string
  ratio: string
  description: string
}

/** Recommandations indicatives (jamais bloquantes) — dérivées du registre des emplacements. */
export function getImageRecommendation(
  slot: string = "GP-PUBLIC-01"
): ImageRecommendation {
  const info = getSlotInfo(slot)
  return {
    dimensions: `Format libre (recommandé ${info.recommended.width} × ${info.recommended.height} px)`,
    ratio: info.recommended.ratio,
    description: info.recommended.note,
  }
}

/** Formatage lisible d'une taille en octets. */
export function formatBytes(bytes: number, decimals = 0): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 Octet"
  const k = 1024
  const sizes = ["Octets", "Ko", "Mo", "Go"]
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1)
  return `${(bytes / Math.pow(k, i)).toFixed(decimals)} ${sizes[i]}`
}
