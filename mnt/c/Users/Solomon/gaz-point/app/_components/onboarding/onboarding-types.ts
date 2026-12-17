export type OnboardingPathId = "public" | "client" | "vendor" | "admin";

export type OnboardingStepStatus = "in_progress" | "completed" | "dismissed";

export interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  /**
   * CSS selector of the UI element to highlight. If omitted, the bubble is
   * shown without a spotlight target (general explanation step).
   */
  targetSelector?: string;
  /**
   * Preferred bubble position relative to the target.
   * "auto" lets the component pick the best fit to avoid overflow.
   */
  position?:
    | "top"
    | "bottom"
    | "left"
    | "right"
    | "top-left"
    | "top-right"
    | "bottom-left"
    | "bottom-right"
    | "auto";
  /**
   * When true, the step waits for the target element to exist in the DOM.
   * When false, the step proceeds immediately even if the target is missing.
   */
  waitForElement?: boolean;
  /**
   * Maximum time in ms to wait for the target before falling back.
   */
  waitTimeoutMs?: number;
  /**
   * Optional condition that must be true for the step to be shown.
   * Evaluated client-side; returning false skips the step.
   */
  condition?: () => boolean | Promise<boolean>;
}

export interface OnboardingPath {
  id: OnboardingPathId;
  name: string;
  description: string;
  steps: OnboardingStep[];
}

export interface OnboardingProgress {
  pathId: OnboardingPathId;
  currentStepIndex: number;
  completedStepIds: string[];
  status: OnboardingStepStatus;
}

export interface OnboardingContextType {
  activePath: OnboardingPath | null;
  currentStep: OnboardingStep | null;
  currentStepIndex: number;
  totalSteps: number;
  progress: OnboardingProgress | null;
  isActive: boolean;
  start: (pathId: OnboardingPathId) => void;
  next: () => void;
  previous: () => void;
  skip: () => void;
  finish: () => void;
  reset: (pathId: OnboardingPathId) => void;
  goToStep: (index: number) => void;
  isCompleted: (stepId: string) => boolean;
}
