"use client"

import { useCallback, useRef, useState } from "react"
import {
  CreditCard,
  Phone,
  MessageSquare,
  Copy,
  Check,
  ArrowRight,
  ArrowLeft,
  Shield,
  ExternalLink,
  Loader2,
  CheckCircle2,
  AlertCircle,
  FileText,
  Smartphone,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

// ---------------------------
// Config interface from parent
// ---------------------------
interface ManualPaymentConfig {
  mobileMoneyNumber: string
  mobileMoneyOperator: "MTN" | "ORANGE"
  beneficiaryName?: string
  whatsappNumber: string
  amount: number
  currency: string
  durationDays: number
}

// ---------------------------
// Modal props interface
// ---------------------------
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

// ---------------------------
// Form data for step 2 (déclaration)
// ---------------------------
interface DeclarationFormData {
  vendorName: string
  phoneNumber: string
  transactionReference: string
  paymentDate: string
}

// ---------------------------
// Helper: copy to clipboard
// ---------------------------
const handleCopyToClipboard = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

// ---------------------------
// Helper: format phone for display (Cameroon)
// ---------------------------
const formatPhoneForDisplay = (phone: string): string => {
  const cleaned = phone.replace(/\D/g, "").replace(/^237/, "").replace(/^0/, "")
  if (cleaned.length === 9) {
    return cleaned.replace(/(\d{3})(\d{2})(\d{2})(\d{2})/, "$1 $2 $3 $4")
  }
  return phone
}

// ---------------------------
// Validate Cameroonian phone
// ---------------------------
const validateCameroonianPhone = (phone: string): boolean => {
  const cleaned = phone.replace(/\s+/g, "").replace(/^\+237/, "").replace(/^0/, "")
  return /^[236]\d{8}$/.test(cleaned)
}

// ---------------------------
// Main component
// ---------------------------
export function ManualPaymentModal({
  open,
  onOpenChange,
  onSuccess,
  vendorName,
  vendorId: _vendorId,
  vendorEmail: _vendorEmail,
  vendorPhone,
  config,
}: ManualPaymentModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | "submitting" | "success">(1)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [copied, setCopied] = useState(false)

  // Form data for step 2 — initialized from known vendor info
  const [formData, setFormData] = useState<DeclarationFormData>({
    vendorName,
    phoneNumber: vendorPhone ?? "",
    transactionReference: "",
    paymentDate: "",
  })
  const [formErrors, setFormErrors] = useState<Partial<DeclarationFormData>>({})

  // Step 3 results
  const [requestId, setRequestId] = useState<string | null>(null)
  const [whatsappUrl, setWhatsAppUrl] = useState<string | null>(null)

  // Ref to track if we're mid-submission to prevent double-submit
  const isSubmittingRef = useRef(false)

  const formatAmount = (amount: number) => amount.toLocaleString("fr-FR")

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        // Reset all state when opening
        setStep(1)
        setError(null)
        setCopied(false)
        setRequestId(null)
        setWhatsAppUrl(null)
        setFormData({
          vendorName,
          phoneNumber: vendorPhone ?? "",
          transactionReference: "",
          paymentDate: "",
        })
        setFormErrors({})
      }
      onOpenChange(nextOpen)
    },
    [onOpenChange, vendorName, vendorPhone]
  )

  // ---------------------------
  // Step 1 : Copy payment number
  // ---------------------------
  const handleCopyNumber = useCallback(async () => {
    const ok = await handleCopyToClipboard(config.mobileMoneyNumber.replace(/\D/g, ""))
    if (ok) {
      setCopied(true)
      toast.success("Numéro copié dans le presse-papiers")
      setTimeout(() => setCopied(false), 2000)
    } else {
      toast.error("Impossible de copier le numéro")
    }
  }, [config.mobileMoneyNumber])

  // ---------------------------
  // Step 1 : Confirm deposit -> go to step 2
  // ---------------------------
  const handleConfirmDeposit = useCallback(() => {
    setError(null)
    setStep(2)
  }, [])

  // ---------------------------
  // Step 2 : Handle field changes
  // ---------------------------
  const handleFormChange = useCallback(
    (field: keyof DeclarationFormData, value: string) => {
      setFormData((prev) => ({ ...prev, [field]: value }))
      if (formErrors[field]) {
        setFormErrors((prev) => ({ ...prev, [field]: undefined }))
      }
    },
    [formErrors]
  )

  // ---------------------------
  // Step 2 : Validate form
  // ---------------------------
  const validateDeclarationForm = useCallback((): boolean => {
    const errors: Partial<DeclarationFormData> = {}
    let hasErrors = false

    if (!formData.vendorName.trim()) {
      errors.vendorName = "Le nom complet est obligatoire"
      hasErrors = true
    }
    if (!formData.phoneNumber.trim()) {
      errors.phoneNumber = "Le numéro de téléphone est obligatoire"
      hasErrors = true
    } else if (!validateCameroonianPhone(formData.phoneNumber)) {
      errors.phoneNumber = "Format invalide (ex: 6xx xxx xxx ou +237 6xx xxx xxx)"
      hasErrors = true
    }
    if (!formData.transactionReference.trim()) {
      errors.transactionReference = "La référence de transaction est obligatoire"
      hasErrors = true
    }
    if (!formData.paymentDate.trim()) {
      errors.paymentDate = "La date du paiement est obligatoire"
      hasErrors = true
    }

    setFormErrors(errors)
    return !hasErrors
  }, [formData])

  // ---------------------------
  // Step 2 : Submit declaration to server
  // ---------------------------
  const handleSubmitDeclaration = useCallback(async () => {
    setError(null)
    if (!validateDeclarationForm()) return

    if (isSubmittingRef.current) return
    isSubmittingRef.current = true
    setSubmitting(true)

    try {
      const res = await fetch("/api/vendor/subscription/manual/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorName: formData.vendorName.trim(),
          phoneNumber: formData.phoneNumber.trim(),
          paymentOperator: config.mobileMoneyOperator,
          senderPhone: formData.phoneNumber.trim(),
          transactionReference: formData.transactionReference.trim(),
          paymentDateTime: formData.paymentDate
            ? new Date(formData.paymentDate).toISOString()
            : undefined,
        }),
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || "Impossible d'enregistrer la déclaration")
      }

      setRequestId(data.id ?? null)
      setWhatsAppUrl(data.whatsappUrl ?? null)
      setStep(3)
      toast.success("Déclaration enregistrée en base de données", {
        description: "Votre demande est en attente de validation administrative.",
        duration: 6000,
      })
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erreur lors de l'enregistrement de la déclaration"
      )
    } finally {
      setSubmitting(false)
      isSubmittingRef.current = false
    }
  }, [validateDeclarationForm, formData, config.mobileMoneyOperator])

  // ---------------------------
  // Step 3 : Open WhatsApp
  // ---------------------------
  const handleOpenWhatsApp = useCallback(async () => {
    if (!requestId || !whatsappUrl) {
      toast.error("Demande non initialisée")
      return
    }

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
      setError(
        err instanceof Error ? err.message : "Erreur lors de l'enregistrement de la redirection"
      )
      setSubmitting(false)
      return
    }

    // Open WhatsApp in a new tab — the vendor must confirm sending manually
    window.open(whatsappUrl, "_blank", "noopener,noreferrer")
    setSubmitting(false)
    toast.info("WhatsApp ouvert. Envoyez le message, puis déclarez l'envoi ci-dessous.", {
      duration: 6000,
    })
  }, [requestId, whatsappUrl])

  // ---------------------------
  // Step 3 : Declare sent
  // ---------------------------
  const handleDeclareSent = useCallback(async () => {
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
        throw new Error(err.error || "Impossible d'enregistrer la déclaration d'envoi")
      }

      setStep("success")
      toast.success("Déclaration d'envoi enregistrée", {
        description: "Votre demande est en attente de validation par l'équipe GazPoints.",
        duration: 8000,
      })
      onSuccess()
      setTimeout(() => onOpenChange(false), 3000)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de la déclaration d'envoi")
    } finally {
      setSubmitting(false)
    }
  }, [requestId, onSuccess, onOpenChange])

  // ---------------------------
  // Navigation
  // ---------------------------
  const handleBackToStep1 = useCallback(() => {
    setStep(1)
    setError(null)
  }, [])

  const handleClose = useCallback(() => {
    if (step === "submitting") {
      if (!window.confirm("L'enregistrement est en cours. Voulez-vous vraiment annuler ?")) return
    }
    onOpenChange(false)
  }, [step, onOpenChange])

  if (!open) return null

  const isMTN = config.mobileMoneyOperator === "MTN"
  const operatorLabel = isMTN ? "MTN Mobile Money" : "Orange Money"
  const operatorUssd = isMTN ? "*126#" : "#150#"

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-lg w-full mx-auto rounded-xl bg-white border border-slate-200 shadow-lg"
        aria-labelledby="modal-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-6 px-6 pt-6">
          <div className="flex items-center gap-3">
            <div className="flex-shrink-0 size-8 rounded-lg bg-green-100 flex items-center justify-center">
              <CreditCard className="size-5 text-green-700" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900 leading-tight" id="modal-title">
                Paiement d&rsquo;abonnement
              </h2>
              <p className="text-sm font-medium text-green-700 leading-tight">
                {formatAmount(config.amount)} {config.currency} · {config.durationDays} jours
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleClose}
            className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full"
            aria-label="Fermer"
          >
            <span className="sr-only">Fermer</span>
          </Button>
        </div>

        {/* Progress indicator */}
        {step !== "success" && step !== "submitting" && (
          <div className="px-6 pb-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              <Shield className="size-3.5 shrink-0" />
              <span>ÉTAPE {step} / 3</span>
            </div>
            <div className="flex gap-1">
              {[1, 2, 3].map((s) => (
                <div
                  key={s}
                  className={cn(
                    "h-1 w-8 rounded-full transition-colors",
                    step >= s ? "bg-green-600" : "bg-slate-200"
                  )}
                />
              ))}
            </div>
          </div>
        )}

        <div className="px-6 pb-6 space-y-5">
          {/* ============================================ */}
          {/* ÉTAPE 1 : INFORMATIONS DE PAIEMENT */}
          {/* ============================================ */}
          {step === 1 && (
            <div className="space-y-4" data-step="1">
              <Card className="border border-slate-200 rounded-xl bg-slate-50/50">
                <CardHeader className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <Phone className="size-4 text-green-600 shrink-0" />
                    <CardTitle className="text-sm font-semibold text-slate-900">
                      Informations de paiement
                    </CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="px-5 pb-5 space-y-4">
                  <p className="text-sm text-slate-600">
                    Effectuez un dépôt de <span className="font-bold text-slate-900">{formatAmount(config.amount)} {config.currency}</span>
                    au numéro ci-dessous avant de déclarer votre paiement.
                  </p>

                  {/* Beneficiary info */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 bg-white">
                      <div className="flex-shrink-0 size-6 rounded bg-green-100 flex items-center justify-center text-green-700">
                        <Smartphone className="size-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Bénéficiaire</p>
                        <p className="text-sm font-semibold text-slate-900 break-words">
                          {config.beneficiaryName ?? "Petchouko Solomon"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 bg-white">
                      <div className="flex-shrink-0 size-6 rounded bg-green-100 flex items-center justify-center text-green-700">
                        <Shield className="size-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Opérateur</p>
                        <p className="text-sm font-semibold text-slate-900 break-words">
                          {operatorLabel} ({operatorUssd})
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Payment number with copy */}
                  <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <Label htmlFor="paymentNumber" className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-1">
                        Numéro de paiement
                      </Label>
                      <div className="flex items-center gap-2">
                        <span
                          id="paymentNumber"
                          className="text-sm font-mono font-bold text-green-700 break-all truncate"
                          title={config.mobileMoneyNumber}
                        >
                          {config.mobileMoneyNumber}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyNumber}
                          disabled={submitting}
                          className={cn(
                            "flex-shrink-0 size-7 rounded-md border border-slate-200 bg-white transition-colors",
                            copied ? "bg-green-50 text-green-600 border-green-200" : "text-slate-500 hover:text-green-600 hover:bg-slate-50"
                          )}
                          title="Copier le numéro"
                          aria-label="Copier le numéro de paiement"
                        >
                          {copied ? (
                            <Check className="size-4" />
                          ) : (
                            <Copy className="size-4" />
                          )}
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 mt-2 sm:mt-0 sm:ml-3 whitespace-nowrap">
                      Copiez le numéro pour effectuer votre dépôt
                    </p>
                  </div>

                  {/* Instructions */}
                  <div className="rounded-lg border border-green-200 bg-green-50 p-4">
                    <div className="flex items-start gap-3">
                      <Shield className="size-4 text-green-600 shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-green-900">Instructions de dépôt</p>
                        <ul className="text-sm text-green-800 mt-1 space-y-1 list-disc list-inside">
                          <li>Ouvrez votre application Mobile Money ({operatorLabel}).</li>
                          <li>Choisissez « Transfert » ou « Dépôt ».</li>
                          <li>Saisissez le numéro ci-dessus : <span className="font-mono font-bold">{config.mobileMoneyNumber}</span>.</li>
                          <li>Saisissez le montant : <span className="font-bold">{formatAmount(config.amount)} {config.currency}</span>.</li>
                          <li>Conservez précieusement la référence de transaction reçue par SMS.</li>
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* Confirm deposit button */}
                  <Button
                    type="button"
                    onClick={handleConfirmDeposit}
                    disabled={submitting}
                    className="w-full mt-2 bg-green-600 hover:bg-green-700 text-white font-semibold text-sm py-3"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="size-4 animate-spin mr-2" />
                        Enregistrement…
                      </>
                    ) : (
                      <>
                        <ArrowRight className="size-4 mr-2" />
                        J&rsquo;ai effectué le dépôt
                      </>
                    )}
                  </Button>

                  {error && (
                    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                      <AlertCircle className="size-4 shrink-0 text-slate-500 mr-2" />
                      {error}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* ============================================ */}
          {/* ÉTAPE 2 : DÉCLARATION DU PAIEMENT */}
          {/* ============================================ */}
          {step === 2 && (
            <div className="space-y-4" data-step="2">
              <Card className="border border-slate-200 rounded-xl bg-white">
                <CardHeader className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <FileText className="size-4 text-green-600 shrink-0" />
                    <CardTitle className="text-sm font-semibold text-slate-900">
                      Déclarer mon paiement
                    </CardTitle>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Renseignez les informations de votre dépôt pour qu&rsquo;elles soient enregistrées.
                  </p>
                </CardHeader>
                <CardContent className="px-5 pb-5 space-y-4">
                  <form onSubmit={(e) => { e.preventDefault(); void handleSubmitDeclaration() }} className="space-y-4">
                    {/* Nom complet */}
                    <div className="space-y-2">
                      <Label htmlFor="declVendorName" className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                        Nom complet
                      </Label>
                      <Input
                        id="declVendorName"
                        type="text"
                        value={formData.vendorName}
                        onChange={(e) => handleFormChange("vendorName", e.target.value)}
                        placeholder="Jean Dupont"
                        className={cn("w-full", formErrors.vendorName && "border-destructive")}
                        disabled={submitting}
                      />
                      {formErrors.vendorName && (
                        <p className="text-xs text-destructive">{formErrors.vendorName}</p>
                      )}
                    </div>

                    {/* Téléphone utilisé pour le paiement */}
                    <div className="space-y-2">
                      <Label htmlFor="declPhoneNumber" className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                        Numéro utilisé pour le paiement
                      </Label>
                      <Input
                        id="declPhoneNumber"
                        type="tel"
                        inputMode="tel"
                        value={formData.phoneNumber}
                        onChange={(e) => handleFormChange("phoneNumber", e.target.value)}
                        placeholder="+237 6xx xxx xxx"
                        className={cn("w-full", formErrors.phoneNumber && "border-destructive")}
                        disabled={submitting}
                      />
                      {formErrors.phoneNumber && (
                        <p className="text-xs text-destructive">{formErrors.phoneNumber}</p>
                      )}
                    </div>

                    {/* Référence de transaction */}
                    <div className="space-y-2">
                      <Label htmlFor="declTransactionReference" className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                        Référence de transaction
                      </Label>
                      <Input
                        id="declTransactionReference"
                        type="text"
                        value={formData.transactionReference}
                        onChange={(e) => handleFormChange("transactionReference", e.target.value)}
                        placeholder="Ex: 19XXXXXXXXXX"
                        className={cn("w-full font-mono text-sm", formErrors.transactionReference && "border-destructive")}
                        disabled={submitting}
                      />
                      {formErrors.transactionReference && (
                        <p className="text-xs text-destructive">{formErrors.transactionReference}</p>
                      )}
                    </div>

                    {/* Date du paiement */}
                    <div className="space-y-2">
                      <Label htmlFor="declPaymentDate" className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                        Date du paiement
                      </Label>
                      <Input
                        id="declPaymentDate"
                        type="datetime-local"
                        value={formData.paymentDate}
                        onChange={(e) => handleFormChange("paymentDate", e.target.value)}
                        className={cn("w-full", formErrors.paymentDate && "border-destructive")}
                        disabled={submitting}
                      />
                      {formErrors.paymentDate && (
                        <p className="text-xs text-destructive">{formErrors.paymentDate}</p>
                      )}
                    </div>

                    <Separator className="my-2" />

                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-500">Montant déclaré</span>
                      <span className="font-semibold text-slate-900">
                        {formatAmount(config.amount)} {config.currency}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-500">Durée de l&rsquo;abonnement</span>
                      <span className="font-semibold text-slate-900">
                        {config.durationDays} jours
                      </span>
                    </div>

                    <Button
                      type="submit"
                      disabled={submitting}
                      className="w-full mt-3 bg-green-600 hover:bg-green-700 text-white font-semibold text-sm py-3"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="size-4 animate-spin mr-2" />
                          Enregistrement…
                        </>
                      ) : (
                        <>
                          <Check className="size-4 mr-2" />
                          Enregistrer mon paiement
                        </>
                      )}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleBackToStep1}
                      disabled={submitting}
                      className="w-full mt-2 text-sm text-slate-600 border-slate-200 hover:bg-slate-50"
                    >
                      <ArrowLeft className="size-3 mr-1.5" />
                      Retour aux informations de paiement
                    </Button>

                    {error && (
                      <div className="mt-3 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
                        <AlertCircle className="size-4 shrink-0 mr-2" />
                        {error}
                      </div>
                    )}
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          {/* ============================================ */}
          {/* ÉTAPE 3 : NOTIFICATION WHATSAPP */}
          {/* ============================================ */}
          {step === 3 && (
            <div className="space-y-4" data-step="3">
              <Card className="border border-slate-200 rounded-xl bg-white">
                <CardHeader className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <MessageSquare className="size-4 text-green-600 shrink-0" />
                    <CardTitle className="text-sm font-semibold text-slate-900">
                      Confirmation WhatsApp
                    </CardTitle>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Votre déclaration a été enregistrée. Une dernière étape permet d&rsquo;informer l&rsquo;équipe.
                  </p>
                </CardHeader>
                <CardContent className="px-5 pb-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <Shield className="size-4 text-slate-400 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-slate-900">
                        Votre demande est enregistrée en attente de validation.
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        Ouvrez WhatsApp et envoyez le message prérempli à l&rsquo;administrateur GazPoints. Aucune confirmation automatique n&rsquo;est effectuée : vous devez envoyer le message vous&rsquo;même.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="flex items-start gap-2 mb-1">
                      <Phone className="size-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span className="text-xs text-slate-500">Destination WhatsApp</span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 break-all">
                      {config.whatsappNumber}
                    </p>
                  </div>

                  <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-xs text-green-800">
                    <p className="font-medium mb-1">Ce qui sera transmis :</p>
                    <ul className="list-disc list-inside space-y-1">
                      <li>Nom du vendeur : {formData.vendorName}</li>
                      <li>Numéro de téléphone : {formatPhoneForDisplay(formData.phoneNumber)}</li>
                      <li>Montant déclaré : {formatAmount(config.amount)} {config.currency}</li>
                      <li>Référence de transaction : {formData.transactionReference}</li>
                      <li>Date du paiement : {formData.paymentDate}</li>
                      <li>Mention : En attente de vérification par l&rsquo;équipe GazPoints</li>
                    </ul>
                  </div>

                  <Button
                    type="button"
                    onClick={handleOpenWhatsApp}
                    disabled={submitting}
                    className="w-full h-11 bg-green-600 hover:bg-green-700 text-white font-semibold flex items-center justify-center gap-2"
                  >
                    {submitting ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <>
                        <ExternalLink className="size-4" />
                        <span>Ouvrir WhatsApp</span>
                        <ArrowRight className="size-3" />
                      </>
                    )}
                  </Button>

                  <div className="pt-2">
                    <Button
                      type="button"
                      onClick={handleDeclareSent}
                      disabled={submitting || !requestId}
                      className="w-full h-9 border border-slate-200 text-slate-600 font-semibold text-sm hover:bg-slate-50"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="size-3 animate-spin mr-2" />
                          Déclaration en cours…
                        </>
                      ) : (
                        <>
                          <Check className="size-3.5 mr-2" />
                          J&rsquo;ai envoyé le message WhatsApp
                        </>
                      )}
                    </Button>
                  </div>

                  {error && (
                    <div className="mt-3 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
                      <AlertCircle className="size-4 shrink-0 mr-2" />
                      {error}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* ============================================ */}
          {/* SUCCÈS */}
          {/* ============================================ */}
          {step === "success" && (
            <div className="space-y-4 text-center" data-step="success">
              <div className="mx-auto size-14 rounded-full bg-green-100 flex items-center justify-center">
                <CheckCircle2 className="size-7 text-green-600" />
              </div>

              <h3 className="text-lg font-semibold text-slate-900">Demande enregistrée !</h3>
              <p className="text-sm text-slate-600">
                Votre demande d&rsquo;abonnement a bien été soumise.
              </p>
              <p className="text-sm text-slate-600">
                Elle est maintenant <strong className="text-slate-900">en attente de validation</strong> par notre équipe.
              </p>

              <Card className="border border-green-100 bg-green-5 rounded-lg mx-auto w-full max-w-xs">
                <CardContent className="p-4 space-y-2">
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>Montant</span>
                    <span className="font-semibold text-slate-900">
                      {formatAmount(config.amount)} {config.currency}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>Durée</span>
                    <span className="font-semibold text-slate-900">
                      {config.durationDays} jours
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>Statut</span>
                    <Badge variant="outline" className="text-green-700 border-green-200 bg-green-5">
                      En attente de validation
                    </Badge>
                  </div>
                </CardContent>
              </Card>

              <p className="text-[11px] text-slate-400 mt-3">
                Cette fenêtre se fermera automatiquement…
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
