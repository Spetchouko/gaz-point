"use client"

"use client"

import { useCallback, useEffect, useState } from "react"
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
      <div className="space-y-6 max-w-4xl mx-auto px-4 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Gestion de l’abonnement</h1>
            <p className="text-muted-foreground mt-1">
              Suivez votre statut, consultez l’historique et gérez vos paiements
            </p>
          </div>
          <Button variant="outline" onClick={handleRefresh} disabled={refreshing} className="gap-2">
            {refreshing ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            Actualiser
          </Button>
        </div>
        <div
          className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4"
          role="alert"
        >
          <AlertCircle className="mt-0.5 size-5 shrink-0 text-amber-600" />
          <div className="text-sm">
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
    <div className="space-y-6 max-w-4xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex flex-col items-center justify-center gap-4 sm:flex-row sm:items-center sm:justify-between">
        {isPromoKind && display.kind === "promo_active" && (
          <div
            className="flex flex-col items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 p-4 sm:flex-row sm:items-start gap-4 w-full sm:w-auto"
          >
            <Shield className="size-5 shrink-0 text-blue-600" />
            <div className="flex-1 text-sm">
              <p className="font-medium text-blue-800 mb-1 break-words text-center sm:text-left">
                Félicitations ! Vous bénéficiez d’un accès promotionnel offert par
                GazPoints.
              </p>
              <p className="mt-1 text-blue-700 break-words text-center sm:text-left">
                Profitez pleinement de toutes les fonctionnalités de votre espace
                vendeur pendant la période qui vous a été accordée.
              </p>
            </div>
          </div>
        )}
        <div className="flex flex-col items-center sm:items-start gap-2 w-full sm:w-auto">
          <h1 className="text-3xl font-bold tracking-tight text-center sm:text-left">
            Gestion de l’abonnement
          </h1>
          <p className="text-muted-foreground mt-1 text-center sm:text-left">
            Suivez votre statut, consultez l’historique et gérez vos paiements
          </p>
        </div>
        <div className="flex flex-col items-center sm:items-end gap-2 w-full sm:w-auto">
          <Button
            variant="outline"
            onClick={handleRefresh}
            disabled={refreshing}
            className="gap-2 w-full sm:w-auto"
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
      <Card className="shadow-sm border-border/50">
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-xl">
              <StatusIcon className={cn("size-5", statusConfig.color)} />
              Statut actuel
            </CardTitle>
            <Badge variant={statusConfig.variant} className={cn(statusConfig.color, "text-sm px-3 py-1")}>
              {display.title}
            </Badge>
          </div>
          <CardDescription className="mt-1">{display.message}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Main Info Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-muted/30 p-4 border border-border/50">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <DollarSign className="size-4 shrink-0" />
                Montant
              </div>
              <p className="text-2xl font-bold tabular-nums text-foreground">
                {subscription ? formatAmount(subscription.amount, subscription.currency) : "—"}
              </p>
            </div>

            <div className="rounded-xl bg-muted/30 p-4 border border-border/50">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Clock className="size-4 shrink-0" />
                Durée
              </div>
              <p className="text-2xl font-bold tabular-nums text-foreground">
                {relevantDurationDays ? `${relevantDurationDays} jours` : "—"}
              </p>
            </div>

            <div className="rounded-xl bg-muted/30 p-4 border border-border/50">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Calendar className="size-4 shrink-0" />
                Date de début
              </div>
              <p className="text-xl font-bold tabular-nums text-foreground">
                {relevantStartDate ? formatDate(relevantStartDate) : "—"}
              </p>
            </div>

            <div className="rounded-xl bg-muted/30 p-4 border border-border/50">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Calendar className="size-4 shrink-0" />
                {endDateLabel}
              </div>
              <p className="text-xl font-bold tabular-nums text-foreground">
                {relevantEndDate ? formatDate(relevantEndDate) : "—"}
              </p>
            </div>

            {(() => {
              const days = display.daysRemaining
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
          </div>

          {/* Subscription Meta */}
          <div className="grid gap-4 sm:grid-cols-2 border-t pt-4">
            {subscription?.lastPaymentAt && (
              <div>
                <p className="text-sm text-muted-foreground">Dernier paiement</p>
                <p className="font-mono text-sm text-foreground break-all">
                  {formatDateTime(subscription.lastPaymentAt)}
                </p>
              </div>
            )}
            {subscription?.lastPaymentReference && (
              <div className="sm:col-span-2">
                <p className="text-sm text-muted-foreground">Référence dernier paiement</p>
                <p className="font-mono text-sm text-foreground break-all">
                  {subscription.lastPaymentReference}
                </p>
              </div>
            )}
            {subscription?.cancelledAt && (
              <div className="sm:col-span-2">
                <p className="text-sm text-muted-foreground">Annulé le</p>
                <p className="font-mono text-sm text-destructive">
                  {formatDateTime(subscription.cancelledAt)}
                </p>
              </div>
            )}
          </div>

          {/* Action Button */}
          <div className="pt-2 border-t">
            <Link href="/dashboard/vendeur/abonnement" className="block">
              <Button className="w-full sm:w-auto min-w-[280px] h-12 gap-2" size="lg">
                <CreditCard className="size-4" />
                {display.kind === "paid_active" ? "Renouveler l’abonnement" : "Payer mon abonnement"}
              </Button>
            </Link>
            <p className="text-xs text-muted-foreground text-center mt-2">
              Paiement sécurisé via Mobile Money (MTN MoMo, Orange Money)
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Payment History */}
      <Card className="shadow-sm border-border/50">
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-xl">
              <History className="size-5 text-primary" />
              Historique des paiements
            </CardTitle>
            <span className="text-sm text-muted-foreground">
              {payments.length} transaction{payments.length > 1 ? "s" : ""}
            </span>
          </div>
          <CardDescription className="mt-1">Toutes les tentatives de paiement d’abonnement</CardDescription>
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <div className="text-center py-8">
              <Receipt className="size-12 mx-auto text-muted-foreground/50 mb-3" />
              <p className="text-muted-foreground">Aucun paiement enregistré</p>
              <p className="text-sm text-muted-foreground/70 mt-1">
                Vos paiements apparaîtront ici après confirmation
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {payments.map((payment) => {
                const statusConfig = getPaymentStatusConfig(payment.status)
                const StatusIcon = statusConfig.icon
                const showDelete = payment.status !== "completed"
                return (
                  <div
                    key={payment.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-lg border border-border/50 bg-muted/30"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", statusConfig.bg)}>
                        <StatusIcon className={cn("size-5", statusConfig.color)} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-foreground truncate">
                          {payment.vendorName || payment.geniuspayReference}
                        </p>
                        <p className="text-sm text-muted-foreground truncate">
                          {formatDateTime(payment.initiatedAt)} • {formatAmount(payment.amount, payment.currency)}
                          {payment.paymentMethod && ` • ${payment.paymentMethod}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col sm:items-end gap-1 sm:gap-0">
                      <Badge variant="outline" className={cn(statusConfig.bg, statusConfig.color, "text-xs")}>
                        {statusConfig.label}
                      </Badge>
                      {payment.status === "pending" && (
                        <p className="text-xs text-muted-foreground">Confirmation en cours...</p>
                      )}
                      {payment.completedAt && (
                        <p className="text-xs text-muted-foreground">
                          Confirmé le {formatDate(payment.completedAt)}
                        </p>
                      )}
                      {showDelete && (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => openDeleteDialog(payment.id)}
                          disabled={refreshing}
                          className="mt-2 sm:mt-0"
                        >
                          <Trash2 className="size-4 mr-1" />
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
        <Card className="shadow-sm border-border/50">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2 text-xl">
              <Clock className="size-5 text-primary" />
              Informations de l’abonnement actuel
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-muted-foreground">Créé le</dt>
                <dd className="font-medium text-foreground">{formatDateTime(subscription.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Mis à jour le</dt>
                <dd className="font-medium text-foreground">{formatDateTime(subscription.updatedAt)}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Statut</dt>
                <dd className="font-medium text-foreground">
                  <Badge variant={statusConfig.variant} className={cn(statusConfig.color)}>
                    {display.title}
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Montant mensuel</dt>
                <dd className="font-medium text-foreground">{formatAmount(subscription.amount, subscription.currency)}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-sm text-muted-foreground">Période de validité</dt>
                <dd className="font-medium text-foreground">
                  {subscription.currentPeriodStart ? formatDate(subscription.currentPeriodStart) : "—"}
                  {" → "}
                  {subscription.currentPeriodEnd ? formatDate(subscription.currentPeriodEnd) : "—"}
                </dd>
              </div>
              {subscription.cancelledAt && (
                <div className="sm:col-span-2">
                  <dt className="text-sm text-muted-foreground">Date d’annulation</dt>
                  <dd className="font-medium text-destructive">{formatDateTime(subscription.cancelledAt)}</dd>
                </div>
              )}
            </dl>

            {/* Renewal info */}
            <div className="rounded-lg bg-muted/30 p-4 border border-border/50">
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 mt-0.5 size-8 rounded-full bg-primary/10 flex items-center justify-center">
                  <Zap className="size-4 text-primary" />
                </div>
                <div>
                  <p className="font-medium text-foreground">Renouvellement automatique</p>
                  <p className="text-sm text-muted-foreground mt-0.5">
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
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Supprimer ce paiement ?</DialogTitle>
            <DialogDescription>
              Ce paiement sera masqué de votre historique personnel. La preuve
              de transaction reste conservée et accessible côté administrateur.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={closeDeleteDialog}>
              Annuler
            </Button>
            <Button
              variant="destructive"
              onClick={confirmDeletePayment}
              disabled={refreshing}
            >
              {refreshing ? <Loader2 className="size-4 animate-spin" /> : "Supprimer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}