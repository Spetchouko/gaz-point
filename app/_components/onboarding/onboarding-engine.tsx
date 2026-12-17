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
import { useSafeSession } from "@/lib/auth-session";
import type {
  OnboardingContextType,
  OnboardingPath,
  OnboardingPathId,
  OnboardingProgress,
} from "./onboarding-types";
import { CLIENT_ONBOARDING_PATH } from "./paths/client-path";
import { ADMIN_ONBOARDING_PATH } from "./paths/admin-path";
import { PUBLIC_ONBOARDING_PATH } from "./paths/public-path";
import { VENDOR_ONBOARDING_PATH } from "./paths/vendor-path";

const PATHS: Record<OnboardingPathId, OnboardingPath> = {
  public: PUBLIC_ONBOARDING_PATH,
  client: CLIENT_ONBOARDING_PATH,
  vendor: VENDOR_ONBOARDING_PATH,
  admin: ADMIN_ONBOARDING_PATH,
};

const USER_STORAGE_KEY = "gazpoints_onboarding_user";

function isPathId(value: unknown): value is OnboardingPathId {
  return value === "public" || value === "client" || value === "vendor" || value === "admin";
}

function roleToPathId(role: string | null | undefined): OnboardingPathId | null {
  if (!role) return null;
  if (role === "admin" || role === "collaborateur") return "admin";
  if (role === "vendor") return "vendor";
  if (role === "client") return "client";
  return null;
}

// Public onboarding local persistence is intentionally not auto-used for authenticated users.

function readUserLocalProgress(userId: string, pathId: OnboardingPathId): OnboardingProgress | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Record<string, unknown>;
    const userData = data[userId];
    if (!userData || typeof userData !== "object") return null;
    const pathData = (userData as Record<string, unknown>)[pathId];
    if (!pathData || typeof pathData !== "object") return null;
    const p = pathData as Record<string, unknown>;
    const status = p.status;
    if (status !== "in_progress" && status !== "completed" && status !== "dismissed") return null;
    return {
      pathId,
      currentStepIndex:
        typeof p.currentStepIndex === "number" && p.currentStepIndex >= 0 ? p.currentStepIndex : 0,
      completedStepIds: Array.isArray(p.completedStepIds)
        ? p.completedStepIds.filter((id): id is string => typeof id === "string")
        : [],
      status,
    };
  } catch {
    return null;
  }
}

function writeUserLocalProgress(userId: string, progress: OnboardingProgress) {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    const data = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const userData =
      data[userId] && typeof data[userId] === "object"
        ? (data[userId] as Record<string, unknown>)
        : {};
    userData[progress.pathId] = {
      currentStepIndex: progress.currentStepIndex,
      completedStepIds: progress.completedStepIds,
      status: progress.status,
    };
    data[userId] = userData;
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // silent
  }
}

// Note: reset clears server state; local per-account cache is overwritten on next start.

// Local (anonymous) progress persistence — no user ID key, shared across anon sessions.
function writeLocalProgress(progress: OnboardingProgress) {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    const data = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    // Store under a key that does not depend on a specific user ID.
    data.anon = {
      currentStepIndex: progress.currentStepIndex,
      completedStepIds: progress.completedStepIds,
      status: progress.status,
    };
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // silent
  }
}

// Local (anonymous) progress restoration — reads the shared "anon" key.
function readLocalProgress(): OnboardingProgress | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Record<string, unknown>;
    const anonData = data.anon;
    if (!anonData || typeof anonData !== "object") return null;
    const p = anonData as Record<string, unknown>;
    const status = p.status;
    if (status !== "in_progress" && status !== "completed" && status !== "dismissed")
      return null;
    return {
      pathId: "public",
      currentStepIndex:
        typeof p.currentStepIndex === "number" && p.currentStepIndex >= 0
          ? p.currentStepIndex
          : 0,
      completedStepIds: Array.isArray(p.completedStepIds)
        ? p.completedStepIds.filter((id): id is string => typeof id === "string")
        : [],
      status,
    };
  } catch {
    return null;
  }
}

type ServerProgressResult =
  | { ok: true; progress: OnboardingProgress }
  | { ok: false; reason: "not_found" | "error" };

async function fetchServerProgress(
  pathId: OnboardingPathId
): Promise<ServerProgressResult> {
  try {
    const res = await fetch(
      `/api/onboarding/progress?pathId=${encodeURIComponent(pathId)}`,
      {
        headers: { Accept: "application/json" },
        cache: "no-store",
        credentials: "same-origin",
      }
    );
    if (!res.ok) return { ok: false, reason: "error" };
    const data = (await res.json()) as Record<string, unknown>;
    const status = data.status;
    if (status !== "in_progress" && status !== "completed" && status !== "dismissed") {
      return { ok: false, reason: "error" };
    }
    return {
      ok: true,
      progress: {
        pathId,
        currentStepIndex:
          typeof data.currentStepIndex === "number" && data.currentStepIndex >= 0
            ? data.currentStepIndex
            : 0,
        completedStepIds: Array.isArray(data.completedStepIds)
          ? data.completedStepIds.filter((id): id is string => typeof id === "string")
          : [],
        status,
      },
    };
  } catch {
    return { ok: false, reason: "error" };
  }
}

async function postServerProgress(progress: OnboardingProgress): Promise<boolean> {
  try {
    const res = await fetch("/api/onboarding/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        pathId: progress.pathId,
        currentStepIndex: progress.currentStepIndex,
        completedStepIds: progress.completedStepIds,
        status: progress.status,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export const OnboardingContext = createContext<OnboardingContextType | null>(null);

export function OnboardingProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session, isPending } = useSafeSession();
  const userId = session?.user?.id ?? null;
  const userRole = (session?.user as { role?: string } | undefined)?.role ?? null;
  const rolePathId = roleToPathId(userRole);

  const [activePathId, setActivePathId] = useState<OnboardingPathId | null>(null);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [completedStepIds, setCompletedStepIds] = useState<string[]>([]);
  const [status, setStatus] = useState<OnboardingProgress["status"]>("in_progress");
  const [resolvedIdentityKey, setResolvedIdentityKey] = useState<string | null>(null);
  const identityKey = userId ? `user:${userId}` : "anon";
  const isResolvedForIdentity = resolvedIdentityKey === identityKey;

  // Guards against stale async loads when identity/path changes.
  const loadSeqRef = useRef(0);
  // Prevents auto re-open after the user closes in this same mounted session.
  const dismissedInSessionRef = useRef<Set<string>>(new Set());

  const isActive = activePathId !== null;
  const activePath = useMemo(
    () => (activePathId ? PATHS[activePathId] : null),
    [activePathId]
  );
  const currentStep = useMemo(
    () =>
      activePath
        ? activePath.steps[
            Math.min(currentStepIndex, Math.max(activePath.steps.length - 1, 0))
          ] ?? null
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

  const persist = useCallback(
    async (next: OnboardingProgress, identity: { userId: string | null }) => {
      if (identity.userId) {
        // Save locally per account first as a resilience fallback (never used across accounts).
        writeUserLocalProgress(identity.userId, next);
        await postServerProgress(next);
      } else {
        writeLocalProgress(next);
      }
    },
    []
  );

  // Resolve initial onboarding state for the current identity.
  useEffect(() => {
    if (isPending) return;

    const seq = ++loadSeqRef.current;
    let cancelled = false;

    async function resolve() {
      // Reset visible state when identity changes.
      setActivePathId(null);
      setCurrentStepIndex(0);
      setCompletedStepIds([]);
      setStatus("in_progress");

      // Public (non authenticated): restore previous onboarding progress if any.
      if (!userId) {
        const localProgress = readLocalProgress();
        if (localProgress) {
          setActivePathId(localProgress.pathId);
          setCurrentStepIndex(localProgress.currentStepIndex);
          setCompletedStepIds(localProgress.completedStepIds);
          setStatus(localProgress.status);
        }
        if (!cancelled && seq === loadSeqRef.current) {
          setResolvedIdentityKey(identityKey);
        }
        return;
      }

      // Authenticated: only for known dashboard roles.
      const pathId = rolePathId;
      if (!pathId) {
        if (!cancelled && seq === loadSeqRef.current) {
          setResolvedIdentityKey(identityKey);
        }
        return;
      }

      const serverResult = await fetchServerProgress(pathId);
      if (cancelled || seq !== loadSeqRef.current) return;

      const localProgress = readUserLocalProgress(userId, pathId);
      const serverProgress = serverResult.ok ? serverResult.progress : null;

      // On transient server error, do not guess: use only this account's local cache (if any).
      // Never auto-show when we cannot confirm server state.
      if (!serverResult.ok) {
        if (
          localProgress &&
          localProgress.status === "in_progress" &&
          !dismissedInSessionRef.current.has(`${userId}:${pathId}`)
        ) {
          const maxIndex = Math.max(PATHS[pathId].steps.length - 1, 0);
          setActivePathId(pathId);
          setCurrentStepIndex(Math.min(localProgress.currentStepIndex, maxIndex));
          setCompletedStepIds(localProgress.completedStepIds);
          setStatus("in_progress");
        }
        setResolvedIdentityKey(identityKey);
        return;
      }

      const chosen = serverProgress ?? localProgress;

      if (chosen) {
        // If server is missing but local has a terminal choice, sync it up.
        if (!serverProgress && (chosen.status === "completed" || chosen.status === "dismissed")) {
          void postServerProgress(chosen);
        }
        if (
          chosen.status === "in_progress" &&
          !dismissedInSessionRef.current.has(`${userId}:${pathId}`)
        ) {
          const maxIndex = Math.max(PATHS[pathId].steps.length - 1, 0);
          setActivePathId(pathId);
          setCurrentStepIndex(Math.min(chosen.currentStepIndex, maxIndex));
          setCompletedStepIds(chosen.completedStepIds);
          setStatus("in_progress");
          // Persist resolved in-progress state so reloads keep position.
          writeUserLocalProgress(userId, { ...chosen, pathId });
        }
        // completed/dismissed: keep hidden.
        setResolvedIdentityKey(identityKey);
        return;
      }

      // No record yet: show onboarding once for this account.
      if (!dismissedInSessionRef.current.has(`${userId}:${pathId}`)) {
        const initial: OnboardingProgress = {
          pathId,
          currentStepIndex: 0,
          completedStepIds: [],
          status: "in_progress",
        };
        setActivePathId(pathId);
        setCurrentStepIndex(0);
        setCompletedStepIds([]);
        setStatus("in_progress");
        writeUserLocalProgress(userId, initial);
        void postServerProgress(initial);
      }
      setResolvedIdentityKey(identityKey);
    }

    void resolve();
    return () => {
      cancelled = true;
    };
  }, [identityKey, isPending, rolePathId, userId]);

  const isCompleted = useCallback(
    (stepId: string) => completedStepIds.includes(stepId),
    [completedStepIds]
  );

  const start = useCallback(
    (pathId: OnboardingPathId) => {
      if (!isPathId(pathId)) return;
      if (userId && rolePathId && pathId !== rolePathId) {
        // Never start a path that does not match the authenticated role.
        return;
      }
      dismissedInSessionRef.current.delete(`${userId ?? "anon"}:${pathId}`);
      const next: OnboardingProgress = {
        pathId,
        currentStepIndex: 0,
        completedStepIds: [],
        status: "in_progress",
      };
      setActivePathId(pathId);
      setCurrentStepIndex(0);
      setCompletedStepIds([]);
      setStatus("in_progress");
      void persist(next, { userId });
    },
    [persist, rolePathId, userId]
  );

  const next = useCallback(() => {
    if (!activePath || !activePathId) return;
    const currentStepId = activePath.steps[currentStepIndex]?.id;
    const newCompleted =
      currentStepId && !completedStepIds.includes(currentStepId)
        ? [...completedStepIds, currentStepId]
        : completedStepIds;

    const nextIndex = currentStepIndex + 1;
    if (nextIndex >= activePath.steps.length) {
      const finalProgress: OnboardingProgress = {
        pathId: activePathId,
        currentStepIndex: Math.max(activePath.steps.length - 1, 0),
        completedStepIds: newCompleted,
        status: "completed",
      };
      setCompletedStepIds(newCompleted);
      setCurrentStepIndex(finalProgress.currentStepIndex);
      setStatus("completed");
      setActivePathId(null);
      void persist(finalProgress, { userId });
      return;
    }

    const nextProgress: OnboardingProgress = {
      pathId: activePathId,
      currentStepIndex: nextIndex,
      completedStepIds: newCompleted,
      status: "in_progress",
    };
    setCurrentStepIndex(nextIndex);
    setCompletedStepIds(newCompleted);
    setStatus("in_progress");
    void persist(nextProgress, { userId });
  }, [activePath, activePathId, completedStepIds, currentStepIndex, persist, userId]);

  const previous = useCallback(() => {
    if (!activePathId || !activePath) return;
    if (currentStepIndex <= 0) return;
    const nextIndex = currentStepIndex - 1;
    setCurrentStepIndex(nextIndex);
    const nextProgress: OnboardingProgress = {
      pathId: activePathId,
      currentStepIndex: nextIndex,
      completedStepIds,
      status: "in_progress",
    };
    void persist(nextProgress, { userId });
  }, [activePath, activePathId, completedStepIds, currentStepIndex, persist, userId]);

  const skip = useCallback(() => {
    if (!activePathId) return;
    dismissedInSessionRef.current.add(`${userId ?? "anon"}:${activePathId}`);
    const nextProgress: OnboardingProgress = {
      pathId: activePathId,
      currentStepIndex,
      completedStepIds,
      status: "dismissed",
    };
    setStatus("dismissed");
    setActivePathId(null);
    void persist(nextProgress, { userId });
  }, [activePathId, completedStepIds, currentStepIndex, persist, userId]);

  const finish = useCallback(() => {
    if (!activePathId) return;
    dismissedInSessionRef.current.add(`${userId ?? "anon"}:${activePathId}`);
    const finalStepIndex = activePath
      ? Math.max(activePath.steps.length - 1, 0)
      : currentStepIndex;
    const allStepIds = activePath ? activePath.steps.map((s) => s.id) : completedStepIds;
    const mergedCompleted = Array.from(new Set([...completedStepIds, ...allStepIds]));
    const nextProgress: OnboardingProgress = {
      pathId: activePathId,
      currentStepIndex: finalStepIndex,
      completedStepIds: mergedCompleted,
      status: "completed",
    };
    setStatus("completed");
    setCompletedStepIds(mergedCompleted);
    setCurrentStepIndex(finalStepIndex);
    setActivePathId(null);
    void persist(nextProgress, { userId });
  }, [activePath, activePathId, completedStepIds, currentStepIndex, persist, userId]);

  const reset = useCallback(
    (pathId: OnboardingPathId) => {
      if (!isPathId(pathId)) return;
      if (userId && rolePathId && pathId !== rolePathId) return;
      dismissedInSessionRef.current.delete(`${userId ?? "anon"}:${pathId}`);
      setCurrentStepIndex(0);
      setCompletedStepIds([]);
      setStatus("in_progress");
      setActivePathId(pathId);

      if (userId) {
        try {
          const raw = localStorage.getItem(USER_STORAGE_KEY);
          if (raw) {
            const data = JSON.parse(raw) as Record<string, unknown>;
            const userData = data[userId];
            if (userData && typeof userData === "object") {
              delete (userData as Record<string, unknown>)[pathId];
              data[userId] = userData;
              localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data));
            }
          }
        } catch {
          // silent
        }
        void fetch("/api/onboarding/reset", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          credentials: "same-origin",
          body: JSON.stringify({ pathId }),
        }).catch(() => undefined);
      } else {
        // no-op (public path not auto-used)
      }
    },
    [rolePathId, userId]
  );

  const goToStep = useCallback(
    (index: number) => {
      if (!activePathId) return;
      const max = Math.max(totalSteps - 1, 0);
      const nextIndex = Math.min(Math.max(index, 0), max);
      setCurrentStepIndex(nextIndex);
      const nextProgress: OnboardingProgress = {
        pathId: activePathId,
        currentStepIndex: nextIndex,
        completedStepIds,
        status: "in_progress",
      };
      void persist(nextProgress, { userId });
    },
    [activePathId, completedStepIds, persist, totalSteps, userId]
  );

  // Avoid rendering stale active state during identity switch.
  const effectiveIsActive =
    isActive &&
    isResolvedForIdentity &&
    (!userId || (rolePathId !== null && activePathId === rolePathId));

  const value: OnboardingContextType = {
    activePath: effectiveIsActive ? activePath : null,
    currentStep: effectiveIsActive ? currentStep : null,
    currentStepIndex: effectiveIsActive ? currentStepIndex : 0,
    totalSteps: effectiveIsActive ? totalSteps : 0,
    progress: effectiveIsActive ? progress : null,
    isActive: effectiveIsActive,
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
