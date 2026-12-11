"use client";

import { useCallback, useEffect, useState } from "react";
import { useSafeSession } from "./auth-session";
import {
  UNKNOWN_VENDOR_SUBSCRIPTION_DISPLAY,
  type VendorSubscriptionDisplay,
} from "@/lib/vendor-subscription-display";

type VendorPromoStatus = "active" | "revoked" | "expired" | "none";
type VendorSubscriptionStatus =
  | "active"
  | "inactive"
  | "past_due"
  | "cancelled"
  | "missing";

interface VendorAccessInfo {
  hasAccess: boolean;
  accessSource: "subscription" | "promo" | "none";
  subscriptionStatus: VendorSubscriptionStatus;
  promoStatus: VendorPromoStatus;
  subscriptionEndDate?: string;
  promoEndDate?: string;
  /** Situation réelle unique résolue côté serveur. En erreur de lecture,
   * elle vaut `unknown` : aucun message d'abonnement ne doit être déduit
   * des anciens champs dans ce cas. */
  display: VendorSubscriptionDisplay;
  loading: boolean;
  loadError: boolean;
}

interface VendorSubscriptionStatusResponse {
  hasAccess: boolean;
  accessSource: "subscription" | "promo" | "none";
  subscription: {
    status: VendorSubscriptionStatus;
    currentPeriodEnd: string | null;
  };
  promo: {
    status: string | null;
    periodEnd: string | null;
  } | null;
  display: VendorSubscriptionDisplay;
}

const UNKNOWN_INFO: VendorAccessInfo = {
  hasAccess: false,
  accessSource: "none",
  subscriptionStatus: "missing",
  promoStatus: "none",
  display: UNKNOWN_VENDOR_SUBSCRIPTION_DISPLAY,
  loading: true,
  loadError: false,
};

/**
 * Accès vendeur réel, lu depuis `/api/vendor/subscription/status`.
 *
 * Le navigateur n'interroge jamais Neon directement : la route serveur
 * applique la vérification centrale (abonnement payant OU accès
 * promotionnel, dates réelles) et répond en `no-store`. En cas d'erreur,
 * `display.kind === "unknown"` et `loadError` est vrai : le consommateur
 * ne doit alors afficher aucun statut inventé.
 */
export function useVendorAccess() {
  const { data: session } = useSafeSession();
  const userId = session?.user?.id ?? null;
  const [info, setInfo] = useState<VendorAccessInfo>(UNKNOWN_INFO);

  const fetchVendorAccess = useCallback(
    async (signal?: AbortSignal) => {
      if (!userId) {
        if (!signal?.aborted) {
          setInfo({ ...UNKNOWN_INFO, loading: false });
        }
        return;
      }

      try {
        const res = await fetch("/api/vendor/subscription/status", {
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal,
        });
        if (!res.ok) {
          throw new Error("Statut indisponible");
        }
        const data = (await res.json()) as VendorSubscriptionStatusResponse;
        if (!data?.subscription || !data?.display?.kind || signal?.aborted) {
          return;
        }

        const promoStatus: VendorPromoStatus = !data.promo
          ? "none"
          : data.promo.status === "active" ||
              data.promo.status === "revoked" ||
              data.promo.status === "expired"
            ? data.promo.status
            : data.promo.periodEnd
              ? "expired"
              : "none";

        setInfo({
          hasAccess: data.hasAccess,
          accessSource: data.accessSource,
          subscriptionStatus: data.subscription.status,
          promoStatus,
          subscriptionEndDate:
            data.display.subscriptionEndDate ??
            data.subscription.currentPeriodEnd ??
            undefined,
          promoEndDate: data.promo?.periodEnd ?? data.display.promoEndDate ?? undefined,
          display: data.display,
          loading: false,
          loadError: false,
        });
      } catch (err) {
        if (signal?.aborted) return;
        console.error("[useVendorAccess] Erreur:", err);
        setInfo({
          ...UNKNOWN_INFO,
          loading: false,
          loadError: true,
        });
      }
    },
    [userId]
  );

  useEffect(() => {
    if (!userId) {
      return;
    }
    const controller = new AbortController();
    void Promise.resolve().then(() => fetchVendorAccess(controller.signal));
    const interval = window.setInterval(() => {
      void fetchVendorAccess();
    }, 30_000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [fetchVendorAccess, userId]);

  const effectiveInfo = !userId ? { ...info, loading: false } : info;

  return {
    ...effectiveInfo,
    refetch: fetchVendorAccess,
  };
}
