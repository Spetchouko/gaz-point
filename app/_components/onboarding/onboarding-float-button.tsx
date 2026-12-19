"use client";

import { useState, useCallback, useEffect, useRef, useId } from "react";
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
 *  - Ne déclenche jamais l'ouverture du guide (uniquement le clic).
 *
 * Clic : ouvre la présentation de bienvenue correspondant à l'espace courant.
 * Le survol ne modifie aucun état de progression ni ne déclenche de navigation.
 */
export function OnboardingFloatButton({ pathId }: { pathId?: string }) {
  const { isActive, start, activePathId } = useOnboarding();
  const [isHovered, setIsHovered] = useState(false);
  const [isFocusVisible, setIsFocusVisible] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(() => {
    if (typeof window !== "undefined") {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }
    return false;
  });
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const labelId = useId();

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = () => setReduceMotion(media.matches);
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }, []);

  const expanded = isHovered || isFocusVisible;

  const handleOpen = useCallback(() => {
    if (isActive) return;
    // Le pathId explicite est prioritaire. Sinon, on utilise le path actif
    // courant, ou "public" par défaut.
    const id = (pathId ?? activePathId ?? "public") as OnboardingPathId;
    start(id);
  }, [isActive, start, activePathId, pathId]);

  const transitionClass = reduceMotion
    ? "transition-none"
    : "transition-[width,transform] duration-300 ease-out";

  const labelTransitionClass = reduceMotion
    ? "transition-none"
    : "transition-opacity duration-200 ease-out";

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={handleOpen}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setIsHovered(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") setIsHovered(false);
      }}
      onFocus={(event) => {
        if (event.currentTarget.matches(":focus-visible")) {
          setIsFocusVisible(true);
        }
      }}
      onBlur={() => setIsFocusVisible(false)}
      aria-label="Guide GazPoints"
      aria-describedby={labelId}
      title="Guide GazPoints"
      className={cn(
        "fixed right-0 top-1/2 z-50 -translate-y-1/2",
        "flex h-10 items-center gap-2 overflow-hidden whitespace-nowrap",
        "bg-primary text-white shadow-lg",
        expanded ? "w-48" : "w-12",
        "rounded-l-full rounded-r-none pl-3 pr-4",
        transitionClass,
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      )}
    >
      <HelpCircle className="size-5 shrink-0" aria-hidden="true" />
      <span
        id={labelId}
        className={cn(
          "text-sm font-medium whitespace-nowrap",
          expanded ? "opacity-100" : "opacity-0",
          labelTransitionClass
        )}
      >
        Guide GazPoints
      </span>
    </button>
  );
}
