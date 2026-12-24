"use client"

import { Check } from "lucide-react"
import { DEPOT_FORM_STEPS, isStepCompleted } from "@/lib/depot-form-steps"
import { cn } from "@/lib/utils"

export type DepotFormStepperProps = {
  /** Index de l'étape affichée (0-based). */
  currentStep: number
  /** Plus grande étape déjà atteinte : seule une étape atteinte est cliquable. */
  maxReachedStep: number
  /** Plus grande étape validée par le bouton Suivant. */
  validatedStep: number
  onSelectStep: (index: number) => void
  disabled?: boolean
}

/**
 * Indicateur de progression du parcours point de vente.
 * Bureau : numéro, titre et connecteur par étape. Mobile : cercles
 * numérotés, titre de l'étape courante et barre de progression compacte,
 * sans débordement horizontal.
 */
export function DepotFormStepper({
  currentStep,
  maxReachedStep,
  validatedStep,
  onSelectStep,
  disabled = false,
}: DepotFormStepperProps) {
  const total = DEPOT_FORM_STEPS.length
  const currentLabel = DEPOT_FORM_STEPS[currentStep]?.label ?? ""
  const progress = total > 0 ? ((currentStep + 1) / total) * 100 : 0

  return (
    <div className="space-y-2">
      <ol
        aria-label="Progression du formulaire"
        className="flex items-start gap-1 sm:gap-2"
      >
        {DEPOT_FORM_STEPS.map((step, index) => {
          const isCurrent = index === currentStep
          const isCompleted = isStepCompleted(index, currentStep, validatedStep)
          const reachable = index <= maxReachedStep
          const isLast = index === total - 1

          return (
            <li key={step.id} className={cn("flex items-start", !isLast && "flex-1")}>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={disabled || !reachable}
                  onClick={() => onSelectStep(index)}
                  aria-current={isCurrent ? "step" : undefined}
                  aria-label={
                    isCompleted
                      ? `Étape ${index + 1} terminée : ${step.label}. Revenir à cette étape`
                      : isCurrent
                        ? `Étape actuelle ${index + 1} sur ${total} : ${step.label}`
                        : reachable
                          ? `Étape ${index + 1} : ${step.label} (déjà atteinte)`
                          : `Étape ${index + 1} : ${step.label} (à venir, validation requise)`
                  }
                  className={cn(
                    "flex size-11 shrink-0 items-center justify-center rounded-full border text-sm font-semibold transition-colors sm:size-9",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                    isCurrent
                      ? "border-primary bg-primary text-primary-foreground"
                      : isCompleted
                        ? "border-primary bg-primary/10 text-primary"
                        : reachable
                          ? "border-border bg-background text-foreground hover:border-primary/60"
                          : "border-border bg-muted/50 text-muted-foreground",
                    reachable && !disabled ? "cursor-pointer" : "cursor-not-allowed",
                  )}
                >
                  {isCompleted ? (
                    <Check className="size-4 sm:size-3.5" aria-hidden />
                  ) : (
                    index + 1
                  )}
                </button>
                <span
                  className={cn(
                    "hidden text-sm md:block",
                    isCurrent
                      ? "font-semibold text-foreground"
                      : isCompleted
                        ? "font-medium text-primary"
                        : "text-muted-foreground",
                  )}
                >
                  {step.label}
                </span>
              </div>
              {!isLast && (
                <span
                  aria-hidden
                  className={cn(
                    "mx-1 mt-5 h-px flex-1 sm:mx-2 sm:mt-[18px]",
                    isCompleted ? "bg-primary" : "bg-border",
                  )}
                />
              )}
            </li>
          )
        })}
      </ol>

      {/* Présentation compacte mobile : étape courante + barre de progression */}
      <div className="space-y-1.5 md:hidden">
        <p className="text-xs text-muted-foreground" aria-live="polite">
          Étape {currentStep + 1} sur {total} :{" "}
          <span className="font-medium text-foreground">{currentLabel}</span>
        </p>
        <div
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={total}
          aria-valuenow={currentStep + 1}
          aria-label={`Progression : étape ${currentStep + 1} sur ${total}`}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  )
}
