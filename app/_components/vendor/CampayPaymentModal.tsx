"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { X, Loader2, CheckCircle2, AlertCircle, CreditCard, Bell } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent } from "@/components/ui/card"
import Image from "next/image"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

// ============================================
// LOGOS OFFICIELS MTN & ORANGE (depuis /public/brand/)
// ============================================

function MtnLogo({ className = "h-7 w-auto" }: { className?: string }) {
  return (
    <Image
      src="/brand/mtn-momo-logo.png"
      alt="MTN Mobile Money"
      width={32}
      height={32}
      className={cn("h-7 w-auto", className)}
      priority
    />
  )
}

function OrangeLogo({ className = "h-7 w-auto" }: { className?: string }) {
  return (
    <Image
      src="/brand/orange-money-logo.webp"
      alt="Orange Money"
      width={32}
      height={32}
      className={cn("h-7 w-auto", className)}
      priority
    />
  )
}

// ============================================
// COMPOSANT PRINCIPAL
// ============================================

interface CampayPaymentModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  vendorName: string
  vendorEmail: string
  vendorPhone: string | null
}

export function CampayPaymentModal({
  open,
  onOpenChange,
  onSuccess,
  vendorName,
  vendorEmail,
  vendorPhone,
}: CampayPaymentModalProps) {
  const [step, setStep] = useState<"input" | "processing" | "success" | "failed">("input")
  const [phoneNumber, setPhoneNumber] = useState("")
  const [operator, setOperator] = useState<"MTN" | "ORANGE">("MTN")
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reference, setReference] = useState<string | null>(null)
  const [pollCount, setPollCount] = useState(0)
  const [countdown, setCountdown] = useState(120)
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const isMountedRef = useRef(true)

  // Pré-remplir le numéro depuis le profil vendeur à l'ouverture
  useEffect(() => {
    if (open && vendorPhone) {
      const clean = vendorPhone.replace(/\D/g, "").replace(/^237/, "").replace(/^0/, "")
      if (clean.length === 9) setPhoneNumber(clean)
    }
  }, [open, vendorPhone])

  // Réinitialiser à la fermeture
  useEffect(() => {
    if (!open) {
      setStep("input")
      setPhoneNumber("")
      setOperator("MTN")
      setError(null)
      setReference(null)
      setPollCount(0)
      setCountdown(120)
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current)
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current)
    }
  }, [open])

  // Nettoyage au démontage
  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current)
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current)
    }
  }, [])

  // Compte à rebours
  useEffect(() => {
    if (step !== "processing") return
    setCountdown(120)
    countdownIntervalRef.current = setInterval(() => {
      setCountdown((c) => (c <= 1 ? 0 : c - 1))
    }, 1000)
    return () => {
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current)
    }
  }, [step])

  // Polling du statut
  const pollStatus = useCallback(async () => {
    if (!reference || step !== "processing" || !isMountedRef.current) return

    try {
      const res = await fetch(`/api/vendor/subscription/poll?ref=${reference}`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
      if (!res.ok) throw new Error("Erreur de vérification")
      const data = await res.json()

      if (!isMountedRef.current) return

      if (data.status === "success") {
        clearInterval(pollIntervalRef.current!)
        clearInterval(countdownIntervalRef.current!)
        setStep("success")
        onSuccess()
        toast.success("Félicitations ! 🎉", {
          description:
            "Votre abonnement GazPoints a été activé avec succès. Vous bénéficiez désormais de 30 jours d'accès complet à votre espace vendeur.",
          duration: 8000,
        })
        setTimeout(() => onOpenChange(false), 3000)
      } else if (data.status === "failed") {
        clearInterval(pollIntervalRef.current!)
        clearInterval(countdownIntervalRef.current!)
        setStep("failed")
        setError(data.outcome === "failed" ? "Le paiement a été refusé ou a échoué." : "Erreur de vérification du paiement.")
      } else if (data.status === "pending" || data.status === "processing") {
        setPollCount((c) => c + 1)
        if (countdown <= 0) {
          clearInterval(pollIntervalRef.current!)
          clearInterval(countdownIntervalRef.current!)
          setStep("failed")
          setError("Délai de confirmation dépassé. Veuillez réessayer.")
        }
      }
    } catch {
      if (!isMountedRef.current) return
      setPollCount((c) => c + 1)
      if (countdown <= 0) {
        clearInterval(pollIntervalRef.current!)
        clearInterval(countdownIntervalRef.current!)
        setStep("failed")
        setError("Délai de confirmation dépassé. Veuillez réessayer.")
      }
    }
  }, [reference, step, countdown, onSuccess, onOpenChange])

  // Démarrer le polling
  useEffect(() => {
    if (step === "processing" && reference) {
      pollIntervalRef.current = setInterval(pollStatus, 3000)
      return () => {
        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current)
      }
    }
  }, [step, reference, pollStatus])

  // Lancer la collecte (ou rediriger vers payment link en DEMO/fallback)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setProcessing(true)

    try {
      const res = await fetch("/api/vendor/subscription/collect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber, operator }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Impossible d'initialiser la collecte")

      // Si checkoutUrl présent → redirection vers page de paiement CamPay (DEMO ou fallback LIVE)
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl
        return
      }

      // Sinon collecte directe → polling
      setReference(data.reference)
      setStep("processing")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors du lancement du paiement")
      setStep("input")
    } finally {
      setProcessing(false)
    }
  }

  // Gérer la fermeture
  const handleClose = () => {
    if (step === "processing") {
      if (!confirm("Un paiement est en cours. Voulez-vous vraiment annuler ?")) return
      clearInterval(pollIntervalRef.current!)
      clearInterval(countdownIntervalRef.current!)
    }
    setStep("input")
    setPhoneNumber("")
    setOperator("MTN")
    setError(null)
    setReference(null)
    setPollCount(0)
    setCountdown(120)
    onOpenChange(false)
  }

  // Formater le numéro pour l'affichage
  const formatPhone = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 9)
    return digits
  }

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhoneNumber(formatPhone(e.target.value))
  }

  if (!open) return null

  const isDemo = process.env.NEXT_PUBLIC_CAMPAY_ENV === "demo" || !process.env.NEXT_PUBLIC_CAMPAY_ENV

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      {/* DialogContent avec scrolling et padding bas pour éviter le chevauchement footer */}
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto p-0" showCloseButton={false}>
        {/* Contenu scrollable avec padding intérieur */}
        <div className="p-4 pb-20"> {/* pb-20 = espace pour le footer fixe */}
          {/* ÉTAPE 1 : SAISIE DU NUMÉRO */}
          {step === "input" && (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Header compact */}
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold flex items-center gap-2">
                    <CreditCard className="size-5 text-primary" />
                    Paiement Mobile Money
                  </h3>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    Abonnement vendeur GazPoints — <strong>5 000 FCFA</strong> / 30 jours
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={handleClose}
                  disabled={processing}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="size-4" />
                </Button>
              </div>

              {/* Récapitulatif compact */}
              <Card className="bg-primary/5 border-primary/20">
                <CardContent className="px-4 py-3 space-y-1.5">
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <p className="text-muted-foreground">Montant</p>
                      <p className="font-bold text-primary">5 000 FCFA</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Durée</p>
                      <p className="font-medium">30 jours</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Opérateur</p>
                      <p className="font-medium capitalize flex items-center gap-1">
                        {operator === "MTN" ? <MtnLogo className="h-6 w-auto" /> : <OrangeLogo className="h-6 w-auto" />}
                        {operator === "MTN" ? "MTN MoMo" : "Orange Money"}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Choix opérateur - COMPACT horizontal */}
              <div className="space-y-2">
                <Label className="text-sm font-medium">Opérateur Mobile Money</Label>
                <div className="flex gap-2">
                  {/* MTN Button */}
                  <button
                    type="button"
                    onClick={() => setOperator("MTN")}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border-2 transition-all",
                      operator === "MTN"
                        ? "border-yellow-500 bg-yellow-50 ring-2 ring-yellow-500/20"
                        : "border-border bg-background hover:border-primary/50"
                    )}
                    disabled={processing}
                  >
                    <MtnLogo className="h-7 w-auto" />
                    <span className="font-medium text-sm">MTN MoMo</span>
                  </button>

                  {/* Orange Button */}
                  <button
                    type="button"
                    onClick={() => setOperator("ORANGE")}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border-2 transition-all",
                      operator === "ORANGE"
                        ? "border-orange-500 bg-orange-50 ring-2 ring-orange-500/20"
                        : "border-border bg-background hover:border-primary/50"
                    )}
                    disabled={processing}
                  >
                    <OrangeLogo className="h-7 w-auto" />
                    <span className="font-medium text-sm">Orange Money</span>
                  </button>
                </div>
              </div>

              {/* Numéro de téléphone - PRÉFIXE VISUELLEMENT SÉPARÉ */}
              <div className="space-y-1.5">
                <Label htmlFor="phoneNumber" className="text-sm font-medium block">
                  Numéro de téléphone
                </Label>
                <div className="flex items-center gap-2">
                  {/* Préfixe +237 dans une zone distincte */}
                  <div className="flex items-center justify-center px-3 py-0 h-11 bg-muted border border-border rounded-lg text-sm font-medium text-muted-foreground shrink-0">
                    <span className="text-primary">+237</span>
                  </div>
                  {/* Champ de saisie du numéro local */}
                  <Input
                    id="phoneNumber"
                    type="tel"
                    placeholder="Entrez votre numéro"
                    value={phoneNumber}
                    onChange={handlePhoneChange}
                    maxLength={9}
                    className="flex-1 h-11"
                    inputMode="numeric"
                    autoComplete="tel"
                    required
                    disabled={processing}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Format : 6xx xxx xxx ou 2xx xxx xxx (sans le +237)
                </p>
              </div>

              {error && (
                <div className="flex items-center gap-2 rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Footer buttons - FIXED POSITION GÉRÉ PAR LE PADDING BAS */}
              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClose}
                  disabled={processing}
                  className="flex-1 h-11"
                >
                  Annuler
                </Button>
                <Button type="submit" disabled={processing || phoneNumber.length < 9} className="flex-1 h-11">
                  {processing ? (
                    <>
                      <Loader2 className="size-4 animate-spin mr-2" />
                      Initialisation…
                    </>
                  ) : (
                    <>
                      <CreditCard className="size-4 mr-2" />
                      Confirmer et payer 5 000 FCFA
                    </>
                  )}
                </Button>
              </div>

              {/* Infos démo */}
              {isDemo && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
                  <Bell className="size-3 mr-1 inline mt-0.5 shrink-0" />
                  <div>
                    <strong>Mode DEMO :</strong> Le système CamPay Demo plafonne à 100 XAF. Le montant réel (5 000 FCFA) s'applique en production.
                  </div>
                </div>
              )}
            </form>
          )}

          {/* ÉTAPE 2 : TRAITEMENT / ATTENTE */}
          {step === "processing" && (
            <div className="space-y-5 text-center">
              <div className="mx-auto size-20 rounded-full bg-primary/10 flex items-center justify-center">
                <Loader2 className="size-10 animate-spin text-primary" />
              </div>

              <div className="space-y-2">
                <p className="font-medium text-lg">Vérifiez votre téléphone</p>
                <p className="text-muted-foreground">
                  Saisissez votre code PIN Mobile Money pour valider le paiement de <strong>5 000 FCFA</strong>.
                </p>
              </div>

              {/* Opérateur sélectionné avec logo */}
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-muted">
                {operator === "MTN" ? <MtnLogo className="h-7 w-auto" /> : <OrangeLogo className="h-7 w-auto" />}
                <span className="font-medium text-sm">
                  {operator === "MTN" ? "MTN MoMo" : "Orange Money"}
                </span>
              </div>

              {/* Compte à rebours */}
              <div className="rounded-lg bg-muted p-4 border">
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground mb-2">
                  <Bell className="size-4" />
                  <span>Temps restant : <strong className="text-foreground tabular-nums">{Math.floor(countdown / 60)}:{String(countdown % 60).padStart(2, "0")}</strong></span>
                </div>
                <div className="h-2 bg-muted-foreground/20 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-1000"
                    style={{ width: `${(countdown / 120) * 100}%` }}
                  />
                </div>
              </div>

              <p className="text-xs text-muted-foreground">
                Tentative de vérification n°{pollCount + 1} — Actualisation automatique toutes les 3s
              </p>

              {/* Bouton annuler */}
              <Button
                variant="outline"
                onClick={handleClose}
                className="w-full h-11"
                disabled={false}
              >
                <X className="size-4 mr-2" />
                Annuler l'opération
              </Button>
            </div>
          )}

          {/* ÉTAPE 3 : SUCCÈS */}
          {step === "success" && (
            <div className="space-y-5 text-center">
              <div className="mx-auto size-20 rounded-full bg-success/10 flex items-center justify-center">
                <CheckCircle2 className="size-10 text-success animate-bounce" />
              </div>

              <div className="space-y-3 text-left max-w-xs mx-auto">
                <p className="font-medium text-lg text-success text-center">Félicitations ! 🎉</p>
                <p className="text-sm text-muted-foreground text-center">
                  Votre abonnement GazPoints a été activé avec succès.
                </p>
                <p className="text-sm text-muted-foreground text-center">
                  Vous bénéficiez désormais de 30 jours d'accès complet à votre espace vendeur
                  et à toutes les fonctionnalités de la plateforme.
                </p>
                <p className="text-sm text-muted-foreground text-center">
                  Merci de faire confiance à GazPoints pour développer votre activité !
                </p>
                <p className="text-sm text-success text-center font-medium">
                  Bienvenue dans l'expérience GazPoints.
                </p>
              </div>

              <Card className="bg-success/5 border-success/20">
                <CardContent className="pt-4 pb-4 px-4">
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Statut</span>
                      <span className="font-bold text-success">Actif</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Expire le</span>
                      <span className="font-medium">
                        {new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString("fr-FR", {
                          day: "2-digit",
                          month: "long",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Montant payé</span>
                      <span className="font-bold">5 000 FCFA</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <p className="text-xs text-muted-foreground text-center">
                Redirection vers votre tableau de bord…
              </p>
            </div>
          )}

          {/* ÉTAPE 4 : ÉCHEC */}
          {step === "failed" && (
            <div className="space-y-5 text-center">
              <div className="mx-auto size-20 rounded-full bg-destructive/10 flex items-center justify-center">
                <AlertCircle className="size-10 text-destructive" />
              </div>

              <div className="space-y-1">
                <p className="font-medium text-lg">Impossible de finaliser le paiement</p>
                <p className="text-sm text-muted-foreground">{error || "Une erreur est survenue."}</p>
              </div>

              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep("input")} className="flex-1 h-11">
                  Réessayer
                </Button>
                <Button onClick={handleClose} className="flex-1 h-11">
                  Fermer
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}