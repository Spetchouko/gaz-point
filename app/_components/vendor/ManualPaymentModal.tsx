"use client"

import { useState, useEffect, useCallback } from "react"
import { X, Loader2, CheckCircle2, AlertCircle, CreditCard, Phone, MessageSquare, Copy, Check, ArrowRight, Shield, Calendar, Hash, User, Smartphone } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { Card, CardContent } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

interface ManualPaymentConfig {
  mobileMoneyNumber: string
  mobileMoneyOperator: "MTN" | "ORANGE"
  beneficiaryName?: string
  whatsappNumber: string
  amount: number
  currency: string
  durationDays: number
}

interface ManualPaymentModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  vendorName: string
  vendorId: string
  config: ManualPaymentConfig
}

interface WhatsAppFormData {
  vendorName: string
  phoneNumber: string
  depositDate: string
  transactionId: string
}

const isDefaultWhatsAppNumber = (number: string) => {
  return number === "2376xxxxxxxx" || number.replace(/\D/g, "") === "2376xxxxxxxx"
}

const validateCameroonianPhone = (phone: string): boolean => {
  const cleaned = phone.replace(/\s+/g, "").replace(/^\+237/, "").replace(/^0/, "")
  return /^[236]\d{8}$/.test(cleaned)
}

const formatPhoneForWhatsApp = (phone: string): string => {
  const cleaned = phone.replace(/\s+/g, "").replace(/^\+237/, "").replace(/^0/, "")
  return `+237${cleaned}`
}

export function ManualPaymentModal({
  open,
  onOpenChange,
  onSuccess,
  vendorName,
  vendorId,
  config,
}: ManualPaymentModalProps) {
  const [step, setStep] = useState<1 | 2 | "submitting" | "success">(1)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [copied, setCopied] = useState(false)
  const [formData, setFormData] = useState<WhatsAppFormData>({
    vendorName: vendorName,
    phoneNumber: "",
    depositDate: "",
    transactionId: "",
  })
  const [formErrors, setFormErrors] = useState<Partial<WhatsAppFormData>>({})

  // Réinitialiser à l'ouverture/fermeture
  useEffect(() => {
    if (open) {
      setStep(1)
      setError(null)
      setCopied(false)
      // Pré-remplir le nom du vendeur
      setFormData(prev => ({ ...prev, vendorName }))
      setFormErrors({})
    }
  }, [open, vendorName])

  const formatAmount = (amount: number) => amount.toLocaleString("fr-FR")

  // Formater le numéro pour l'affichage (ex: 672 07 25 50)
  const formatPhoneForDisplay = (phone: string) => {
    const cleaned = phone.replace(/\D/g, "").replace(/^237/, "").replace(/^0/, "")
    if (cleaned.length === 9) {
      return cleaned.replace(/(\d{3})(\d{2})(\d{2})(\d{2})/, "$1 $2 $3 $4")
    }
    // Si le numéro est déjà complet avec indicatif (+237...), l'afficher tel quel
    if (phone.startsWith("+237") && phone.length >= 13) {
      return phone.replace(/(\+237\s?)(\d{3})(\d{2})(\d{2})(\d{2})/, "$1$2 $3 $4 $5")
    }
    return phone
  }

  const handleCopyNumber = async () => {
    try {
      await navigator.clipboard.writeText(config.mobileMoneyNumber.replace(/\D/g, ""))
      setCopied(true)
      toast.success("Numéro copié !")
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Impossible de copier")
    }
  }

  const handleFormChange = (field: keyof WhatsAppFormData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    if (formErrors[field]) {
      setFormErrors(prev => ({ ...prev, [field]: undefined }))
    }
  }

  const validateForm = (): boolean => {
    const errors: Partial<WhatsAppFormData> = {}
    let hasErrors = false

    if (!formData.vendorName.trim()) {
      errors.vendorName = "Le nom du vendeur est obligatoire"
      hasErrors = true
    }

    if (!formData.phoneNumber.trim()) {
      errors.phoneNumber = "Le numéro de téléphone est obligatoire"
      hasErrors = true
    } else if (!validateCameroonianPhone(formData.phoneNumber)) {
      errors.phoneNumber = "Format invalide (ex: 6xx xxx xxx ou +237 6xx xxx xxx)"
      hasErrors = true
    }

    if (!formData.depositDate) {
      errors.depositDate = "La date du dépôt est obligatoire"
      hasErrors = true
    }

    if (!formData.transactionId.trim()) {
      errors.transactionId = "L'ID de transaction est obligatoire"
      hasErrors = true
    }

    setFormErrors(errors)
    return !hasErrors
  }

  const handleOpenWhatsApp = () => {
    // Numéro WhatsApp de destination (format international sans espace pour l'URL)
    const destinationWhatsApp = "+237672072550"

    if (!validateForm()) {
      return
    }

    // Formater les données pour le message
    const formattedPhone = formatPhoneForWhatsApp(formData.phoneNumber)
    const depositDate = new Date(formData.depositDate).toLocaleDateString("fr-FR")
    const amountFormatted = formatAmount(config.amount)

    // Générer le message WhatsApp professionnel avec la structure demandée
    const whatsappMessage = [
      "NOUVELLE DEMANDE D'ACTIVATION D'ABONNEMENT",
      "",
      "Bonjour l'équipe GazPoints,",
      "",
      "Je souhaite faire valider mon paiement pour l'activation de mon abonnement vendeur.",
      "",
      "INFORMATIONS DU VENDEUR",
      `• Nom : ${formData.vendorName.trim()}`,
      `• Téléphone : ${formattedPhone}`,
      `• Date du dépôt : ${depositDate}`,
      `• ID de transaction : ${formData.transactionId.trim()}`,
      "",
      "DÉTAIL DU PAIEMENT",
      `• Montant : ${amountFormatted} ${config.currency}`,
      `• Bénéficiaire : ${config.beneficiaryName}`,
      `• Motif : Activation de mon abonnement GazPoints.`,
      "",
      "Merci de vérifier ma transaction et de procéder à l'activation de mon abonnement.",
      "",
      "Le vendeur – GazPoints",
      "Faciliter l'accès au gaz au Cameroun."
    ].join("\n")

    const whatsappUrl = `https://wa.me/${destinationWhatsApp.replace(/\D/g, "")}?text=${encodeURIComponent(whatsappMessage)}`
    window.open(whatsappUrl, "_blank", "noopener,noreferrer")

    // Passer à l'étape de confirmation après un court délai
    setTimeout(() => setStep("submitting"), 500)
  }

  const handleSubmit = async () => {
    setError(null)
    setSubmitting(true)
    setStep("submitting")

    try {
      const res = await fetch("/api/vendor/subscription/manual/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Impossible de créer la demande")

      setStep("success")
      toast.success("Demande envoyée !", {
        description: "Votre demande d'abonnement a été enregistrée. Elle est maintenant en attente de validation par notre équipe.",
        duration: 8000,
      })
      onSuccess()
      // Fermer la modale après 3 secondes
      setTimeout(() => onOpenChange(false), 3000)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'envoi de la demande")
      setStep(2)
    } finally {
      setSubmitting(false)
    }
  }

  const handleBackToStep1 = () => {
    setStep(1)
    setError(null)
  }

  const handleClose = () => {
    if (step === "submitting") {
      if (!confirm("L'envoi est en cours. Voulez-vous vraiment annuler ?")) return
    }
    setStep(1)
    setError(null)
    setFormData({
      vendorName: vendorName,
      phoneNumber: "",
      depositDate: "",
      transactionId: "",
    })
    setFormErrors({})
    onOpenChange(false)
  }

  if (!open) return null

  const isMTN = config.mobileMoneyOperator === "MTN"

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto p-0" showCloseButton={false}>
        <div className="p-4 pb-20">
          {/* Header avec indicateur de progression */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <CreditCard className="size-5 text-primary" />
                Paiement manuel - Abonnement
              </h3>
              <p className="text-sm text-muted-foreground mt-0.5">
                {formatAmount(config.amount)} {config.currency} / {config.durationDays} jours
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleClose}
              disabled={submitting}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </Button>
          </div>

          {/* Indicateur de progression des étapes */}
          <div className="flex items-center justify-center gap-2 mb-6">
            <div className={cn(
              "flex items-center justify-center size-8 rounded-full text-sm font-medium transition-all",
              step === 1 || step === 2 || step === "submitting" || step === "success"
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground"
            )}>
              1
            </div>
            <Separator orientation="vertical" className="h-6 mx-2" />
            <div className={cn(
              "flex items-center justify-center size-8 rounded-full text-sm font-medium transition-all",
              step === 2 || step === "submitting" || step === "success"
                ? "bg-primary text-primary-foreground"
                : step === 1
                  ? "bg-muted text-muted-foreground"
                  : "bg-muted text-muted-foreground"
            )}>
              2
            </div>
            <div className="text-xs text-muted-foreground hidden sm:block">Dépôt</div>
            <div className="text-xs text-muted-foreground hidden sm:block">Validation</div>
          </div>

          {/* ÉTAPE 1 : Effectuer le dépôt */}
          {step === 1 && (
            <div className="space-y-5" data-step="1">
              <Card className="bg-green-50 border-green-200">
                <CardContent className="p-4">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-green-100 text-green-700">
                      <Phone className="size-5" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">ÉTAPE 1</p>
                      <p className="text-sm text-muted-foreground">Effectuer le dépôt Mobile Money</p>
                    </div>
                  </div>

                  <div className="space-y-4 text-sm">
                    <p className="text-muted-foreground">
                      Effectuez un dépôt de <strong>{formatAmount(config.amount)} {config.currency}</strong> sur ce numéro pour activer votre abonnement sur GazPoints.
                    </p>

                    <div className="rounded-lg bg-background p-4 border border-border/50 space-y-4">
                      {/* Coordonnées du bénéficiaire */}
                      <div className="space-y-3">
                        <h5 className="font-medium text-foreground flex items-center gap-2">
                          <Shield className="size-4 text-green-600" />
                          Coordonnées du bénéficiaire
                        </h5>
                        <div className="space-y-3 text-sm">
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <span className="font-medium text-foreground w-28 shrink-0">Opérateur :</span>
                            <span className={cn(
                              "px-2 py-0.5 rounded text-xs font-medium",
                              isMTN ? "bg-yellow-100 text-yellow-800" : "bg-orange-100 text-orange-800"
                            )}>
                              {isMTN ? "MTN Mobile Money" : "Orange Money"}
                            </span>
                          </div>

                          {/* Numéro de téléphone - Ligne dédiée avec bouton copie compact */}
                          <div className="space-y-1.5">
                            <label className="font-medium text-foreground text-xs uppercase tracking-wider text-muted-foreground">Numéro</label>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-lg text-foreground whitespace-nowrap flex-1 min-w-0">
                                {formatPhoneForDisplay(config.mobileMoneyNumber)}
                              </span>
                              <Button
                                variant="outline"
                                size="icon"
                                onClick={handleCopyNumber}
                                disabled={copied}
                                className="h-8 w-8 shrink-0"
                                aria-label={copied ? "Numéro copié" : "Copier le numéro"}
                              >
                                {copied ? (
                                  <Check className="size-3.5 text-green-600" />
                                ) : (
                                  <Copy className="size-3.5" />
                                )}
                              </Button>
                            </div>
                            {copied && (
                              <p className="text-xs text-green-600">Numéro copié dans le presse-papiers</p>
                            )}
                          </div>

                          {/* Bénéficiaire */}
                          <div>
                            <label className="font-medium text-foreground text-xs uppercase tracking-wider text-muted-foreground">Bénéficiaire</label>
                            <p className="font-bold text-lg text-foreground">
                              {config.beneficiaryName || "—"}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Rappel de vérification */}
                      <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 flex items-start gap-2">
                        <AlertCircle className="size-4 text-amber-600 shrink-0 mt-0.5" />
                        <div className="text-xs text-amber-800">
                          <p className="font-medium">Vérification importante :</p>
                          <p className="mt-1">Avant de confirmer votre dépôt, assurez-vous que le nom du bénéficiaire affiché sur votre application Mobile Money correspond exactement à <strong>{config.beneficiaryName || "le nom indiqué"}</strong>.</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Button
                onClick={() => setStep(2)}
                className="w-full h-11 gap-2"
                size="lg"
              >
                <ArrowRight className="size-5" />
                <span className="font-medium">Continuer vers la validation</span>
              </Button>

              <p className="text-xs text-center text-muted-foreground">
                Après avoir effectué le dépôt, cliquez ci-dessus pour passer à l'étape de validation.
              </p>
            </div>
          )}

          {/* ÉTAPE 2 : Formulaire de confirmation via WhatsApp */}
          {(step === 2 || step === "submitting") && (
            <div className="space-y-5" data-step="2">
              <Card className="bg-green-50 border-green-200">
                <CardContent className="p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-green-100 text-green-700">
                      <MessageSquare className="size-5" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">ÉTAPE 2</p>
                      <p className="text-sm text-muted-foreground">Confirmer le dépôt via WhatsApp</p>
                    </div>
                  </div>

                  <div className="space-y-3 text-sm">
                    <p className="text-muted-foreground">
                      Remplissez les informations ci-dessous pour générer le message WhatsApp de validation.
                    </p>

                    {error && (
                      <div className="flex items-center gap-2 rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">
                        <AlertCircle className="size-4 shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}

                    {/* Form Fields */}
                    <div className="space-y-3">
                      {/* 1. Nom du vendeur */}
                      <div>
                        <Label htmlFor="vendorName" className="block text-xs font-medium text-muted-foreground mb-1">
                          Nom du vendeur <span className="text-destructive">*</span>
                        </Label>
                        <div className="relative">
                          <User className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                          <Input
                            id="vendorName"
                            type="text"
                            value={formData.vendorName}
                            onChange={(e) => handleFormChange("vendorName", e.target.value)}
                            placeholder="Votre nom complet"
                            className={cn("pl-10", formErrors.vendorName && "border-destructive")}
                            disabled={submitting}
                          />
                        </div>
                        {formErrors.vendorName && (
                          <p className="text-xs text-destructive">{formErrors.vendorName}</p>
                        )}
                      </div>

                      {/* 2. Numéro de téléphone */}
                      <div>
                        <Label htmlFor="phoneNumber" className="block text-xs font-medium text-muted-foreground mb-1">
                          Numéro de téléphone <span className="text-destructive">*</span>
                        </Label>
                        <div className="relative">
                          <Smartphone className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                          <Input
                            id="phoneNumber"
                            type="tel"
                            value={formData.phoneNumber}
                            onChange={(e) => handleFormChange("phoneNumber", e.target.value)}
                            placeholder="+237 6xx xxx xxx"
                            className={cn("pl-10", formErrors.phoneNumber && "border-destructive")}
                            disabled={submitting}
                            inputMode="tel"
                          />
                        </div>
                        {formErrors.phoneNumber && (
                          <p className="text-xs text-destructive">{formErrors.phoneNumber}</p>
                        )}
                      </div>

                      {/* 3. Date du dépôt */}
                      <div>
                        <Label htmlFor="depositDate" className="block text-xs font-medium text-muted-foreground mb-1">
                          Date du dépôt <span className="text-destructive">*</span>
                        </Label>
                        <div className="relative">
                          <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                          <Input
                            id="depositDate"
                            type="date"
                            value={formData.depositDate}
                            onChange={(e) => handleFormChange("depositDate", e.target.value)}
                            className={cn("pl-10", formErrors.depositDate && "border-destructive")}
                            disabled={submitting}
                            max={new Date().toISOString().split("T")[0]}
                          />
                        </div>
                        {formErrors.depositDate && (
                          <p className="text-xs text-destructive">{formErrors.depositDate}</p>
                        )}
                      </div>

                      {/* 4. ID de transaction */}
                      <div>
                        <Label htmlFor="transactionId" className="block text-xs font-medium text-muted-foreground mb-1">
                          ID de transaction <span className="text-destructive">*</span>
                        </Label>
                        <div className="relative">
                          <Hash className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                          <Input
                            id="transactionId"
                            type="text"
                            value={formData.transactionId}
                            onChange={(e) => handleFormChange("transactionId", e.target.value)}
                            placeholder="Référence Mobile Money (ex: 19XXXXXXXXXX)"
                            className={cn("pl-10", formErrors.transactionId && "border-destructive")}
                            disabled={submitting}
                          />
                        </div>
                        {formErrors.transactionId && (
                          <p className="text-xs text-destructive">{formErrors.transactionId}</p>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Button
                onClick={handleOpenWhatsApp}
                disabled={submitting}
                className="w-full h-11 gap-2"
                size="lg"
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Ouverture de WhatsApp…
                  </>
                ) : (
                  <>
                    <MessageSquare className="size-5" />
                    <span className="font-medium">Continuer vers WhatsApp</span>
                    <ArrowRight className="size-4" />
                  </>
                )}
              </Button>

              <p className="text-xs text-center text-muted-foreground">
                Après validation, WhatsApp s'ouvrira avec le message prérempli contenant vos informations.
              </p>

              <Button
                variant="outline"
                onClick={handleBackToStep1}
                disabled={submitting}
                className="w-full h-11"
              >
                <ArrowRight className="size-4 mr-2" />
                Retour au dépôt
              </Button>
            </div>
          )}

          {/* SUCCÈS */}
          {step === "success" && (
            <div className="space-y-5 text-center" data-step="success">
              <div className="mx-auto size-16 rounded-full bg-success/10 flex items-center justify-center">
                <CheckCircle2 className="size-8 text-success animate-bounce" />
              </div>

              <div className="space-y-2">
                <p className="font-medium text-lg text-success">Demande enregistrée ! ✅</p>
                <p className="text-sm text-muted-foreground">
                  Votre demande d'abonnement a bien été soumise.
                </p>
                <p className="text-sm text-muted-foreground">
                  Elle est maintenant <strong>en attente de validation</strong> par notre équipe.
                </p>
                <p className="text-sm text-muted-foreground">
                  Votre dashboard sera activé dès validation.
                </p>
              </div>

              <Card className="bg-success/5 border-success/20">
                <CardContent className="pt-4 pb-4 px-4">
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Montant</span>
                      <span className="font-bold">{formatAmount(config.amount)} {config.currency}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Durée</span>
                      <span className="font-medium">{config.durationDays} jours</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Statut</span>
                      <Badge variant="outline" className="text-amber-700 border-amber-200 bg-amber-50">
                        En attente de validation
                      </Badge>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Date de soumission</span>
                      <span className="font-medium">{new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Africa/Douala" })}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <p className="text-xs text-muted-foreground">
                Cette fenêtre se fermera automatiquement…
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}