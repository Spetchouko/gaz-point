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
  ChevronRight,
  Lock,
} from "lucide-react"
import { cn } from "@/lib/utils"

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
  initiatedAt: string
  completedAt: string | null
  webhookReceivedAt: string | null
  webhookVerified: boolean
  environment: string
}

interface HistoryData {
  subscription: SubscriptionDetail | null
  payments: PaymentTransaction[]
}

const getStatusConfig = (status: SubscriptionDetail["status"]) => {
  switch (status) {
    case "active":
      return { label: "Actif", variant: "default" as const, icon: CheckCircle2, color: "text-success", bg: "bg-success/10" }
    case "inactive":
      return { label: "Inactif", variant: "secondary" as const, icon: Clock, color: "text-muted-foreground", bg: "bg-muted" }
    case "past_due":
      return { label: "Expiré", variant: "destructive" as const, icon: AlertCircle, color: "text-destructive", bg: "bg-destructive/10" }
    case "cancelled":
      return { label: "Annulé", variant: "outline" as const, icon: Shield, color: "text-destructive", bg: "bg-destructive/10" }
    case "missing":
      return { label: "Aucun abonnement", variant: "outline" as const, icon: AlertCircle, color: "text-destructive", bg: "bg-destructive/10" }
    default:
      return { label: status, variant: "outline" as const, icon: AlertCircle, color: "text-muted-foreground", bg: "bg-muted" }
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
  })
}

const formatAmount = (amount: number, currency = "XAF") => {
  return `${amount.toLocaleString("fr-FR")} ${currency}`
}

export default function VendorSubscriptionDetailPage() {
  const [data, setData] = useState<HistoryData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const fetchHistory = async () => {
    try {
      const res = await fetch("/api/vendor/subscription/history", {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
      if (res.ok) {
        const json = await res.json()
        setData(json)
      }
    } catch {
      // Silently fail, keep loading state
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    fetchHistory()
  }, [])

  const handleRefresh = () => {
    setRefreshing(true)
    fetchHistory()
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  const subscription = data?.subscription
  const payments = data?.payments ?? []
  const statusConfig = subscription ? getStatusConfig(subscription.status) : getStatusConfig("missing")
  const StatusIcon = statusConfig.icon

  return (
    <div className="space-y-6 max-w-4xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Gestion de l'abonnement</h1>
          <p className="text-muted-foreground mt-1">
            Suivez votre statut, consultez l'historique et gérez vos paiements
          </p>
        </div>
        <Button
          variant="outline"
          onClick={handleRefresh}
          disabled={refreshing}
          className="gap-2"
        >
          {refreshing ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <RefreshCw className="size-4" />
          )}
          Actualiser
        </Button>
      </div>

      {/* Current Status Card */}
      <Card className="shadow-sm border-border/50">
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-xl">
              <StatusIcon className={cn("size-5", statusConfig.color)} />
              Statut actuel
            </CardTitle>
            <Badge variant={statusConfig.variant} className={cn("text-capitalize", statusConfig.color, "text-sm px-3 py-1")}>
              {statusConfig.label}
            </Badge>
          </div>
          <CardDescription className="mt-1">Informations détaillées de votre abonnement en cours</CardDescription>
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
                {formatAmount(subscription?.amount ?? 5000)}
              </p>
            </div>

            <div className="rounded-xl bg-muted/30 p-4 border border-border/50">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Clock className="size-4 shrink-0" />
                Durée
              </div>
              <p className="text-2xl font-bold tabular-nums text-foreground">30 jours</p>
            </div>

            <div className="rounded-xl bg-muted/30 p-4 border border-border/50">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Calendar className="size-4 shrink-0" />
                Date de début
              </div>
              <p className="text-xl font-bold tabular-nums text-foreground">
                {subscription?.currentPeriodStart ? formatDate(subscription.currentPeriodStart) : "—"}
              </p>
            </div>

            <div className="rounded-xl bg-muted/30 p-4 border border-border/50">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Calendar className="size-4 shrink-0" />
                Expire le
              </div>
              <p className="text-xl font-bold tabular-nums text-foreground">
                {subscription?.currentPeriodEnd ? formatDate(subscription.currentPeriodEnd) : "—"}
              </p>
            </div>

            {(() => {
              const days = subscription?.daysRemaining ?? null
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
            <div>
              <p className="text-sm text-muted-foreground">ID abonnement</p>
              <p className="font-mono text-sm text-foreground break-all">
                {subscription?.id ?? "—"}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Dernier paiement</p>
              <p className="font-mono text-sm text-foreground break-all">
                {subscription?.lastPaymentAt ? formatDateTime(subscription.lastPaymentAt) : "—"}
              </p>
            </div>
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
                {subscription?.status === "active" ? "Renouveler l'abonnement" : "Payer mon abonnement"}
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
          <CardDescription className="mt-1">Toutes les tentatives de paiement d'abonnement</CardDescription>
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
                          {payment.geniuspayReference}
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
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Subscription History (if we had multiple subscriptions - for now show current) */}
      {subscription && (
        <Card className="shadow-sm border-border/50">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2 text-xl">
              <Clock className="size-5 text-primary" />
              Informations de l'abonnement actuel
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
                    {statusConfig.label}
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
                  <dt className="text-sm text-muted-foreground">Date d'annulation</dt>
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
                    Vous pouvez résilier à tout moment depuis la page d'abonnement.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Back Link */}
      <div className="text-center pt-4">
        <Link href="/dashboard/vendeur/abonnement" className="flex items-center justify-center gap-1 text-sm text-primary hover:underline">
          <ChevronRight className="size-4 rotate-180" />
          Retour à la page d'abonnement
        </Link>
      </div>
    </div>
  )
}