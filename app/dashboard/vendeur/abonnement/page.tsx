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

  useEffect(() => {
    void Promise.resolve().then(() => {
      loadSubscription()
      loadManualConfig()
      loadVendorInfo()
    })
  }, [loadSubscription, loadManualConfig, loadVendorInfo])  /**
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
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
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
    <div className="space-y-6 max-w-3xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="text-center space-y-2">
        <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <CreditCard className="size-8" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight">Abonnement Vendeur GazPoints</h1>
        <p className="text-muted-foreground">
          Gérez votre abonnement pour accéder au tableau de bord vendeur
        </p>
      </div>

      {/* Subscription Status Card — Reorganized */}
      <Card className="shadow-sm border-border/50">
        <CardHeader className="pb-4 text-center">
          <div className="flex flex-col items-center justify-center gap-2">
            <div className="flex items-center gap-2 justify-center">
              <StatusIcon className={cn("size-5", statusConfig.color)} />
              <CardTitle className="flex items-center gap-2 text-xl">Statut de l&apos;abonnement</CardTitle>
            </div>
            <Badge variant={statusConfig.variant} className={cn(statusConfig.color, "text-sm px-3 py-1 mx-auto")}>
              {hasKnownStatus ? display.title : "Statut indisponible"}
            </Badge>
          </div>
          <CardDescription className="mt-1 mx-auto max-w-md">Informations détaillées sur votre abonnement vendeur</CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {loadError && !hasLoaded && !refreshing ? (
            <div
              className="flex flex-col gap-4 rounded-lg border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-start"
              role="alert"
            >
              <AlertCircle className="mt-0.5 size-5 shrink-0 text-amber-600" />
              <div className="flex-1 text-sm">
                <p className="font-medium text-amber-800">Statut indisponible</p>
                <p className="mt-1 text-amber-700">
                  Nous n&apos;avons pas pu récupérer votre statut réel pour le moment.
                  Aucune situation n&apos;est présumée : réessayez dans un instant pour
                  afficher votre abonnement ou votre accès promotionnel.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                className="gap-2 shrink-0"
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
                  className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 sm:flex-row sm:items-start"
                  role="alert"
                >
                  <AlertCircle className="mt-0.5 size-5 shrink-0 text-amber-600" />
                  <div className="flex-1 text-sm">
                    <p className="font-medium text-amber-800 mb-1">
                      Rechargement échoué
                    </p>
                    <p className="mt-1 text-amber-700">{refreshErrorMessage}</p>
                  </div>
                </div>
              )}
              {/* Message promotionnel — affiché sous l'en-tête quand accès promo actif */}
              {isPromoKind && display?.kind === "promo_active" && (
                <div
                  className="rounded-lg border border-blue-200 bg-blue-50 p-4 sm:flex-row sm:items-start gap-4"
                  role="status"
                >
                  <Shield className="mt-0.5 size-5 shrink-0 text-blue-600" />
                  <div className="flex-1 text-sm">
                    <p className="font-medium text-blue-800 mb-1 break-words">
                      F&eacute;licitations ! Vous b&eacute;n&eacute;ficiez d&apos;un acc&egrave;s promotionnel offert
                      par GazPoints.
                    </p>
                    <p className="mt-1 text-blue-700 break-words">
                      Profitez pleinement de toutes les fonctionnalités de votre
                      espace vendeur pendant la période qui vous a été accordée.
                    </p>
                  </div>
                </div>
              )}
              {/* Main Info Grid */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {/* Price — masqué pour un accès promotionnel (aucun paiement) */}
              {!isPromoKind && (
                <div className="rounded-xl bg-muted/30 p-4 border border-border/50">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                    <DollarSign className="size-4 shrink-0" />
                    Prix mensuel
                  </div>
                  <p className="text-2xl font-bold tabular-nums text-foreground">
                    {(subscription?.amount ?? 5000).toLocaleString("fr-FR")} FCFA
                  </p>
                </div>
              )}

              {/* Duration */}
              <div className="rounded-xl bg-muted/30 p-4 border border-border/50">
                <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                  <Clock className="size-4 shrink-0" />
                  Durée
                </div>
                <p className="text-2xl font-bold tabular-nums text-foreground">
                  {relevantDurationDays ? `${relevantDurationDays} jours` : "—"}
                </p>
              </div>

              {/* Start Date */}
              {relevantStartDate && (
                <div className="rounded-xl bg-muted/30 p-4 border border-border/50">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                    <Calendar className="size-4 shrink-0" />
                    Date de début
                  </div>
                  <p className="text-xl font-bold tabular-nums text-foreground">
                    {formatDate(relevantStartDate)}
                  </p>
                </div>
              )}

              {/* Expiry Date */}
              {relevantEndDate && (
                <div className="rounded-xl bg-muted/30 p-4 border border-border/50">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                    <Calendar className="size-4 shrink-0" />
                    {endDateLabel}
                  </div>
                  <p className="text-xl font-bold tabular-nums text-foreground">
                    {formatDate(relevantEndDate)}
                  </p>
                </div>
              )}

              {/* Days Remaining - full width on mobile */}
              {(() => {
                const days = display?.daysRemaining ?? null
                if (days === null || days < 0) return null
                return (
                  <div className="sm:col-span-2 lg:col-span-1 rounded-xl bg-primary/5 p-4 border border-primary/10">
                    <div className="flex items-center gap-2 text-sm text-primary mb-1">
                      <Zap className="size-4 shrink-0" />
                      Jours restants
                    </div>
                    <p className="text-3xl font-bold tabular-nums text-primary">
                      {days}
                      <span className="text-lg font-normal text-muted-foreground ml-1">jour{days > 1 ? "s" : ""}</span>
                    </p>
                  </div>
                )
              })()}

              {/* Barre de progression de validité — abonnement payé uniquement */}
              {isPaidActive && subscription?.currentPeriodStart && subscription?.currentPeriodEnd && (
                <div className="sm:col-span-2 lg:col-span-4 rounded-xl bg-muted/30 p-4 border border-border/50">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
                    <Clock className="size-4 shrink-0" />
                    Progression de validité
                  </div>
                  <div className="w-full bg-muted rounded-full h-3">
                    <div
                      className="h-3 rounded-full bg-primary transition-all duration-300"
                      style={{
                        width: Math.max(0, Math.min(100, (100 * (display?.daysRemaining ?? 30)) / 30)),
                      }}
                    />
                  </div>
                  <p className="text-sm text-muted-foreground mt-1">
                    Votre abonnement payé est valide pendant 30 jours. La barre indique la part restante de validité.
                  </p>
                </div>
              )}

              {/* Manual Pending Status */}
              {isManualPending && manualConfig && (
                <div className="sm:col-span-2 lg:col-span-4 rounded-xl bg-amber/5 p-4 border border-amber/20">
                  <div className="flex items-center gap-2 text-sm text-amber-800 mb-2">
                    <Clock className="size-4 shrink-0" />
                    <span className="font-medium">Paiement en cours de validation</span>
                  </div>
                  <div className="space-y-1 text-sm text-amber-700">
                    <p>Votre demande a été soumise et attend la validation de notre équipe.</p>
                    <p>Montant : {manualConfig.amount.toLocaleString("fr-FR")} {manualConfig.currency}</p>
                    <p>Date de soumission : {formatDate(display?.subscriptionEndDate ?? null)}</p>
                  </div>
                </div>
              )}

              {/* Manual Rejected Status */}
              {isManualRejected && (
                <div className="sm:col-span-2 lg:col-span-4 rounded-xl bg-destructive/5 p-4 border border-destructive/20">
                  <div className="flex items-center gap-2 text-sm text-destructive mb-2">
                    <AlertCircle className="size-4 shrink-0" />
                    <span className="font-medium">Demande refusée</span>
                  </div>
                  <p className="text-sm text-destructive/80">
                    Votre pr&eacute;c&eacute;dente demande d&apos;abonnement a &eacute;t&eacute; refus&eacute;e. Vous pouvez soumettre une nouvelle demande.
                  </p>
                </div>
              )}

              {/* Payment Button — visible tant que l'abonnement n'est pas actif ni en attente */}
              {!isPaidActive && !isManualPending && (
                <div className="sm:col-span-2 lg:col-span-4 flex flex-col items-center gap-3">
                  <Button
                    onClick={() => void handlePaySubscription()}
                    disabled={paying || isPaidActive}
                    className="w-full sm:w-auto min-w-[280px] h-12 gap-2"
                    size="lg"
                  >
                    {paying ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Initialisation du paiement…
                      </>
                    ) : isPaidActive ? (
                      <>
                        <CheckCircle2 className="size-4" />
                        {display?.title}
                      </>
                    ) : (
                      <>
                        <CreditCard className="size-4" />
                        Payer mon abonnement
                      </>
                    )}
                  </Button>
                  {paymentError && (
                    <div
                      className="flex items-start gap-2 rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive max-w-md"
                      role="alert"
                    >
                      <AlertCircle className="size-4 shrink-0 mt-0.5" />
                      <span>{paymentError}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Renewal Info */}
            <div className="rounded-lg bg-muted/30 p-4 border border-border/50">
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 mt-0.5 size-8 rounded-full bg-primary/10 flex items-center justify-center">
                  <Zap className="size-4 text-primary" />
                </div>
                <div>
                  {isPromoKind ? (
                    <>
                      <p className="font-medium text-foreground">
                        {displayKind === "promo_active" ? "Accès promotionnel" : "Souscrire un abonnement"}
                      </p>
                      <p className="text-sm text-muted-foreground mt-0.5">
                        {displayKind === "promo_active"
                          ? "Vous b&eacute;n&eacute;ficiez d&apos;un acc&egrave;s gratuit accord&eacute; par l&apos;administrateur. Aucun pr&eacute;l&eacute;vement n&apos;est effectu&eacute; pendant cette p&eacute;riode. Vous pourrez souscrire un abonnement payant &agrave; tout moment depuis cette page."
                          : `L&apos;acc&egrave;s promotionnel est termin&eacute;. Souscrivez un abonnement payant de ${(subscription?.amount ?? 5000).toLocaleString("fr-FR")} FCFA via Mobile Money (MTN MoMo ou Orange Money) pour continuer &agrave; utiliser votre dashboard vendeur.`}
                      </p>
                    </>
                  ) : isManualRejected ? (
                    <>
                      <p className="font-medium text-foreground">Souscrire un abonnement</p>
                      <p className="text-sm text-muted-foreground mt-0.5">
                        Votre précédente demande a été refusée. Souscrivez un abonnement payant de {(subscription?.amount ?? 5000).toLocaleString("fr-FR")} FCFA pour accéder à votre dashboard vendeur.
                      </p>
                    </>
                  ) : displayKind === "none" ? (
                    <>
                      <p className="font-medium text-foreground">Souscrire un abonnement</p>
                      <p className="text-sm text-muted-foreground mt-0.5">
                        Souscrivez un abonnement payant de {(subscription?.amount ?? 5000).toLocaleString("fr-FR")} FCFA via Mobile Money (MTN MoMo ou Orange Money) pour accéder à votre dashboard vendeur.
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-medium text-foreground">Renouvellement automatique</p>
                      <p className="text-sm text-muted-foreground mt-0.5">
                        Votre abonnement se renouvelle automatiquement tous les 30 jours.
                        Le prélèvement de {(subscription?.amount ?? 5000).toLocaleString("fr-FR")} FCFA s&apos;effectue via Mobile Money (MTN MoMo ou Orange Money).
                        Vous pouvez résilier à tout moment depuis cette page.
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Features included */}
            <div className="pt-2 border-t">
              <h3 className="text-lg font-semibold mb-4">Ce que l&apos;abonnement inclut</h3>
              <ul className="grid gap-3 sm:grid-cols-2">
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="size-4 text-success shrink-0" />
                  Accès au tableau de bord vendeur
                </li>
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="size-4 text-success shrink-0" />
                  Création et gestion de points de vente
                </li>
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="size-4 text-success shrink-0" />
                  Publication de disponibilités (gaz, marques, formats)
                </li>
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="size-4 text-success shrink-0" />
                  Réception et gestion des réservations
                </li>
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="size-4 text-success shrink-0" />
                  Statistiques de visibilité de vos annonces
                </li>
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="size-4 text-success shrink-0" />
                  Badge vendeur certifié sur la plateforme
                </li>
              </ul>
            </div>
            </>
          )}

          {/* Security & Conditions Card — Collapsible Horizontal Cards Layout */}
          <Card className="border-border/50 shadow-sm">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-xl">
                  <Shield className="size-5 text-primary" />
                  Sécurité et conditions
                </CardTitle>
                <button
                  type="button"
                  onClick={() => setSecurityExpanded(!securityExpanded)}
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors p-1 rounded"
                  aria-expanded={securityExpanded}
                  aria-controls="security-content"
                >
                  <ChevronDown
                    className={cn("size-4 transition-transform duration-200", securityExpanded && "rotate-180")}
                    aria-hidden
                  />
                  <span className="hidden sm:inline">{securityExpanded ? "Masquer" : "Afficher"}</span>
                </button>
              </div>
            </CardHeader>
            <CardContent id="security-content">
              <div
                className={cn(
                  "overflow-hidden transition-all duration-300 ease-in-out",
                  securityExpanded ? "max-h-[500px] opacity-100" : "max-h-0 opacity-0"
                )}
              >
                {/* First Row: Security & Payment */}
                <div className="flex flex-wrap gap-3 mb-4">
                  <div className="flex-1 min-w-[160px] flex items-center gap-2 p-3 rounded-lg bg-muted/30 border border-border/50">
                    <div className="flex-shrink-0 size-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <Lock className="size-4 text-primary" />
                    </div>
                    <span className="text-sm font-medium text-foreground">Paiement sécurisé</span>
                  </div>
                  <div className="flex-1 min-w-[140px] flex items-center gap-2 p-3 rounded-lg bg-muted/30 border border-border/50">
                    <div className="flex-shrink-0 size-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <Smartphone className="size-4 text-primary" />
                    </div>
                    <span className="text-sm font-medium text-foreground">MTN MoMo</span>
                  </div>
                  <div className="flex-1 min-w-[160px] flex items-center gap-2 p-3 rounded-lg bg-muted/30 border border-border/50">
                    <div className="flex-shrink-0 size-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <Smartphone className="size-4 text-primary" />
                    </div>
                    <span className="text-sm font-medium text-foreground">Orange Money</span>
                  </div>
                  <div className="flex-1 min-w-[160px] flex items-center gap-2 p-3 rounded-lg bg-muted/30 border border-border/50">
                    <div className="flex-shrink-0 size-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <CheckCircle2 className="size-4 text-primary" />
                    </div>
                    <span className="text-sm font-medium text-foreground">Confirmation paiement</span>
                  </div>
                </div>

                {/* Second Row: Conditions & Renewal */}
                <div className="flex flex-wrap gap-3">
                  <div className="flex-1 min-w-[180px] flex items-center gap-2 p-3 rounded-lg bg-muted/30 border border-border/50">
                    <div className="flex-shrink-0 size-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <RefreshCw className="size-4 text-primary" />
                    </div>
                    <span className="text-sm font-medium text-foreground">Renouvellement auto.</span>
                  </div>
                  <div className="flex-1 min-w-[160px] flex items-center gap-2 p-3 rounded-lg bg-muted/30 border border-border/50">
                    <div className="flex-shrink-0 size-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <XCircle className="size-4 text-primary" />
                    </div>
                    <span className="text-sm font-medium text-foreground">Résiliable à tout moment</span>
                  </div>
                  <div className="flex-1 min-w-[160px] flex items-center gap-2 p-3 rounded-lg bg-muted/30 border border-border/50">
                    <div className="flex-shrink-0 size-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <Calendar className="size-4 text-primary" />
                    </div>
                    <span className="text-sm font-medium text-foreground">Durée : 30 jours</span>
                  </div>
                  <div className="flex-1 min-w-[160px] flex items-center gap-2 p-3 rounded-lg bg-muted/30 border border-border/50">
                    <div className="flex-shrink-0 size-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <DollarSign className="size-4 text-primary" />
                    </div>
                    <span className="text-sm font-medium text-foreground">
                      Abonnement : {(subscription?.amount ?? 5000).toLocaleString("fr-FR")} FCFA
                    </span>
                  </div>
                  <div className="flex-1 min-w-[180px] flex items-center gap-2 p-3 rounded-lg bg-muted/30 border border-border/50">
                    <div className="flex-shrink-0 size-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <FileText className="size-4 text-primary" />
                    </div>
                    <Link href="/cgv" className="text-sm font-medium text-primary hover:underline">
                      CGV complètes
                    </Link>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Warning Messages — Dynamic based on subscription status */}
          {(() => {
            // Message unique déduit des données réelles (payant ou promotionnel).
            // Aucun message n'est montré si le statut n'a pas pu être récupéré.
            // Le cas promo_active est déjà affiché dans l'encart sous l'en-tête
            // pour éviter toute répétition.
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
              <div className={cn("rounded-lg border", borderColor, bgColor, "p-4")} role="alert">
                <div className="flex items-start gap-3">
                  <Icon className={cn("mt-0.5 size-5 shrink-0", iconColor)} />
                  <div className="text-sm">
                    <p className="font-medium text-foreground mb-1 break-words">{warning.title}</p>
                    <p className={cn("text-muted-foreground", messageColor, "break-words")}>
                      {warning.message}
                    </p>
                  </div>
                </div>
              </div>
            )
          })()}

          {/* Voir les détails — positionné en bas de la carte */}
          <div className="mt-6 pt-4 border-t border-border/50 flex justify-end">
            <Link
              href="/dashboard/vendeur/abonnement/detail"
              className="flex items-center gap-1 text-sm text-primary hover:underline whitespace-nowrap"
            >
              <ChevronRight className="size-4" />
              Voir les détails
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* Back Link */}
      <div className="text-center pt-4">
        <Link href="/dashboard/vendeur" className="flex items-center justify-center gap-1 text-sm text-primary hover:underline">
          <ArrowLeft className="size-4" />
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