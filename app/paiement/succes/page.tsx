"use client"

import { Suspense, useCallback, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  CheckCircle2,
  Loader2,
  CreditCard,
  ArrowRight,
  Clock,
  AlertCircle,
  RefreshCw,
  XCircle,
} from "lucide-react"

export default function PaiementSuccesPage() {
  // `useSearchParams()` doit être enveloppé dans une frontière Suspense pour
  // que la page puisse être pré-générée sans provoquer d'erreur de build.
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
          <Card className="w-full max-w-md">
            <CardContent className="py-12 text-center">
              <Loader2 className="size-10 animate-spin text-primary mx-auto mb-4" />
              <h2 className="text-xl font-semibold">Vérification du paiement…</h2>
              <p className="text-muted-foreground mt-2">
                Nous confirmons votre paiement CamPay. Cela peut prendre quelques instants.
              </p>
            </CardContent>
          </Card>
        </div>
      }
    >
      <PaiementSuccesContent />
    </Suspense>
  )
}

type VerificationState =
  | "checking"
  | "confirmed"
  | "pending"
  | "failed"
  | "error"
  | "unauthenticated"

interface SubscriptionInfo {
  status: string
  currentPeriodStart?: string | null
  currentPeriodEnd: string | null
  paidAt?: string | null
  daysRemaining: number | null
  amount: number
  currency?: string
  durationDays?: number
}

/** Nombre maximum de re-vérifications automatiques (paiement en cours). */
const MAX_AUTO_CHECKS = 8
/** Délai entre deux re-vérifications automatiques. */
const AUTO_CHECK_DELAY_MS = 4000

function formatDate(dateString: string | null) {
  if (!dateString) return "—"
  return new Date(dateString).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
}

/** Montant confirmé côté serveur, formaté selon la devise (XAF → FCFA). */
function formatAmount(amount?: number | null, currency?: string | null) {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return "—"
  const code = (currency || "XAF").toUpperCase()
  const label = code === "XAF" ? "FCFA" : code
  return `${amount.toLocaleString("fr-FR")} ${label}`
}

function PaiementSuccesContent() {
  const searchParams = useSearchParams()
  const ref = searchParams.get("ref")

  const [state, setState] = useState<VerificationState>("checking")
  const [message, setMessage] = useState<string | null>(null)
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null)
  const autoChecksRef = useRef(0)

  /**
   * Demande une vérification au serveur. Le serveur re-vérifie la transaction
   * auprès de l'API CamPay : le navigateur ne valide jamais le paiement seul.
   */
  const verify = useCallback(async (): Promise<VerificationState> => {
    if (!ref) {
      setMessage("Référence de paiement manquante")
      return "error"
    }
    try {
      const res = await fetch(`/api/vendor/subscription/verify?ref=${encodeURIComponent(ref)}`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
      if (res.status === 401) {
        return "unauthenticated"
      }
      const data = (await res.json().catch(() => null)) as
        | {
            outcome?: string
            error?: string
            subscription?: SubscriptionInfo
          }
        | null

      if (!res.ok || !data?.outcome) {
        setMessage(data?.error || "Vérification impossible pour le moment.")
        return "error"
      }
      if (data.subscription) {
        setSubscription(data.subscription)
      }
      if (data.outcome === "confirmed") return "confirmed"
      if (data.outcome === "pending") return "pending"
      if (data.outcome === "failed") return "failed"

      setMessage(
        "Le paiement n'a pas pu être vérifié. L'abonnement reste inactif tant que CamPay n'a pas confirmé le paiement."
      )
      return "error"
    } catch {
      setMessage("Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez.")
      return "error"
    }
  }, [ref])

  useEffect(() => {
    if (!ref) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState("error")
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMessage("Référence de paiement manquante")
      return
    }

    let cancelled = false
    let timer: number | undefined

    const run = async () => {
      const outcome = await verify()
      if (cancelled) return
      // Paiement encore en attente : on relance quelques vérifications
      // automatiques, puis on laisse l'utilisateur vérifier manuellement.
      if (outcome === "pending" && autoChecksRef.current < MAX_AUTO_CHECKS) {
        autoChecksRef.current += 1
        setState("pending")
        timer = window.setTimeout(() => void run(), AUTO_CHECK_DELAY_MS)
        return
      }
      setState(outcome)
    }

    void run()

    return () => {
      cancelled = true
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [ref, verify])

  const handleManualCheck = async () => {
    setState("checking")
    const outcome = await verify()
    setState(outcome)
  }

  const retryHref = ref
    ? `/paiement/succes?ref=${encodeURIComponent(ref)}`
    : "/dashboard/vendeur/abonnement"

  if (state === "checking") {
    return (
      <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardContent className="py-12 text-center">
            <Loader2 className="size-10 animate-spin text-primary mx-auto mb-4" />
            <h2 className="text-xl font-semibold">Vérification du paiement…</h2>
            <p className="text-muted-foreground mt-2">
              Nous confirmons votre paiement CamPay. Cela peut prendre quelques instants.
            </p>
            {ref && (
              <p className="text-xs text-muted-foreground mt-4 font-mono break-all">
                Référence : {ref}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  if (state === "unauthenticated") {
    return (
      <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <AlertCircle className="size-8" />
            </div>
            <CardTitle className="text-2xl font-bold">Session requise</CardTitle>
            <CardDescription>
              Reconnectez-vous pour vérifier l&apos;état de votre paiement.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Link
              href={`/connexion?redirect=${encodeURIComponent(retryHref)}`}
              className="block"
            >
              <Button className="w-full gap-2" size="lg">
                Se connecter
                <ArrowRight className="size-4" />
              </Button>
            </Link>
            <p className="text-xs text-muted-foreground text-center">
              Votre paiement reste enregistré : il sera confirmé dès la reconnexion.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (state === "pending") {
    return (
      <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Clock className="size-8 animate-pulse" />
            </div>
            <CardTitle className="text-2xl font-bold">Confirmation en cours</CardTitle>
            <CardDescription>
              Votre paiement est en cours de confirmation par CamPay.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-center">
            <div className="rounded-lg bg-primary/5 p-4 border border-primary/10">
              <p className="text-sm text-primary font-medium">
                Ne relancez pas le paiement, votre abonnement sera activé automatiquement.
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                La confirmation prend généralement quelques instants.
              </p>
            </div>
            {ref && (
              <p className="text-xs text-muted-foreground font-mono break-all">
                Référence : {ref}
              </p>
            )}
            <div className="pt-2 space-y-3">
              <Button onClick={() => void handleManualCheck()} className="w-full gap-2" size="lg">
                <RefreshCw className="size-4" />
                Vérifier maintenant
              </Button>
              <Link href="/dashboard/vendeur/abonnement" className="block">
                <Button variant="outline" className="w-full gap-2" size="lg">
                  Voir mon abonnement
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (state === "failed") {
    return (
      <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
        <Card className="w-full max-w-md border-destructive/20">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
              <XCircle className="size-8" />
            </div>
            <CardTitle className="text-2xl font-bold text-destructive">
              Paiement non abouti
            </CardTitle>
            <CardDescription>
              CamPay a confirm&eacute; un &eacute;chec ou une annulation : votre abonnement n&apos;a pas &eacute;t&eacute;
              activé.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-center">
            <div className="rounded-lg bg-destructive/5 p-4 border border-destructive/20">
              <p className="text-sm text-destructive font-medium">
                Aucun montant n&apos;a &eacute;t&eacute; d&e9bit&eacute; ou le paiement a &eacute;chou&eacute;.
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Vous pouvez réessayer à tout moment.
              </p>
            </div>
            {ref && (
              <p className="text-xs text-muted-foreground font-mono break-all">
                Référence : {ref}
              </p>
            )}
            <div className="pt-2 space-y-3">
              <Link href="/dashboard/vendeur/abonnement" className="block">
                <Button className="w-full gap-2" size="lg">
                  <RefreshCw className="size-4" />
                  Réessayer le paiement
                </Button>
              </Link>
              <Button
                variant="outline"
                className="w-full gap-2"
                size="lg"
                onClick={() => void handleManualCheck()}
              >
                Revérifier le statut
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (state === "error") {
    return (
      <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
        <Card className="w-full max-w-md border-destructive/20">
          <CardContent className="py-12 text-center">
            <div className="mx-auto mb-4 flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertCircle className="size-5" />
            </div>
            <h2 className="text-xl font-semibold text-destructive">Erreur de vérification</h2>
            <p className="text-muted-foreground mt-2">{message}</p>
            <div className="mt-6 flex flex-col gap-3">
              <Button variant="outline" onClick={() => void handleManualCheck()} className="gap-2">
                <RefreshCw className="size-4" />
                Réessayer
              </Button>
              <Link href="/dashboard/vendeur/abonnement">
                <Button className="w-full">Voir mon abonnement</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // state === "confirmed" — affiché uniquement après confirmation serveur
  // (laquelle repose sur la vérification de l'API CamPay). Les informations
  // affichées proviennent de la transaction confirmée en base, jamais du
  // simple fait d'avoir été redirigé vers cette page.
  const durationDays = subscription?.durationDays ?? 30
  const paidAt = subscription?.paidAt ?? subscription?.currentPeriodStart ?? null

  return (
    <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-xl bg-success/10 text-success">
            <CheckCircle2 className="size-8" />
          </div>
          <CardTitle className="text-2xl font-bold">Paiement effectué avec succès !</CardTitle>
          <CardDescription>Votre abonnement vendeur est maintenant actif</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          <div className="rounded-lg bg-success/5 p-4 border border-success/20 space-y-1">
            <p className="text-sm text-success font-medium">
              Abonnement activé pour {durationDays} jours
              {subscription?.currentPeriodEnd
                ? ` — expire le ${formatDate(subscription.currentPeriodEnd)}`
                : ""}
            </p>
            <p className="text-xs text-muted-foreground">
              Accès au tableau de bord vendeur débloqué
            </p>
          </div>

          {/* Détails du paiement confirmé par le serveur */}
          <dl className="divide-y divide-border/50 rounded-lg border border-border/50 text-sm">
            <div className="flex items-center justify-between gap-3 px-4 py-2.5">
              <dt className="text-muted-foreground">Montant payé</dt>
              <dd className="font-semibold tabular-nums">
                {formatAmount(subscription?.amount, subscription?.currency)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-2.5">
              <dt className="text-muted-foreground">Date du paiement</dt>
              <dd className="font-semibold tabular-nums">{formatDate(paidAt)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-2.5">
              <dt className="text-muted-foreground">Dur&eacute;e de l&apos;abonnement</dt>
              <dd className="font-semibold tabular-nums">{durationDays} jours</dd>
            </div>
          </dl>

          {ref && (
            <p className="text-xs text-muted-foreground font-mono break-all">
              Référence de transaction : {ref}
            </p>
          )}
          <div className="pt-4">
            <Link href="/dashboard/vendeur">
              <Button className="w-full gap-2" size="lg">
                <CreditCard className="size-4" />
                Accéder à mon tableau de bord
                <ArrowRight className="size-4" />
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
