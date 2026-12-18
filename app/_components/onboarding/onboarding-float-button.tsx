"use client";

import { useState, useCallback, useEffect } from "react";
import { HelpCircle } from "lucide-react";
import { useOnboarding } from "./onboarding-engine";
import type { OnboardingPathId } from "./onboarding-types";
import { cn } from "@/lib/utils";

/**
 * Bouton flottant rétractable "Guide GazPoints".
 *
 * Position fixed collée au bord droit (right: 0), centrée verticalement.
 *
 * État normal (rétracté) :
 *  - Icône uniquement, fond vert, coins arrondis côté gauche seulement.
 *
 * État survolé (souris) :
 *  - S'étend horizontalement vers la gauche, le texte apparaît.
 *  - Ne déborde jamais du bord droit de l'écran.
 *  - Ne déclenche JAMAIS l'ouverture du guide (uniquement le clic).
 *
 * Clic : ouvre la présentation de bienvenue correspondant à l'espace courant.
 * Le survol ne modifie aucun état de progression ni ne déclenche de navigation.
 */
export function OnboardingFloatButton({ pathId }: { pathId?: string }) {
  const { isActive, start, activePathId } = useOnboarding();
  const [hovered, setHovered] = useState(false);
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

  const handleOpen = useCallback(() => {
    if (isActive) return;
    // Le pathId explicite est prioritaire. Sinon, on utilise le path actif
    // courant, ou "public" par défaut.
    const id = (pathId ?? activePathId ?? "public") as OnboardingPathId;
    start(id);
  }, [isActive, start, activePathId, pathId]);

  const transitionClass = reduceMotion
    ? "transition-none"
    : "transition-all duration-300 ease-in-out";

  return (
    <button
      type="button"
      onClick={handleOpen}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      aria-label="Guide GazPoints"
      title="Guide GazPoints"
      className={cn(
        // Position fixed, collée au bord droit, centrée verticalement
        "fixed right-0 top-[50%] -translate-y-[50%] z-50",
        // Layout : flex row, icône à gauche, texte à droite
        "flex items-center gap-2 whitespace-nowrap",
        // Fond vert charte GazPoints, texte blanc
        "bg-primary text-white shadow-lg",
        // Taille compacte en état rétracté : largeur pour l'icône seulement
        hovered ? "w-48" : "w-12",
        // Hauteur fixe compacte
        "h-10",
        // Coins arrondis : gauche arrondi, droit carré (collé au bord)
        "rounded-l-full rounded-r-none",
        // Transition fluide : largeur et opacité du texte
        transitionClass,
        // Pas de mise à l'échelle qui déplacerait le bouton hors du bord droit
        "hover:scale-100 focus-visible:scale-100",
        // Focus clavier
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
      )}
    >
      {/* Icône guide — toujours visible */}
      <HelpCircle className="size-5 shrink-0" aria-hidden="true" />
      {/* Texte — visible uniquement quand étendu */}
      <span
        className={cn(
          "text-sm font-medium whitespace-nowrap overflow-hidden",
          // Opacité et largeur du texte contrôlées par le survol/focus
          hovered ? "opacity-100 max-w-[calc(100%-4rem)]" : "opacity-0 max-w-0",
          transitionClass,
          // Le texte est invisible mais garde sa place quand masqué via opacity
          // (visibility: hidden retirerait l'espace, ce qui causerait un saut)
          "group-hover:opacity-100 group-focus:opacity-100"
        )}
      >
        Guide GazPoints
      </span>
    </button>
  );
}
