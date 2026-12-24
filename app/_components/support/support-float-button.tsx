"use client";

import { useState, useCallback, useEffect, useRef, useId } from "react";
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
 * État déployé (clic/tap) :
 *  - S'étend horizontalement vers la gauche avec un glissement fluide.
 *  - Présente deux lignes textuelles cliquables intégrées dans le conteneur vert :
 *    1. Guide GazPoints (icône CircleHelp)
 *    2. Support GazPoints (icône MessageCircle)
 *
 * Le survol ne déclenche jamais l'ouverture. Un seul clic/tap ouvre,
 * un second ferme. Le panneau se ferme aussi au clic extérieur, avec
 * la touche Échap, ou après l'activation d'une action.
 */
type SupportFloatButtonProps = {
  pathId?: string;
  role?: string | null;
};

export function SupportFloatButton({ pathId, role = null }: SupportFloatButtonProps = {}) {
  const { isActive, start, activePathId } = useOnboarding();
  const [isOpen, setIsOpen] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(() => {
    if (typeof window !== "undefined") {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }
    return false;
  });
  const rootRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<HTMLButtonElement | null>(null);
  const panelId = useId();

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = () => setReduceMotion(media.matches);
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      if (!root) return;
      if (!root.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        handleRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleToggle = useCallback(() => {
    setIsOpen((prev) => !prev);
  }, []);

  const handleOpenGuide = useCallback(() => {
    if (isActive) {
      setIsOpen(false);
      return;
    }
    const id = (pathId ?? activePathId ?? "public") as OnboardingPathId;
    start(id);
    setIsOpen(false);
  }, [isActive, start, activePathId, pathId]);

  const handleOpenWhatsApp = useCallback(() => {
    setIsOpen(false);
  }, []);

  const transitionClass = reduceMotion
    ? "transition-none"
    : "transition-transform duration-300 ease-out";

  const panelTransitionClass = reduceMotion
    ? "transition-none"
    : "transition-opacity duration-200 ease-out";

  return (
    <div className="fixed right-0 top-1/2 z-50 -translate-y-1/2">
      <div
        ref={rootRef}
        className={cn(
          "flex min-h-[44px] items-center rounded-l-full rounded-r-none bg-primary text-white shadow-lg",
          transitionClass,
          isOpen ? "translate-x-0" : "translate-x-[calc(100%-2.75rem)]"
        )}
      >
        <button
          ref={handleRef}
          type="button"
          onClick={handleToggle}
          aria-label="Ouvrir les raccourcis GazPoints"
          aria-expanded={isOpen}
          aria-controls={panelId}
          className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-l-full",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          )}
        >
          <HelpCircle className="size-[18px]" aria-hidden="true" />
        </button>

        <div
          id={panelId}
          aria-hidden={!isOpen}
          className={cn(
            "flex w-[9.25rem] flex-col gap-2 py-2 pr-3",
            panelTransitionClass,
            isOpen ? "opacity-100" : "pointer-events-none opacity-0"
          )}
        >
          <button
            type="button"
            onClick={handleOpenGuide}
            tabIndex={isOpen ? 0 : -1}
            className={cn(
              "flex items-center gap-2 rounded-md bg-white/10 px-2.5 py-1.5",
              "transition-colors duration-200 hover:bg-white/20",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            )}
            aria-label="Guide GazPoints"
          >
            <CircleHelp className="size-4 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap text-[11px] font-medium">
              Guide GazPoints
            </span>
          </button>

          <a
            href={buildWhatsAppSupportUrl(role)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleOpenWhatsApp}
            tabIndex={isOpen ? 0 : -1}
            className={cn(
              "flex items-center gap-2 rounded-md bg-white/10 px-2.5 py-1.5",
              "transition-colors duration-200 hover:bg-white/20",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            )}
            aria-label="Support GazPoints"
          >
            <MessageCircle className="size-4 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap text-[11px] font-medium">
              Support GazPoints
            </span>
          </a>
        </div>
      </div>
    </div>
  );
}
