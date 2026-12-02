"use client"

import { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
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
import { PaymentModal } from "@/components/ui/payment-modal"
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
  Bell,
} from "lucide-react"
import { cn } from "@/lib/utils"

interface SubscriptionStatus {
  status: "active" | "inactive" | "past_due" | "cancelled" | "missing"
  currentPeriodEnd: string | null
  daysRemaining: number | null
  amount: number
}

export default function VendorSubscriptionPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const reason = searchParams.get("reason")

  const [subscription, setSubscription] = useState<SubscriptionStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [paying, setPaying] = useState(false)
  const [securityExpanded, setSecurityExpanded] = useState(false)
  const [paymentModalOpen, setPaymentModalOpen] = useState(false)
  const [paymentModalLoading, setPaymentModalLoading] = useState(false)
  const [paymentModalError, setPaymentModalError] = useState<string | null>(null)

  useEffect(() => {
    async function loadSubscription() {
      try {
        const res = await fetch("/api/vendor/subscription/status", {
          headers: { Accept: "application/json" },
          cache: "no-store",
        })
        if (res.ok) {
          const data = await res.json()
          setSubscription(data.subscription)
        }
      } catch {
        setSubscription({ status: "missing", currentPeriodEnd: null, daysRemaining: null, amount: 5000 })
      } finally {
        setLoading(false)
      }
    }
    loadSubscription()
  }, [])

  const handlePaySubscription = () => {
    setPaymentModalError(null)
    setPaymentModalOpen(true)
  }

  const handlePaymentModalSubmit = async (credentials: { username: string; password: string }) => {
    setPaymentModalLoading(true)
    setPaymentModalError(null)
    try {
      const res = await fetch("/api/vendor/subscription/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campayUsername: credentials.username,
          campayPassword: credentials.password,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.checkoutUrl) {
        throw new Error(data.error || "Impossible d'initialiser le paiement")
      }
      setPaymentModalOpen(false)
      window.location.href = data.checkoutUrl
    } catch (err) {
      setPaymentModalError(err instanceof Error ? err.message : "Erreur lors du paiement")
    } finally {
      setPaymentModalLoading(false)
    }
  }

  const getStatusConfig = (status: SubscriptionStatus["status"]) => {
    switch (status) {
      case "active":
        return { label: "Actif", variant: "default" as const, icon: CheckCircle2, color: "text-success" }
      case "inactive":
        return { label: "Inactif", variant: "secondary" as const, icon: Clock, color: "text-muted-foreground" }
      case "past_due":
        return { label: "En retard", variant: "destructive" as const, icon: AlertCircle, color: "text-destructive" }
      case "cancelled":
        return { label: "Annulé", variant: "outline" as const, icon: Shield, color: "text-destructive" }
      case "missing":
        return { label: "Aucun abonnement", variant: "outline" as const, icon: AlertCircle, color: "text-destructive" }
      default:
        return { label: status, variant: "outline" as const, icon: AlertCircle, color: "text-muted-foreground" }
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

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  const statusConfig = subscription ? getStatusConfig(subscription.status) : getStatusConfig("missing")
  const StatusIcon = statusConfig.icon
  const isActive = subscription?.status === "active"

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
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2">
              <CardTitle className="flex items-center gap-2 text-xl">
                <StatusIcon className={cn("size-5", statusConfig.color)} />
                Statut de l'abonnement
              </CardTitle>
              <Badge variant={statusConfig.variant} className={cn("text-capitalize", statusConfig.color, "text-sm px-3 py-1")}>
                {statusConfig.label}
              </Badge>
            </div>
            <Link
              href="/dashboard/vendeur/abonnement/detail"
              className="flex items-center gap-1 text-sm text-primary hover:underline whitespace-nowrap"
            >
              <ChevronRight className="size-4" />
              Voir les détails
            </Link>
          </div>
          <CardDescription className="mt-1">Informations détaillées sur votre abonnement vendeur</CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Main Info Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Price */}
            <div className="rounded-xl bg-muted/30 p-4 border border-border/50">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <DollarSign className="size-4 shrink-0" />
                Prix mensuel
              </div>
              <p className="text-2xl font-bold tabular-nums text-foreground">
                {(subscription?.amount ?? 5000).toLocaleString("fr-FR")} FCFA
              </p>
            </div>

            {/* Duration */}
            <div className="rounded-xl bg-muted/30 p-4 border border-border/50">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Clock className="size-4 shrink-0" />
                Durée
              </div>
              <p className="text-2xl font-bold tabular-nums text-foreground">30 jours</p>
            </div>

            {/* Start Date */}
            {subscription?.currentPeriodEnd && (
              <div className="rounded-xl bg-muted/30 p-4 border border-border/50">
                <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                  <Calendar className="size-4 shrink-0" />
                  Date de début
                </div>
                <p className="text-xl font-bold tabular-nums text-foreground">
                  {formatDate(new Date(new Date(subscription.currentPeriodEnd).getTime() - 30 * 24 * 60 * 60 * 1000).toISOString())}
                </p>
              </div>
            )}

            {/* Expiry Date */}
            {subscription?.currentPeriodEnd && (
              <div className="rounded-xl bg-muted/30 p-4 border border-border/50">
                <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                  <Calendar className="size-4 shrink-0" />
                  Expire le
                </div>
                <p className="text-xl font-bold tabular-nums text-foreground">
                  {formatDate(subscription.currentPeriodEnd)}
                </p>
              </div>
            )}

            {/* Days Remaining - full width on mobile */}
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

            {/* Payment Button - Centered below days remaining */}
            {(() => {
              const days = subscription?.daysRemaining ?? null
              if (days === null || days < 0) return null
              return (
                <div className="sm:col-span-2 lg:col-span-4 flex justify-center">
                  <Button
                    onClick={handlePaySubscription}
                    disabled={paymentModalLoading || isActive}
                    className="w-full sm:w-auto min-w-[280px] h-12 gap-2"
                    size="lg"
                  >
                    {paymentModalLoading ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Initialisation du paiement…
                      </>
                    ) : isActive ? (
                      <>
                        <CheckCircle2 className="size-4" />
                        Abonnement actif
                      </>
                    ) : (
                      <>
                        <CreditCard className="size-4" />
                        Payer mon abonnement
                      </>
                    )}
                  </Button>
                </div>
              )
            })()}
          </div>

          {/* Renewal Info */}
          <div className="rounded-lg bg-muted/30 p-4 border border-border/50">
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 mt-0.5 size-8 rounded-full bg-primary/10 flex items-center justify-center">
                <Zap className="size-4 text-primary" />
              </div>
              <div>
                <p className="font-medium text-foreground">Renouvellement automatique</p>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Votre abonnement se renouvelle automatiquement tous les 30 jours.
                  Le prélèvement de 5 000 FCFA s'effectue via Mobile Money (MTN MoMo ou Orange Money).
                  Vous pouvez résilier à tout moment depuis cette page.
                </p>
              </div>
            </div>
          </div>

          {/* Features included */}
          <div className="pt-2 border-t">
            <h3 className="text-lg font-semibold mb-4">Ce que l'abonnement inclut</h3>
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
        </CardContent>
      </Card>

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
              <div className="flex-1 min-w-[180px] flex items-center gap-2 p-3 rounded-lg bg-muted/30 border border-border/50">
                <div className="flex-shrink-0 size-8 rounded-full bg-primary/10 flex items-center justify-center">
                  <Shield className="size-4 text-primary" />
                </div>
                <span className="text-sm font-medium text-foreground">Mobile Money agréé Cameroun</span>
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
              <span className="text-sm font-medium text-foreground">Abonnement : 5 000 FCFA</span>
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
        const days = subscription?.daysRemaining ?? null
        const status = subscription?.status ?? "missing"
        const expiryDate = subscription?.currentPeriodEnd
        const formattedExpiry = expiryDate ? formatDate(expiryDate) : null

        // Determine warning state
        let warning: { title: string; message: string; variant: "destructive" | "warning" | "default"; icon: typeof AlertCircle | typeof Bell } | null = null

        if (status === "past_due" || status === "cancelled" || status === "missing") {
          warning = {
            title: "Abonnement inactif",
            message: "Votre abonnement est inactif. Souscrivez ou bénéficiez d'un accès promotionnel pour utiliser votre dashboard vendeur.",
            variant: "destructive",
            icon: AlertCircle,
          }
        } else if (status === "inactive") {
          warning = {
            title: "Abonnement expiré",
            message: formattedExpiry ? `Votre abonnement a expiré le ${formattedExpiry}. Renouvelez-le pour retrouver l'accès à votre dashboard.` : "Votre abonnement a expiré. Renouvelez-le pour retrouver l'accès à votre dashboard.",
            variant: "destructive",
            icon: AlertCircle,
          }
        } else if (days !== null && days >= 0 && days <= 7) {
          warning = {
            title: "Abonnement bientôt expiré",
            message: formattedExpiry ? `Attention ! Votre abonnement expire le ${formattedExpiry}. Pensez à le renouveler.` : `Attention ! Votre abonnement expire dans ${days} jour${days > 1 ? "s" : ""}. Pensez à le renouveler.`,
            variant: "warning",
            icon: Bell,
          }
        }

        if (!warning) return null

        const Icon = warning.icon
        const borderColor = warning.variant === "destructive" ? "border-destructive/20" : "border-amber-200"
        const bgColor = warning.variant === "destructive" ? "bg-destructive/5" : "bg-amber-50"
        const iconColor = warning.variant === "destructive" ? "text-destructive" : "text-amber-600"
        const titleColor = warning.variant === "destructive" ? "text-destructive" : "text-amber-800"

        return (
          <div className={cn("rounded-lg border", borderColor, bgColor, "p-4")} role="alert">
            <div className="flex items-start gap-3">
              <Icon className={cn("mt-0.5 size-5 shrink-0", iconColor)} />
              <div className="text-sm">
                <p className="font-medium text-foreground mb-1">{warning.title}</p>
                <p className={cn("text-muted-foreground", titleColor === "text-destructive" && "text-destructive/80", titleColor === "text-amber-800" && "text-amber-800")}>
                  {warning.message}
                </p>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Back Link */}
      <div className="text-center pt-4">
        <Link href="/dashboard/vendeur" className="flex items-center justify-center gap-1 text-sm text-primary hover:underline">
          <ArrowLeft className="size-4" />
          Retour au tableau de bord
        </Link>
      </div>

      {/* Payment Modal */}
      <PaymentModal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        onSubmit={handlePaymentModalSubmit}
        isLoading={paymentModalLoading}
        error={paymentModalError}
      />
    </div>
  )
}