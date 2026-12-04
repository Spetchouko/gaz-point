"use client";

import { useEffect, useState, useRef } from "react";
import { db } from "@/db";
import { vendorSubscription, vendorPromoAccess } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { useSafeSession } from "./auth-session";

type VendorPromoStatus = "active" | "revoked" | "expired" | "none";
type VendorSubscriptionStatus = "active" | "inactive" | "past_due" | "cancelled" | "missing";

interface VendorAccessInfo {
  hasAccess: boolean;
  accessSource: "subscription" | "promo" | "none";
  subscriptionStatus: VendorSubscriptionStatus;
  promoStatus: VendorPromoStatus;
  subscriptionEndDate?: string;
  promoEndDate?: string;
}

/**
 * Hook centralisé pour déterminer l'accès vendeur.
 * Vérifie si le vendeur a un abonnement actif OU un accès promotionnel actif.
 */
export function useVendorAccess() {
  const { data: session } = useSafeSession();
  const user = session?.user ?? null;
  const [subscriptionStatus, setSubscriptionStatus] = useState<VendorSubscriptionStatus>("missing");
  const [promoStatus, setPromoStatus] = useState<VendorPromoStatus>("none");
  const [accessSource, setAccessSource] = useState<"subscription" | "promo" | "none">("none");
  const [subscriptionEndDate, setSubscriptionEndDate] = useState<string | undefined>(undefined);
  const [promoEndDate, setPromoEndDate] = useState<string | undefined>(undefined);
  const refetchRef = useRef<number>(0);

  // Initial fetch + periodic refresh every 30s
  const refreshIntervalRef = useRef<number>(undefined);

  const fetchVendorAccess = async () => {
    if (!user?.id) {
      setSubscriptionStatus("missing");
      setPromoStatus("none");
      setAccessSource("none");
      setSubscriptionEndDate(undefined);
      setPromoEndDate(undefined);
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current);
        refreshIntervalRef.current = 0;
      }
      return;
    }

    try {
      // 1. Vérifier l'abonnement
      const [sub] = await db
        .select({
          status: vendorSubscription.status,
          currentPeriodEnd: vendorSubscription.currentPeriodEnd,
        })
        .from(vendorSubscription)
        .where(eq(vendorSubscription.vendorId, user.id))
        .limit(1);

      if (sub) {
        const periodEnd = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : null;
        const now = new Date();
        let status: VendorSubscriptionStatus = "inactive";

        if (periodEnd && periodEnd > now) {
          status = "active";
        } else if (periodEnd && periodEnd <= now) {
          status = "past_due";
        } else {
          status = sub.status === "cancelled" ? "cancelled" : "inactive";
        }

        setSubscriptionStatus(status);
        setSubscriptionEndDate(periodEnd?.toISOString());

        // Days remaining calculation
        const daysRemaining = periodEnd ? Math.ceil((periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : null;
        // If active and <= 7 days, show warning later
      } else {
        setSubscriptionStatus("missing");
        setSubscriptionEndDate(undefined);
      }

      // 2. Vérifier l'accès promotionnel actif
      // Récupère le statut promo depuis la base de données
      const now = new Date();
      const [promo] = await db
        .select({
          periodEnd: vendorPromoAccess.periodEnd,
          status: vendorPromoAccess.status,
        })
        .from(vendorPromoAccess)
        .where(
          and(
            eq(vendorPromoAccess.vendorId, user.id),
            eq(vendorPromoAccess.status, "active")
          )
        )
        .orderBy(vendorPromoAccess.periodEnd)
        .limit(1);

      if (promo) {
        const periodEnd = promo.periodEnd ? new Date(promo.periodEnd) : null;
        const promoActive = periodEnd && periodEnd > now;
        setPromoStatus(promoActive ? "active" : "expired");
        setPromoEndDate(periodEnd?.toISOString());
      } else {
        setPromoStatus("none");
        setPromoEndDate(undefined);
      }

      // Déduire le source d'accès
      if (subscriptionStatus === "active") {
        setAccessSource("subscription");
      } else if (promoStatus === "active") {
        setAccessSource("promo");
      } else {
        setAccessSource("none");
      }
    } catch (err) {
      console.error("[useVendorAccess] Erreur:", err);
      setSubscriptionStatus("missing");
      setPromoStatus("none");
      setAccessSource("none");
      setSubscriptionEndDate(undefined);
      setPromoEndDate(undefined);
    }
  };

  // Initial fetch
  useEffect(() => {
    fetchVendorAccess();
    
    // Refresh all les 30 secondes
    refreshIntervalRef.current = window.setInterval(fetchVendorAccess, 30000);
    
    return () => {
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current);
        refreshIntervalRef.current = 0;
      }
    };
  }, [user?.id]);

  // Déduire le source d'accès
  useEffect(() => {
    if (subscriptionStatus === "active") {
      setAccessSource("subscription");
    } else if (promoStatus === "active") {
      setAccessSource("promo");
    } else {
      setAccessSource("none");
    }
  }, [subscriptionStatus, promoStatus]);

  const hasAccess = subscriptionStatus === "active" || promoStatus === "active";

  return {
    hasAccess,
    accessSource,
    subscriptionStatus,
    promoStatus,
    subscriptionEndDate,
    promoEndDate,
    refetch: fetchVendorAccess,
  };
}