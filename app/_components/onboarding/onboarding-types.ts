import type { LucideIcon } from "lucide-react"

export type OnboardingPathId =
  | "public"
  | "client"
  | "vendor"
  | "admin"
  | "collaborateur";

export type OnboardingStepStatus =
  | "not_started"
  | "in_progress"
  | "completed"
  | "dismissed"
  | "closed";

export interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  /**
   * Icône Lucide à afficher à gauche du titre (composant réel depuis lucide-react).
   * Exemple : LayoutDashboard, Search, Bell, User, Settings.
   */
  icon?: LucideIcon;
  /**
   * Identifiant stable du menu de navigation cible dans la sidebar.
   * Utilisé pour la mise en évidence visuelle synchrone. Doit matcher
   * l'attribut data-tour-id posé sur le véritable élément de navigation.
   */
  tourId?: string;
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
  activePathId: OnboardingPathId | null;
  start: (pathId: OnboardingPathId) => void;
  next: () => void;
  previous: () => void;
  skip: () => void;
  finish: () => void;
  close: () => void;
  reset: (pathId: OnboardingPathId) => void;
  goToStep: (index: number) => void;
  isCompleted: (stepId: string) => boolean;
}
