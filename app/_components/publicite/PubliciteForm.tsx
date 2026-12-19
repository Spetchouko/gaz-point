"use client"

import React, { useEffect, useState, useRef, useCallback, useMemo, forwardRef, useImperativeHandle } from "react"
import { useForm, useWatch, Controller, UseFormReturn, Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { PubliciteBannerCard, type PubliciteBannerData } from "@/app/_components/publicite-banner"
import {
  formatBytes,
  PUBLICITE_IMAGE_MAX_BYTES,
  PUBLICITE_IMAGE_WIDTH,
  PUBLICITE_IMAGE_HEIGHT,
  PUBLICITE_IMAGE_RATIO,
  PUBLICITE_ACCEPTED_MIME,
  PUBLICITE_SLOTS,
  getImageRecommendation,
  validatePubliciteUrl,
  validatePubliciteImageFile,
  validatePubliciteImageDimensionsStrict,
  PubliciteSlot,
  ImageRecommendation,
} from "@/lib/publicite-config"
import { ExternalLink, Image, AlertCircle, Info, Loader2, X, ChevronLeft, ChevronRight, ChevronDown, CheckCircle } from "lucide-react"

export type PubliciteFormValues = {
  // Champs communs
  title: string
  description: string | null
  image: string | null
  linkUrl: string | null
  slot: PubliciteSlot
  status: "draft" | "active" | "scheduled" | "suspended" | "expired"
  startAt: string | null
  endAt: string | null
  duration: number | null
  priority: number
  mode: "composed" | "full_banner"
  // Mode composed - Positionnement titre
  titleHAlign: "left" | "center" | "right"
  titleVAlign: "top" | "middle" | "bottom"
  titleFontSize: number
  titleColor: string
  titleVisible: boolean
  // Mode composed - Positionnement description
  descHAlign: "left" | "center" | "right"
  descVAlign: "top" | "middle" | "bottom"
  descFontSize: number
  descColor: string
  descVisible: boolean
  // Mode composed - Bouton CTA
  ctaText: string
  ctaHAlign: "left" | "center" | "right"
  ctaVAlign: "top" | "middle" | "bottom"
  ctaBgColor: string
  ctaTextColor: string
  ctaVisible: boolean
  // Mode composed - Global
  backgroundOverlay: string
  imageFit: "cover" | "contain"
  // Mode composed - alignement ancien format (compatibilité PubliciteBannerCard)
  textAlign: "left" | "center" | "right"
  textColor: string
  titlePosition: string
  descriptionPosition: string
  // Mode full_banner
  campaignName: string
}

interface PubliciteFormProps {
  initialData?: Partial<PubliciteFormValues> | null
  onPublish: (values: PubliciteFormValues) => Promise<void>
  onCancel: () => void
  isSubmitting?: boolean
  isEditing?: boolean
}

type PubliciteFormRef = UseFormReturn<PubliciteFormValues> | null

// --- Définition des 5 étapes ---
type StepId = "general" | "content" | "placement" | "schedule" | "review"

const STEPS: Array<{ id: StepId; label: string; title: string; description: string }> = [
  {
    id: "general",
    label: "Informations générales",
    title: "Configuration initiale",
    description: "Titre, description et type de publicité",
  },
  {
    id: "content",
    label: "Contenu publicitaire",
    title: "Éléments visuels et textuels",
    description: "Image, URL de destination, texte du bouton",
  },
  {
    id: "placement",
    label: "Emplacement et modèle",
    title: "Choix de l'emplacement et du mode",
    description: "Où et comment la publicité sera diffusée",
  },
  {
    id: "schedule",
    label: "Programmation",
    title: "Dates et durée de diffusion",
    description: "Début, fin, priorité et durée d'affichage",
  },
  {
    id: "review",
    label: "Vérification & Publication",
    title: "Récapitulatif et mise en ligne",
    description: "Contrôle final avant publication",
  },
]

const POSITION_OPTIONS = [
  { value: "top-left", label: "Haut-Gauche" },
  { value: "top-center", label: "Haut-Centre" },
  { value: "top-right", label: "Haut-Droite" },
  { value: "center-left", label: "Centre-Gauche" },
  { value: "center", label: "Centre" },
  { value: "center-right", label: "Centre-Droite" },
  { value: "bottom-left", label: "Bas-Gauche" },
  { value: "bottom-center", label: "Bas-Centre" },
  { value: "bottom-right", label: "Bas-Droite" },
] as const

const POSITION_PRESETS = [
  { id: "top-left", label: "Haut-Gauche (défaut)", titlePos: "top-left", descPos: "bottom-left", textAlign: "left" as const },
  { id: "center", label: "Centré", titlePos: "center", descPos: "center", textAlign: "center" as const },
  { id: "bottom-right", label: "Bas-Droite", titlePos: "top-right", descPos: "bottom-right", textAlign: "right" as const },
  { id: "top-center", label: "Haut-Centré", titlePos: "top-center", descPos: "bottom-center", textAlign: "center" as const },
] as const

const OVERLAY_PRESETS = [
  { value: "rgba(0,0,0,0.0)", label: "Aucun" },
  { value: "rgba(0,0,0,0.15)", label: "Léger (15%)" },
  { value: "rgba(0,0,0,0.35)", label: "Moyen (35%) — défaut" },
  { value: "rgba(0,0,0,0.5)", label: "Fort (50%)" },
  { value: "rgba(0,0,0,0.7)", label: "Très fort (70%)" },
] as const

const validationSchema = z.object({
  title: z.string().max(60, "Max 60 caractères").nullable().optional(),
  description: z.string().max(160, "Max 160 caractères").nullable().optional(),
  image: z.string().nullable().optional(),
  linkUrl: z.string().nullable().optional().refine((val) => !val || validatePubliciteUrl(val) === null, {
    message: "URL invalide ou protocole non autorisé",
  }),
  slot: z.enum(PUBLICITE_SLOTS.map(s => s.value) as [string, ...string[]]),
  status: z.enum(["draft", "active", "scheduled", "suspended", "expired"]).default("draft"),
  startAt: z.string().nullable().optional(),
  endAt: z.string().nullable().optional(),
  duration: z.number().int().min(5).max(30).nullable().optional(),
  priority: z.number().int().min(0).max(100).nullable().optional(),
  mode: z.enum(["composed", "full_banner"]),
  // Positionnement titre
  titleHAlign: z.enum(["left", "center", "right"]).default("left"),
  titleVAlign: z.enum(["top", "middle", "bottom"]).default("top"),
  titleFontSize: z.number().int().min(12).max(48).default(28),
  titleColor: z.string().default("#FFFFFF"),
  titleVisible: z.boolean().default(true),
  // Positionnement description
  descHAlign: z.enum(["left", "center", "right"]).default("left"),
  descVAlign: z.enum(["top", "middle", "bottom"]).default("bottom"),
  descFontSize: z.number().int().min(10).max(32).default(18),
  descColor: z.string().default("#FFFFFF"),
  descVisible: z.boolean().default(true),
  // Bouton CTA
  ctaText: z.string().max(30).default("En savoir plus"),
  ctaHAlign: z.enum(["left", "center", "right"]).default("left"),
  ctaVAlign: z.enum(["top", "middle", "bottom"]).default("bottom"),
  ctaBgColor: z.string().default("#22C55E"),
  ctaTextColor: z.string().default("#FFFFFF"),
  ctaVisible: z.boolean().default(true),
  // Global
  backgroundOverlay: z.string().default("rgba(0,0,0,0.35)"),
  imageFit: z.enum(["cover", "contain"]).default("cover"),
  // Anciens champs de positionnement (compatibilité PubliciteBannerCard)
  textAlign: z.enum(["left", "center", "right"]).default("left"),
  textColor: z.string().default("#FFFFFF"),
  titlePosition: z.string().default("top-left"),
  descriptionPosition: z.string().default("bottom-left"),
  // Mode full_banner
  campaignName: z.string().max(60).nullable().optional(),
}).refine((data) => {
  if (data.mode === "composed" && (!data.title || !data.title.trim())) {
    return false
  }
  if (data.mode === "full_banner" && (!data.campaignName || !data.campaignName?.trim())) {
    return false
  }
  // Validation croisée : date de fin doit être postérieure à la date de début
  if (data.startAt && data.endAt) {
    const startMs = new Date(data.startAt).getTime()
    const endMs = new Date(data.endAt).getTime()
    if (endMs <= startMs) {
      return false
    }
  }
  return true
}, {
  message: "La date de fin doit être postérieure à la date de début",
  path: ["endAt"],
})

type ValidatedFormValues = z.infer<typeof validationSchema>

function buildPreviewAd(values: Partial<PubliciteFormValues>, mode: "composed" | "full_banner"): PubliciteBannerData {
  const isComposed = mode === "composed"
  const durationMs = (values.duration ?? 8) * 1000
  // Mapper les nouveaux champs vers l'ancien format pour PubliciteBannerCard
  const titleH = values.titleHAlign ?? "left"
  const titleV = values.titleVAlign ?? "top"
  const descH = values.descHAlign ?? "left"
  const descV = values.descVAlign ?? "bottom"
  
  // Convertir H+V align vers l'ancien format position
  const getPosition = (h: string, v: string) => {
    if (v === "top") return h === "left" ? "top-left" : h === "center" ? "top-center" : "top-right"
    if (v === "middle") return h === "left" ? "center-left" : h === "center" ? "center" : "center-right"
    return h === "left" ? "bottom-left" : h === "center" ? "bottom-center" : "bottom-right"
  }
  
  return {
    id: "preview",
    title: isComposed ? (values.title ?? "Nouvelle publicité") : (values.campaignName ?? "Nouvelle campagne"),
    description: isComposed ? (values.description ?? null) : null,
    image: values.image ?? null,
    price: null,
    priceLabel: null,
    location: null,
    phone: null,
    linkUrl: values.linkUrl ?? null,
    slot: values.slot ?? "home_hero",
    startAt: values.startAt ?? null,
    endAt: values.endAt ?? null,
    duration: durationMs,
    priority: values.priority ?? 0,
    displayOrder: 0,
    mode: mode,
    status: "active",
    textAlign: titleH, // utiliser l'alignement horizontal du titre
    textColor: values.titleColor ?? "#FFFFFF",
    backgroundOverlay: isComposed ? (values.backgroundOverlay ?? "rgba(0,0,0,0.35)") : null,
    imageFit: values.imageFit ?? "cover",
    titlePosition: getPosition(titleH, titleV),
    descriptionPosition: getPosition(descH, descV),
  }
}

function stepIndex(step: StepId): number {
  return STEPS.findIndex(s => s.id === step) + 1
}

function getStepContext(step: StepId) {
  return STEPS.find(s => s.id === step) ?? STEPS[0]
}

function isStepValid(step: StepId, values: Partial<PubliciteFormValues>, mode: "composed" | "full_banner"): boolean {
  switch (step) {
    case "general":
      return mode === "composed" ? !!values.title?.trim() : !!values.campaignName?.trim()
    case "content":
      return !!values.image
    case "placement":
      return !!values.slot && !!values.mode
    case "schedule":
      return true // dates optionnelles
    case "review":
      return true
    default:
      return false
  }
}

export const PubliciteForm = forwardRef<PubliciteFormRef, PubliciteFormProps>(
  ({ initialData, onPublish, onCancel, isSubmitting, isEditing }, ref) => {
  const [currentStep, setCurrentStep] = useState<StepId>("general")
  const [mode, setMode] = useState<"composed" | "full_banner">(initialData?.mode ?? "composed")
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [imageWarning, setImageWarning] = useState<string | null>(null)
  const [dimensionsWarning, setDimensionsWarning] = useState<string | null>(null)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [isPublishing, setIsPublishing] = useState(false)
  const [publishError, setPublishError] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)

  const form = useForm<PubliciteFormValues>({
    resolver: zodResolver(validationSchema) as Resolver<PubliciteFormValues, any, PubliciteFormValues>,
    defaultValues: {
      title: initialData?.title ?? "",
      description: initialData?.description ?? null,
      image: initialData?.image ?? null,
      linkUrl: initialData?.linkUrl ?? null,
      slot: (initialData?.slot as PubliciteSlot) ?? "home_hero",
      status: (initialData?.status as PubliciteFormValues["status"]) ?? "draft",
      startAt: initialData?.startAt ?? null,
      endAt: initialData?.endAt ?? null,
      duration: initialData?.duration ?? 8,
      priority: initialData?.priority ?? 0,
      mode: initialData?.mode ?? "composed",
      // Nouveaux champs - Positionnement titre
      titleHAlign: initialData?.titleHAlign ?? "left",
      titleVAlign: initialData?.titleVAlign ?? "top",
      titleFontSize: initialData?.titleFontSize ?? 28,
      titleColor: initialData?.titleColor ?? "#FFFFFF",
      titleVisible: initialData?.titleVisible ?? true,
      // Nouveaux champs - Positionnement description
      descHAlign: initialData?.descHAlign ?? "left",
      descVAlign: initialData?.descVAlign ?? "bottom",
      descFontSize: initialData?.descFontSize ?? 18,
      descColor: initialData?.descColor ?? "#FFFFFF",
      descVisible: initialData?.descVisible ?? true,
      // Nouveaux champs - Bouton CTA
      ctaText: initialData?.ctaText ?? "En savoir plus",
      ctaHAlign: initialData?.ctaHAlign ?? "left",
      ctaVAlign: initialData?.ctaVAlign ?? "bottom",
      ctaBgColor: initialData?.ctaBgColor ?? "#22C55E",
      ctaTextColor: initialData?.ctaTextColor ?? "#FFFFFF",
      ctaVisible: initialData?.ctaVisible ?? true,
      // Champs globaux
      backgroundOverlay: initialData?.backgroundOverlay ?? "rgba(0,0,0,0.35)",
      imageFit: initialData?.imageFit ?? "cover",
      // Anciens champs de positionnement
      textAlign: initialData?.textAlign ?? "left",
      textColor: initialData?.textColor ?? "#FFFFFF",
      titlePosition: initialData?.titlePosition ?? "top-left",
      descriptionPosition: initialData?.descriptionPosition ?? "bottom-left",
      // Mode full_banner
      campaignName: initialData?.campaignName ?? undefined,
    },
    mode: "onChange",
  })

  // Exposer l'instance du formulaire via ref
  useImperativeHandle(ref, () => ({
    getValues: form.getValues,
    setValues: form.setValues,
    trigger: form.trigger,
    reset: form.reset,
    formState: form.formState,
    watch: form.watch,
    getErrors: form.getErrors,
    getFieldState: form.getFieldState,
    setError: form.setError,
    clearErrors: form.clearErrors,
    setValue: form.setValue,
    resetField: form.resetField,
    resetDefaultValues: form.resetDefaultValues,
    handleSubmit: form.handleSubmit,
    unregister: form.unregister,
    control: form.control,
    register: form.register,
    setFocus: form.setFocus,
    subscribe: form.subscribe,
  }), [form, form.watch, form.getErrors, form.getFieldState, form.setError, form.clearErrors, form.setValue, form.resetField, form.resetDefaultValues, form.handleSubmit, form.unregister, form.control, form.register, form.setFocus, form.subscribe])

  // Watch pour aperçu temps réel
  const watchedValues = useWatch({ control: form.control })
  const watchedMode = useWatch({ control: form.control, name: "mode" })
  const watchedSlot = useWatch({ control: form.control, name: "slot" })

  // Sync mode local
  useEffect(() => {
    if (watchedMode) setMode(watchedMode)
  }, [watchedMode])

  // Sync form mode when local mode changes
  useEffect(() => {
    form.setValue("mode", mode, { shouldDirty: true })
  }, [mode, form])

  // Recommandations d'image dynamiques
  const recommendations = useMemo(() => getImageRecommendation(mode, (watchedSlot ?? "home_hero") as PubliciteSlot), [mode, watchedSlot])

  // Validation URL temps réel
  const urlError = useMemo(() => {
    const url = watchedValues.linkUrl
    return url ? validatePubliciteUrl(url) : null
  }, [watchedValues.linkUrl])

  // Gestion fichier : validation stricte côté client, puis upload serveur avec validation réelle.
  // Aucun redimensionnement automatique n'est appliqué : l'image doit respecter
  // exactement les dimensions 1200 × 200 (ratio 6:1) et le poids max 500 Ko.
  const handleFileSelect = useCallback(async (file: File) => {
    setUploadError(null)
    setImageWarning(null)
    setDimensionsWarning(null)
    setIsUploading(true)

    // 1. Validation du type MIME côté client
    const fileError = validatePubliciteImageFile(file)
    if (fileError) {
      setUploadError(fileError)
      setIsUploading(false)
      return
    }

    // 2. Validation du poids côté client (500 Ko max)
    if (file.size > PUBLICITE_IMAGE_MAX_BYTES) {
      setUploadError(
        `Image trop lourde : ${Math.round(file.size / 1024)} Ko. Poids maximum : 500 Ko.`
      )
      setIsUploading(false)
      return
    }

    // 3. Validation stricte des dimensions côté client (1200 × 200 px exactement)
    const dims = await validatePubliciteImageDimensionsStrict(file)
    if (!dims.ok) {
      setUploadError(dims.error)
      setIsUploading(false)
      return
    }

    // 4. Créer le data URL directement depuis le fichier original (sans redimensionnement)
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = () => reject(new Error("Impossible de lire l'image"))
      reader.readAsDataURL(file)
    })

    // 5. Upload vers l'API serveur (validation réelle du type, du poids et des dimensions côté serveur)
    try {
      const formData = new FormData()
      formData.append("file", file)

      const res = await fetch("/api/admin/publicite/upload", {
        method: "POST",
        credentials: "include",
        body: formData,
      })

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}))
        throw new Error(errorData.error || "Échec de l'importation de l'image")
      }

      const data = await res.json()
      const dataUrl = data.dataUrl as string

      setUploadedFile(file)
      setImagePreview(dataUrl)
      form.setValue("image", dataUrl, { shouldValidate: false, shouldDirty: true })
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Erreur lors de l'importation de l'image")
      setImagePreview(null)
      form.setValue("image", "", { shouldValidate: false })
    } finally {
      setIsUploading(false)
    }
  }, [form])

  const handleRemoveImage = useCallback(() => {
    setUploadedFile(null)
    setImagePreview(null)
    setUploadError(null)
    setImageWarning(null)
    setDimensionsWarning(null)
    form.setValue("image", "", { shouldValidate: false, shouldDirty: true })
  }, [form])

  // Navigation étapes
  const handleNextStep = () => {
    const currentIdx = stepIndex(currentStep)
    if (currentIdx < STEPS.length) {
      const nextStep = STEPS[currentIdx].id
      setCurrentStep(nextStep)
    }
  }

  const handleBackStep = () => {
    const currentIdx = stepIndex(currentStep)
    if (currentIdx > 1) {
      const prevStep = STEPS[currentIdx - 2].id
      setCurrentStep(prevStep)
    }
  }

  const canGoNext = () => {
    return isStepValid(currentStep, watchedValues, mode)
  }

  const isLastStep = currentStep === "review"

  // Preset position
  const applyPreset = (preset: typeof POSITION_PRESETS[0]) => {
    form.setValue("titlePosition", preset.titlePos, { shouldDirty: true })
    form.setValue("descriptionPosition", preset.descPos, { shouldDirty: true })
    form.setValue("textAlign", preset.textAlign, { shouldDirty: true })
  }

  const previewAd = buildPreviewAd(watchedValues, mode)

  // Soumission finale
  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setPublishError(null)
    const values = form.getValues()
    
    // Nettoyer selon le mode
    const submitValues: PubliciteFormValues = {
      ...values,
      title: mode === "composed" ? (values.title ?? "") : (values.campaignName ?? ""),
      campaignName: mode === "full_banner" ? (values.campaignName ?? "") : "",
      textAlign: mode === "composed" ? values.textAlign : "left",
      textColor: mode === "composed" ? values.textColor : "#FFFFFF",
      backgroundOverlay: mode === "composed" ? values.backgroundOverlay : "rgba(0,0,0,0.35)",
      titlePosition: mode === "composed" ? values.titlePosition : "top-left",
      descriptionPosition: mode === "composed" ? values.descriptionPosition : "bottom-left",
    }
    
    setIsPublishing(true)
    try {
      await onPublish(submitValues)
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur lors de la publication"
      setPublishError(message)
    } finally {
      setIsPublishing(false)
    }
  }

  return (
    <form onSubmit={handleFinalSubmit} className="space-y-6">
      {/* Ligne principale : Formulaire (gauche) + Aperçu (droite) */}
      <div className="lg:grid lg:grid-cols-2 lg:gap-6">
        {/* CARTE DE GAUCHE : FORMULAIRE */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>{getStepContext(currentStep).title}</CardTitle>
                  <CardDescription>{getStepContext(currentStep).description}</CardDescription>
                </div>
                <div className="hidden sm:flex items-center gap-1 text-sm text-muted-foreground">
                  <span>Étape {stepIndex(currentStep)} sur {STEPS.length}</span>
                  <div className="w-32 h-2 bg-muted rounded-full overflow-hidden ml-2">
                    <div 
                      className="bg-primary h-full rounded-full transition-all duration-300"
                      style={{ width: `${((stepIndex(currentStep) - 1) / (STEPS.length - 1)) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              {publishError && (
                <div className="mb-3 p-3 rounded-lg border border-destructive/20 bg-destructive/5 flex items-center gap-2 text-sm text-destructive">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{publishError}</span>
                </div>
              )}
              {/* Barre de progression mobile */}
              <div className="sm:hidden mb-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span>Étape {stepIndex(currentStep)} sur {STEPS.length}</span>
                  <span>{getStepContext(currentStep).label}</span>
                </div>
                <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                  <div 
                    className="bg-primary h-full rounded-full transition-all duration-300"
                    style={{ width: `${((stepIndex(currentStep) - 1) / (STEPS.length - 1)) * 100}%` }}
                  />
                </div>
              </div>

              {/* Contenu de l'étape */}
              {renderStepContent(currentStep)}
            </CardContent>

            {/* Navigation */}
            <CardContent className="pt-4 border-t flex gap-3">
              {currentStep !== "general" && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleBackStep}
                  disabled={isPublishing}
                  className="flex-1 sm:flex-none"
                >
                  <ChevronLeft className="size-4 mr-2" /> Précédent
                </Button>
              )}
              {currentStep === "general" && <div className="flex-1 sm:hidden" />}
              
              {isLastStep ? (
                <Button
                  type="submit"
                  disabled={isPublishing || !canGoNext()}
                  className="flex-1"
                >
                  {isPublishing ? (
                    <>
                      <Loader2 className="size-4 animate-spin mr-2" />
                      Publication en cours…
                    </>
                  ) : (
                    "Publier maintenant"
                  )}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="default"
                  onClick={handleNextStep}
                  disabled={!canGoNext() || isPublishing}
                  className="flex-1 sm:flex-none"
                >
                  Suivant <ChevronRight className="size-4 ml-2" />
                </Button>
              )}
            </CardContent>
          </Card>
        </div>

        {/* CARTE DE DROITE : APERÇU PERMANENT */}
        <div className="lg:col-span-1">
          <Card className="sticky top-4 h-[calc(100vh-4rem)] max-h-[calc(100vh-4rem)] overflow-y-auto">
            <CardHeader>
              <CardTitle>Aperçu en temps réel</CardTitle>
              <CardDescription>
                Ce rendu est <strong>identique</strong> à ce que verront les visiteurs. L'image est statique, sans animation.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2 space-y-4">
              {watchedValues.image ? (
                <PubliciteBannerCard
                  ad={previewAd}
                  interactive={false}
                  animate={false}
                  className="md:h-[200px] h-[160px] w-full rounded-2xl overflow-hidden border bg-white shadow-sm"
                  onImageError={() => {}}
                />
              ) : (
                <div className="md:h-[200px] h-[160px] w-full rounded-2xl overflow-hidden border bg-muted/50 flex flex-col items-center justify-center text-muted-foreground">
                  <Image className="size-8 mb-2" />
                  <p className="text-sm">Aucune image importée</p>
                  <p className="text-xs text-muted-foreground/70 mt-1">L'aperçu apparaîtra après l'import (étape 2)</p>
                </div>
              )}

              {/* Infos mode & slot */}
              <div className="space-y-2 text-xs text-muted-foreground border-t pt-4">
                <div className="flex items-center gap-2 p-2 rounded bg-muted/50">
                  <span className="font-medium">{mode === "composed" ? "Mode : Rotation automatique" : "Mode : Bannière complète"}</span>
                </div>
                <div className="flex items-center gap-2 p-2 rounded bg-muted/50">
                  <span>Emplacement : <span className="font-medium">{PUBLICITE_SLOTS.find(s => s.value === watchedValues.slot)?.short ?? watchedValues.slot}</span></span>
                </div>
                {mode === "composed" && (
                  <>
                    <div className="flex items-center gap-2 p-2 rounded bg-muted/50">
                      <span>Alignement : <span className="font-medium capitalize">{watchedValues.textAlign}</span></span>
                    </div>
                    <div className="flex items-center gap-2 p-2 rounded bg-muted/50">
                      <span>Overlay : <code className="font-mono text-xs">{watchedValues.backgroundOverlay}</code></span>
                    </div>
                  </>
                )}
                {mode === "full_banner" && (
                  <div className="flex items-center gap-2 p-2 rounded bg-muted/50">
                    <span>Ajustement : <span className="font-medium">{watchedValues.imageFit}</span></span>
                  </div>
                )}
              </div>

              {/* Récapitulatif étape 5 */}
              {currentStep === "review" && (
                <div className="border-t pt-4 space-y-3">
                  <h4 className="font-medium">Récapitulatif</h4>
                  <dl className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Type</dt>
                      <dd className="font-medium">{mode === "composed" ? "Rotation auto (texte + image)" : "Bannière complète"}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Emplacement</dt>
                      <dd className="font-medium">{PUBLICITE_SLOTS.find(s => s.value === watchedValues.slot)?.short ?? watchedValues.slot}</dd>
                    </div>
                    {mode === "composed" && (
                      <>
                        <div className="flex justify-between">
                          <dt className="text-muted-foreground">Titre</dt>
                          <dd className="font-medium truncate max-w-[60%]">{watchedValues.title || "—"}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-muted-foreground">Description</dt>
                          <dd className="font-medium truncate max-w-[60%]">{watchedValues.description || "—"}</dd>
                        </div>
                      </>
                    )}
                    {mode === "full_banner" && (
                      <div className="flex justify-between">
                        <dt className="text-muted-foreground">Campagne</dt>
                        <dd className="font-medium">{watchedValues.campaignName || "—"}</dd>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">URL destination</dt>
                      <dd className="font-medium truncate max-w-[60%]">{watchedValues.linkUrl || "—"}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Début / Fin</dt>
                      <dd className="font-medium">
                        {watchedValues.startAt ? new Date(watchedValues.startAt).toLocaleDateString("fr-FR") : "Immédiat"}
                        {" / "}
                        {watchedValues.endAt ? new Date(watchedValues.endAt).toLocaleDateString("fr-FR") : "Sans limite"}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </form>
  )

  function renderStepContent(step: StepId) {
    switch (step) {
      case "general":
        return renderGeneralStep()
      case "content":
        return renderContentStep()
      case "placement":
        return renderPlacementStep()
      case "schedule":
        return renderScheduleStep()
      case "review":
        return renderReviewStep()
    }
  }

  function renderGeneralStep() {
    return (
      <div className="space-y-6">
        {/* Type de publicité */}
        <div>
          <Label className="block mb-2">Type de publicité</Label>
          <div className="grid sm:grid-cols-2 gap-3">
            <Button
              type="button"
              className={cn(
                "h-24 flex flex-col items-center justify-center gap-2 text-left text-foreground border-2 transition-colors",
                mode === "composed"
                  ? "bg-[#DBEAFE] border-[#60A5FA] hover:bg-[#BFDBFE]"
                  : "bg-transparent border-border hover:bg-muted"
              )}
              onClick={() => setMode("composed")}
            >
              <div className="flex items-center gap-2">
                <Image className="size-5" />
                <span className="font-medium">Rotation automatique</span>
              </div>
              <p className="text-xs text-muted-foreground">Image + texte superposés. Rotation carrousel.</p>
            </Button>
            <Button
              type="button"
              className={cn(
                "h-24 flex flex-col items-center justify-center gap-2 text-left text-foreground border-2 transition-colors",
                mode === "full_banner"
                  ? "bg-[#DBEAFE] border-[#60A5FA] hover:bg-[#BFDBFE]"
                  : "bg-transparent border-border hover:bg-muted"
              )}
              onClick={() => setMode("full_banner")}
            >
              <div className="flex items-center gap-2">
                <Image className="size-5" />
                <span className="font-medium">Bannière complète</span>
              </div>
              <p className="text-xs text-muted-foreground">Image unique prête à l'emploi. Statique.</p>
            </Button>
          </div>
          <input type="hidden" {...form.register("mode")} />
        </div>

        {/* Titre / Nom campagne */}
        <div>
          <Label htmlFor="title">{mode === "composed" ? "Titre de la publicité *" : "Nom de la campagne *"}</Label>
          <Controller
            name={mode === "composed" ? "title" : "campaignName"}
            control={form.control}
            render={({ field }) => (
              <Input
                id="title"
                placeholder={mode === "composed" ? "Ex: Promo gaz 12,5 kg" : "Ex: Campagne rentrée 2025"}
                {...field}
                value={field.value ?? ""}
                onBlur={field.onBlur}
                className="mt-1"
                maxLength={60}
              />
            )}
          />
          {form.formState.errors[mode === "composed" ? "title" : "campaignName"] && (
            <p className="text-sm text-destructive mt-1">{form.formState.errors[mode === "composed" ? "title" : "campaignName"]?.message}</p>
          )}
          <p className="text-xs text-muted-foreground mt-1 text-right">
            {watchedValues[mode === "composed" ? "title" : "campaignName"]?.length ?? 0} / 60 caractères
          </p>
        </div>

        {/* Description (mode composed seulement) */}
        {mode === "composed" && (
          <div>
            <Label htmlFor="description">Description</Label>
            <Controller
              name="description"
              control={form.control}
              render={({ field }) => (
                <textarea
                  id="description"
                  placeholder="Détails de l'offre..."
                  value={field.value ?? ""}
                  onChange={(e) => field.onChange(e.target.value)}
                  onBlur={field.onBlur}
                  className="mt-1 w-full min-h-[100px] resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent"
                  maxLength={160}
                  rows={4}
                />
              )}
            />
            <p className="text-xs text-muted-foreground mt-1 text-right">
              {(watchedValues.description ?? "").length} / 160 caractères
            </p>
          </div>
        )}
      </div>
    )
  }

  function renderContentStep() {
    return (
      <div className="space-y-6">
        {/* Image */}
        <div>
          <Label>Image publicitaire *</Label>
          <p className="text-xs text-muted-foreground mb-2">L'image couvre toute la zone (background cover). Textes et bouton au premier plan.</p>
          
          <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={isSubmitting || isUploading} className="mb-3">
            <Image className="size-4 mr-2" /> {isUploading ? "Importation en cours…" : uploadedFile ? "Changer l'image" : "Importer une image"}
          </Button>

          {/* Recommandations dynamiques */}
          <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs space-y-1.5 mb-3">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Info className="size-3.5 shrink-0" />
              <span>Recommandé : <strong>{recommendations.dimensions}</strong> (ratio {recommendations.ratio})</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground pl-5">
              <span>{recommendations.description}</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground pl-5">
              <span>Formats acceptés : <strong>WebP, PNG, JPG</strong></span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground pl-5">
              <span>Poids maximal : <strong>500 Ko</strong></span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground pl-5">
              <span>Dimensions obligatoires : <strong>{recommendations.dimensions}</strong> (ratio {recommendations.ratio})</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground pl-5">
              <span>Conseil : image nette, texte lisible, évitez les bords blancs. Aucun redimensionnement automatique n’est appliqué.</span>
            </div>
          </div>

          <Input
            id="fileInput"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            ref={fileInputRef}
            style={{ display: "none" }}
            onChange={(e) => { const file = e.target.files?.[0]; if (file) handleFileSelect(file) }}
            disabled={isSubmitting || isUploading}
          />

          {uploadedFile && imagePreview && (
            <div className="mt-3 space-y-2">
              <img src={imagePreview} alt="Aperçu" className="max-h-40 max-w-full rounded-lg shadow-sm border border-border" />
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                  <Image className="size-3 mr-1" /> Changer
                </Button>
                <Button type="button" variant="destructive" size="sm" onClick={handleRemoveImage}>
                  <X className="size-3 mr-1" /> Supprimer
                </Button>
              </div>
            </div>
          )}

          {uploadError && <div className="mt-2 flex items-center gap-1.5 text-sm text-destructive"><AlertCircle className="size-4" />{uploadError}</div>}
          {imageWarning && <div className="mt-2 flex items-center gap-1.5 text-sm text-amber-600"><AlertCircle className="size-4" />{imageWarning}</div>}
          {dimensionsWarning && <div className="mt-2 flex items-center gap-1.5 text-sm text-amber-600"><AlertCircle className="size-4" />{dimensionsWarning}</div>}
        </div>

        {/* URL de destination */}
        <div>
          <Label htmlFor="linkUrl">URL de destination</Label>
          <Controller
            name="linkUrl"
            control={form.control}
            render={({ field }) => (
              <Input
                id="linkUrl"
                placeholder="https://..."
                {...field}
                value={field.value ?? ""}
                onBlur={field.onBlur}
                className="mt-1"
                type="url"
              />
            )}
          />
          {form.formState.errors.linkUrl && <p className="text-sm text-destructive mt-1">{form.formState.errors.linkUrl.message}</p>}
          {urlError && <p className="mt-1 text-sm text-destructive flex items-center gap-1"><AlertCircle className="size-4" />{urlError}</p>}
          <p className="text-xs text-muted-foreground mt-1">Lien cliquable sur la bannière (mode complet) ou le bouton « En savoir plus » (mode composé). Protocoles <code className="text-destructive">javascript:</code>, <code className="text-destructive">data:</code> refusés.</p>
          {watchedValues.linkUrl && !urlError && <p className="mt-1 text-xs text-green-600 flex items-center gap-1"><ExternalLink className="size-3" /> Lien valide : <code>{watchedValues.linkUrl}</code></p>}
        </div>
      </div>
    )
  }

  function renderPlacementStep() {
    return (
      <div className="space-y-6">
        {/* Emplacement - Style natif comme l'outil de recherche */}
        <div className="relative min-w-0">
          <Label htmlFor="slot">Emplacement sur la page d'accueil *</Label>
          <Controller
            name="slot"
            control={form.control}
            render={({ field }) => (
              <div className="relative">
                <select
                  id="slot"
                  value={field.value}
                  onChange={(event) => field.onChange(event.target.value)}
                  onBlur={field.onBlur}
                  className="mt-1.5 h-12 w-full rounded-xl border border-input bg-background px-3 pr-10 text-sm text-foreground appearance-none pr-12 select-none outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <option value="">Sélectionner un emplacement</option>
                  {PUBLICITE_SLOTS.map((slot) => (
                    <option key={slot.value} value={slot.value}>
                      {slot.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-3 bottom-3.5 size-4 text-muted-foreground"
                />
              </div>
            )}
          />
          <p className="text-xs text-muted-foreground mt-1">{PUBLICITE_SLOTS.find(s => s.value === watchedValues.slot)?.hint}</p>
        </div>

        {/* Mode (rappel) */}
        <div className="p-3 rounded-lg border border-border bg-muted/30">
          <p className="text-sm font-medium">Mode actuel : {mode === "composed" ? "Rotation automatique" : "Bannière complète"}</p>
          <p className="text-xs text-muted-foreground mt-1">Le mode a été choisi à l'étape 1. Pour le modifier, retournez à l'étape précédente.</p>
        </div>
      </div>
    )
  }

  function renderScheduleStep() {
    return (
      <div className="space-y-6">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="startAt">Début de diffusion</Label>
            <Controller
              name="startAt"
              control={form.control}
              render={({ field }) => (
                <Input id="startAt" type="datetime-local" {...field} value={field.value ?? ""} className="mt-1" />
              )}
            />
            <p className="text-xs text-muted-foreground mt-1">Vide = diffusion immédiate</p>
          </div>
          <div>
            <Label htmlFor="endAt">Fin de diffusion</Label>
            <Controller
              name="endAt"
              control={form.control}
              render={({ field }) => (
                <Input id="endAt" type="datetime-local" {...field} value={field.value ?? ""} className="mt-1" />
              )}
            />
            <p className="text-xs text-muted-foreground mt-1">Vide = sans limite</p>
          </div>
        </div>

        {/* Statut de publication */}
        <div>
          <Label htmlFor="status">Statut de publication *</Label>
          <Controller
            name="status"
            control={form.control}
            render={({ field }) => (
              <select
                id="status"
                {...field}
                className="mt-1.5 h-12 w-full rounded-xl border border-input bg-background px-3 pr-10 text-sm text-foreground appearance-none pr-12 select-none outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="draft">Brouillon (non diffusé)</option>
                <option value="active">Actif (diffusé immédiatement)</option>
                <option value="scheduled">Programmé (début à la date planifiée)</option>
              </select>
            )}
          />
          <p className="text-xs text-muted-foreground mt-1">
            Le statut « actif » rend la publicité visible immédiatement selon ses dates.
          </p>
        </div>

        {mode === "composed" && (
          <div>
            <Label htmlFor="duration">Durée d'affichage (secondes) *</Label>
            <Controller
              name="duration"
              control={form.control}
              render={({ field }) => (
                <Input id="duration" type="number" min={5} max={30} step={1} {...field} value={field.value ?? 0} className="mt-1" />
              )}
            />
            <p className="text-xs text-muted-foreground mt-1">5–30s (défaut: 8). Temps par pub dans la rotation.</p>
          </div>
        )}

        <div>
          <Label htmlFor="priority">Priorité (0–100)</Label>
          <Controller
            name="priority"
            control={form.control}
            render={({ field }) => (
              <Input id="priority" type="number" min={0} max={100} step={1} {...field} value={field.value ?? 0} className="mt-1" />
            )}
          />
          <p className="text-xs text-muted-foreground mt-1">Plus haut = plus souvent diffusée</p>
        </div>

        {/* Paramètres d'affichage mode composed */}
        {mode === "composed" && (
          <div className="border-t pt-6 space-y-6">
            <div>
              <h4 className="font-medium">Positionnement du titre</h4>
              <p className="text-xs text-muted-foreground">Contrôlez la position, la taille, la couleur et la visibilité du titre.</p>
            </div>
            
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <Label>Horizontal</Label>
                <Controller
                  name="titleHAlign"
                  control={form.control}
                  render={({ field }) => (
                    <RadioGroup {...field} value={field.value} onValueChange={field.onChange} className="mt-2 grid grid-cols-3 gap-2">
                      <RadioGroupItem value="left" className="flex flex-col items-center gap-1 p-3"><span className="text-left w-full border-b-2 border-primary pb-1">Gauche</span></RadioGroupItem>
                      <RadioGroupItem value="center" className="flex flex-col items-center gap-1 p-3"><span className="text-center w-full border-b-2 border-primary pb-1">Centre</span></RadioGroupItem>
                      <RadioGroupItem value="right" className="flex flex-col items-center gap-1 p-3"><span className="text-right w-full border-b-2 border-primary pb-1">Droite</span></RadioGroupItem>
                    </RadioGroup>
                  )}
                />
              </div>
              <div>
                <Label>Vertical</Label>
                <Controller
                  name="titleVAlign"
                  control={form.control}
                  render={({ field }) => (
                    <RadioGroup {...field} value={field.value} onValueChange={field.onChange} className="mt-2 grid grid-cols-3 gap-2">
                      <RadioGroupItem value="top" className="flex flex-col items-center gap-1 p-3"><span className="text-center w-full border-b-2 border-primary pb-1">Haut</span></RadioGroupItem>
                      <RadioGroupItem value="middle" className="flex flex-col items-center gap-1 p-3"><span className="text-center w-full border-b-2 border-primary pb-1">Milieu</span></RadioGroupItem>
                      <RadioGroupItem value="bottom" className="flex flex-col items-center gap-1 p-3"><span className="text-center w-full border-b-2 border-primary pb-1">Bas</span></RadioGroupItem>
                    </RadioGroup>
                  )}
                />
              </div>
            </div>
            
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="titleFontSize">Taille du titre (px)</Label>
                <Controller
                  name="titleFontSize"
                  control={form.control}
                  render={({ field }) => (
                    <Input id="titleFontSize" type="number" min={12} max={48} step={1} {...field} value={field.value ?? 0} className="mt-1" />
                  )}
                />
              </div>
              <div>
                <Label>Couleur</Label>
                <Controller
                  name="titleColor"
                  control={form.control}
                  render={({ field }) => (
                    <div className="mt-2 flex items-center gap-3">
                      <input type="color" {...field} className="size-10 rounded-lg border border-input bg-background cursor-pointer" onChange={(e) => field.onChange(e.target.value)} />
                      <Input {...field} className="flex-1 font-mono text-sm" />
                    </div>
                  )}
                />
              </div>
              <div className="flex items-end">
                <Controller
                  name="titleVisible"
                  control={form.control}
                  render={({ field }) => (
                    <label className="flex items-center gap-2 cursor-pointer w-full">
                      <input type="checkbox" checked={field.value} onChange={field.onChange} className="size-4 rounded border-input" />
                      <span className="text-sm">Afficher le titre</span>
                    </label>
                  )}
                />
              </div>
            </div>

            <div className="border-t pt-6">
              <div>
                <h4 className="font-medium">Positionnement de la description</h4>
                <p className="text-xs text-muted-foreground">Contrôlez la position, la taille, la couleur et la visibilité de la description.</p>
              </div>
              
              <div className="grid sm:grid-cols-2 gap-4 mt-4">
                <div>
                  <Label>Horizontal</Label>
                  <Controller
                    name="descHAlign"
                    control={form.control}
                    render={({ field }) => (
                      <RadioGroup {...field} value={field.value} onValueChange={field.onChange} className="mt-2 grid grid-cols-3 gap-2">
                        <RadioGroupItem value="left" className="flex flex-col items-center gap-1 p-3"><span className="text-left w-full border-b-2 border-primary pb-1">Gauche</span></RadioGroupItem>
                        <RadioGroupItem value="center" className="flex flex-col items-center gap-1 p-3"><span className="text-center w-full border-b-2 border-primary pb-1">Centre</span></RadioGroupItem>
                        <RadioGroupItem value="right" className="flex flex-col items-center gap-1 p-3"><span className="text-right w-full border-b-2 border-primary pb-1">Droite</span></RadioGroupItem>
                      </RadioGroup>
                    )}
                  />
                </div>
                <div>
                  <Label>Vertical</Label>
                  <Controller
                    name="descVAlign"
                    control={form.control}
                    render={({ field }) => (
                      <RadioGroup {...field} value={field.value} onValueChange={field.onChange} className="mt-2 grid grid-cols-3 gap-2">
                        <RadioGroupItem value="top" className="flex flex-col items-center gap-1 p-3"><span className="text-center w-full border-b-2 border-primary pb-1">Haut</span></RadioGroupItem>
                        <RadioGroupItem value="middle" className="flex flex-col items-center gap-1 p-3"><span className="text-center w-full border-b-2 border-primary pb-1">Milieu</span></RadioGroupItem>
                        <RadioGroupItem value="bottom" className="flex flex-col items-center gap-1 p-3"><span className="text-center w-full border-b-2 border-primary pb-1">Bas</span></RadioGroupItem>
                      </RadioGroup>
                    )}
                  />
                </div>
              </div>
              
              <div className="grid sm:grid-cols-3 gap-4 mt-4">
                <div>
                  <Label htmlFor="descFontSize">Taille (px)</Label>
                  <Controller
                    name="descFontSize"
                    control={form.control}
                    render={({ field }) => (
                      <Input id="descFontSize" type="number" min={10} max={32} step={1} {...field} value={field.value ?? 0} className="mt-1" />
                    )}
                  />
                </div>
                <div>
                  <Label>Couleur</Label>
                  <Controller
                    name="descColor"
                    control={form.control}
                    render={({ field }) => (
                      <div className="mt-2 flex items-center gap-3">
                        <input type="color" {...field} className="size-10 rounded-lg border border-input bg-background cursor-pointer" onChange={(e) => field.onChange(e.target.value)} />
                        <Input {...field} className="flex-1 font-mono text-sm" />
                      </div>
                    )}
                  />
                </div>
                <div className="flex items-end">
                  <Controller
                    name="descVisible"
                    control={form.control}
                    render={({ field }) => (
                      <label className="flex items-center gap-2 cursor-pointer w-full">
                        <input type="checkbox" checked={field.value} onChange={field.onChange} className="size-4 rounded border-input" />
                        <span className="text-sm">Afficher la description</span>
                      </label>
                    )}
                  />
                </div>
              </div>
            </div>

            <div className="border-t pt-6">
              <div>
                <h4 className="font-medium">Bouton d'appel à l'action (CTA)</h4>
                <p className="text-xs text-muted-foreground">Le bouton apparaît automatiquement si une URL de destination est renseignée. Personnalisez son texte, sa position et son style.</p>
              </div>
              
              <div className="mt-4">
                <Label htmlFor="ctaText">Texte du bouton</Label>
                <Controller
                  name="ctaText"
                  control={form.control}
                  render={({ field }) => (
                    <Input id="ctaText" placeholder="En savoir plus" {...field} className="mt-1" maxLength={30} />
                  )}
                />
                <p className="text-xs text-muted-foreground mt-1">Suggestions : Découvrir maintenant, En savoir plus, Voir l'offre, Consulter, Profiter de l'offre</p>
              </div>
              
              <div className="grid sm:grid-cols-2 gap-4 mt-4">
                <div>
                  <Label>Horizontal</Label>
                  <Controller
                    name="ctaHAlign"
                    control={form.control}
                    render={({ field }) => (
                      <RadioGroup {...field} value={field.value} onValueChange={field.onChange} className="mt-2 grid grid-cols-3 gap-2">
                        <RadioGroupItem value="left" className="flex flex-col items-center gap-1 p-3"><span className="text-left w-full border-b-2 border-primary pb-1">Gauche</span></RadioGroupItem>
                        <RadioGroupItem value="center" className="flex flex-col items-center gap-1 p-3"><span className="text-center w-full border-b-2 border-primary pb-1">Centre</span></RadioGroupItem>
                        <RadioGroupItem value="right" className="flex flex-col items-center gap-1 p-3"><span className="text-right w-full border-b-2 border-primary pb-1">Droite</span></RadioGroupItem>
                      </RadioGroup>
                    )}
                  />
                </div>
                <div>
                  <Label>Vertical</Label>
                  <Controller
                    name="ctaVAlign"
                    control={form.control}
                    render={({ field }) => (
                      <RadioGroup {...field} value={field.value} onValueChange={field.onChange} className="mt-2 grid grid-cols-3 gap-2">
                        <RadioGroupItem value="top" className="flex flex-col items-center gap-1 p-3"><span className="text-center w-full border-b-2 border-primary pb-1">Haut</span></RadioGroupItem>
                        <RadioGroupItem value="middle" className="flex flex-col items-center gap-1 p-3"><span className="text-center w-full border-b-2 border-primary pb-1">Milieu</span></RadioGroupItem>
                        <RadioGroupItem value="bottom" className="flex flex-col items-center gap-1 p-3"><span className="text-center w-full border-b-2 border-primary pb-1">Bas</span></RadioGroupItem>
                      </RadioGroup>
                    )}
                  />
                </div>
              </div>
              
              <div className="grid sm:grid-cols-3 gap-4 mt-4">
                <div>
                  <Label>Couleur de fond</Label>
                  <Controller
                    name="ctaBgColor"
                    control={form.control}
                    render={({ field }) => (
                      <div className="mt-2 flex items-center gap-3">
                        <input type="color" {...field} className="size-10 rounded-lg border border-input bg-background cursor-pointer" onChange={(e) => field.onChange(e.target.value)} />
                        <Input {...field} className="flex-1 font-mono text-sm" />
                      </div>
                    )}
                  />
                </div>
                <div>
                  <Label>Couleur du texte</Label>
                  <Controller
                    name="ctaTextColor"
                    control={form.control}
                    render={({ field }) => (
                      <div className="mt-2 flex items-center gap-3">
                        <input type="color" {...field} className="size-10 rounded-lg border border-input bg-background cursor-pointer" onChange={(e) => field.onChange(e.target.value)} />
                        <Input {...field} className="flex-1 font-mono text-sm" />
                      </div>
                    )}
                  />
                </div>
                <div className="flex items-end">
                  <Controller
                    name="ctaVisible"
                    control={form.control}
                    render={({ field }) => (
                      <label className="flex items-center gap-2 cursor-pointer w-full">
                        <input type="checkbox" checked={field.value} onChange={field.onChange} className="size-4 rounded border-input" />
                        <span className="text-sm">Afficher le bouton</span>
                      </label>
                    )}
                  />
                </div>
              </div>
            </div>

            {/* Overlay et imageFit globaux */}
            <div className="border-t pt-6 grid sm:grid-cols-2 gap-4">
              <div>
                <Label>Overlay de lisibilité</Label>
                <Controller
                  name="backgroundOverlay"
                  control={form.control}
                  render={({ field }) => (
                    <div className="mt-2 space-y-2">
                      <div className="relative">
                        <select
                          value={field.value}
                          onChange={(event) => field.onChange(event.target.value)}
                          onBlur={field.onBlur}
                          className="w-full sm:w-64 h-12 rounded-xl border border-input bg-background px-3 pr-10 text-sm text-foreground appearance-none pr-12 select-none outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                          <option value="">Préréglage overlay</option>
                          {OVERLAY_PRESETS.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                        <ChevronDown
                          className="pointer-events-none absolute right-3 bottom-3.5 size-4 text-muted-foreground"
                        />
                      </div>
                      <Input {...field} placeholder="rgba(0,0,0,0.35) ou #00000080" className="max-w-xs font-mono text-sm" />
                    </div>
                  )}
                />
                <p className="text-xs text-muted-foreground mt-1">Assombrit l'image derrière les textes pour garantir la lisibilité.</p>
              </div>
              <div>
                <Label>Ajustement de l'image</Label>
                <Controller
                  name="imageFit"
                  control={form.control}
                  render={({ field }) => (
                    <RadioGroup {...field} value={field.value} onValueChange={field.onChange} className="mt-2 flex gap-4">
                      <RadioGroupItem value="cover" className="flex items-center gap-2"><span className="font-medium">Cover</span><span className="text-xs text-muted-foreground">Recadrage</span></RadioGroupItem>
                      <RadioGroupItem value="contain" className="flex items-center gap-2"><span className="font-medium">Contain</span><span className="text-xs text-muted-foreground">Image entière</span></RadioGroupItem>
                    </RadioGroup>
                  )}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  function renderReviewStep() {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">Vérifiez toutes les informations ci-dessous avant de publier. L'aperçu à droite montre le rendu final exact.</p>
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-3 p-3 rounded-lg border border-border bg-muted/30">
            <p className="text-xs text-muted-foreground">Type</p>
            <p className="font-medium">{mode === "composed" ? "Rotation automatique" : "Bannière complète"}</p>
          </div>
          <div className="space-y-3 p-3 rounded-lg border border-border bg-muted/30">
            <p className="text-xs text-muted-foreground">Emplacement</p>
            <p className="font-medium">{PUBLICITE_SLOTS.find(s => s.value === watchedValues.slot)?.short ?? watchedValues.slot}</p>
          </div>
          {mode === "composed" && (
            <>
              <div className="space-y-3 p-3 rounded-lg border border-border bg-muted/30 sm:col-span-2">
                <p className="text-xs text-muted-foreground">Titre</p>
                <p className="font-medium">{watchedValues.title || "—"}</p>
              </div>
              <div className="space-y-3 p-3 rounded-lg border border-border bg-muted/30 sm:col-span-2">
                <p className="text-xs text-muted-foreground">Description</p>
                <p className="font-medium">{watchedValues.description || "—"}</p>
              </div>
            </>
          )}
          {mode === "full_banner" && (
            <div className="space-y-3 p-3 rounded-lg border border-border bg-muted/30 sm:col-span-2">
              <p className="text-xs text-muted-foreground">Nom de la campagne</p>
              <p className="font-medium">{watchedValues.campaignName || "—"}</p>
            </div>
          )}
          <div className="space-y-3 p-3 rounded-lg border border-border bg-muted/30 sm:col-span-2">
            <p className="text-xs text-muted-foreground">URL de destination</p>
            <p className="font-medium truncate">{watchedValues.linkUrl || "Aucune"}</p>
          </div>
          <div className="space-y-3 p-3 rounded-lg border border-border bg-muted/30">
            <p className="text-xs text-muted-foreground">Début</p>
            <p className="font-medium">{watchedValues.startAt ? new Date(watchedValues.startAt).toLocaleString("fr-FR") : "Immédiat"}</p>
          </div>
          <div className="space-y-3 p-3 rounded-lg border border-border bg-muted/30">
            <p className="text-xs text-muted-foreground">Fin</p>
            <p className="font-medium">{watchedValues.endAt ? new Date(watchedValues.endAt).toLocaleString("fr-FR") : "Sans limite"}</p>
          </div>
          {mode === "composed" && (
            <div className="space-y-3 p-3 rounded-lg border border-border bg-muted/30">
              <p className="text-xs text-muted-foreground">Durée par pub</p>
              <p className="font-medium">{(watchedValues.duration ?? 8)} secondes</p>
            </div>
          )}
          <div className="space-y-3 p-3 rounded-lg border border-border bg-muted/30">
            <p className="text-xs text-muted-foreground">Priorité</p>
            <p className="font-medium">{watchedValues.priority ?? 0}</p>
          </div>
        </div>
      </div>
    )
  }
})

PubliciteForm.displayName = "PubliciteForm"