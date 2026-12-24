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
  OnboardingStepStatus,
} from "./onboarding-types";
import { CLIENT_ONBOARDING_PATH } from "./paths/client-path";
import { ADMIN_ONBOARDING_PATH } from "./paths/admin-path";
import { PUBLIC_ONBOARDING_PATH } from "./paths/public-path";
import { VENDOR_ONBOARDING_PATH } from "./paths/vendor-path";
import { COLLABORATEUR_ONBOARDING_PATH } from "./paths/collaborateur-path";

const STORAGE_KEY = "gazpoints_onboarding_public";

const TERMINAL_STATUSES: OnboardingStepStatus[] = [
  "completed",
  "dismissed",
  "closed",
];

function isPathId(value: unknown): value is OnboardingPathId {
  return [
    "public",
    "client",
    "vendor",
    "admin",
    "collaborateur",
  ].includes(value as string);
}

function isTerminalStatus(value: unknown): value is OnboardingStepStatus {
  return TERMINAL_STATUSES.includes(value as OnboardingStepStatus);
}

/**
 * Mappe un rôle utilisateur vers l'identifiant de parcours onboarding.
 * Retourne null si le rôle n'a pas de parcours dédié.
 */
function roleToPathId(role: string | null | undefined): OnboardingPathId | null {
  if (!role) return null;
  if (role === "admin") return "admin";
  if (role === "collaborateur") return "collaborateur";
  if (role === "vendor") return "vendor";
  if (role === "client") return "client";
  return null;
}

// ---------------------------------------------------------------------------
// Persistance publique (visiteur non authentifié) — localStorage uniquement
// ---------------------------------------------------------------------------

function readPublicProgress(): OnboardingProgress | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Record<string, unknown>;
    const p = data as Record<string, unknown>;
    const status = p.status;
    if (!isTerminalStatus(status) && status !== "in_progress" && status !== "not_started")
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
      status: (status as OnboardingStepStatus),
    };
  } catch {
    return null;
  }
}

function writePublicProgress(progress: OnboardingProgress): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        pathId: progress.pathId,
        currentStepIndex: progress.currentStepIndex,
        completedStepIds: progress.completedStepIds,
        status: progress.status,
      }),
    );
  } catch {
    // silent
  }
}

// ---------------------------------------------------------------------------
// Persistance utilisateur authentifié — API serveur (DB) + fallback localStorage
// ---------------------------------------------------------------------------

const USER_STORAGE_KEY = "gazpoints_onboarding_user";

function readUserLocalProgress(
  userId: string,
  pathId: OnboardingPathId,
): OnboardingProgress | null {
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
    if (!isTerminalStatus(status) && status !== "in_progress" && status !== "not_started")
      return null;
    return {
      pathId,
      currentStepIndex:
        typeof p.currentStepIndex === "number" && p.currentStepIndex >= 0
          ? p.currentStepIndex
          : 0,
      completedStepIds: Array.isArray(p.completedStepIds)
        ? p.completedStepIds.filter((id): id is string => typeof id === "string")
        : [],
      status: (status as OnboardingStepStatus),
    };
  } catch {
    return null;
  }
}

function writeUserLocalProgress(
  userId: string,
  progress: OnboardingProgress,
): void {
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

function clearUserLocalProgress(userId: string, pathId: OnboardingPathId): void {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw) as Record<string, unknown>;
    const userData = data[userId];
    if (userData && typeof userData === "object") {
      delete (userData as Record<string, unknown>)[pathId];
      data[userId] = userData;
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data));
    }
  } catch {
    // silent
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

    // Contrat explicite : pas de ligne pour ce compte/parcours.
    if (data.found === false) {
      return { ok: false, reason: "not_found" };
    }

    const status = data.status;
    if (
      !isTerminalStatus(status) &&
      status !== "in_progress" &&
      status !== "not_started"
    ) {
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
        status: (status as OnboardingStepStatus),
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

// ---------------------------------------------------------------------------
// Contexte React
// ---------------------------------------------------------------------------

export const OnboardingContext = createContext<OnboardingContextType | null>(null);

const PATHS: Record<OnboardingPathId, OnboardingPath> = {
  public: PUBLIC_ONBOARDING_PATH,
  client: CLIENT_ONBOARDING_PATH,
  vendor: VENDOR_ONBOARDING_PATH,
  admin: ADMIN_ONBOARDING_PATH,
  collaborateur: COLLABORATEUR_ONBOARDING_PATH,
};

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
  // Prevents auto re-open after the user closes/dismisses in this same mounted session.
  const sessionActionRef = useRef<Set<string>>(new Set());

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
        writeUserLocalProgress(identity.userId, next);
        await postServerProgress(next);
      } else {
        writePublicProgress(next);
      }
    },
    []
  );

  // Résolution de l'état initial pour l'identité courante.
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

      // Public (non authentifié) : restauration depuis localStorage.
      if (!userId) {
        const localProgress = readPublicProgress();
        if (localProgress) {
          // Ne pas réafficher automatiquement si l'état est terminal.
          if (
            localProgress.status === "in_progress" &&
            !sessionActionRef.current.has(`anon:${localProgress.pathId}`)
          ) {
            setActivePathId(localProgress.pathId);
            setCurrentStepIndex(
              Math.min(
                localProgress.currentStepIndex,
                Math.max(PUBLIC_ONBOARDING_PATH.steps.length - 1, 0)
              )
            );
            setCompletedStepIds(localProgress.completedStepIds);
            setStatus(localProgress.status);
          }
        }
        if (!cancelled && seq === loadSeqRef.current) {
          setResolvedIdentityKey(identityKey);
        }
        return;
      }

      // Authentifié : uniquement pour les rôles connus avec un parcours dédié.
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

      // Serveur joignable et ligne trouvée (ou état local terminal à remonter).
      if (serverResult.ok) {
        const serverProgress = serverResult.progress;
        const chosen = serverProgress ?? localProgress;

        if (chosen) {
          // Si le serveur manque mais que le local a un choix terminal, le remonter.
          if (
            !serverProgress &&
            (chosen.status === "completed" ||
              chosen.status === "dismissed" ||
              chosen.status === "closed")
          ) {
            void postServerProgress(chosen);
          }
          if (
            chosen.status === "in_progress" &&
            !sessionActionRef.current.has(`${userId}:${pathId}`)
          ) {
            const maxIndex = Math.max(PATHS[pathId].steps.length - 1, 0);
            setActivePathId(pathId);
            setCurrentStepIndex(Math.min(chosen.currentStepIndex, maxIndex));
            setCompletedStepIds(chosen.completedStepIds);
            setStatus("in_progress");
            writeUserLocalProgress(userId, { ...chosen, pathId });
          }
          // completed / dismissed / closed : reste masqué.
          setResolvedIdentityKey(identityKey);
          return;
        }

        // Aucun enregistrement serveur ni local : afficher une fois pour ce compte.
        if (!sessionActionRef.current.has(`${userId}:${pathId}`)) {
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
        return;
      }

      // serverResult.ok === false
      if (serverResult.reason === "error") {
        // Erreur serveur temporaire : n'utiliser que le cache local de ce compte.
        if (
          localProgress &&
          localProgress.status === "in_progress" &&
          !sessionActionRef.current.has(`${userId}:${pathId}`)
        ) {
          const maxIndex = Math.max(PATHS[pathId].steps.length - 1, 0);
          setActivePathId(pathId);
          setCurrentStepIndex(Math.min(localProgress.currentStepIndex, maxIndex));
          setCompletedStepIds(localProgress.completedStepIds);
          setStatus("in_progress");
        }
      }
      // reason === "not_found" : aucun enregistrement, ce n'est pas une erreur ->
      // on tombe dans l'affichage initial ci-dessous.

      // Aucun enregistrement : afficher l'onboarding une fois pour ce compte.
      if (!sessionActionRef.current.has(`${userId}:${pathId}`)) {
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
      // Le guide public est toujours accessible, même pour un utilisateur
      // authentifié (il visite le site public).
      if (pathId !== "public" && userId && rolePathId && pathId !== rolePathId) {
        // Un utilisateur authentifié ne peut démarrer que le parcours de son propre rôle.
        return;
      }
      sessionActionRef.current.delete(`${userId ?? "anon"}:${pathId}`);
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
      sessionActionRef.current.add(`${userId ?? "anon"}:${activePathId}`);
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
    sessionActionRef.current.add(`${userId ?? "anon"}:${activePathId}`);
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

  const close = useCallback(() => {
    if (!activePathId) return;
    sessionActionRef.current.add(`${userId ?? "anon"}:${activePathId}`);
    const nextProgress: OnboardingProgress = {
      pathId: activePathId,
      currentStepIndex,
      completedStepIds,
      status: "closed",
    };
    setStatus("closed");
    setActivePathId(null);
    void persist(nextProgress, { userId });
  }, [activePathId, completedStepIds, currentStepIndex, persist, userId]);

  const finish = useCallback(() => {
    if (!activePathId) return;
    sessionActionRef.current.add(`${userId ?? "anon"}:${activePathId}`);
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
      sessionActionRef.current.delete(`${userId ?? "anon"}:${pathId}`);
      setCurrentStepIndex(0);
      setCompletedStepIds([]);
      setStatus("in_progress");
      setActivePathId(pathId);

      if (userId) {
        clearUserLocalProgress(userId, pathId);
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
        writePublicProgress({
          pathId,
          currentStepIndex: 0,
          completedStepIds: [],
          status: "in_progress",
        });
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

  // Évite de rendre un état actif obsolète lors d'un changement d'identité.
  const effectiveIsActive =
    isActive &&
    isResolvedForIdentity &&
    (!userId ||
      (rolePathId !== null && activePathId === rolePathId));

  const value: OnboardingContextType = {
    activePath: effectiveIsActive ? activePath : null,
    currentStep: effectiveIsActive ? currentStep : null,
    currentStepIndex: effectiveIsActive ? currentStepIndex : 0,
    totalSteps: effectiveIsActive ? totalSteps : 0,
    progress: effectiveIsActive ? progress : null,
    isActive: effectiveIsActive,
    activePathId: effectiveIsActive ? activePathId : null,
    start,
    next,
    previous,
    skip,
    finish,
    close,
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
