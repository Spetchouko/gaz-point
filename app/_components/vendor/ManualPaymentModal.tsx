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
  vendorEmail: string
  vendorPhone: string | null
  config: ManualPaymentConfig
}

interface WhatsAppFormData {
  vendorName: string
  phoneNumber: string
  businessName: string
  subscriptionType: string
  amountPaid: string
  paymentOperator: "MTN" | "ORANGE"
  senderPhone: string
  transactionId: string
  depositDate: string
  proofOfPaymentUrl: string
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
  vendorEmail,
  vendorPhone,
  config,
}: ManualPaymentModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | "submitting" | "success">(1)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [copied, setCopied] = useState(false)
  const [formData, setFormData] = useState<WhatsAppFormData>({
    vendorName: vendorName,
    phoneNumber: vendorPhone ?? "",
    businessName: "",
    subscriptionType: "",
    amountPaid: String(config.amount),
    paymentOperator: config.mobileMoneyOperator,
    senderPhone: "",
    transactionId: "",
    depositDate: "",
    proofOfPaymentUrl: "",
  })
  const [formErrors, setFormErrors] = useState<Partial<WhatsAppFormData>>({})
  const [requestId, setRequestId] = useState<string | null>(null)
  const [whatsappUrl, setWhatsAppUrl] = useState<string | null>(null)

  // Réinitialiser à l'ouverture/fermeture
  useEffect(() => {
    if (open) {
      setStep(1)
      setError(null)
      setCopied(false)
      setRequestId(null)
      setWhatsAppUrl(null)
      setFormData(prev => ({
        ...prev,
        vendorName,
        phoneNumber: vendorPhone ?? "",
      }))
      setFormErrors({})
    }
  }, [open, vendorName, vendorPhone])

  const formatAmount = (amount: number) => amount.toLocaleString("fr-FR")

  const formatPhoneForDisplay = (phone: string) => {
    const cleaned = phone.replace(/\D/g, "").replace(/^237/, "").replace(/^0/, "")
    if (cleaned.length === 9) {
      return cleaned.replace(/(\d{3})(\d{2})(\d{2})(\d{2})/, "$1 $2 $3 $4")
    }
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
    if (!formData.businessName.trim()) {
      errors.businessName = "Le nom commercial est obligatoire"
      hasErrors = true
    }
    if (!formData.subscriptionType.trim()) {
      errors.subscriptionType = "Le type d'abonnement est obligatoire"
      hasErrors = true
    }
    if (!formData.amountPaid.trim()) {
      errors.amountPaid = "Le montant payé est obligatoire"
      hasErrors = true
    } else if (isNaN(Number(formData.amountPaid)) || Number(formData.amountPaid) <= 0) {
      errors.amountPaid = "Montant invalide"
      hasErrors = true
    }
    if (!formData.senderPhone.trim()) {
      errors.senderPhone = "Le numéro expéditeur est obligatoire"
      hasErrors = true
    } else if (!validateCameroonianPhone(formData.senderPhone)) {
      errors.senderPhone = "Format invalide (ex: 6xx xxx xxx)"
      hasErrors = true
    }
    if (!formData.transactionId.trim()) {
      errors.transactionId = "L'ID de transaction est obligatoire"
      hasErrors = true
    }
    if (!formData.depositDate) {
      errors.depositDate = "La date du dépôt est obligatoire"
      hasErrors = true
    }

    setFormErrors(errors)
    return !hasErrors
  }

  /**
   * ÉTAPE 1 → 2 : Créer la demande en base AVANT toute redirection WhatsApp.
   * La demande est persistée avec toutes les informations de paiement.
   */
  const handleCreateRequest = async () => {
    setError(null)
    if (!validateForm()) return

    setSubmitting(true)
    try {
      const res = await fetch("/api/vendor/subscription/manual/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: formData.businessName.trim(),
          subscriptionType: formData.subscriptionType.trim(),
          amountPaid: Number(formData.amountPaid),
          paymentOperator: formData.paymentOperator,
          senderPhone: formData.senderPhone.trim(),
          transactionReference: formData.transactionId.trim(),
          paymentDateTime: formData.depositDate ? new Date(formData.depositDate).toISOString() : undefined,
          proofOfPaymentUrl: formData.proofOfPaymentUrl.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Impossible de créer la demande")

      setRequestId(data.id)
      setWhatsAppUrl(data.whatsappUrl)
      setStep(2)
      toast.success("Demande enregistrée en base de données")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'enregistrement de la demande")
    } finally {
      setSubmitting(false)
    }
  }

  /**
   * ÉTAPE 2 → WhatsApp : Enregistrer l'événement de redirection WhatsApp,
   * puis ouvrir le lien WhatsApp.
   * L'ouverture de WhatsApp n'est PAS une preuve d'envoi.
   */
  const handleOpenWhatsApp = async () => {
    if (!requestId || !whatsappUrl) {
      toast.error("Demande non initialisée")
      return
    }

    // Enregistrer l'événement de redirection WhatsApp AVANT d'ouvrir le lien
    setSubmitting(true)
    try {
      const res = await fetch("/api/vendor/subscription/manual/whatsapp-redirect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || "Impossible d'enregistrer la redirection WhatsApp")
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'enregistrement de la redirection")
      setSubmitting(false)
      return
    }

    // Ouvrir WhatsApp avec le message prérempli
    window.open(whatsappUrl, "_blank", "noopener,noreferrer")
    setSubmitting(false)
    setStep(3)

    toast.info(
      "WhatsApp ouvert. Une fois le message envoyé, cliquez sur « J'ai envoyé le message ».",
      { duration: 6000 }
    )
  }

  /**
   * ÉTAPE 3 : Le vendeur déclare avoir envoyé le message WhatsApp.
   * Cet événement est enregistré séparément de la redirection.
   * L'admin devra confirmer manuellement la réception.
   */
  const handleDeclareSent = async () => {
    if (!requestId) {
      toast.error("Demande non initialisée")
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch("/api/vendor/subscription/manual/whatsapp-send-declared", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || "Impossible d'enregistrer la déclaration")
      }

      setStep("success")
      toast.success("Déclaration d'envoi enregistrée", {
        description: "Votre demande est en attente de validation par l'administrateur.",
        duration: 8000,
      })
      onSuccess()
      setTimeout(() => onOpenChange(false), 3000)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de la déclaration d'envoi")
    } finally {
      setSubmitting(false)
    }
  }

  const handleBackToStep1 = () => {
    setStep(1)
    setError(null)
  }

  const handleBackToStep2 = () => {
    setStep(2)
    setError(null)
  }

  const handleClose = () => {
    if (step === "submitting") {
      if (!confirm("L'enregistrement est en cours. Voulez-vous vraiment annuler ?")) return
    }
    setStep(1)
    setError(null)
    setRequestId(null)
    setWhatsAppUrl(null)
    setFormData({
      vendorName,
      phoneNumber: vendorPhone ?? "",
      businessName: "",
      subscriptionType: "",
      amountPaid: String(config.amount),
      paymentOperator: config.mobileMoneyOperator,
      senderPhone: "",
      transactionId: "",
      depositDate: "",
      proofOfPaymentUrl: "",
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
              step === 1 || step === 2 || step === 3 || step === "submitting" || step === "success"
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground"
            )}>
              1
            </div>
            <Separator orientation="vertical" className="h-6 mx-2" />
            <div className={cn(
              "flex items-center justify-center size-8 rounded-full text-sm font-medium transition-all",
              step === 2 || step === 3 || step === "submitting" || step === "success"
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground"
            )}>
              2
            </div>
            <Separator orientation="vertical" className="h-6 mx-2" />
            <div className={cn(
              "flex items-center justify-center size-8 rounded-full text-sm font-medium transition-all",
              step === 3 || step === "submitting" || step === "success"
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground"
            )}>
              3
            </div>
            <div className="text-xs text-muted-foreground hidden sm:block">Dépôt</div>
            <div className="text-xs text-muted-foreground hidden sm:block">Validation</div>
            <div className="text-xs text-muted-foreground hidden sm:block">Confirmation</div>
          </div>

          {/* ÉTAPE 1 : Remplir le formulaire de confirmation */}
          {step === 1 && (
            <div className="space-y-5" data-step="1">
              <Card className="bg-green-50 border-green-200">
                <CardContent className="p-4">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-green-100 text-green-700">
                      <FileText className="size-5" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">ÉTAPE 1</p>
                      <p className="text-sm text-muted-foreground">Remplir le formulaire de confirmation</p>
                    </div>
                  </div>

                  <div className="space-y-4 text-sm">
                    <p className="text-muted-foreground">
                      Renseignez toutes les informations de votre dépôt Mobile Money. Ces données seront
                      enregistrées et transmises à l'administrateur pour validation.
                    </p>

                    {error && (
                      <div className="flex items-center gap-2 rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">
                        <AlertCircle className="size-4 shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}

                    {/* Form Fields */}
                    <div className="space-y-3">
                      <div>
                        <Label htmlFor="vendorName" className="block text-xs font-medium text-muted-foreground mb-1">
                          Nom du vendeur <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="vendorName"
                          type="text"
                          value={formData.vendorName}
                          onChange={(e) => handleFormChange("vendorName", e.target.value)}
                          placeholder="Votre nom complet"
                          className={cn("pl-10", formErrors.vendorName && "border-destructive")}
                          disabled={submitting}
                        />
                        {formErrors.vendorName && <p className="text-xs text-destructive">{formErrors.vendorName}</p>}
                      </div>

                      <div>
                        <Label htmlFor="phoneNumber" className="block text-xs font-medium text-muted-foreground mb-1">
                          Votre téléphone <span className="text-destructive">*</span>
                        </Label>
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
                        {formErrors.phoneNumber && <p className="text-xs text-destructive">{formErrors.phoneNumber}</p>}
                      </div>

                      <div>
                        <Label htmlFor="businessName" className="block text-xs font-medium text-muted-foreground mb-1">
                          Nom commercial <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="businessName"
                          type="text"
                          value={formData.businessName}
                          onChange={(e) => handleFormChange("businessName", e.target.value)}
                          placeholder="Nom de votre point de vente"
                          className={cn("pl-10", formErrors.businessName && "border-destructive")}
                          disabled={submitting}
                        />
                        {formErrors.businessName && <p className="text-xs text-destructive">{formErrors.businessName}</p>}
                      </div>

                      <div>
                        <Label htmlFor="subscriptionType" className="block text-xs font-medium text-muted-foreground mb-1">
                          Type d'abonnement <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="subscriptionType"
                          type="text"
                          value={formData.subscriptionType}
                          onChange={(e) => handleFormChange("subscriptionType", e.target.value)}
                          placeholder="Ex: Abonnement mensuel 30 jours"
                          className={cn("pl-10", formErrors.subscriptionType && "border-destructive")}
                          disabled={submitting}
                        />
                        {formErrors.subscriptionType && <p className="text-xs text-destructive">{formErrors.subscriptionType}</p>}
                      </div>

                      <div>
                        <Label htmlFor="amountPaid" className="block text-xs font-medium text-muted-foreground mb-1">
                          Montant payé (FCFA) <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="amountPaid"
                          type="number"
                          value={formData.amountPaid}
                          onChange={(e) => handleFormChange("amountPaid", e.target.value)}
                          placeholder="5000"
                          className={cn("pl-10", formErrors.amountPaid && "border-destructive")}
                          disabled={submitting}
                          inputMode="numeric"
                        />
                        {formErrors.amountPaid && <p className="text-xs text-destructive">{formErrors.amountPaid}</p>}
                      </div>

                      <div>
                        <Label htmlFor="paymentOperator" className="block text-xs font-medium text-muted-foreground mb-1">
                          Opérateur de paiement <span className="text-destructive">*</span>
                        </Label>
                        <select
                          id="paymentOperator"
                          value={formData.paymentOperator}
                          onChange={(e) => handleFormChange("paymentOperator", e.target.value as "MTN" | "ORANGE")}
                          className={cn("pl-10 w-full", formErrors.paymentOperator && "border-destructive")}
                          disabled={submitting}
                        >
                          <option value="MTN">MTN Mobile Money</option>
                          <option value="ORANGE">Orange Money</option>
                        </select>
                        {formErrors.paymentOperator && <p className="text-xs text-destructive">{formErrors.paymentOperator}</p>}
                      </div>

                      <div>
                        <Label htmlFor="senderPhone" className="block text-xs font-medium text-muted-foreground mb-1">
                          Numéro expéditeur (qui a envoyé l'argent) <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="senderPhone"
                          type="tel"
                          value={formData.senderPhone}
                          onChange={(e) => handleFormChange("senderPhone", e.target.value)}
                          placeholder="+237 6xx xxx xxx"
                          className={cn("pl-10", formErrors.senderPhone && "border-destructive")}
                          disabled={submitting}
                          inputMode="tel"
                        />
                        {formErrors.senderPhone && <p className="text-xs text-destructive">{formErrors.senderPhone}</p>}
                      </div>

                      <div>
                        <Label htmlFor="transactionId" className="block text-xs font-medium text-muted-foreground mb-1">
                          Référence de transaction <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="transactionId"
                          type="text"
                          value={formData.transactionId}
                          onChange={(e) => handleFormChange("transactionId", e.target.value)}
                          placeholder="Référence Mobile Money (ex: 19XXXXXXXXXX)"
                          className={cn("pl-10", formErrors.transactionId && "border-destructive")}
                          disabled={submitting}
                        />
                        {formErrors.transactionId && <p className="text-xs text-destructive">{formErrors.transactionId}</p>}
                      </div>

                      <div>
                        <Label htmlFor="depositDate" className="block text-xs font-medium text-muted-foreground mb-1">
                          Date et heure du dépôt <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="depositDate"
                          type="datetime-local"
                          value={formData.depositDate}
                          onChange={(e) => handleFormChange("depositDate", e.target.value)}
                          className={cn("pl-10", formErrors.depositDate && "border-destructive")}
                          disabled={submitting}
                        />
                        {formErrors.depositDate && <p className="text-xs text-destructive">{formErrors.depositDate}</p>}
                      </div>

                      <div>
                        <Label htmlFor="proofOfPaymentUrl" className="block text-xs font-medium text-muted-foreground mb-1">
                          URL du justificatif de paiement
                        </Label>
                        <Input
                          id="proofOfPaymentUrl"
                          type="url"
                          value={formData.proofOfPaymentUrl}
                          onChange={(e) => handleFormChange("proofOfPaymentUrl", e.target.value)}
                          placeholder="https://..."
                          className={cn("pl-10", formErrors.proofOfPaymentUrl && "border-destructive")}
                          disabled={submitting}
                        />
                        {formErrors.proofOfPaymentUrl && <p className="text-xs text-destructive">{formErrors.proofOfPaymentUrl}</p>}
                        <p className="text-xs text-muted-foreground mt-1">
                          Lien vers une photo ou capture du reçu Mobile Money (facultatif mais recommandé).
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Button
                onClick={handleCreateRequest}
                disabled={submitting}
                className="w-full h-11 gap-2"
                size="lg"
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Enregistrement de la demande…
                  </>
                ) : (
                  <>
                    <FileText className="size-5" />
                    <span className="font-medium">Enregistrer la demande</span>
                  </>
                )}
              </Button>

              <p className="text-xs text-center text-muted-foreground">
                La demande doit être enregistrée avant de passer à la validation WhatsApp.
              </p>
            </div>
          )}

          {/* ÉTAPE 2 : Redirection WhatsApp */}
          {(step === 2 || step === 3) && (
            <div className="space-y-5" data-step="2">
              <Card className="bg-green-50 border-green-200">
                <CardContent className="p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-green-100 text-green-700">
                      <MessageSquare className="size-5" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">ÉTAPE 2</p>
                      <p className="text-sm text-muted-foreground">
                        {step === 2 ? "Ouvrir WhatsApp avec le message prérempli" : "Confirmer l'envoi WhatsApp"}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 text-sm">
                    <p className="text-muted-foreground">
                      {step === 2
                        ? "Le message WhatsApp contient toutes vos informations de paiement. Cliquez sur « Ouvrir WhatsApp » pour l'envoyer à l'administrateur GazPoints."
                        : "WhatsApp a été ouvert. Une fois le message envoyé, déclarez l'envoi pour que l'administrateur puisse confirmer la réception."}
                    </p>

                    {step === 3 && (
                      <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 flex items-start gap-2">
                        <Info className="size-4 text-blue-600 shrink-0 mt-0.5" />
                        <div className="text-xs text-blue-800">
                          <p className="font-medium">Important :</p>
                          <p className="mt-1">
                            L'ouverture de WhatsApp n'est pas une preuve d'envoi. Déclarez l'envoi ci-dessous
                            pour permettre à l'administrateur de confirmer la réception.
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Phone className="size-3" />
                        <span>Destination : {config.whatsappNumber}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <FileText className="size-3" />
                        <span>Montant : {formatAmount(config.amount)} {config.currency}</span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {step === 2 && (
                <Button
                  onClick={handleOpenWhatsApp}
                  disabled={submitting}
                  className="w-full h-11 gap-2"
                  size="lg"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Enregistrement de la redirection…
                    </>
                  ) : (
                    <>
                      <MessageSquare className="size-5" />
                      <span className="font-medium">Ouvrir WhatsApp</span>
                      <ArrowRight className="size-4" />
                    </>
                  )}
                </Button>
              )}

              {step === 3 && (
                <>
                  <Button
                    onClick={handleDeclareSent}
                    disabled={submitting}
                    className="w-full h-11 gap-2 bg-green-600 text-green-50 hover:bg-green-700"
                    size="lg"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Enregistrement…
                      </>
                    ) : (
                      <>
                        <Check className="size-5" />
                        <span className="font-medium">J'ai envoyé le message WhatsApp</span>
                      </>
                    )}
                  </Button>

                  <p className="text-xs text-center text-muted-foreground">
                    L'administrateur confirmera la réception du message avant de valider votre demande.
                  </p>

                  <Button
                    variant="outline"
                    onClick={handleBackToStep2}
                    disabled={submitting}
                    className="w-full h-11"
                  >
                    <ArrowRight className="size-4 mr-2" />
                    Retour à WhatsApp
                  </Button>
                </>
              )}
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