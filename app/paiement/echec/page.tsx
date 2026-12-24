"use client"

import { Suspense, useCallback, useEffect, useState } from "react"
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
  AlertCircle,
  Loader2,
  RefreshCw,
  ArrowLeft,
  Clock,
  CheckCircle2,
} from "lucide-react"

export default function PaiementEchecPage() {
  // `useSearchParams()` doit être enveloppé dans une frontière Suspense pour
  // que la page puisse être pré-générée sans provoquer d'erreur de build.
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
          <Card className="w-full max-w-md">
            <CardContent className="py-12 text-center">
              <Loader2 className="size-10 animate-spin text-primary mx-auto mb-4" />
              <h2 className="text-xl font-semibold">Vérification du statut…</h2>
              <p className="text-muted-foreground mt-2">Un instant s&apos;il vous plaît.</p>
            </CardContent>
          </Card>
        </div>
      }
    >
      <PaiementEchecContent />
    </Suspense>
  )
}

type VerificationState =
  | "checking"
  | "failed"
  | "pending"
  | "error"
  | "unauthenticated"

function PaiementEchecContent() {
  const searchParams = useSearchParams()
  const ref = searchParams.get("ref")

  const [state, setState] = useState<VerificationState>("checking")
  const [message, setMessage] = useState<string | null>(null)

  /**
   * Le retour sur cette page (redirect CamPay) NE PROUVE RIEN : on demande au
   * serveur de re-vérifier la transaction auprès de l'API CamPay. Un paiement
   * peut avoir réussi malgré cette redirection (ou être encore en cours).
   */
  const verify = useCallback(async (): Promise<VerificationState> => {
    if (!ref) {
      // Sans référence, on ne peut rien vérifier : on affiche l'échec.
      return "failed"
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
        | { outcome?: string; error?: string }
        | null

      if (!res.ok || !data?.outcome) {
        setMessage(
          "Nous n&apos;avons pas pu confirmer l'État du paiement. Vous pouvez rev&eacute;rifier."
        )
        return "error"
      }
      if (data.outcome === "confirmed") {
        // Paiement finalement confirmé : on bascule sur la page de succès.
        window.location.replace(`/paiement/succes?ref=${encodeURIComponent(ref)}`)
        return "checking"
      }
      if (data.outcome === "pending") return "pending"
      return "failed"
    } catch {
      setMessage("Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez.")
      return "error"
    }
  }, [ref])

  useEffect(() => {
    let cancelled = false

    const run = async () => {
      const outcome = await verify()
      if (!cancelled) setState(outcome)
    }

    void run()

    return () => {
      cancelled = true
    }
  }, [verify])

  const handleRetryCheck = async () => {
    setState("checking")
    const outcome = await verify()
    setState(outcome)
  }

  const retryHref = ref
    ? `/paiement/echec?ref=${encodeURIComponent(ref)}`
    : "/dashboard/vendeur/abonnement"

  if (state === "checking") {
    return (
      <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardContent className="py-12 text-center">
            <Loader2 className="size-10 animate-spin text-primary mx-auto mb-4" />
            <h2 className="text-xl font-semibold">Vérification du statut…</h2>
            <p className="text-muted-foreground mt-2">
              Nous vérifions votre paiement auprès de CamPay.
            </p>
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
          <CardContent>
            <Link
              href={`/connexion?redirect=${encodeURIComponent(retryHref)}`}
              className="block"
            >
              <Button className="w-full gap-2" size="lg">
                Se connecter
              </Button>
            </Link>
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
              CamPay n&apos;a pas encore finalis&eacute; la confirmation de votre paiement.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-center">
            <div className="rounded-lg bg-primary/5 p-4 border border-primary/10">
              <p className="text-sm text-primary font-medium">
                Votre paiement n&apos;est pas perdu : ne le relancez pas.
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                L&apos;abonnement sera activ&eacute; automatiquement d&egrave;s la confirmation CamPay.
              </p>
            </div>
            {ref && (
              <p className="text-xs text-muted-foreground font-mono break-all">
                Référence : {ref}
              </p>
            )}
            <div className="pt-2 space-y-3">
              <Link href={`/paiement/succes?ref=${encodeURIComponent(ref ?? "")}`} className="block">
                <Button className="w-full gap-2" size="lg">
                  <RefreshCw className="size-4" />
                  Vérifier le statut
                </Button>
              </Link>
              <Link href="/dashboard/vendeur/abonnement" className="block">
                <Button variant="outline" className="w-full gap-2" size="lg">
                  <ArrowLeft className="size-4" />
                  Retour à la page abonnement
                </Button>
              </Link>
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
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
              <AlertCircle className="size-8" />
            </div>
            <CardTitle className="text-2xl font-bold text-destructive">
              Statut indéterminé
            </CardTitle>
            <CardDescription>
              Nous ne pouvons pas confirmer l&apos;état de votre paiement pour le moment.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-center">
            <div className="rounded-lg bg-muted/50 p-4 border border-border/50">
              <p className="text-sm text-muted-foreground">{message}</p>
            </div>
            <div className="pt-1 space-y-3">
              <Button
                onClick={() => void handleRetryCheck()}
                className="w-full gap-2"
                size="lg"
              >
                <RefreshCw className="size-4" />
                Revérifier maintenant
              </Button>
              <Link href="/dashboard/vendeur/abonnement" className="block">
                <Button variant="outline" className="w-full gap-2" size="lg">
                  <ArrowLeft className="size-4" />
                  Retour à la page abonnement
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // state === "failed" — échec confirmé par la vérification serveur (API CamPay).
  return (
    <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
      <Card className="w-full max-w-md border-destructive/20">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
            <AlertCircle className="size-8" />
          </div>
          <CardTitle className="text-2xl font-bold text-destructive">
            Paiement non finalisé
          </CardTitle>
          <CardDescription>
            Votre abonnement n&apos;a pas pu &ecirc;tre activ&eacute;
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          <div className="rounded-lg bg-destructive/5 p-4 border border-destructive/20">
            <p className="text-sm text-destructive font-medium">
              CamPay a confirmé un échec ou une annulation
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Aucuns frais n&apos;ont &eacute;t&eacute; pr&eacute;lev&eacute;s. Vous pouvez r&eacute;essayer &agrave; tout moment.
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
              onClick={() => void handleRetryCheck()}
            >
              <CheckCircle2 className="size-4" />
              Revérifier le statut
            </Button>
            <Link href="/dashboard/vendeur/abonnement" className="block">
              <Button variant="ghost" className="w-full gap-2" size="lg">
                <ArrowLeft className="size-4" />
                Retour à la page abonnement
              </Button>
            </Link>
          </div>
          <p className="text-xs text-muted-foreground">
            Besoin d&apos;aide ? Contactez-nous &agrave; gazpoints@gmail.com
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
