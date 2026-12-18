"use client";

import { useState, useCallback, useEffect } from "react";
import { HelpCircle, CircleHelp, MessageCircle } from "lucide-react";
import { useOnboarding } from "@/app/_components/onboarding/onboarding-engine";
import type { OnboardingPathId } from "@/app/_components/onboarding/onboarding-types";
import { buildWhatsAppSupportUrl } from "@/lib/support";
import { cn } from "@/lib/utils";

/**
 * Bouton flottant regroupant "Guide GazPoints" et "Support GazPoints".
 *
 * Design moderne, mince et responsive.
 *
 * Position fixed collée au bord droit (right: 0), centrée verticalement.
 *
 * État normal (rétracté) :
 *  - Icône unique (HelpCircle), fond vert, coins arrondis, taille compacte.
 *
 * État déployé (survol souris ou tactile) :
 *  - S'étend horizontalement vers la gauche.
 *  - Présente deux lignes textuelles cliquables intégrées dans le conteneur vert :
 *    1. Guide GazPoints (icône CircleHelp)
 *    2. Support GazPoints (icône MessageCircle)
 *  - Le survol ne déclenche JAMAIS l'ouverture automatique d'une action :
 *    il déploye seulement le panneau. Le clic sur une action l'exécute.
 *
 * Une seule source d'état (`expanded`) gère l'ouverture et la fermeture via
 * le conteneur global uniquement. Les éléments internes n'ont aucun
 * gestionnaire de survol, ce qui élimine le clignotement lors du passage
 * de la souris de la poignée vers le panneau.
 */
type SupportFloatButtonProps = {
  pathId?: string
}

export function SupportFloatButton({ pathId }: SupportFloatButtonProps = {}) {
  const { isActive, start, activePathId } = useOnboarding();
  const [expanded, setExpanded] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(() => {
    if (typeof window !== "undefined") {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }
    return false;
  });

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = () => setReduceMotion(media.matches);
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }, []);

  const handleOpenGuide = useCallback(() => {
    if (isActive) return;
    const id = (pathId ?? activePathId ?? "public") as OnboardingPathId;
    start(id);
    setExpanded(false);
  }, [isActive, start, activePathId, pathId]);

  const handleOpenWhatsApp = useCallback(() => {
    const url = buildWhatsAppSupportUrl(undefined);
    window.open(url, "_blank", "noopener,noreferrer");
    setExpanded(false);
  }, []);

  // Transition : ouverture plus rapide, fermeture plus douce et lente.
  const transitionClass = reduceMotion
    ? "transition-none"
    : expanded
      ? "transition-all duration-500 ease-out" // fermeture lente et douce
      : "transition-all duration-300 ease-in"; // ouverture rapide

  return (
    <div
      className={cn(
        "fixed right-0 top-[50%] -translate-y-[50%] z-50",
        "pointer-events-none"
      )}
    >
      <div
        className="pointer-events-auto"
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        onFocus={() => setExpanded(true)}
        onBlur={() => setExpanded(false)}
        onClick={() => setExpanded((prev) => !prev)}
        role="button"
        tabIndex={0}
        aria-label="Guide et support GazPoints"
        aria-expanded={expanded}
      >
        {/* Conteneur vert : hauteur auto pour accueillir les deux lignes,
            padding vertical équilibré, aucun élément ne dépasse en dessous */}
        <div
          className={cn(
            "flex flex-col items-center justify-center gap-2",
            "bg-primary text-white shadow-lg",
            expanded ? "w-48 h-auto min-h-[56px]" : "w-11 h-11",
            "rounded-l-full rounded-r-none",
            transitionClass,
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          )}
        >
          {/* État rétracté : icône unique centrée */}
          {!expanded ? (
            <HelpCircle className="size-4.5 mx-auto my-auto shrink-0" aria-hidden="true" />
          ) : (
            <>
              {/* Ligne 1 : Guide GazPoints (bouton) */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenGuide();
                }}
                className={cn(
                  "flex items-center gap-2 px-2.5 py-1.5",
                  "rounded-md",
                  "bg-white/10 hover:bg-white/20",
                  "transition-colors duration-200"
                )}
                aria-label="Guide GazPoints"
              >
                <CircleHelp className="size-4 shrink-0" aria-hidden="true" />
                <span className="text-[11px] font-medium whitespace-nowrap">
                  Guide GazPoints
                </span>
              </button>

              {/* Ligne 2 : Support GazPoints (lien WhatsApp) */}
              <a
                href={buildWhatsAppSupportUrl(undefined)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  setExpanded(false);
                }}
                className={cn(
                  "flex items-center gap-2 px-2.5 py-1.5",
                  "rounded-md",
                  "bg-white/10 hover:bg-white/20",
                  "transition-colors duration-200"
                )}
                aria-label="Support GazPoints"
              >
                <MessageCircle className="size-4 shrink-0" aria-hidden="true" />
                <span className="text-[11px] font-medium whitespace-nowrap">
                  Support GazPoints
                </span>
              </a>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
