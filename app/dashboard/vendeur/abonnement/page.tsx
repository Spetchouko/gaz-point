"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Loader2,
  CreditCard,
  AlertCircle,
  CheckCircle2,
  Clock,
  Shield,
  Calendar,
  DollarSign,
  Zap,
  Smartphone,
  Lock,
  ArrowLeft,
  RefreshCw,
  XCircle,
  FileText,
  ChevronRight,
  ChevronDown,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type {
  VendorSubscriptionDisplay,
  VendorSubscriptionDisplayKind,
} from "@/lib/vendor-subscription-display"
import { ManualPaymentModal } from "@/app/_components/vendor/ManualPaymentModal"
import { PaymentMethodModal } from "@/app/_components/vendor/PaymentMethodModal"
import { getDefaultManualSubscriptionConfig } from "@/lib/manual-subscription"

interface SubscriptionStatus {
  status: "active" | "inactive" | "past_due" | "cancelled" | "missing"
  currentPeriodStart?: string | null
  currentPeriodEnd: string | null
  daysRemaining: number | null
  amount: number
  currency?: string
  durationDays?: number
}

interface PromoStatus {
  status: string | null
  periodStart?: string | null
  periodEnd: string | null
  durationDays: number | null
  daysRemaining: number | null
}

interface SubscriptionStatusResponse {
  hasAccess: boolean
  accessSource: "subscription" | "promo" | "none"
  subscription: SubscriptionStatus
  promo: PromoStatus | null
  display: VendorSubscriptionDisplay
}

interface ManualSubscriptionConfig {
  mobileMoneyNumber: string
  mobileMoneyOperator: "MTN" | "ORANGE"
  beneficiaryName?: string
  whatsappNumber: string
  amount: number
  currency: string
  durationDays: number
}

interface VendorInfo {
  id: string
  name: string
  email: string
  phoneNumber: string | null
}

export default function VendorSubscriptionPage() {
  const [subscription, setSubscription] = useState<SubscriptionStatus | null>(null)
  const [promo, setPromo] = useState<PromoStatus | null>(null)
  const [display, setDisplay] = useState<VendorSubscriptionDisplay | null>(null)
  const [initialLoading, setInitialLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [paying, setPaying] = useState(false)
  const [paymentError, setPaymentError] = useState<string | null>(null)
  const [securityExpanded, setSecurityExpanded] = useState(false)
  const [manualModalOpen, setManualModalOpen] = useState(false)
  const [paymentMethodModalOpen, setPaymentMethodModalOpen] = useState(false)
  const [manualConfig, setManualConfig] = useState<ManualSubscriptionConfig | null>(null)
  const [vendorInfo, setVendorInfo] = useState<VendorInfo | null>(null)
  const [retryCount, setRetryCount] = useState(0)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [refreshErrorMessage, setRefreshErrorMessage] = useState<string | null>(null)
  const [stats, setStats] = useState({
    totalDemande: 0,
    enAttente: 0,
    validés: 0,
    refusés: 0,
    demandesManuellesEnAttente: 0,
  })

  const loadVendorInfo = useCallback(async () => {
    try {
      const res = await fetch("/api/vendor/me", {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
      if (res.ok) {
        const data = await res.json()
        setVendorInfo(data)
      }
    } catch {
      // Ignore error, will use fallback
    }
  }, [])

  const loadSubscription = useCallback(async function loadSubscription(attempt = 1, isRefresh = false) {
    const maxAttempts = 3
    const backoffMs = [500, 1500, 3000]

    try {
      const res = await fetch("/api/vendor/subscription/status", {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      const data = (await res.json()) as SubscriptionStatusResponse

      // Une réponse valide comporte toujours display.kind, même quand
      // le vendeur n'a aucun abonnement payant (kind: "none") ou seulement
      // un accès promotionnel (subscription === null, kind: "promo_active").
      // kind === "unknown" signifie que le serveur n'a pas pu déterminer
      // le statut (erreur transitoire côté serveur) : on affiche l'état
      // dégradé avec son message au lieu de considérer cela comme une
      // erreur fatale.
      if (!data?.display) {
        throw new Error("Réponse invalide du serveur")
      }

      // subscription peut être null (aucun abonnement payant) : c'est légitime.
      setSubscription(data.subscription ?? null)
      setPromo(data.promo ?? null)
      setDisplay(data.display)
      // kind === "unknown" : statut dégradé, on garde les données et on
      // affiche le message du serveur. Ce n'est PAS une erreur de chargement
      // fatale, donc on ne définit pas loadError.
      setRetryCount(0)
      setHasLoaded(true)
      setRefreshErrorMessage(null)
    } catch (err) {
      // Retry côté client avec backoff exponentiel en cas d'erreur transitoire
      // (réseau, Neon, timeout).
      if (attempt < maxAttempts) {
        setRetryCount(attempt)
        await new Promise((resolve) => setTimeout(resolve, backoffMs[attempt - 1]))
        return loadSubscription(attempt + 1, isRefresh)
      }
      // Toutes les tentatives ont échoué.
      if (isRefresh) {
        // Rechargement manuel échoué : on conserve les données précédentes et
        // on signale l'erreur de façon discrète (pas de remplacement du contenu).
        setRefreshErrorMessage(err instanceof Error ? err.message : "Échec du rechargement")
        setRefreshing(false)
        return
      }
      // Premier chargement échoué : on ne signale l'erreur que si nous n'avons
      // jamais pu afficher de statut.
      if (!hasLoaded) {
        setLoadError(true)
      }
      console.error("[vendor-subscription] loadSubscription failed:", err instanceof Error ? err.message : err)
    } finally {
      if (isRefresh) {
        setRefreshing(false)
      } else {
        setInitialLoading(false)
      }
    }
  }, [])

  const loadManualConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/vendor/subscription/manual/config", {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
      if (res.ok) {
        const data = await res.json()
        setManualConfig(data)
      } else {
        // Fallback to default config
        setManualConfig(getDefaultManualSubscriptionConfig())
      }
    } catch {
      setManualConfig(getDefaultManualSubscriptionConfig())
    }
  }, [])

  const fetchStats = useCallback(async () => {
    try {
      // Récupération du statut d'abonnement
      const statusRes = await fetch("/api/vendor/subscription/status", {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
      if (!statusRes.ok) throw new Error("Statut indisponible")
      const statusData = await statusRes.json()

      // Récupération de l'historique des paiements
      const historyRes = await fetch("/api/vendor/subscription/history", {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
      if (!historyRes.ok) throw new Error("Historique indisponible")
      const historyData = await historyRes.json()
      const payments = historyData.payments ?? []

      // Calcul des 5 statistiques synchronisées avec le tableau de paiements
      const totalDemande = payments.length
      const enAttente = payments.filter(
        (p: { status: string }) => p.status === "pending" || p.status === "processing"
      ).length
      const validés = payments.filter(
        (p: { status: string }) => p.status === "completed" || p.status === "success"
      ).length
      const refusés = payments.filter(
        (p: { status: string }) => p.status === "failed" || p.status === "cancelled" || p.status === "expired"
      ).length

      // Cinquième statistique : nombre de demandes manuelles en attente
      let demandesManuellesEnAttente = 0
      try {
        const manualRes = await fetch("/api/vendor/subscription/manual/status", {
          headers: { Accept: "application/json" },
          cache: "no-store",
        })
        if (manualRes.ok) {
          const manualData = await manualRes.json()
          // Statut "pending" = en attente de validation
          if (manualData.status === "pending") {
            demandesManuellesEnAttente = 1
          }
          // Statut "rejected" = refusé (compte aussi pour le total des refus)
          if (manualData.status === "rejected") {
            demandesManuellesEnAttente += 1
          }
        }
      } catch {
        // En cas d'erreur, on garde 0
      }

      setStats({
        totalDemande: totalDemande,
        enAttente: enAttente,
        validés: validés,
        refusés: refusés,
        demandesManuellesEnAttente: demandesManuellesEnAttente,
      })
    } catch (err) {
      console.error("[vendor-subscription] fetchStats error:", err instanceof Error ? err.message : err)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => {
      loadSubscription()
      loadManualConfig()
      loadVendorInfo()
      fetchStats()
    })
  }, [loadSubscription, loadManualConfig, loadVendorInfo, fetchStats])  /**
   * Ouvre la modale de sélection du moyen de paiement (manuel uniquement).
   */
  const handlePaySubscription = useCallback(() => {
    setPaymentMethodModalOpen(true)
  }, [])

  const handleManualSuccess = useCallback(() => {
    setManualModalOpen(false)
    void loadSubscription(1, true)
  }, [loadSubscription])

  const handleSelectManualDeposit = useCallback(() => {
    setPaymentMethodModalOpen(false)
    setManualModalOpen(true)
  }, [])

  const getStatusConfig = (kind: VendorSubscriptionDisplayKind) => {
    switch (kind) {
      case "paid_active":
        return { variant: "default" as const, icon: CheckCircle2, color: "text-success" }
      case "promo_active":
        return { variant: "outline" as const, icon: Shield, color: "text-blue-700" }
      case "paid_expired":
      case "promo_expired":
        return { variant: "destructive" as const, icon: AlertCircle, color: "text-destructive" }
      case "manual_pending":
        return { variant: "outline" as const, icon: Clock, color: "text-amber-700" }
      case "manual_rejected":
        return { variant: "outline" as const, icon: AlertCircle, color: "text-destructive" }
      case "none":
        return { variant: "outline" as const, icon: AlertCircle, color: "text-amber-700" }
      case "unknown":
      default:
        return { variant: "secondary" as const, icon: AlertCircle, color: "text-muted-foreground" }
    }
  }

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "—"
    return new Date(dateString).toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "Africa/Douala",
    })
  }

  if (initialLoading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <Loader2 className="size-8 animate-spin text-primary" aria-hidden />
        <p className="mt-3 text-sm text-muted-foreground">
          Chargement de votre abonnement…
        </p>
      </div>
    )
  }

  const displayKind: VendorSubscriptionDisplayKind = display?.kind ?? "unknown"
  const hasKnownStatus =
    !loadError && display !== null
  const statusConfig = getStatusConfig(displayKind)
  const StatusIcon = statusConfig.icon
  const isPaidActive = displayKind === "paid_active"
  const isManualPending = displayKind === "manual_pending"
  const isManualRejected = displayKind === "manual_rejected"
  const isPromoKind = displayKind === "promo_active" || displayKind === "promo_expired"
  const relevantStartDate = isPromoKind
    ? promo?.periodStart ?? null
    : subscription?.currentPeriodStart ?? null
  const relevantEndDate = isPromoKind
    ? promo?.periodEnd ?? display?.promoEndDate ?? null
    : subscription?.currentPeriodEnd ?? display?.subscriptionEndDate ?? null
  const relevantDurationDays = isPromoKind
    ? promo?.durationDays ?? null
    : subscription?.durationDays ?? 30
  const endDateLabel =
    displayKind === "paid_active"
      ? "Expire le"
      : displayKind === "paid_expired"
        ? "Expiré le"
        : displayKind === "promo_active"
          ? "Fin de l'accès gratuit"
          : displayKind === "promo_expired"
            ? "Accès promotionnel expiré le"
            : "Date de fin"

  return (
    <div className="w-full space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="space-y-2 text-center">
        <div className="mx-auto mb-3 flex size-12 sm:size-16 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <CreditCard className="size-6 sm:size-8" aria-hidden />
        </div>
        <h1 className="text-2xl font-bold tracking-tight break-words text-balance sm:text-3xl">
          Abonnement Vendeur GazPoints
        </h1>
        <p className="text-sm text-muted-foreground break-words sm:text-base">
          Gérez votre abonnement pour accéder au tableau de bord vendeur
        </p>
      </div>

      {/* Cartes statistiques synchronisées */}
      <Card className="w-full min-w-0 shadow-sm border-border/50 mt-4">
        <CardHeader className="grid-cols-1 pb-2 min-w-0">
          <div className="flex w-full min-w-0 flex-col gap-3">
            <div className="flex w-full min-w-0 items-start gap-2.5">
              {/* Card 1: Total demandé */}
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <Loader2 className="size-4 text-primary" aria-hidden />
              </div>
              <span className="min-w-0 flex-1 break-words text-xs font-medium text-foreground sm:text-sm">Total demandé</span>
            </div>
            <div id="stat-total" className="mt-2 text-2xl font-bold tabular-nums text-foreground">
              {stats.totalDemande}
            </div>
            {/* Card 2: Paiements en attente */}
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
              <Loader2 className="size-4 text-primary" aria-hidden />
            </div>
            <span className="min-w-0 flex-1 break-words text-xs font-medium text-foreground sm:text-sm">Paiements en attente</span>
            <div id="stat-en-attente" className="mt-2 text-2xl font-bold tabular-nums text-foreground">
              {stats.enAttente}
            </div>
            {/* Card 3: Paiements validés */}
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
              <Loader2 className="size-4 text-primary" aria-hidden />
            </div>
            <span className="min-w-0 flex-1 break-words text-xs font-medium text-foreground sm:text-sm">Paiements validés</span>
            <div id="stat-validés" className="mt-2 text-2xl font-bold tabular-nums text-foreground">
              {stats.validés}
            </div>
            {/* Card 4: Paiements refusés */}
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
              <Loader2 className="size-4 text-primary" aria-hidden />
            </div>
            <span className="min-w-0 flex-1 break-words text-xs font-medium text-foreground sm:text-sm">Paiements refusés</span>
            <div id="stat-refusés" className="mt-2 text-2xl font-bold tabular-nums text-foreground">
              {stats.refusés}
            </div>
            {/* Card 5: Demandes manuelles en attente */}
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
              <Loader2 className="size-4 text-primary" aria-hidden />
            </div>
            <span className="min-w-0 flex-1 break-words text-xs font-medium text-foreground sm:text-sm">Demandes manuelles en attente</span>
            <div id="stat-manuelles" className="mt-2 text-2xl font-bold tabular-nums text-foreground">
              {stats.demandesManuellesEnAttente}
            </div>
          </div>
        </CardHeader>
        <CardContent className="min-w-0 space-y-3">
          <p className="text-sm text-muted-foreground">
            Les chiffres ci-dessous sont synchronisés avec vos demandes de paiement réelles.
          </p>
        </CardContent>
      </Card>

      {/* Subscription Status Card — Reorganized */}
      <Card className="w-full min-w-0 shadow-sm border-border/50">
        <CardHeader className="grid-cols-1 pb-4 min-w-0">
          <div className="flex w-full min-w-0 flex-col gap-3">
            <div className="flex w-full min-w-0 flex-col items-start gap-2">
              <div className="flex w-full min-w-0 items-start gap-2.5">
                <StatusIcon
                  className={cn("mt-0.5 size-5 shrink-0", statusConfig.color)}
                  aria-hidden
                />
                <CardTitle className="min-w-0 flex-1 break-words text-lg leading-snug [overflow-wrap:anywhere] sm:text-xl">
                  Statut de l’abonnement
                </CardTitle>
              </div>
              <Badge
                variant={statusConfig.variant}
                className={cn(
                  statusConfig.color,
                  "mt-1 h-auto w-fit max-w-full shrink whitespace-normal break-words px-3 py-1 text-left text-xs leading-snug [overflow-wrap:anywhere] sm:text-sm"
                )}
              >
                {hasKnownStatus ? display.title : "Statut indisponible"}
              </Badge>
            </div>
            <CardDescription className="text-sm leading-snug break-words [overflow-wrap:anywhere]">
              Informations détaillées sur votre abonnement vendeur
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="min-w-0 space-y-5 sm:space-y-6">
          {loadError && !hasLoaded && !refreshing ? (
            <div
              className="flex min-w-0 flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-start sm:gap-4"
              role="alert"
            >
              <AlertCircle className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
              <div className="min-w-0 flex-1 text-sm break-words">
                <p className="font-medium text-amber-800">Statut indisponible</p>
                <p className="mt-1 text-amber-700">
                  Nous n’avons pas pu récupérer votre statut réel pour le moment.
                  Aucune situation n’est présumée : réessayez dans un instant pour
                  afficher votre abonnement ou votre accès promotionnel.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                className="h-auto min-h-9 w-full gap-2 whitespace-normal py-2 sm:w-auto"
                disabled={refreshing}
                onClick={() => {
                  setRefreshing(true)
                  void loadSubscription(1, true)
                }}
              >
                {refreshing ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                Réessayer
              </Button>
            </div>
          ) : (
            <>
              {refreshErrorMessage && (
                <div
                  className="flex min-w-0 items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3"
                  role="alert"
                >
                  <AlertCircle className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
                  <div className="min-w-0 flex-1 text-sm break-words">
                    <p className="mb-1 font-medium text-amber-800">
                      Rechargement échoué
                    </p>
                    <p className="text-amber-700">{refreshErrorMessage}</p>
                  </div>
                </div>
              )}
              {/* Main Info Grid */}
            <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              {/* Price — masqué pour un accès promotionnel (aucun paiement) */}
              {!isPromoKind && (
                <div className="min-w-0 rounded-xl bg-muted/30 p-3.5 sm:p-4 border border-border/50">
                  <div className="mb-1 flex items-start gap-2 text-xs sm:text-sm text-muted-foreground">
                    <DollarSign className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 break-words">Prix mensuel</span>
                  </div>
                  <p className="text-xl font-bold tabular-nums text-foreground break-words sm:text-2xl">
                    {(subscription?.amount ?? 5000).toLocaleString("fr-FR")} FCFA
                  </p>
                </div>
              )}

              {/* Duration */}
              <div className="min-w-0 rounded-xl bg-muted/30 p-3.5 sm:p-4 border border-border/50">
                <div className="mb-1 flex items-start gap-2 text-xs sm:text-sm text-muted-foreground">
                  <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 break-words">Durée</span>
                </div>
                <p className="text-xl font-bold tabular-nums text-foreground break-words sm:text-2xl">
                  {relevantDurationDays ? `${relevantDurationDays} jours` : "—"}
                </p>
              </div>

              {/* Start Date */}
              {relevantStartDate && (
                <div className="min-w-0 rounded-xl bg-muted/30 p-3.5 sm:p-4 border border-border/50">
                  <div className="mb-1 flex items-start gap-2 text-xs sm:text-sm text-muted-foreground">
                    <Calendar className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 break-words">Date de début</span>
                  </div>
                  <p className="text-lg font-bold tabular-nums text-foreground break-words sm:text-xl">
                    {formatDate(relevantStartDate)}
                  </p>
                </div>
              )}

              {/* Expiry Date */}
              {relevantEndDate && (
                <div className="min-w-0 rounded-xl bg-muted/30 p-3.5 sm:p-4 border border-border/50">
                  <div className="mb-1 flex items-start gap-2 text-xs sm:text-sm text-muted-foreground">
                    <Calendar className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 break-words">{endDateLabel}</span>
                  </div>
                  <p className="text-lg font-bold tabular-nums text-foreground break-words sm:text-xl">
                    {formatDate(relevantEndDate)}
                  </p>
                </div>
              )}

              {/* Days Remaining - full width on mobile */}
              {(() => {
                const days = display?.daysRemaining ?? null
                if (days === null || days < 0) return null
                return (
                  <div className="min-w-0 sm:col-span-2 lg:col-span-1 rounded-xl bg-primary/5 p-3.5 sm:p-4 border border-primary/10">
                    <div className="mb-1 flex items-start gap-2 text-xs sm:text-sm text-primary">
                      <Zap className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <span className="min-w-0 break-words">Jours restants</span>
                    </div>
                    <p className="text-2xl font-bold tabular-nums text-primary break-words sm:text-3xl">
                      {days}
                      <span className="ml-1 text-base font-normal text-muted-foreground sm:text-lg">jour{days > 1 ? "s" : ""}</span>
                    </p>
                  </div>
                )
              })()}

              {/* Barre de progression de validité — abonnement payé uniquement */}
              {isPaidActive && subscription?.currentPeriodStart && subscription?.currentPeriodEnd && (
                <div className="col-span-full min-w-0 rounded-xl bg-muted/30 p-3.5 sm:p-4 border border-border/50">
                  <div className="mb-2 flex items-start gap-2 text-xs sm:text-sm text-muted-foreground">
                    <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 break-words">Progression de validité</span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-muted">
                    <div
                      className="h-3 rounded-full bg-primary transition-all duration-300"
                      style={{
                        width: Math.max(0, Math.min(100, (100 * (display?.daysRemaining ?? 30)) / 30)),
                      }}
                    />
                  </div>
                  <p className="mt-2 text-xs sm:text-sm text-muted-foreground break-words">
                    Votre abonnement payé est valide pendant 30 jours. La barre indique la part restante de validité.
                  </p>
                </div>
              )}

              {/* Manual Pending Status */}
              {isManualPending && manualConfig && (
                <div className="col-span-full min-w-0 rounded-xl bg-amber/5 p-3.5 sm:p-4 border border-amber/20">
                  <div className="mb-2 flex items-start gap-2 text-xs sm:text-sm text-amber-800">
                    <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 font-medium break-words">Paiement en cours de validation</span>
                  </div>
                  <div className="space-y-1 text-xs sm:text-sm text-amber-700 break-words">
                    <p>Votre demande a été soumise et attend la validation de notre équipe.</p>
                    <p>Montant : {manualConfig.amount.toLocaleString("fr-FR")} {manualConfig.currency}</p>
                    <p>Date de soumission : {formatDate(display?.subscriptionEndDate ?? null)}</p>
                  </div>
                </div>
              )}

              {/* Manual Rejected Status */}
              {isManualRejected && (
                <div className="col-span-full min-w-0 rounded-xl bg-destructive/5 p-3.5 sm:p-4 border border-destructive/20">
                  <div className="mb-2 flex items-start gap-2 text-xs sm:text-sm text-destructive">
                    <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 font-medium break-words">Demande refusée</span>
                  </div>
                  <p className="text-xs sm:text-sm text-destructive/80 break-words">
                    Votre précédente demande d’abonnement a été refusée. Vous pouvez soumettre une nouvelle demande.
                  </p>
                </div>
              )}

              {/* Payment Button — visible tant que l'abonnement n'est pas actif ni en attente */}
              {!isPaidActive && !isManualPending && (
                <div className="col-span-full flex w-full min-w-0 flex-col items-stretch gap-3 sm:items-center">
                  <Button
                    onClick={() => void handlePaySubscription()}
                    disabled={paying || isPaidActive}
                    className="h-auto min-h-11 w-full max-w-full gap-2 whitespace-normal break-words px-4 py-2.5 text-center sm:w-auto sm:max-w-md"
                    size="lg"
                  >
                    {paying ? (
                      <>
                        <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
                        <span className="min-w-0">Initialisation du paiement…</span>
                      </>
                    ) : isPaidActive ? (
                      <>
                        <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                        <span className="min-w-0">{display?.title}</span>
                      </>
                    ) : (
                      <>
                        <CreditCard className="size-4 shrink-0" aria-hidden />
                        <span className="min-w-0">Payer mon abonnement</span>
                      </>
                    )}
                  </Button>
                  {paymentError && (
                    <div
                      className="flex w-full min-w-0 max-w-full items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-xs sm:text-sm text-destructive sm:max-w-md"
                      role="alert"
                    >
                      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <span className="min-w-0 break-words">{paymentError}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Renewal Info */}
            <div className="min-w-0 rounded-lg bg-muted/30 p-3.5 sm:p-4 border border-border/50">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 mt-0.5">
                  <Zap className="size-4 text-primary" aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  {isPromoKind ? (
                    <>
                      <p className="font-medium text-foreground break-words text-sm sm:text-base">
                        {displayKind === "promo_active" ? "Accès promotionnel" : "Souscrire un abonnement"}
                      </p>
                      <p className="mt-0.5 text-xs sm:text-sm text-muted-foreground break-words">
                        {displayKind === "promo_active"
                          ? "Vous bénéficiez d'un accès gratuit accordé par l'administrateur. Aucun prélèvement n'est effectué pendant cette période. Vous pourrez souscrire un abonnement payant à tout moment depuis cette page."
                          : `L'accès promotionnel est terminé. Souscrivez un abonnement payant de ${(subscription?.amount ?? 5000).toLocaleString("fr-FR")} FCFA via Mobile Money (MTN MoMo ou Orange Money) pour continuer à utiliser votre dashboard vendeur.`}
                      </p>
                    </>
                  ) : isManualRejected ? (
                    <>
                      <p className="font-medium text-foreground break-words text-sm sm:text-base">Souscrire un abonnement</p>
                      <p className="mt-0.5 text-xs sm:text-sm text-muted-foreground break-words">
                        Votre précédente demande a été refusée. Souscrivez un abonnement payant de {(subscription?.amount ?? 5000).toLocaleString("fr-FR")} FCFA pour accéder à votre dashboard vendeur.
                      </p>
                    </>
                  ) : displayKind === "none" ? (
                    <>
                      <p className="font-medium text-foreground break-words text-sm sm:text-base">Souscrire un abonnement</p>
                      <p className="mt-0.5 text-xs sm:text-sm text-muted-foreground break-words">
                        Souscrivez un abonnement payant de {(subscription?.amount ?? 5000).toLocaleString("fr-FR")} FCFA via Mobile Money (MTN MoMo ou Orange Money) pour accéder à votre dashboard vendeur.
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-medium text-foreground break-words text-sm sm:text-base">Renouvellement automatique</p>
                      <p className="mt-0.5 text-xs sm:text-sm text-muted-foreground break-words">
                        Votre abonnement se renouvelle automatiquement tous les 30 jours.
                        Le prélèvement de {(subscription?.amount ?? 5000).toLocaleString("fr-FR")} FCFA s’effectue via Mobile Money (MTN MoMo ou Orange Money).
                        Vous pouvez résilier à tout moment depuis cette page.
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Features included */}
            <div className="pt-2 border-t">
              <h3 className="mb-3 text-base font-semibold break-words sm:text-lg sm:mb-4">Ce que l’abonnement inclut</h3>
              <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                <li className="flex min-w-0 items-start gap-2 text-xs sm:text-sm text-muted-foreground">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  <span className="min-w-0 break-words">Accès au tableau de bord vendeur</span>
                </li>
                <li className="flex min-w-0 items-start gap-2 text-xs sm:text-sm text-muted-foreground">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  <span className="min-w-0 break-words">Création et gestion de points de vente</span>
                </li>
                <li className="flex min-w-0 items-start gap-2 text-xs sm:text-sm text-muted-foreground">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  <span className="min-w-0 break-words">Publication de disponibilités (gaz, marques, formats)</span>
                </li>
                <li className="flex min-w-0 items-start gap-2 text-xs sm:text-sm text-muted-foreground">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  <span className="min-w-0 break-words">Réception et gestion des réservations</span>
                </li>
                <li className="flex min-w-0 items-start gap-2 text-xs sm:text-sm text-muted-foreground">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  <span className="min-w-0 break-words">Statistiques de visibilité de vos annonces</span>
                </li>
                <li className="flex min-w-0 items-start gap-2 text-xs sm:text-sm text-muted-foreground">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  <span className="min-w-0 break-words">Badge vendeur certifié sur la plateforme</span>
                </li>
              </ul>
            </div>
            </>
          )}

          {/* Security & Conditions Card — Collapsible Horizontal Cards Layout */}
          <Card className="w-full min-w-0 border-border/50 shadow-sm">
            <CardHeader className="grid-cols-1 pb-2 min-w-0">
              <div className="flex min-w-0 items-center justify-between gap-2">
                <CardTitle className="flex min-w-0 items-start gap-2 text-base sm:text-xl">
                  <Shield className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0 break-words">Sécurité et conditions</span>
                </CardTitle>
                <button
                  type="button"
                  onClick={() => setSecurityExpanded(!securityExpanded)}
                  className="flex shrink-0 items-center gap-1 rounded p-1.5 text-xs sm:text-sm text-muted-foreground transition-colors hover:text-foreground"
                  aria-expanded={securityExpanded}
                  aria-controls="security-content"
                >
                  <ChevronDown
                    className={cn("size-4 shrink-0 transition-transform duration-200", securityExpanded && "rotate-180")}
                    aria-hidden
                  />
                  <span className="hidden sm:inline">{securityExpanded ? "Masquer" : "Afficher"}</span>
                </button>
              </div>
            </CardHeader>
            <CardContent id="security-content">
              <div
                className={cn(
                  "grid transition-[grid-template-rows,opacity] duration-300 ease-in-out motion-reduce:transition-none",
                  securityExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                )}
              >
                <div className="min-h-0 overflow-hidden">
                {/* First Row: Security & Payment */}
                <div className="mb-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 sm:mb-4 sm:gap-3">
                  <div className="flex min-w-0 items-center gap-2.5 rounded-lg border border-border/50 bg-muted/30 p-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                      <Lock className="size-4 text-primary" aria-hidden />
                    </div>
                    <span className="min-w-0 flex-1 break-words text-xs font-medium text-foreground sm:text-sm">Paiement sécurisé</span>
                  </div>
                  <div className="flex min-w-0 items-center gap-2.5 rounded-lg border border-border/50 bg-muted/30 p-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                      <Smartphone className="size-4 text-primary" aria-hidden />
                    </div>
                    <span className="min-w-0 flex-1 break-words text-xs font-medium text-foreground sm:text-sm">MTN MoMo</span>
                  </div>
                  <div className="flex min-w-0 items-center gap-2.5 rounded-lg border border-border/50 bg-muted/30 p-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                      <Smartphone className="size-4 text-primary" aria-hidden />
                    </div>
                    <span className="min-w-0 flex-1 break-words text-xs font-medium text-foreground sm:text-sm">Orange Money</span>
                  </div>
                  <div className="flex min-w-0 items-center gap-2.5 rounded-lg border border-border/50 bg-muted/30 p-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                      <CheckCircle2 className="size-4 text-primary" aria-hidden />
                    </div>
                    <span className="min-w-0 flex-1 break-words text-xs font-medium text-foreground sm:text-sm">Confirmation paiement</span>
                  </div>
                </div>

                {/* Second Row: Conditions & Renewal */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 sm:gap-3">
                  <div className="flex min-w-0 items-center gap-2.5 rounded-lg border border-border/50 bg-muted/30 p-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                      <RefreshCw className="size-4 text-primary" aria-hidden />
                    </div>
                    <span className="min-w-0 flex-1 break-words text-xs font-medium text-foreground sm:text-sm">Renouvellement auto.</span>
                  </div>
                  <div className="flex min-w-0 items-center gap-2.5 rounded-lg border border-border/50 bg-muted/30 p-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                      <XCircle className="size-4 text-primary" aria-hidden />
                    </div>
                    <span className="min-w-0 flex-1 break-words text-xs font-medium text-foreground sm:text-sm">Résiliable à tout moment</span>
                  </div>
                  <div className="flex min-w-0 items-center gap-2.5 rounded-lg border border-border/50 bg-muted/30 p-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                      <Calendar className="size-4 text-primary" aria-hidden />
                    </div>
                    <span className="min-w-0 flex-1 break-words text-xs font-medium text-foreground sm:text-sm">Durée : 30 jours</span>
                  </div>
                  <div className="flex min-w-0 items-center gap-2.5 rounded-lg border border-border/50 bg-muted/30 p-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                      <DollarSign className="size-4 text-primary" aria-hidden />
                    </div>
                    <span className="min-w-0 flex-1 break-words text-xs font-medium text-foreground sm:text-sm">
                      Abonnement : {(subscription?.amount ?? 5000).toLocaleString("fr-FR")} FCFA
                    </span>
                  </div>
                  <div className="flex min-w-0 items-center gap-2.5 rounded-lg border border-border/50 bg-muted/30 p-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                      <FileText className="size-4 text-primary" aria-hidden />
                    </div>
                    <Link href="/cgv" className="min-w-0 flex-1 break-words text-xs font-medium text-primary hover:underline sm:text-sm">
                      CGV complètes
                    </Link>
                  </div>
                </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Warning Messages — Dynamic based on subscription status */}
          {(() => {
            // Message unique déduit des données réelles (payant ou promotionnel).
            // Aucun message n'est montré si le statut n'a pas pu être récupéré.
            // Le cas promo_active est déjà décrit dans le bloc « Accès promotionnel »
            // ci-dessus pour éviter toute répétition.
            let warning: { title: string; message: string; variant: "destructive" | "warning" | "success" | "info"; icon: typeof AlertCircle } | null = null

            if (hasKnownStatus && display && display.kind !== "promo_active") {
              if (display.kind === "unknown") {
                // Statut dégradé : le serveur n'a pas pu déterminer le statut
                warning = {
                  title: display.title,
                  message: display.message,
                  variant: "warning",
                  icon: AlertCircle,
                }
              } else if (display.kind === "paid_active") {
                warning = {
                  title: display.title,
                  message: display.message,
                  variant: "success",
                  icon: CheckCircle2,
                }
              } else if (display.kind === "manual_pending") {
                warning = {
                  title: display.title,
                  message: display.message,
                  variant: "warning",
                  icon: Clock,
                }
              } else if (display.kind === "manual_rejected") {
                warning = {
                  title: display.title,
                  message: display.message,
                  variant: "destructive",
                  icon: AlertCircle,
                }
              } else if (display.kind === "none") {
                warning = {
                  title: display.title,
                  message: display.message,
                  variant: "warning",
                  icon: AlertCircle,
                }
              } else {
                warning = {
                  title: display.title,
                  message: display.message,
                  variant: "destructive",
                  icon: AlertCircle,
                }
              }
            }

            if (!warning) return null

            const Icon = warning.icon
            const borderColor =
              warning.variant === "destructive"
                ? "border-destructive/20"
                : warning.variant === "success"
                  ? "border-emerald-200"
                  : warning.variant === "info"
                    ? "border-blue-200"
                    : "border-amber-200"
            const bgColor =
              warning.variant === "destructive"
                ? "bg-destructive/5"
                : warning.variant === "success"
                  ? "bg-emerald-50"
                  : warning.variant === "info"
                    ? "bg-blue-50"
                    : "bg-amber-50"
            const iconColor =
              warning.variant === "destructive"
                ? "text-destructive"
                : warning.variant === "success"
                  ? "text-emerald-700"
                  : warning.variant === "info"
                    ? "text-blue-700"
                    : "text-amber-600"
            const messageColor =
              warning.variant === "destructive"
                ? "text-destructive/80"
                : warning.variant === "success"
                  ? "text-emerald-700"
                  : warning.variant === "info"
                    ? "text-blue-700"
                    : "text-amber-800"

            return (
              <div className={cn("min-w-0 rounded-lg border p-3.5 sm:p-4", borderColor, bgColor)} role="alert">
                <div className="flex min-w-0 items-start gap-2.5 sm:gap-3">
                  <Icon className={cn("mt-0.5 size-5 shrink-0", iconColor)} aria-hidden />
                  <div className="min-w-0 flex-1 text-xs sm:text-sm">
                    <p className="mb-1 font-medium text-foreground break-words">{warning.title}</p>
                    <p className={cn("text-muted-foreground break-words", messageColor)}>
                      {warning.message}
                    </p>
                  </div>
                </div>
              </div>
            )
          })()}

          {/* Voir les détails — positionné en bas de la carte */}
          <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-border/50 pt-4">
            <Link
              href="/dashboard/vendeur/abonnement/detail"
              className="inline-flex max-w-full items-center gap-1 text-sm text-primary break-words hover:underline"
            >
              <ChevronRight className="size-4 shrink-0" aria-hidden />
              Voir les détails
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* Back Link */}
      <div className="pt-2 text-center">
        <Link href="/dashboard/vendeur" className="inline-flex max-w-full items-center justify-center gap-1.5 text-sm text-primary break-words hover:underline">
          <ArrowLeft className="size-4 shrink-0" aria-hidden />
          Retour au tableau de bord
        </Link>
      </div>

      {/* Payment Method Selection Modal */}
      {manualConfig && paymentMethodModalOpen && (
        <PaymentMethodModal
          open={paymentMethodModalOpen}
          onOpenChange={setPaymentMethodModalOpen}
          onSelectManualDeposit={handleSelectManualDeposit}
        />
      )}

      {/* Manual Payment Modal */}
      {manualConfig && vendorInfo && manualModalOpen && (
        <ManualPaymentModal
          open={manualModalOpen}
          onOpenChange={setManualModalOpen}
          onSuccess={handleManualSuccess}
          vendorName={vendorInfo.name}
          vendorId={vendorInfo.id}
          vendorEmail={vendorInfo.email}
          vendorPhone={vendorInfo.phoneNumber ?? null}
          config={manualConfig}
        />
      )}
    </div>
  )
}