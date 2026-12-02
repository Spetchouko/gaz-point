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
import { AlertCircle, Loader2, CreditCard, RefreshCw, ArrowLeft } from "lucide-react"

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
              <p className="text-muted-foreground mt-2">Un instant s'il vous plaît.</p>
            </CardContent>
          </Card>
        </div>
      }
    >
      <PaiementEchecContent />
    </Suspense>
  )
}

function PaiementEchecContent() {
  const searchParams = useSearchParams()
  const ref = searchParams.get("ref")

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setTimeout(() => setLoading(false), 1500)
  }, [])

  const handleRetry = () => {
    if (ref) {
      window.location.href = `/dashboard/vendeur/abonnement`
    } else {
      window.location.href = `/dashboard/vendeur/abonnement`
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardContent className="py-12 text-center">
            <Loader2 className="size-10 animate-spin text-primary mx-auto mb-4" />
            <h2 className="text-xl font-semibold">Vérification du statut…</h2>
            <p className="text-muted-foreground mt-2">Un instant s'il vous plaît.</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background px-4 py-16 flex items-center justify-center">
      <Card className="w-full max-w-md border-destructive/20">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
            <AlertCircle className="size-8" />
          </div>
          <CardTitle className="text-2xl font-bold text-destructive">Paiement non finalisé</CardTitle>
          <CardDescription>Votre abonnement n'a pas pu être activé</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          <div className="rounded-lg bg-destructive/5 p-4 border border-destructive/20">
            <p className="text-sm text-destructive font-medium">Le paiement a échoué ou a été annulé</p>
            <p className="text-xs text-muted-foreground mt-1">
              Aucuns frais n'ont été prélevés. Vous pouvez réessayer à tout moment.
            </p>
          </div>
          {ref && (
            <p className="text-xs text-muted-foreground">
              Référence : <span className="font-mono">{ref}</span>
            </p>
          )}
          <div className="pt-2 space-y-3">
            <Button onClick={handleRetry} className="w-full gap-2" size="lg">
              <RefreshCw className="size-4" />
              Réessayer le paiement
            </Button>
            <Link href="/dashboard/vendeur/abonnement">
              <Button variant="outline" className="w-full gap-2" size="lg">
                <ArrowLeft className="size-4" />
                Retour à la page abonnement
              </Button>
            </Link>
          </div>
          <p className="text-xs text-muted-foreground">
            Besoin d'aide ? Contactez-nous à gazpoints@gmail.com
          </p>
        </CardContent>
      </Card>
    </div>
  )
}