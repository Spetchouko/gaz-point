"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { authClient } from "@/lib/auth-client";
import { useSafeSession } from "@/lib/auth-session";
import type {
  OnboardingContextType,
  OnboardingPath,
  OnboardingPathId,
  OnboardingProgress,
} from "./onboarding-types";
import {
  CLIENT_ONBOARDING_PATH,
} from "./paths/client-path";
import {
  ADMIN_ONBOARDING_PATH,
} from "./paths/admin-path";
import {
  PUBLIC_ONBOARDING_PATH,
} from "./paths/public-path";
import {
  VENDOR_ONBOARDING_PATH,
} from "./paths/vendor-path";

const PATHS: Record<OnboardingPathId, OnboardingPath> = {
  public: PUBLIC_ONBOARDING_PATH,
  client: CLIENT_ONBOARDING_PATH,
  vendor: VENDOR_ONBOARDING_PATH,
  admin: ADMIN_ONBOARDING_PATH,
};

const STORAGE_KEY = "gazpoints_onboarding_public";

export const OnboardingContext =
  createContext<OnboardingContextType | null>(null);

export function OnboardingProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session } = useSafeSession();
  const userId = session?.user?.id ?? null;
  const userRole = (session?.user as { role?: string } | undefined)?.role ??
    null;

  const [activePathId, setActivePathId] = useState<OnboardingPathId | null>(
    null
  );
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [completedStepIds, setCompletedStepIds] = useState<string[]>([]);
  const [status, setStatus] = useState<OnboardingProgress["status"]>(
    "in_progress"
  );
  const [isInitialized, setIsInitialized] = useState(false);

  const isActive = activePathId !== null;
  const activePath = useMemo(
    () => (activePathId ? PATHS[activePathId] : null),
    [activePathId]
  );
  const currentStep = useMemo(
    () =>
      activePath
        ? activePath.steps[currentStepIndex]
        : null,
    [activePath, currentStepIndex]
  );
  const totalSteps = activePath ? activePath.steps.length : 0;

  const progress: OnboardingProgress | null = useMemo(() => {
    if (!activePathId) return null;
    return {
      pathId: activePathId,
      currentStepIndex,
      completedStepIds,
      status,
    };
  }, [activePathId, currentStepIndex, completedStepIds, status]);

  // Load saved progress on mount
  useEffect(() => {
    let cancelled = false;

    async function loadProgress() {
      if (userId) {
        // Authenticated: load from server
        try {
          const res = await fetch(
            `/api/onboarding/progress?pathId=${encodeURIComponent(
              activePathId ?? "public"
            )}`,
            {
              headers: { Accept: "application/json" },
              cache: "no-store",
            }
          );
          if (res.ok) {
            const data = await res.json();
            if (!cancelled) {
              setCurrentStepIndex(data.currentStepIndex ?? 0);
              setCompletedStepIds(data.completedStepIds ?? []);
              setStatus(data.status ?? "in_progress");
            }
          }
        } catch {
          // Silent fail — fall back to defaults
        }
      } else {
        // Public: load from localStorage
        try {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (raw) {
            const data = JSON.parse(raw) as Record<string, unknown>;
            const pathData = data[activePathId ?? "public"];
            if (pathData && !cancelled) {
              setCurrentStepIndex(
                (pathData as { currentStepIndex?: number }).currentStepIndex ??
                  0
              );
              setCompletedStepIds(
                (pathData as { completedStepIds?: string[] })
                  .completedStepIds ?? []
              );
              setStatus(
                (pathData as { status?: OnboardingProgress["status"] })
                  .status ?? "in_progress"
              );
            }
          }
        } catch {
          // Silent fail
        }
      }
      if (!cancelled) setIsInitialized(true);
    }

    if (activePathId) {
      void loadProgress();
    } else {
      setIsInitialized(true);
    }

    return () => {
      cancelled = true;
    };
  }, [userId, activePathId]);

  // Save progress whenever it changes
  useEffect(() => {
    if (!isInitialized || !activePathId) return;

    const payload = {
      currentStepIndex,
      completedStepIds,
      status,
    };

    if (userId) {
      void fetch("/api/onboarding/progress", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          pathId: activePathId,
          ...payload,
        }),
      }).catch(() => undefined);
    } else {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const data = raw ? JSON.parse(raw) : {};
        data[activePathId] = payload;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch {
        // Silent fail
      }
    }
  }, [userId, activePathId, currentStepIndex, completedStepIds, status, isInitialized]);

  const isCompleted = useCallback(
    (stepId: string) => completedStepIds.includes(stepId),
    [completedStepIds]
  );

  const start = useCallback(
    (pathId: OnboardingPathId) => {
      setActivePathId(pathId);
      setCurrentStepIndex(0);
      setCompletedStepIds([]);
      setStatus("in_progress");
    },
    []
  );

  const next = useCallback(() => {
    if (!activePath) return;
    const currentStepId = activePath.steps[currentStepIndex].id;
    const newCompleted = completedStepIds.includes(currentStepId)
      ? completedStepIds
      : [...completedStepIds, currentStepId];

    const nextIndex = currentStepIndex + 1;
    if (nextIndex >= activePath.steps.length) {
      setStatus("completed");
      setCompletedStepIds(newCompleted);
    } else {
      setCurrentStepIndex(nextIndex);
      setCompletedStepIds(newCompleted);
    }
  }, [activePath, currentStepIndex, completedStepIds]);

  const previous = useCallback(() => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex(currentStepIndex - 1);
    }
  }, [currentStepIndex]);

  const skip = useCallback(() => {
    if (!activePath) return;
    setStatus("dismissed");
  }, [activePath]);

  const finish = useCallback(() => {
    setStatus("completed");
    setActivePathId(null);
    setCurrentStepIndex(0);
    setCompletedStepIds([]);
  }, []);

  const reset = useCallback(
    (pathId: OnboardingPathId) => {
      setCurrentStepIndex(0);
      setCompletedStepIds([]);
      setStatus("in_progress");
      setActivePathId(pathId);

      // Clear persisted progress
      if (userId) {
        void fetch("/api/onboarding/reset", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ pathId }),
        }).catch(() => undefined);
      } else {
        try {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (raw) {
            const data = JSON.parse(raw) as Record<string, unknown>;
            delete data[pathId];
            localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
          }
        } catch {
          // Silent fail
        }
      }
    },
    [userId]
  );

  const goToStep = useCallback((index: number) => {
    if (index >= 0 && index < totalSteps) {
      setCurrentStepIndex(index);
    }
  }, [totalSteps]);

  // Auto-determine path for authenticated users
  // Ne démarre que si aucun progrès n'est enregistré ou si le parcours n'est
  // pas encore terminé / rejeté.
  useEffect(() => {
    if (!userId || isActive || !isInitialized) return;
    if (status === "completed" || status === "dismissed") return;
    const role = userRole as OnboardingPathId | null;
    if (role && PATHS[role]) {
      start(role as OnboardingPathId);
    }
  }, [userId, userRole, isActive, isInitialized, start, status]);

  const value: OnboardingContextType = {
    activePath,
    currentStep,
    currentStepIndex,
    totalSteps,
    progress,
    isActive,
    start,
    next,
    previous,
    skip,
    finish,
    reset,
    goToStep,
    isCompleted,
  };

  return (
    <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>
  );
}

export function useOnboarding(): OnboardingContextType {
  const ctx = useContext(OnboardingContext);
  if (!ctx) {
    throw new Error("useOnboarding must be used within an OnboardingProvider");
  }
  return ctx;
}
