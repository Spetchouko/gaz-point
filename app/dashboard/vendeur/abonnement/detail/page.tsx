"use client"

import { useEffect, useState } from "react"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
  History,
  Receipt,
  XCircle,
  RefreshCw,
  Trash2,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type {
  VendorSubscriptionDisplay,
  VendorSubscriptionDisplayKind,
} from "@/lib/vendor-subscription-display"

interface SubscriptionDetail {
  id: string
  status: "active" | "inactive" | "past_due" | "cancelled" | "missing"
  currentPeriodStart: string | null
  currentPeriodEnd: string | null
  cancelledAt: string | null
  lastPaymentAt: string | null
  lastPaymentReference: string | null
  amount: number
  currency: string
  createdAt: string
  updatedAt: string
  daysRemaining: number | null
}

interface PaymentTransaction {
  id: string
  geniuspayReference: string
  geniuspayId: number | null
  amount: number
  currency: string
  fees: number | null
  netAmount: number | null
  status: string
  paymentMethod: string | null
  paymentProvider: string | null
  customerName: string | null
  customerEmail: string | null
  customerPhone: string | null
  vendorName: string | null
  initiatedAt: string
  completedAt: string | null
  webhookReceivedAt: string | null
  webhookVerified: boolean
  environment: string
  deletedAt: string | null
}

interface PromoAccessInfo {
  status: string | null
  periodStart: string | null
  periodEnd: string | null
  durationDays: number | null
  daysRemaining: number | null
}

interface HistoryData {
  hasAccess?: boolean
  accessSource?: "subscription" | "promo" | "none"
  display: VendorSubscriptionDisplay
  promo?: PromoAccessInfo | null
  subscription: SubscriptionDetail | null
  payments: PaymentTransaction[]
}

const getStatusConfig = (kind: VendorSubscriptionDisplayKind) => {
  switch (kind) {
    case "paid_active":
      return { variant: "default" as const, icon: CheckCircle2, color: "text-success", bg: "bg-success/10" }
    case "promo_active":
      return { variant: "outline" as const, icon: Shield, color: "text-blue-700", bg: "bg-blue-50" }
    case "paid_expired":
    case "promo_expired":
      return { variant: "destructive" as const, icon: AlertCircle, color: "text-destructive", bg: "bg-destructive/10" }
    case "none":
      return { variant: "outline" as const, icon: AlertCircle, color: "text-amber-700", bg: "bg-amber-50" }
    case "unknown":
    default:
      return { variant: "secondary" as const, icon: AlertCircle, color: "text-muted-foreground", bg: "bg-muted" }
  }
}

const getPaymentStatusConfig = (status: string) => {
  switch (status) {
    case "completed":
      return { label: "Réussi", icon: CheckCircle2, color: "text-success", bg: "bg-success/10" }
    case "pending":
    case "processing":
      return { label: "En attente", icon: Clock, color: "text-amber-600", bg: "bg-amber-100" }
    case "failed":
    case "cancelled":
    case "expired":
      return { label: "Échoué", icon: XCircle, color: "text-destructive", bg: "bg-destructive/10" }
    case "refunded":
      return { label: "Remboursé", icon: RefreshCw, color: "text-muted-foreground", bg: "bg-muted" }
    default:
      return { label: status, icon: AlertCircle, color: "text-muted-foreground", bg: "bg-muted" }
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

const formatDateTime = (dateString: string | null) => {
  if (!dateString) return "—"
  return new Date(dateString).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Douala",
  })
}

const formatAmount = (amount: number, currency = "XAF") => {
  return `${amount.toLocaleString("fr-FR")} ${currency}`
}

export default function VendorSubscriptionDetailPage() {
  const [data, setData] = useState<HistoryData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [deleteDialog, setDeleteDialog] = useState<{
    open: boolean
    paymentId: string | null
  }>({ open: false, paymentId: null })

  const fetchHistory = async () => {
    try {
      const res = await fetch("/api/vendor/subscription/history", {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
      if (!res.ok) {
        throw new Error("Statut indisponible")
      }
      const json = (await res.json()) as HistoryData
      if (!json?.display?.kind || !Array.isArray(json.payments)) {
        throw new Error("Statut indisponible")
      }
      setData(json)
      setLoadError(false)
    } catch {
      // Aucun statut présumé sur erreur de récupération.
      setData(null)
      setLoadError(true)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    void Promise.resolve().then(() => fetchHistory())
    // Chargement initial uniquement, au montage.
  }, [])

  const handleRefresh = () => {
    setRefreshing(true)
    fetchHistory()
  }

  const openDeleteDialog = (paymentId: string) => {
    setDeleteDialog({ open: true, paymentId })
  }

  const closeDeleteDialog = () => {
    setDeleteDialog({ open: false, paymentId: null })
  }

  const confirmDeletePayment = async () => {
    if (!deleteDialog.paymentId) return
    setRefreshing(true)
    try {
      const res = await fetch("/api/vendor/subscription/history", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: deleteDialog.paymentId }),
      })
      if (!res.ok) {
        throw new Error("Échec de la suppression")
      }
      closeDeleteDialog()
      await fetchHistory()
    } catch {
      closeDeleteDialog()
    } finally {
      setRefreshing(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  const subscription = data?.subscription
  const promo = data?.promo ?? null
  const payments = data?.payments ?? []
  const display = data?.display ?? null
  const displayKind: VendorSubscriptionDisplayKind = display?.kind ?? "unknown"
  const hasKnownStatus =
    !loadError && display !== null && display.kind !== "unknown"
  const statusConfig = getStatusConfig(displayKind)
  const StatusIcon = statusConfig.icon
  const isPromoKind = displayKind === "promo_active" || displayKind === "promo_expired"
  const relevantStartDate = isPromoKind
    ? promo?.periodStart ?? null
    : subscription?.currentPeriodStart ?? null
  const relevantEndDate = isPromoKind
    ? promo?.periodEnd ?? display?.promoEndDate ?? null
    : subscription?.currentPeriodEnd ?? display?.subscriptionEndDate ?? null
  const relevantDurationDays = isPromoKind
    ? promo?.durationDays ?? null
    : subscription
      ? 30
      : null
  const endDateLabel =
    displayKind === "paid_active"
      ? "Expire le"
      : displayKind === "paid_expired"
        ? "Expiré le"
        : displayKind === "promo_active"
          ? "Fin de l’accès gratuit"
          : displayKind === "promo_expired"
            ? "Accès promotionnel expiré le"
            : "Date de fin"

  if (!hasKnownStatus) {
    return (
      <div className="w-full space-y-5 sm:space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight break-words sm:text-3xl">Gestion de l’abonnement</h1>
            <p className="mt-1 text-sm text-muted-foreground break-words sm:text-base">
              Suivez votre statut, consultez l’historique et gérez vos paiements
            </p>
          </div>
          <Button
            variant="outline"
            onClick={handleRefresh}
            disabled={refreshing}
            className="h-auto min-h-9 w-full gap-2 whitespace-normal py-2 sm:w-auto"
          >
            {refreshing ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            Actualiser
          </Button>
        </div>
        <div
          className="flex min-w-0 items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4"
          role="alert"
        >
          <AlertCircle className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
          <div className="min-w-0 text-sm break-words">
            <p className="font-medium text-amber-800">Statut indisponible</p>
            <p className="mt-1 text-amber-700">
              Nous n’avons pas pu récupérer votre statut réel pour le moment.
              Aucune situation n’est présumée : actualisez la page dans un instant
              pour afficher votre abonnement ou votre accès promotionnel.
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight break-words text-balance sm:text-3xl">
            Gestion de l’abonnement
          </h1>
          <p className="mt-1 text-sm text-muted-foreground break-words sm:text-base">
            Suivez votre statut, consultez l’historique et gérez vos paiements
          </p>
        </div>
        <div className="w-full shrink-0 sm:w-auto">
          <Button
            variant="outline"
            onClick={handleRefresh}
            disabled={refreshing}
            className="h-auto min-h-9 w-full gap-2 whitespace-normal py-2 sm:w-auto"
          >
            {refreshing ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <RefreshCw className="size-4" />
            )}
            Actualiser
          </Button>
        </div>
      </div>

      {/* Current Status Card */}
      <Card className="w-full min-w-0 shadow-sm border-border/50">
        <CardHeader className="grid-cols-1 min-w-0 pb-4">
          <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <CardTitle className="flex min-w-0 items-start gap-2 text-lg sm:text-xl">
              <StatusIcon className={cn("mt-0.5 size-5 shrink-0", statusConfig.color)} aria-hidden />
              <span className="min-w-0 break-words">Statut actuel</span>
            </CardTitle>
            <Badge
              variant={statusConfig.variant}
              className={cn(
                statusConfig.color,
                "h-auto w-fit max-w-full shrink whitespace-normal break-words px-3 py-1 text-left text-xs leading-snug [overflow-wrap:anywhere] sm:text-sm"
              )}
            >
              {display.title}
            </Badge>
          </div>
          <CardDescription className="mt-1 break-words">{display.message}</CardDescription>
        </CardHeader>
        <CardContent className="min-w-0 space-y-5 sm:space-y-6">
          {/* Main Info Grid */}
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            <div className="min-w-0 rounded-xl bg-muted/30 p-3.5 sm:p-4 border border-border/50">
              <div className="mb-1 flex items-start gap-2 text-xs sm:text-sm text-muted-foreground">
                <DollarSign className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span className="min-w-0 break-words">Montant</span>
              </div>
              <p className="text-xl font-bold tabular-nums text-foreground break-words sm:text-2xl">
                {subscription ? formatAmount(subscription.amount, subscription.currency) : "—"}
              </p>
            </div>

            <div className="min-w-0 rounded-xl bg-muted/30 p-3.5 sm:p-4 border border-border/50">
              <div className="mb-1 flex items-start gap-2 text-xs sm:text-sm text-muted-foreground">
                <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span className="min-w-0 break-words">Durée</span>
              </div>
              <p className="text-xl font-bold tabular-nums text-foreground break-words sm:text-2xl">
                {relevantDurationDays ? `${relevantDurationDays} jours` : "—"}
              </p>
            </div>

            <div className="min-w-0 rounded-xl bg-muted/30 p-3.5 sm:p-4 border border-border/50">
              <div className="mb-1 flex items-start gap-2 text-xs sm:text-sm text-muted-foreground">
                <Calendar className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span className="min-w-0 break-words">Date de début</span>
              </div>
              <p className="text-lg font-bold tabular-nums text-foreground break-words sm:text-xl">
                {relevantStartDate ? formatDate(relevantStartDate) : "—"}
              </p>
            </div>

            <div className="min-w-0 rounded-xl bg-muted/30 p-3.5 sm:p-4 border border-border/50">
              <div className="mb-1 flex items-start gap-2 text-xs sm:text-sm text-muted-foreground">
                <Calendar className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span className="min-w-0 break-words">{endDateLabel}</span>
              </div>
              <p className="text-lg font-bold tabular-nums text-foreground break-words sm:text-xl">
                {relevantEndDate ? formatDate(relevantEndDate) : "—"}
              </p>
            </div>

            {(() => {
              const days = display.daysRemaining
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
          </div>

          {/* Subscription Meta */}
          <div className="grid min-w-0 grid-cols-1 gap-3 border-t pt-4 sm:grid-cols-2 sm:gap-4">
            {subscription?.lastPaymentAt && (
              <div className="min-w-0">
                <p className="text-xs sm:text-sm text-muted-foreground break-words">Dernier paiement</p>
                <p className="font-mono text-xs sm:text-sm text-foreground break-all">
                  {formatDateTime(subscription.lastPaymentAt)}
                </p>
              </div>
            )}
            {subscription?.lastPaymentReference && (
              <div className="min-w-0 sm:col-span-2">
                <p className="text-xs sm:text-sm text-muted-foreground break-words">Référence dernier paiement</p>
                <p className="font-mono text-xs sm:text-sm text-foreground break-all">
                  {subscription.lastPaymentReference}
                </p>
              </div>
            )}
            {subscription?.cancelledAt && (
              <div className="min-w-0 sm:col-span-2">
                <p className="text-xs sm:text-sm text-muted-foreground break-words">Annulé le</p>
                <p className="font-mono text-xs sm:text-sm text-destructive break-words">
                  {formatDateTime(subscription.cancelledAt)}
                </p>
              </div>
            )}
          </div>

          {/* Action Button */}
          <div className="min-w-0 border-t pt-4">
            <Link href="/dashboard/vendeur/abonnement" className="inline-flex w-full max-w-full sm:w-auto">
              <Button
                className="h-auto min-h-11 w-full max-w-full gap-2 whitespace-normal break-words px-4 py-2.5 sm:w-auto"
                size="lg"
              >
                <CreditCard className="size-4 shrink-0" aria-hidden />
                <span className="min-w-0">
                  {display.kind === "paid_active" ? "Renouveler l’abonnement" : "Payer mon abonnement"}
                </span>
              </Button>
            </Link>
            <p className="mt-2 text-xs text-muted-foreground break-words sm:text-left">
              Paiement sécurisé via Mobile Money (MTN MoMo, Orange Money)
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Payment History */}
      <Card className="w-full min-w-0 shadow-sm border-border/50">
        <CardHeader className="grid-cols-1 min-w-0 pb-4">
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
            <CardTitle className="flex min-w-0 items-start gap-2 text-lg sm:text-xl">
              <History className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 break-words">Historique des paiements</span>
            </CardTitle>
            <span className="shrink-0 text-xs sm:text-sm text-muted-foreground">
              {payments.length} transaction{payments.length > 1 ? "s" : ""}
            </span>
          </div>
          <CardDescription className="mt-1 break-words">Toutes les tentatives de paiement d’abonnement</CardDescription>
        </CardHeader>
        <CardContent className="min-w-0">
          {payments.length === 0 ? (
            <div className="py-6 text-center sm:py-8">
              <Receipt className="mx-auto mb-3 size-10 sm:size-12 text-muted-foreground/50" aria-hidden />
              <p className="text-muted-foreground break-words">Aucun paiement enregistré</p>
              <p className="mt-1 text-xs sm:text-sm text-muted-foreground/70 break-words">
                Vos paiements apparaîtront ici après confirmation
              </p>
            </div>
          ) : (
            <div className="min-w-0 space-y-3">
              {payments.map((payment) => {
                const statusConfig = getPaymentStatusConfig(payment.status)
                const StatusIcon = statusConfig.icon
                const showDelete = payment.status !== "completed"
                return (
                  <div
                    key={payment.id}
                    className="flex min-w-0 flex-col gap-3 rounded-lg border border-border/50 bg-muted/30 p-3.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:p-4"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3">
                      <div className={cn("flex size-9 sm:size-10 shrink-0 items-center justify-center rounded-lg", statusConfig.bg)}>
                        <StatusIcon className={cn("size-4 sm:size-5", statusConfig.color)} aria-hidden />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-foreground break-words [overflow-wrap:anywhere] text-sm sm:text-base">
                          {payment.vendorName || payment.geniuspayReference}
                        </p>
                        <p className="text-xs sm:text-sm text-muted-foreground break-words [overflow-wrap:anywhere]">
                          {formatDateTime(payment.initiatedAt)} • {formatAmount(payment.amount, payment.currency)}
                          {payment.paymentMethod && ` • ${payment.paymentMethod}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex w-full min-w-0 flex-col items-start gap-1.5 sm:w-auto sm:items-end sm:gap-1">
                      <Badge
                        variant="outline"
                        className={cn(
                          statusConfig.bg,
                          statusConfig.color,
                          "h-auto max-w-full shrink whitespace-normal break-words px-2.5 py-0.5 text-xs"
                        )}
                      >
                        {statusConfig.label}
                      </Badge>
                      {payment.status === "pending" && (
                        <p className="text-xs text-muted-foreground break-words">Confirmation en cours...</p>
                      )}
                      {payment.completedAt && (
                        <p className="text-xs text-muted-foreground break-words">
                          Confirmé le {formatDate(payment.completedAt)}
                        </p>
                      )}
                      {showDelete && (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => openDeleteDialog(payment.id)}
                          disabled={refreshing}
                          className="mt-1 h-auto min-h-8 w-full gap-1.5 whitespace-normal py-1.5 sm:mt-0 sm:w-auto"
                        >
                          <Trash2 className="size-4 shrink-0" aria-hidden />
                          Supprimer
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Subscription History (if we had multiple subscriptions - for now show current) */}
      {subscription && !isPromoKind && (
        <Card className="w-full min-w-0 shadow-sm border-border/50">
          <CardHeader className="grid-cols-1 min-w-0 pb-4">
            <CardTitle className="flex min-w-0 items-start gap-2 text-lg sm:text-xl">
              <Clock className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 break-words">Informations de l’abonnement actuel</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="min-w-0 space-y-4">
            <dl className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
              <div className="min-w-0">
                <dt className="text-xs sm:text-sm text-muted-foreground break-words">Créé le</dt>
                <dd className="font-medium text-foreground break-words text-sm sm:text-base">{formatDateTime(subscription.createdAt)}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs sm:text-sm text-muted-foreground break-words">Mis à jour le</dt>
                <dd className="font-medium text-foreground break-words text-sm sm:text-base">{formatDateTime(subscription.updatedAt)}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs sm:text-sm text-muted-foreground break-words">Statut</dt>
                <dd className="font-medium text-foreground">
                  <Badge
                    variant={statusConfig.variant}
                    className={cn(
                      statusConfig.color,
                      "mt-1 h-auto max-w-full shrink whitespace-normal break-words text-left leading-snug"
                    )}
                  >
                    {display.title}
                  </Badge>
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs sm:text-sm text-muted-foreground break-words">Montant mensuel</dt>
                <dd className="font-medium text-foreground break-words text-sm sm:text-base">{formatAmount(subscription.amount, subscription.currency)}</dd>
              </div>
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-xs sm:text-sm text-muted-foreground break-words">Période de validité</dt>
                <dd className="font-medium text-foreground break-words text-sm sm:text-base">
                  {subscription.currentPeriodStart ? formatDate(subscription.currentPeriodStart) : "—"}
                  {" → "}
                  {subscription.currentPeriodEnd ? formatDate(subscription.currentPeriodEnd) : "—"}
                </dd>
              </div>
              {subscription.cancelledAt && (
                <div className="min-w-0 sm:col-span-2">
                  <dt className="text-xs sm:text-sm text-muted-foreground break-words">Date d’annulation</dt>
                  <dd className="font-medium text-destructive break-words text-sm sm:text-base">{formatDateTime(subscription.cancelledAt)}</dd>
                </div>
              )}
            </dl>

            {/* Renewal info */}
            <div className="min-w-0 rounded-lg bg-muted/30 p-3.5 sm:p-4 border border-border/50">
              <div className="flex min-w-0 items-start gap-3">
                <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                  <Zap className="size-4 text-primary" aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-foreground break-words text-sm sm:text-base">Renouvellement automatique</p>
                  <p className="mt-0.5 text-xs sm:text-sm text-muted-foreground break-words">
                    Votre abonnement se renouvelle automatiquement tous les 30 jours.
                    Le prélèvement de {formatAmount(subscription?.amount ?? 5000)} s&apos;effectue via Mobile Money (MTN MoMo ou Orange Money).
                    Vous pouvez résilier à tout moment depuis la page d’abonnement.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Le retour à l'Abonnement est fourni par la navigation du shell. */}
      <Dialog open={deleteDialog.open} onOpenChange={closeDeleteDialog}>
        <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md">
          <DialogHeader className="min-w-0">
            <DialogTitle className="break-words">Supprimer ce paiement ?</DialogTitle>
            <DialogDescription className="break-words">
              Ce paiement sera masqué de votre historique personnel. La preuve
              de transaction reste conservée et accessible côté administrateur.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={closeDeleteDialog} className="w-full whitespace-normal sm:w-auto">
              Annuler
            </Button>
            <Button
              variant="destructive"
              onClick={confirmDeletePayment}
              disabled={refreshing}
              className="h-auto w-full whitespace-normal py-2 sm:w-auto"
            >
              {refreshing ? <Loader2 className="size-4 animate-spin" /> : "Supprimer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}