"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * Met en évidence un élément de la sidebar gauche pendant l'onboarding.
 *
 * RÈGLES :
 *  - Sélection UNIQUEMENT en desktop (sidebar gauche affichée, breakpoint 1024 px).
 *  - L'élément doit être réellement présent dans le DOM ET réellement visible
 *    (pas seulement rendu, pas caché par display:none / hors écran).
 *  - La classe est appliquée directement sur le véritable élément de navigation
 *    (data-tour-id), pas sur une copie ni sur le contenu de la modale.
 *  - Pas d'assombrissement, pas de flou, pas d'overlay sombre sur le reste du
 *    dashboard. Les éléments non sélectionnés sont inchangés.
 *  - Pas de blocage des clics.
 *
 * Comportement responsive :
 *  - Quand la fenêtre passe sous 1024 px (tablette/mobile) : retrait immédiat
 *    de la sélection verte.
 *  - Quand elle revient au-dessus de 1024 px : réactivation du ciblage de
 *    l'étape courante si le guide est encore ouvert.
 *  - Quand le guide se ferme ou change d'étape : nettoyage de l'élément
 *    précédent et mise à jour de la sélection.
 */
export interface OnboardingSidebarHighlightProps {
  activeTourId?: string;
}

const DESKTOP_MEDIA_QUERY = "(min-width: 1024px)";
const SELECTED_CLASS = "data-tour-selected";

export function OnboardingSidebarHighlight({
  activeTourId,
}: OnboardingSidebarHighlightProps) {
  const prevElRef = useRef<HTMLElement | null>(null);
  const mediaRef = useRef<MediaQueryList | null>(null);

  const isDesktop = (): boolean => {
    if (typeof window === "undefined") return false;
    return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
  };

  /**
   * Vérifie que l'élément est réellement visible : présent dans le DOM,
   * rattaché à un parent visible (offsetParent non null), et avec des
   * dimensions non nulles. Cela exclut les versions mobile/tablette empilées
   * ou cachées par translate-x-full.
   */
  const isReallyVisible = (el: HTMLElement): boolean => {
    if (!el) return false;
    if (el.offsetParent === null) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  const clearSelected = useCallback(() => {
    const el = prevElRef.current;
    if (el) {
      el.classList.remove(SELECTED_CLASS);
      prevElRef.current = null;
    }
  }, []);

  const applySelected = useCallback((el: HTMLElement) => {
    clearSelected();
    prevElRef.current = el;
    el.classList.add(SELECTED_CLASS);
  }, [clearSelected]);

  const updateSelection = useCallback(() => {
    // Hors desktop : retirer immédiatement toute sélection.
    if (!isDesktop()) {
      clearSelected();
      return;
    }
    if (!activeTourId) {
      clearSelected();
      return;
    }
    const el = document.querySelector<HTMLElement>(
      `[data-tour-id="${activeTourId}"]`
    );
    if (!el || !isReallyVisible(el)) {
      clearSelected();
      return;
    }
    applySelected(el);
  }, [activeTourId, clearSelected, applySelected]);

  // Réagir aux changements de breakpoint (desktop <-> tablette/mobile).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mql = window.matchMedia(DESKTOP_MEDIA_QUERY);
    mediaRef.current = mql;

    const handler = () => {
      // Quand on quitte le desktop : retrait immédiat.
      // Quand on revient desktop : réactivation de l'étape courante si le
      // guide est encore ouvert (activeTourId défini).
      updateSelection();
    };

    mql.addEventListener("change", handler);

    // Mesure initiale.
    updateSelection();

    return () => {
      mql.removeEventListener("change", handler);
      mediaRef.current = null;
      clearSelected();
    };
  }, [activeTourId, updateSelection, clearSelected]);

  // Mise à jour quand l'étape (et donc activeTourId) change.
  useEffect(() => {
    updateSelection();
    return () => {
      clearSelected();
    };
  }, [activeTourId, updateSelection, clearSelected]);

  // Nettoyage au démontage du composant (fermeture du guide).
  useEffect(() => {
    return () => {
      clearSelected();
    };
  }, [clearSelected]);

  // Les styles ci-dessous sont toujours disponibles ; ils ne s'appliquent que
  // sur l'élément portant la classe data-tour-selected. Aucun overlay sombre,
  // aucun flou sur le reste du dashboard.
  return (
    <>
      <style>{`
        [${SELECTED_CLASS}] {
          background-color: #16834a !important; /* Fond vert GazPoints */
          color: #ffffff !important;            /* Texte blanc */
          box-shadow: 0 0 0 3px rgba(22, 131, 74, 0.35); /* Léger halo */
          transition:
            background-color 0.2s ease,
            color 0.2s ease,
            box-shadow 0.2s ease;
          position: relative;
        }

        [${SELECTED_CLASS}] svg,
        [${SELECTED_CLASS}] span,
        [${SELECTED_CLASS}] * {
          color: #ffffff !important;            /* Icône et texte blancs */
          fill: #ffffff !important;
        }

        @keyframes tour-halo {
          0% {
            box-shadow: 0 0 0 3px rgba(22, 131, 74, 0.35);
          }
          50% {
            box-shadow: 0 0 0 10px rgba(22, 131, 74, 0.18);
          }
          100% {
            box-shadow: 0 0 0 3px rgba(22, 131, 74, 0.35);
          }
        }

        [${SELECTED_CLASS}] {
          animation: tour-halo 2.5s ease-in-out infinite;
        }

        @media (prefers-reduced-motion: reduce) {
          [${SELECTED_CLASS}] {
            animation: none !important;
          }
        }
      `}</style>
    </>
  );
}
