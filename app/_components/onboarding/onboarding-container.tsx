"use client";

import { useCallback } from "react";
import { useOnboarding } from "./onboarding-engine";
import { OnboardingSpotlight } from "./onboarding-spotlight";
import { OnboardingBubble } from "./onboarding-bubble";

export interface OnboardingContainerProps {
  className?: string;
}

export function OnboardingContainer({ className }: OnboardingContainerProps) {
  const {
    isActive,
    currentStep,
    currentStepIndex,
    totalSteps,
    previous,
    next,
    skip,
    finish,
  } = useOnboarding();

  const handlePrevious = useCallback(() => {
    previous();
  }, [previous]);

  const handleNext = useCallback(() => {
    next();
  }, [next]);

  const handleSkip = useCallback(() => {
    skip();
  }, [skip]);

  const handleFinish = useCallback(() => {
    finish();
  }, [finish]);

  if (!isActive || !currentStep) return null;

  const targetSelector = currentStep.targetSelector;
  const position = currentStep.position;

  return (
    <div className={className}>
      {/* Spotlight highlight around the target element */}
      <OnboardingSpotlight
        targetSelector={targetSelector ?? undefined}
        isActive={isActive && !!targetSelector}
        padding={10}
        borderRadius={8}
      />

      {/* Contextual bubble with step content and navigation */}
      <OnboardingBubble
        step={currentStep}
        currentStepIndex={currentStepIndex}
        totalSteps={totalSteps}
        onPrevious={handlePrevious}
        onNext={handleNext}
        onSkip={handleSkip}
        onFinish={handleFinish}
        targetSelector={targetSelector ?? undefined}
        position={position}
      />
    </div>
  );
}
