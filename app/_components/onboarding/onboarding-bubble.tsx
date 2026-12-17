"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { OnboardingStep } from "./onboarding-types";

export interface OnboardingBubbleProps {
  step: OnboardingStep | null;
  currentStepIndex: number;
  totalSteps: number;
  onPrevious: () => void;
  onNext: () => void;
  onSkip: () => void;
  onFinish: () => void;
  targetSelector?: string;
  position?: OnboardingStep["position"];
}

export function OnboardingBubble({
  step,
  currentStepIndex,
  totalSteps,
  onPrevious,
  onNext,
  onSkip,
  onFinish,
  targetSelector,
  position = "auto",
}: OnboardingBubbleProps) {
  const [bubbleRect, setBubbleRect] = useState<{
    top: number;
    left: number;
    arrowPosition: "top" | "bottom" | "left" | "right";
  } | null>(null);
  const anchorRef = useRef<HTMLElement | null>(null);

  const updatePosition = useCallback(() => {
    if (!step?.targetSelector || !targetSelector) {
      setBubbleRect(null);
      return;
    }
    const anchor =
      typeof document !== "undefined"
        ? document.querySelector<HTMLElement>(targetSelector)
        : null;
    if (!anchor) {
      setBubbleRect(null);
      return;
    }
    anchorRef.current = anchor;

    const anchorRect = anchor.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const bubbleWidth = 320; // approximate bubble width
    const bubbleHeight = 200; // approximate bubble height
    const gap = 12;

    // Try preferred position first, then fall back
    const positions: Array<{
      name: string;
      top: number;
      left: number;
      arrow: "top" | "bottom" | "left" | "right";
    }> = [];

    const preferred = position === "auto" ? "bottom" : position;

    // Bottom
    positions.push({
      name: "bottom",
      top: anchorRect.bottom + gap,
      left: anchorRect.left + anchorRect.width / 2 - bubbleWidth / 2,
      arrow: "top",
    });
    // Top
    positions.push({
      name: "top",
      top: anchorRect.top - bubbleHeight - gap,
      left: anchorRect.left + anchorRect.width / 2 - bubbleWidth / 2,
      arrow: "bottom",
    });
    // Right
    positions.push({
      name: "right",
      top: anchorRect.top + anchorRect.height / 2 - bubbleHeight / 2,
      left: anchorRect.right + gap,
      arrow: "left",
    });
    // Left
    positions.push({
      name: "left",
      top: anchorRect.top + anchorRect.height / 2 - bubbleHeight / 2,
      left: anchorRect.left - bubbleWidth - gap,
      arrow: "right",
    });

    // If preferred position is specified and not "auto", try it first
    if (position !== "auto") {
      const prefIndex = positions.findIndex((p) => p.name === preferred);
      if (prefIndex >= 0) {
        const pref = positions[prefIndex];
        positions.splice(prefIndex, 1);
        positions.unshift(pref);
      }
    }

    // Find the first position that fits in the viewport
    let best = positions[0];
    for (const pos of positions) {
      const fitsHorizontal =
        pos.left >= 0 && pos.left + bubbleWidth <= viewportWidth;
      const fitsVertical = pos.top >= 0 && pos.top + bubbleHeight <= viewportHeight;
      if (fitsHorizontal && fitsVertical) {
        best = pos;
        break;
      }
    }

    // Clamp to viewport
    const finalLeft = Math.max(12, Math.min(best.left, viewportWidth - bubbleWidth - 12));
    const finalTop = Math.max(12, Math.min(best.top, viewportHeight - bubbleHeight - 12));

    setBubbleRect({
      top: finalTop,
      left: finalLeft,
      arrowPosition: best.arrow,
    });
  }, [step, targetSelector, position]);

  useEffect(() => {
    if (!step?.targetSelector) {
      const timer = setTimeout(() => setBubbleRect(null), 0);
      return () => clearTimeout(timer);
    }
    const measureTimer = setTimeout(updatePosition, 0);
    window.addEventListener("scroll", updatePosition, { passive: true });
    window.addEventListener("resize", updatePosition, { passive: true });
    const intervalTimer = setInterval(updatePosition, 500);
    return () => {
      window.removeEventListener("scroll", updatePosition);
      window.removeEventListener("resize", updatePosition);
      clearInterval(intervalTimer);
      clearTimeout(measureTimer);
    };
  }, [step, updatePosition]);

  if (!step || !bubbleRect) return null;

  const isFirst = currentStepIndex === 0;
  const isLast = currentStepIndex === totalSteps - 1;
  const arrowSide = bubbleRect.arrowPosition;
  const arrowOpposite =
    arrowSide === "top" ? "bottom" : arrowSide === "bottom" ? "top" : arrowSide === "left" ? "right" : "left";

  return (
    <div
      className="fixed z-[1100] pointer-events-auto"
      style={{ top: bubbleRect.top, left: bubbleRect.left }}
    >
      <div
        className={cn(
          "w-80 max-w-[90vw] rounded-xl border border-border bg-card p-5 text-sm shadow-xl",
          "animate-in fade-in slide-in-from-bottom-4 duration-200"
        )}
      >
        {/* Arrow pointing to target */}
        <div
          className="absolute w-0 h-0 border-6 border-transparent"
          style={{
            [arrowOpposite]: "-6px",
            left:
              arrowSide === "left" || arrowSide === "right"
                ? bubbleRect.left + 20 - (bubbleRect.left || 0) + "px"
                : "50%",
            top:
              arrowSide === "top" || arrowSide === "bottom"
                ? bubbleRect.top + 20 - (bubbleRect.top || 0) + "px"
                : "50%",
            [arrowSide === "left" ? "borderLeftColor" :
              arrowSide === "right" ? "borderRightColor" :
                arrowSide === "top" ? "borderTopColor" : "borderBottomColor"]:
              "#22C55E",
          }}
        />

        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
              <span className="font-bold">{currentStepIndex + 1}</span>
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-heading font-semibold text-foreground leading-tight">
                {step.title}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
                {step.description}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-border/50">
            <div className="text-xs text-muted-foreground">
              Étape {currentStepIndex + 1} sur {totalSteps}
            </div>

            <div className="flex items-center gap-2">
              {!isFirst && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onPrevious}
                  className="text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  Précédent
                </Button>
              )}
              {isLast ? (
                <Button variant="default" size="sm" onClick={onFinish}>
                  Terminer
                </Button>
              ) : (
                <Button variant="default" size="sm" onClick={onNext}>
                  Suivant
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={onSkip}
                className="text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                Passer
              </Button>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="absolute top-3 right-3 size-6 rounded-full hover:bg-muted text-muted-foreground transition-colors"
          aria-label="Fermer le tutoriel"
          onClick={onSkip}
        >
          <X className="size-4" />
          <span className="sr-only">Fermer le tutoriel</span>
        </button>
      </div>
    </div>
  );
}
