"use client"

import { useEffect, useRef, useCallback } from "react"
import { cn } from "@/lib/utils"

/**
 * Animation de recherche géographique inspirée des apps de mobilité.
 *
 * Effets :
 * - Un marqueur central représentant le client.
 * - Des cercles concentriques qui s'agrandissent (propagation vers l'extérieur).
 * - Une répétition douce pendant la recherche.
 * - Arrêt automatique quand les résultats sont prêts (ou en cas d'erreur).
 * - Respect de prefers-reduced-motion.
 *
 * Aucun élément DOM en surplus : 3 cercles + 1 marqueur maximum.
 */
export function SearchAnimation({
  active,
  lat,
  lng,
  className,
}: {
  /** L'animation est-elle en cours ? Quand false, tout s'arrête et se nettoie. */
  active: boolean
  /** Latitude du client (centre de l'animation). */
  lat: number | null
  /** Longitude du client. */
  lng: number | null
  className?: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)

  // Nettoyage des classes d'animation à la désactivation
  const stopAnimation = useCallback(() => {
    if (!containerRef.current) return
    const el = containerRef.current
    el.classList.remove("search-animation-active")
  }, [])

  useEffect(() => {
    if (!active || lat == null || lng == null) {
      stopAnimation()
      return
    }

    // Respect de prefers-reduced-motion : pas d'animation si l'utilisateur le demande
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
    if (reduceMotion.matches) {
      // On affiche juste le marqueur central, sans cercles
      const el = containerRef.current
      if (el) {
        el.classList.add("search-animation-reduced")
      }
      return
    }

    const el = containerRef.current
    if (!el) return
    el.classList.add("search-animation-active")

    return () => {
      el.classList.remove("search-animation-active")
      el.classList.remove("search-animation-reduced")
    }
  }, [active, lat, lng, stopAnimation])

  if (!active) return null

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative w-full h-full overflow-hidden",
        className,
      )}
    >
      {/* Marqueur central représentant le client */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20">
        <div
          className={cn(
            "relative size-8 rounded-full bg-white shadow-md border-2 border-primary",
            "animate-pulse",
          )}
        >
          <div
            className={cn(
              "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 size-4 rounded-full bg-primary",
              !reduceMotionMatches() && "animate-pulse-fast",
            )}
          />
        </div>
        <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[10px] font-semibold text-primary bg-white/90 px-2 py-0.5 rounded shadow-sm border border-border">
          Votre position
        </span>
      </div>

      {/* Cercles concentriques (créés en CSS via box-shadow sur un élément vide) */}
      <div
        className={cn(
          "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 size-0",
          "animate-search-ripples",
        )}
        aria-hidden="true"
      />
    </div>
  )
}

/**
 * Vérifie prefers-reduced-motion sans hook (évite un re-render).
 */
function reduceMotionMatches(): boolean {
  if (typeof window === "undefined") return false
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

/**
 * Styles CSS injectés une seule fois via une balise <style>.
 * L'animation utilise transform + opacity uniquement (pas de flou coûteux).
 */
export function SearchAnimationStyles() {
  return (
    <style
      id="gazpoints-search-animation-styles"
      dangerouslySetInnerHTML={{
        __html: `
          @keyframes search-ripple {
            0% { transform: scale(0); opacity: 0.6; }
            100% { transform: scale(24); opacity: 0; }
          }
          .animate-search-ripples {
            position: relative;
            display: inline-block;
            border-radius: 50%;
            border: 2px solid currentColor;
          }
          .animate-search-ripples::before,
          .animate-search-ripples::after {
            content: "";
            position: absolute;
            top: 50%;
            left: 50%;
            border-radius: 50%;
            border: 2px solid #16a34a;
            box-sizing: border-box;
          }
          .animate-search-ripples::before {
            width: 100%;
            height: 100%;
            transform: translate(-50%, -50%) scale(0);
            opacity: 0.7;
            animation: search-ripple 2.2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
          }
          .animate-search-ripples::after {
            width: 140%;
            height: 140%;
            transform: translate(-50%, -50%) scale(0);
            opacity: 0.5;
            animation: search-ripple 2.8s cubic-bezier(0.4, 0, 0.2, 1) infinite 1.4s;
          }
          .search-animation-active .animate-search-ripples {
            opacity: 1;
          }
          .search-animation-reduced .animate-search-ripples {
            display: none;
          }
          .animate-pulse-fast {
            animation: pulse-fast 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
          }
          @keyframes pulse-fast {
            0%, 100% { opacity: 1; transform: scale(1); }
            50% { opacity: 0.7; transform: scale(1.15); }
          }
        `,
      }}
    />
  )
}
