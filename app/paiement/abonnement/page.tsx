"use client"

import { Suspense, useEffect, useState } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Loader2, CreditCard, AlertCircle, ArrowRight } from "lucide-react"

export default function PaiementAbonnementPage() {
  // `useSearchParams()` doit être enveloppé dans une frontière Suspense pour
  // que la page puisse être pré-générée sans provoquer d'erreur de build.
  return (
    <Suspense fallback={<PaymentRedirectFallback />}>
      <PaiementAbonnementContent />
    </Suspense>
  )
}

function PaymentRedirectFallback() {
  return (
    <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
      <Card className="w-full max-w-md">
        <CardContent className="py-12 text-center">
          <Loader2 className="size-10 animate-spin text-primary mx-auto mb-4" />
          <h2 className="text-xl font-semibold">Redirection vers Campay…</h2>
          <p className="text-muted-foreground mt-2">
            Préparation du paiement Mobile Money sécurisé.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

function PaiementAbonnementContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const ref = searchParams.get("ref")

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!ref) {
      setError("Référence de paiement manquante")
      setLoading(false)
      return
    }

    // Redirect to Campay checkout
    async function redirectToCampay() {
      try {
        const res = await fetch("/api/vendor/subscription/initiate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        })
        const data = await res.json()
        if (!res.ok || !data.checkoutUrl) {
          throw new Error(data.error || "Impossible d'initialiser le paiement")
        }
        window.location.href = data.checkoutUrl
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erreur lors du paiement")
        setLoading(false)
      }
    }

    redirectToCampay()
  }, [ref, router])

  if (loading && !error) {
    return (
      <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardContent className="py-12 text-center">
            <Loader2 className="size-10 animate-spin text-primary mx-auto mb-4" />
            <h2 className="text-xl font-semibold">Redirection vers Campay…</h2>
            <p className="text-muted-foreground mt-2">
              Préparation du paiement Mobile Money sécurisé.
            </p>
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
              <AlertCircle className="size-5" />
            </div>
            <h2 className="text-xl font-semibold text-destructive">Erreur de paiement</h2>
            <p className="text-muted-foreground mt-2">{error}</p>
            <div className="mt-6 flex gap-3 justify-center">
              <Button variant="outline" onClick={() => window.location.reload()}>
                Réessayer
              </Button>
              <Button onClick={() => router.push("/dashboard/vendeur/abonnement")}>
                Retour à l'abonnement
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return null
}