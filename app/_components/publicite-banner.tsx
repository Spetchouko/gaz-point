"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  IMPRESSION_MIN_VISIBLE_MS,
  IMPRESSION_VISIBLE_RATIO,
  sendClickEvent,
  sendImpressionEvent,
} from "@/lib/ads-client"

/**
 * Type de publicité : 'composed' (image + texte superposé) | 'full_banner' (bannière pré-conçue complète)
 */
export type PubliciteMode = "composed" | "full_banner"

export type PubliciteBannerData = {
  id: string
  title: string
  description: string | null
  image: string | null
  price: number | null
  priceLabel: string | null
  location: string | null
  phone: string | null
  linkUrl: string | null
  slot: string
  startAt: Date | string | null
  endAt: Date | string | null
  status: string
  duration: number | null
  priority: number
  displayOrder: number
  mode: PubliciteMode
  // Champs pour mode "composed" - Anciens (compatibilité)
  textAlign: "left" | "center" | "right" | null
  textColor: string | null
  backgroundOverlay: string | null
  imageFit: "cover" | "contain" | null
  titlePosition: string | null
  descriptionPosition: string | null
  // Nouveaux champs pour mode "composed" - Positionnement avancé
  titleHAlign?: "left" | "center" | "right" | null
  titleVAlign?: "top" | "middle" | "bottom" | null
  titleFontSize?: number | null
  titleColor?: string | null
  titleVisible?: boolean | null
  descHAlign?: "left" | "center" | "right" | null
  descVAlign?: "top" | "middle" | "bottom" | null
  descFontSize?: number | null
  descColor?: string | null
  descVisible?: boolean | null
  // Bouton CTA
  ctaText?: string | null
  ctaHAlign?: "left" | "center" | "right" | null
  ctaVAlign?: "top" | "middle" | "bottom" | null
  ctaBgColor?: string | null
  ctaTextColor?: string | null
  ctaVisible?: boolean | null
}

const DEFAULT_DURATION = 8000
const MIN_DURATION = 5000
const MAX_DURATION = 30000

/**
 * Pubs éligibles : statut actif ET diffusion en cours (période [startAt, endAt]).
 */
function getEligiblePublicites(ads: PubliciteBannerData[]): PubliciteBannerData[] {
  const now = new Date()

  return ads.filter((ad) => {
    if (ad.status !== "active" && ad.status !== "scheduled") return false

    const startMs = ad.startAt ? new Date(ad.startAt).getTime() : 0
    const endMs = ad.endAt ? new Date(ad.endAt).getTime() : Infinity

    // Une publicité "scheduled" ne s'affiche que si sa date de début est atteinte
    if (ad.status === "scheduled" && now.getTime() < startMs) return false

    return now.getTime() >= startMs && now.getTime() <= endMs
  })
}

/**
 * Précharge une image (data-URL ou URL) pour éviter le clignotement au changement.
 */
function preloadImage(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = img.onerror = () => resolve()
    img.src = src
  })
}

/**
 * Calcule les classes CSS de position pour le titre/description selon la position choisie.
 */
function getPositionClasses(position: string): string {
  const positions: Record<string, string> = {
    "top-left": "top-4 left-4",
    "top-center": "top-4 left-1/2 -translate-x-1/2",
    "top-right": "top-4 right-4",
    "center-left": "top-1/2 -translate-y-1/2 left-4",
    "center": "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
    "center-right": "top-1/2 -translate-y-1/2 right-4",
    "bottom-left": "bottom-4 left-4",
    "bottom-center": "bottom-4 left-1/2 -translate-x-1/2",
    "bottom-right": "bottom-4 right-4",
  }
  return positions[position] ?? "top-4 left-4"
}

/**
 * Carte unique d'une publicité - supporte deux modes :
 * - 'full_banner' : bannière pré-conçue (image = bannière complète, pas de texte superposé)
 * - 'composed' : image de fond + titre/description superposés avec positionnement
 */
export function PubliciteBannerCard({
  ad,
  interactive = true,
  animate = true,
  className,
  onImageError,
}: {
  ad: PubliciteBannerData
  interactive?: boolean
  animate?: boolean
  className?: string
  onImageError?: () => void
}) {
  const cardRef = useRef<HTMLElement | null>(null)
  const impressionCounted = useRef(false)
  const [imageError, setImageError] = useState(false)

  // Impression : comptée seulement si la bannière est réellement visible
  useEffect(() => {
    if (!interactive) return
    if (typeof IntersectionObserver === "undefined") return
    const element = cardRef.current
    if (!element) return

    let timer: ReturnType<typeof setTimeout> | null = null
    const clearTimer = () => {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (impressionCounted.current) continue
          if (entry.isIntersecting && entry.intersectionRatio >= IMPRESSION_VISIBLE_RATIO) {
            if (!timer) {
              timer = setTimeout(() => {
                timer = null
                impressionCounted.current = true
                sendImpressionEvent(ad.id)
              }, IMPRESSION_MIN_VISIBLE_MS)
            }
          } else {
            clearTimer()
          }
        }
      },
      { threshold: [0, IMPRESSION_VISIBLE_RATIO, 1] }
    )

    observer.observe(element)
    return () => {
      clearTimer()
      observer.disconnect()
    }
  }, [ad.id, interactive])

  const handleClick = () => {
    if (interactive) sendClickEvent(ad.id)
  }

  const handleImgError = () => {
    setImageError(true)
    onImageError?.()
  }

  const isFullBanner = ad.mode === "full_banner"
  const imageFit = ad.imageFit ?? "cover"
  const backgroundOverlay = ad.backgroundOverlay ?? "rgba(0,0,0,0.3)"

  // Nouveaux champs de positionnement (avec fallback sur anciens)
  const titleHAlign = ad.titleHAlign ?? ad.textAlign ?? "left"
  const titleVAlign = ad.titleVAlign ?? "top"
  const titleFontSize = ad.titleFontSize ?? 28
  const titleColor = ad.titleColor ?? ad.textColor ?? "#FFFFFF"
  const titleVisible = ad.titleVisible ?? true

  const descHAlign = ad.descHAlign ?? ad.textAlign ?? "left"
  const descVAlign = ad.descVAlign ?? "bottom"
  const descFontSize = ad.descFontSize ?? 18
  const descColor = ad.descColor ?? ad.textColor ?? "#FFFFFF"
  const descVisible = ad.descVisible ?? true

  // CTA Button
  const ctaText = ad.ctaText ?? "En savoir plus"
  const ctaHAlign = ad.ctaHAlign ?? "left"
  const ctaVAlign = ad.ctaVAlign ?? "bottom"
  const ctaBgColor = ad.ctaBgColor ?? "#22C55E"
  const ctaTextColor = ad.ctaTextColor ?? "#FFFFFF"
  const ctaVisible = ad.ctaVisible ?? true

  // Helper pour convertir H+V align en classes Tailwind
  const getPositionClasses = (hAlign: string, vAlign: string) => {
    const h = hAlign === "left" ? "items-start" : hAlign === "center" ? "items-center" : "items-end"
    const v = vAlign === "top" ? "justify-start" : vAlign === "middle" ? "justify-center" : "justify-end"
    return `flex flex-col ${h} ${v} h-full w-full`
  }

  // Helper pour alignement horizontal seul (pour le texte)
  const getTextAlignClass = (align: string) => {
    return align === "left" ? "text-left" : align === "center" ? "text-center" : "text-right"
  }

  return (
    <article
      ref={cardRef}
      className={cn(
        "relative flex h-auto w-full flex-col overflow-hidden rounded-2xl border bg-card shadow-sm md:h-[200px]",
        animate && "animate-in fade-in duration-500 motion-reduce:animate-none",
        className
      )}
    >
      {isFullBanner ? (
        // MODE 1 : BANNIÈRE PRÉ-CONÇUE - Image = bannière complète (pleine largeur)
        <div className="w-full">
          {ad.image && !imageError && (
            <div className="relative w-full aspect-[5/1] overflow-hidden rounded-2xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageSrc(ad.id, ad.image)}
                alt={ad.title || "Bannière publicitaire"}
                loading="lazy"
                className={`h-full w-full object-${imageFit}`}
                onError={handleImgError}
              />
            </div>
          )}
        </div>
      ) : (
        // MODE 2 : PUBLICITÉ COMPOSÉE - Image en arrière-plan plein écran + titre/description/CTA superposés
        <>
          {/* Image de fond couvrant toute la zone publicitaire */}
          {ad.image && !imageError && (
            <div className="absolute inset-0 w-full aspect-[5/1] overflow-hidden rounded-2xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageSrc(ad.id, ad.image)}
                alt=""
                loading="lazy"
                className={`h-full w-full object-${imageFit}`}
                onError={handleImgError}
              />
              {/* Overlay pour lisibilité du texte */}
              <div
                className="absolute inset-0"
                style={{ background: backgroundOverlay }}
              />
            </div>
          )}

          {/* Contenu superposé : titre, description, CTA positionnés indépendamment */}
          <div className="relative z-10 h-full w-full">
            {/* TITRE */}
            {ad.title && titleVisible && (
              <div
                className={cn(
                  "absolute w-full px-6 md:px-8",
                  getPositionClasses(titleHAlign, titleVAlign)
                )}
                style={{ color: titleColor }}
              >
                <h2
                  className={cn(
                    "font-bold tracking-tight drop-shadow-lg w-full max-w-[90%]",
                    getTextAlignClass(titleHAlign)
                  )}
                  style={{ fontSize: `${titleFontSize}px` }}
                >
                  {ad.title}
                </h2>
              </div>
            )}

            {/* DESCRIPTION */}
            {ad.description && descVisible && (
              <div
                className={cn(
                  "absolute w-full px-6 md:px-8",
                  getPositionClasses(descHAlign, descVAlign)
                )}
                style={{ color: descColor }}
              >
                <p
                  className={cn(
                    "leading-relaxed drop-shadow-md w-full max-w-[90%]",
                    getTextAlignClass(descHAlign)
                  )}
                  style={{ fontSize: `${descFontSize}px` }}
                >
                  {ad.description}
                </p>
              </div>
            )}

            {/* BOUTON CTA */}
            {ad.linkUrl && ctaVisible && interactive && (
              <div
                className={cn(
                  "absolute w-full px-6 md:px-8",
                  getPositionClasses(ctaHAlign, ctaVAlign)
                )}
              >
                <div className={cn(
                  "w-fit",
                  ctaHAlign === "center" && "mx-auto",
                  ctaHAlign === "right" && "ml-auto"
                )}>
                  <a
                    href={ad.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleClick}
                    className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition-colors hover:opacity-90 drop-shadow-lg"
                    style={{
                      backgroundColor: ctaBgColor,
                      color: ctaTextColor,
                    }}
                  >
                    {ctaText}
                    <ArrowRight className="size-4" />
                  </a>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {isFullBanner && ad.linkUrl && interactive && (
        <a
          href={ad.linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleClick}
          className="absolute inset-0"
          aria-label={ad.title || "Bannière publicitaire"}
        />
      )}
    </article>
  )
}

/**
 * Aperçu contextuel d'une publicité à un emplacement donné.
 */
export function PublicitePreview({
  ad,
  slot,
  className,
}: {
  ad: PubliciteBannerData
  slot: string
  className?: string
}) {
  const aboveSearch = slot === "home_search"

  return (
    <div className={cn("space-y-2 rounded-xl border bg-muted/30 p-3", className)}>
      {aboveSearch ? (
        <PreviewBar label="Sections de la page…" subtle />
      ) : (
        <PreviewBar label="Section d'accueil (Hero)" />
      )}

      <div className="mx-auto w-full max-w-[1000px]">
        <PubliciteBannerCard ad={ad} interactive={false} animate={false} />
      </div>

      {aboveSearch ? (
        <PreviewBar label="« Trouver mon Gaz » — recherche" />
      ) : (
        <PreviewBar label="Suite de la page…" subtle />
      )}
    </div>
  )
}

function PreviewBar({ label, subtle = false }: { label: string; subtle?: boolean }) {
  return (
    <div
      className={cn(
        "flex h-9 items-center justify-center rounded-lg border border-dashed text-[11px] font-medium uppercase tracking-wide text-muted-foreground",
        subtle ? "bg-background/60" : "bg-muted"
      )}
    >
      {label}
    </div>
  )
}

const imageApiPath = "/api/publicite"

/**
 * Bannière publicitaire GazPoints — Défilement horizontal continu (bandeau).
 *
 * Animation CSS pure basée sur transform: translateX() pour une fluidité parfaite.
 * Duplication de la séquence pour créer une boucle sans rupture.
 * Respecte prefers-reduced-motion et pause au survol.
 */
export function PubliciteCarousel({
  publicites,
  className,
  speed = "normal", // "slow" | "normal" | "fast"
}: {
  publicites: PubliciteBannerData[]
  className?: string
  speed?: "slow" | "normal" | "fast"
}) {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [isHovered, setIsHovered] = useState(false)

  const ads = Array.isArray(publicites) ? publicites : []
  const eligibleAds = getEligiblePublicites(ads)

  // Durée du cycle selon la vitesse (en secondes pour l'animation CSS)
  const cycleDuration = speed === "slow" ? 40 : speed === "fast" ? 15 : 25

  // Chemin de la route dédiée pour servir l'image avec headers de cache.
  // On l'utilise pour le src de l <img> afin que le data URL ne soit pas
  // embeddé dans le HTML/RSC initial (gain ~5,5 Mo par page view).
  // imageApiPath définie au module scope (plus haut)


// Préchargement des images éligibles via la route API (cache navigateur).
// Le data URL n'est plus embarqué dans le HTML initial grâce à la route
// dédiée `GET /api/publicite/[id]/image` qui sert l'image avec
// Cache-Control/ETag. Le navigateur la met en cache pour le prochain affichage.
useEffect(() => {
  setMounted(true)
  const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)")
  setPrefersReducedMotion(mediaQuery.matches)
  const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches)
  mediaQuery.addEventListener("change", handler)
  return () => mediaQuery.removeEventListener("change", handler)
}, [])

  if (!mounted) return null
  if (eligibleAds.length === 0) return null

  // Pour une seule pub : affichage statique sans animation
  if (eligibleAds.length === 1) {
    return (
      <section
        aria-label="Bannière publicitaire GazPoints"
        className={cn("mx-auto w-full max-w-[1000px] px-4", className)}
      >
        <PubliciteBannerCard
          key={eligibleAds[0].id}
          ad={eligibleAds[0]}
          animate={false}
          onImageError={() => {}}
        />
      </section>
    )
  }

  // Dupliquer la liste pour créer une boucle infinie sans saut
  const duplicatedAds = [...eligibleAds, ...eligibleAds]

  // Vitesse : modifier la durée d'animation via variable CSS
  const speedClass = speed === "slow" ? "publicite-scroll-slow" : speed === "fast" ? "publicite-scroll-fast" : ""

  return (
    <section
      aria-label="Bannière publicitaire GazPoints"
      className={cn("mx-auto w-full max-w-[1000px] px-4", className)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div
        className="overflow-hidden"
        role="region"
        aria-roledescription="carousel"
        aria-label="Publicités GazPoints"
      >
        <div
          className={cn(
            "publicite-scroll-track",
            speedClass,
            prefersReducedMotion && "publicite-scroll-paused",
            isHovered && "publicite-scroll-paused"
          )}
          style={{ animationDuration: `${cycleDuration}s` } as React.CSSProperties}
        >
          {duplicatedAds.map((ad, i) => (
            <PubliciteBannerCard
              key={`${ad.id}-${i}`}
              ad={ad}
              animate={false}
              onImageError={() => {}}
              className="publicite-scroll-card"
            />
          ))}
        </div>
      </div>

      {prefersReducedMotion && (
        <p className="mt-2 text-center text-xs text-muted-foreground">
          Animation réduite activée (préférence système)
        </p>
      )}
    </section>
  )
}
/**
 * Précharge une image via la route dédiée (fetch + cache navigateur).
 * On évite d'embarquer le data URL de 5,5 Mo dans le HTML initial.
 */
function preloadImageAd(adId: string, image: string | null) {
  if (!image) return
  // Si c'est déjà une data URL, on peut la telle quelle ; sinon on appelle la route API.
  if (!image.startsWith("data:")) {
    const url = new URL(`${imageApiPath}/${adId}/image`, "http://localhost").href
    // fetch pour activer le cache navigateur ; on ne garde pas la réponse en mémoire.
    void fetch(url, { method: "HEAD" })
  }
}

/**
 * Convertit une data URL ou une URL distante en objet URL compatible
 * avec le src de <img>, en passant par la route API pour les data URL
 * afin que le navigateur les télécharge via les headers de cache.
 */
function imageSrc(adId: string, image: string | null): string {
  if (!image) return ""
  // Si c'est déjà une URL http/https, on peut l'utiliser telle quelle.
  if (image.startsWith("http")) return image
  // Si c'est une data URL, on la transmet via la route API pour bénéficier
  // des headers Cache-Control/ETag (évite le embedded 5,5 Mo dans le HTML).
  if (image.startsWith("data:")) {
    return `/api/publicite/${adId}/image`
  }
  return image
}

/**
 * Précharge les images éligibles via la route API (cache navigateur).
 * On ne garde pas la réponse en mémoire ; le but est que le navigateur
 * mette en cache la ressource pour le prochain affichage.
 */
function preloadImageAds(ads: { id: string; image: string | null }[]) {
  ads.forEach((ad) => {
    if (ad.image) {
      const url = new URL(`${imageApiPath}/${ad.id}/image`, "http://localhost").href
      void fetch(url, { method: "HEAD" })
    }
  })
}
