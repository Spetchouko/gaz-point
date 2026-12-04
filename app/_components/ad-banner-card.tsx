"use client"

import { useEffect, useState, useRef } from "react"
import { cn } from "@/lib/utils"
import { PubliciteBannerData } from "@/lib/publicite"

/**
 * Composant carte publicitaire animée - style panneaux LED football.
 * Affiche une publicité avec animation d'entrée/sortie fluide.
 * 
 * Animation par cycle de 8 secondes :
 *  - 0-2s : Entrée depuis la droite (transform X: 100% → 0)
 *  - 2-6s : Affichage plein
 *  - 6-8s : Sortie vers la gauche (transform X: 0 → -100%)
 *  - Puis nouvelle publicité (le parent peut gérer le changement)
 */
export function AdBannerCard({
  ad,
  slot,
  className,
}: {
  ad: PubliciteBannerData | null | undefined
  slot: string
  className?: string
}) {
  const [animPhase, setAnimPhase] = useState("enter") // enter, display, exit
  const [isReducedMotion, setIsReducedMotion] = useState(false)
  const animationRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const adRef = useRef<HTMLElement>(null)

  // Vérifier reduced-motion au montage
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    setIsReducedMotion(mq.matches)
    const handleChange = (e: MediaQueryListEvent) => setIsReducedMotion(e.matches)
    mq.addEventListener("change", handleChange)
    return () => mq.removeEventListener("change", handleChange)
  }, [])

  // Démarrer l'animation du cycle quand une pub arrive
  useEffect(() => {
    if (!ad) {
      if (animationRef.current) {
        clearTimeout(animationRef.current)
        animationRef.current = null
      }
      return
    }

    // Phase d'animation toutes les 8s
    const cycle = () => {
      // Cycle: enter → display → exit → restart
      setAnimPhase((prev) => {
        if (prev === "enter") return "display"
        if (prev === "display") return "exit"
        return "enter" // reviens à enter pour recommencer
      })

      // Programme l'étape suivante dans 2s (durée de chaque phase)
      animationRef.current = setTimeout(cycle, 2000)
    }

    // Démarre le cycle
    animationRef.current = setTimeout(cycle, 0)

    // Nettoyage
    return () => {
      if (animationRef.current) {
        clearTimeout(animationRef.current)
        animationRef.current = null
      }
    }
  }, [ad])

  // Nettoyage au démontage
  useEffect(() => {
    return () => {
      if (animationRef.current) {
        clearTimeout(animationRef.current)
        animationRef.current = null
      }
    }
  }, [])

  // Si pas de pub actuelle : ne rien afficher (pas d'espace blanc)
  if (!ad) {
    return null
  }

  // Classes CSS selon la phase d'animation
  const getClassName = () => {
    if (animPhase === "enter") return "transform translateX(100%) opacity-0"
    if (animPhase === "display") return "transform translateX(0) opacity-100"
    if (animPhase === "exit") return "transform translateX(-100%) opacity-0"
    return "transform translateX(0) opacity-100"
  }

  return (
    <div
      className={cn(
        "w-full min-h-[200px] rounded-2xl overflow-hidden border bg-card shadow-sm md:min-h-[160px] relative",
        "group"
      )}
    >
      <img
        src={ad.image ?? undefined}
        alt={ad.title || "Bannière publicitaire"}
        loading="lazy"
        className={cn(
          "w-full h-full object-cover transition-transform duration-8000 ease-out",
          isReducedMotion && "transition-none",
          getClassName()
        )}
        onError={() => {}}
      />
    </div>
  )
}