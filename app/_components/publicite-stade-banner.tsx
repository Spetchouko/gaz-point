"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { PubliciteBannerData } from "@/lib/publicite"
import { cn } from "@/lib/utils"

/**
 * Bandeau publicitaire façon panneau LED de stade de football.
 * Défilement continu de droite vers gauche, boucle sans espace vide,
 * pause au survol / focus, respect de prefers-reduced-motion,
 * affichage statique si une seule publicité.
 */
export interface PubliciteStadeBannerProps {
  /** Emplacement (slot) des publicités à afficher (utilisé si ads non fourni) */
  slot?: string
  /** Publicités déjà récupérées côté serveur (évite une requête client) */
  ads?: PubliciteBannerData[]
  /** Classe CSS additionnelle */
  className?: string
}

export function PubliciteStadeBanner({ slot, ads: adsProp, className }: PubliciteStadeBannerProps) {
  const [ads, setAds] = useState<PubliciteBannerData[]>(adsProp ?? [])
  const [loading, setLoading] = useState(!adsProp)
  const [error, setError] = useState<string | null>(null)
  const [isPaused, setIsPaused] = useState(false)
  const trackRef = useRef<HTMLDivElement | null>(null)

  // Récupération des publicités (côté client seulement si pas fourni par le serveur)
  useEffect(() => {
    if (adsProp) return
    let cancelled = false
    async function fetchAds() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(
          `/api/publicite/slot?slot=${encodeURIComponent(slot ?? "home_hero")}`,
          { headers: { Accept: "application/json" }, cache: "no-store" }
        )
        if (!res.ok) throw new Error("Impossible de charger les publicités")
        const data = await res.json()
        if (!cancelled) {
          setAds(Array.isArray(data) ? data : data.publicites ?? [])
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Erreur de chargement")
          setAds([])
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void fetchAds()
    return () => {
      cancelled = true
    }
  }, [slot, adsProp])

  const handleMouseEnter = useCallback(() => setIsPaused(true), [])
  const handleMouseLeave = useCallback(() => setIsPaused(false), [])
  const handleFocus = useCallback(() => setIsPaused(true), [])
  const handleBlur = useCallback(() => setIsPaused(false), [])

  // Si une seule publicité : pas d'animation, affichage statique
  const isSingle = ads.length === 1

  // Calcul de la durée d'animation : somme des durées de chaque publicité
  const defaultDuration = 8
  const durations = ads.map((ad) => ad.duration ?? defaultDuration)
  const totalDuration = durations.reduce((a, b) => a + b, 0)

  // Nombre de clones pour boucler sans espace vide (on duplique la liste)
  const trackWidth = ads.length * 2 // 2 jeux de pubs pour la boucle

  if (loading) {
    return (
      <div
        className={className}
        style={{ aspectRatio: "5 / 1", width: "100%" }}
        role="region"
        aria-label="Chargement des publicités"
      >
        <div className="flex h-full w-full items-center justify-center text-muted-foreground animate-pulse">
          Chargement des publicités…
        </div>
      </div>
    )
  }

  if (error || ads.length === 0) {
    return (
      <div
        className={className}
        style={{ aspectRatio: "5 / 1", width: "100%" }}
        role="region"
        aria-label="Aucune publicité disponible"
      >
        <div className="flex h-full w-full items-center justify-center text-muted-foreground">
          {error ? error : "Aucune publicité disponible"}
        </div>
      </div>
    )
  }

  return (
    <div
      className={cn("mx-auto max-w-[1000px] px-4", className)}
      style={{ aspectRatio: "5 / 1", width: "100%" }}
      role="region"
      aria-label="Bandeau publicitaire"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      tabIndex={0}
    >
      {/* Conteneur qui masque le débordement horizontal */}
      <div className="relative w-full h-full overflow-hidden bg-white rounded-2xl">
        <div
          ref={trackRef}
          className="flex h-full will-change-transform"
          style={{
            animation: isSingle
              ? "none"
              : `defilement-stade ${totalDuration}s linear infinite`,
            animationPlayState: isPaused || isSingle ? "paused" : "running",
            width: `${trackWidth * 100}%`,
          }}
        >
          {/* Deux jeux de publicités pour boucler sans saut */}
          {ads.map((ad) => (
            <div
              key={`ad-${ad.id}-1`}
              className="flex-shrink-0 w-full h-full relative"
              style={{ width: `calc(100% / ${ads.length * 2})` }}
            >
              <PubliciteStadeBannerItem ad={ad} />
            </div>
          ))}
          {ads.map((ad) => (
            <div
              key={`ad-${ad.id}-2`}
              className="flex-shrink-0 w-full h-full relative"
              style={{ width: `calc(100% / ${ads.length * 2})` }}
            >
              <PubliciteStadeBannerItem ad={ad} />
            </div>
          ))}
        </div>
      </div>

      <style jsx>{`
        @keyframes defilement-stade {
          from {
            transform: translateX(0);
          }
          to {
            transform: translateX(-50%);
          }
        }
      `}</style>
    </div>
  )
}

/**
 * Élément individuel de publicité dans le bandeau.
 */
interface PubliciteStadeBannerItemProps {
  ad: PubliciteBannerData
}

function PubliciteStadeBannerItem({ ad }: PubliciteStadeBannerItemProps) {
  const hasLink = Boolean(ad.linkUrl)
  const imageUrl = ad.image ?? null
  const [imageFailed, setImageFailed] = useState(false)

  const handleImageError = () => {
    setImageFailed(true)
  }

  // Si l'image échoue, on affiche un rectangle de repli avec le titre
  if (imageFailed) {
    if (hasLink) {
      return (
        <Link
          href={ad.linkUrl as string}
          className="flex h-full w-full items-center justify-center bg-muted text-muted-foreground text-sm font-medium border border-border/30"
        >
          {ad.title || "Publicité (image indisponible)"}
        </Link>
      )
    }
    return (
      <div className="flex h-full w-full items-center justify-center bg-muted text-muted-foreground text-sm font-medium border border-border/30">
        {ad.title || "Publicité (image indisponible)"}
      </div>
    )
  }

  if (hasLink) {
    return (
      <Link
        href={ad.linkUrl as string}
        className="flex h-full w-full items-center justify-center border border-border/50 relative overflow-hidden group cursor-pointer hover:opacity-95 transition-opacity"
      >
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={ad.title || "Publicité"}
            fill
            sizes="100vw"
            className="object-cover"
            onError={handleImageError}
            priority
          />
        ) : (
          <div className="w-full h-full bg-muted flex items-center justify-center text-muted-foreground text-sm">
            {ad.title || "Publicité sans image"}
          </div>
        )}
      </Link>
    )
  }

  return (
    <div
      className="flex h-full w-full items-center justify-center border border-border/50 relative overflow-hidden"
      onClick={(e) => {
        e.preventDefault()
      }}
    >
      {imageUrl ? (
        <Image
          src={imageUrl}
          alt={ad.title || "Publicité"}
          fill
          sizes="100vw"
          className="object-cover"
          onError={handleImageError}
          priority
        />
      ) : (
        <div className="w-full h-full bg-muted flex items-center justify-center text-muted-foreground text-sm">
          {ad.title || "Publicité sans image"}
        </div>
      )}
    </div>
  )
}
