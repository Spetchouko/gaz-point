"use client";

import { useCallback } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useOnboarding } from "./onboarding-engine";
import { OnboardingSidebarHighlight } from "./onboarding-sidebar-highlight";

/**
 * Composant de présentation de diapositives pour l'onboarding de bienvenue.
 * Chaque diapositive affiche :
 * - Une icône identique à celle de la sidebar réelle (composant Lucide direct)
 * - Un titre et une description
 * - Un indicateur de progression
 * - Les boutons Précédent / Suivant / Terminer / Passer / Fermer
 *
 * Quand l'étape possède un `tourId`, la sidebar correspondante est mise en
 * évidence via OnboardingSidebarHighlight (contour vert + assombrissement).
 */
export interface OnboardingWelcomePresenterProps {
  className?: string;
}

export function OnboardingWelcomePresenter({
  className,
}: OnboardingWelcomePresenterProps) {
  const {
    isActive,
    currentStep,
    currentStepIndex,
    totalSteps,
    previous,
    next,
    skip,
    finish,
    close,
  } = useOnboarding();

  const handlePrevious = useCallback(() => previous(), [previous]);
  const handleNext = useCallback(() => next(), [next]);
  const handleSkip = useCallback(() => skip(), [skip]);
  const handleFinish = useCallback(() => finish(), [finish]);
  const handleClose = useCallback(() => close(), [close]);

  if (!isActive || !currentStep) return null;

  const isFirst = currentStepIndex === 0;
  const isLast = currentStepIndex === totalSteps - 1;
  const Icon = currentStep.icon;

  return (
    <div className={cn("fixed inset-0 z-[2000] flex items-center justify-center pointer-events-none", className)}>
      {/* Mise en évidence de la sidebar quand l'étape cible un menu */}
      <OnboardingSidebarHighlight activeTourId={currentStep.tourId} />

      <div
        className={cn(
          "pointer-events-auto w-full max-w-md mx-4 md:mx-0 bg-card border border-border rounded-2xl shadow-2xl",
          "animate-in fade-in slide-in-from-top-4 duration-300"
        )}
      >
        {/* En-tête avec fermeture */}
        <div className="flex justify-between items-start p-6">
          <div className="flex items-start gap-3">
            {Icon && (
              <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="size-5 shrink-0" />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <h3 className="font-heading font-semibold text-foreground leading-tight">
                {currentStep.title}
              </h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                {currentStep.description}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="size-8 rounded-full hover:bg-muted text-muted-foreground transition-colors"
            aria-label="Fermer le guide"
            onClick={handleClose}
          >
            <X className="size-4" />
            <span className="sr-only">Fermer le guide</span>
          </button>
        </div>

        {/* Pied de page avec navigation et progression */}
        <div className="p-6 pt-0">
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs font-medium text-muted-foreground">
              Étape {currentStepIndex + 1} sur {totalSteps}
            </div>
            <div className="flex items-center gap-2">
              {!isFirst && (
                <Button variant="outline" size="sm" onClick={handlePrevious}>
                  Précédent
                </Button>
              )}
              {isLast ? (
                <Button variant="default" size="sm" onClick={handleFinish}>
                  Commencer
                </Button>
              ) : (
                <Button variant="default" size="sm" onClick={handleNext}>
                  Suivant
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={handleSkip}>
                Passer
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
