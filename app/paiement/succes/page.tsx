"use client"

import { Suspense, useEffect, useState } from "react"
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
import { CheckCircle2, Loader2, CreditCard, ArrowRight } from "lucide-react"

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
                Nous confirmons votre paiement Campay. Cela peut prendre quelques instants.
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

function PaiementSuccesContent() {
  const searchParams = useSearchParams()
  const ref = searchParams.get("ref")

  const [verified, setVerified] = useState(false)
  const [checking, setChecking] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!ref) {
      setError("Référence de paiement manquante")
      setChecking(false)
      return
    }

    async function verifyPayment() {
      try {
        const res = await fetch(`/api/vendor/subscription/status`, {
          headers: { Accept: "application/json" },
          cache: "no-store",
        })
        if (res.ok) {
          const data = await res.json()
          if (data.subscription?.status === "active") {
            setVerified(true)
          } else {
            setTimeout(verifyPayment, 3000)
          }
        }
      } catch {
        setTimeout(verifyPayment, 3000)
      }
    }

    verifyPayment()
  }, [ref])

  if (checking && !verified) {
    return (
      <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardContent className="py-12 text-center">
            <Loader2 className="size-10 animate-spin text-primary mx-auto mb-4" />
            <h2 className="text-xl font-semibold">Vérification du paiement…</h2>
            <p className="text-muted-foreground mt-2">
              Nous confirmons votre paiement Campay. Cela peut prendre quelques instants.
            </p>
            {ref && <p className="text-xs text-muted-foreground mt-4">Référence : {ref}</p>}
          </CardContent>
        </Card>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
        <Card className="w-full max-w-md border-destructive/20">
          <CardContent className="py-12 text-center">
            <div className="mx-auto mb-4 flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <circle cx={12} cy={12} r={10} />
                <line x1={15} y1={9} x2={9} y2={15} />
                <line x1={9} y1={9} x2={15} y2={15} />
              </svg>
            </div>
            <h2 className="text-xl font-semibold text-destructive">Erreur de vérification</h2>
            <p className="text-muted-foreground mt-2">{error}</p>
            <div className="mt-6 flex gap-3 justify-center">
              <Button variant="outline" onClick={() => window.location.reload()}>
                Réessayer
              </Button>
              <Link href="/dashboard/vendeur/abonnement">
                <Button>Voir mon abonnement</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-xl bg-success/10 text-success">
            <CheckCircle2 className="size-8" />
          </div>
          <CardTitle className="text-2xl font-bold">Paiement confirmé !</CardTitle>
          <CardDescription>Votre abonnement vendeur est maintenant actif</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          <div className="rounded-lg bg-success/5 p-4 border border-success/20">
            <p className="text-sm text-success font-medium">Abonnement activé pour 30 jours</p>
            <p className="text-xs text-muted-foreground mt-1">
              Accès au tableau de bord vendeur débloqué
            </p>
          </div>
          {ref && (
            <p className="text-xs text-muted-foreground">
              Référence de transaction : <span className="font-mono">{ref}</span>
            </p>
          )}
          <div className="pt-4">
            <Link href="/dashboard/vendeur">
              <Button className="w-full gap-2" size="lg">
                <CreditCard className="size-4" />
                Accéder au tableau de bord
                <ArrowRight className="size-4" />
              </Button>
            </Link>
          </div>
          <p className="text-xs text-muted-foreground">
            Une facture PDF a été envoyée à votre adresse email.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}