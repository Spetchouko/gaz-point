"use client"

import { useCallback, useMemo, useRef, useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import Link from "next/link"
import {
  MapPin,
  Phone,
  Store,
  Save,
  X,
  Info,
  AlertCircle,
  Package,
  Wrench,
  ChevronLeft,
  ChevronRight,
  Pencil,
} from "lucide-react"
import { BrandListInput } from "@/app/_components/brand-list-input"
import { FormatListInput } from "@/app/_components/format-list-input"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import {
  depotFormSchema,
  type DepotFormValues,
  defaultDepotFormValues,
} from "@/lib/depot-form-schema"
import { DepotServicesSection } from "@/app/_components/vendor/depot-services-section"
import { DepotFormStepper } from "@/app/_components/vendor/depot-form-stepper"
import {
  DEPOT_FORM_STEPS,
  LAST_DEPOT_FORM_STEP_INDEX,
  canNavigateToStep,
  nextStepIndex,
  previousStepIndex,
} from "@/lib/depot-form-steps"
import { useServiceCatalog } from "@/app/_components/vendor/use-service-catalog"
import {
  buildTarifPayload,
  depotTarifKey,
  emptyProposition,
  initPropositions,
  normalizePriceInput,
  type TarifPayloadRow,
  type TarifPropositionDraft,
} from "@/lib/vendor-tarif-form"
import { mergeServiceCatalogValues } from "@/lib/vendor-service-catalog"

/**
 * Convertit les propositions locales en tarifs à envoyer.
 * Service activé : toute proposition entamée doit être complète et valide.
 * Service désactivé : seuls les tarifs déjà enregistrés et complets sont
 * conservés (les brouillons invisibles ne bloquent pas la sauvegarde).
 */
function resolveTarifsToSend(
  rows: TarifPropositionDraft[],
  enabled: boolean,
  label: string,
): TarifPayloadRow[] {
  const payload = buildTarifPayload(rows, label)
  if (payload.ok) return payload.tarifs
  if (!enabled) {
    const seen = new Set<string>()
    const kept: TarifPayloadRow[] = []
    for (const row of rows) {
      const brand = row.brand.trim()
      const format = row.format.trim()
      const price = normalizePriceInput(row.price)
      if (!row.id || !brand || !format || price === null) continue
      const key = depotTarifKey(brand, format)
      if (seen.has(key)) continue
      seen.add(key)
      kept.push({ id: row.id, brand, format, price, isActive: row.isActive !== false })
    }
    return kept
  }
  throw new Error(payload.message)
}

type DepotFormProps = {
  /** Mode création ou modification */
  mode: "create" | "edit"
  /** Données initiales en mode modification */
  initialValues?: Partial<DepotFormValues>
  /** Callback appelé après une sauvegarde réussie */
  onSuccess: (values: DepotFormValues) => void | Promise<void>
  /** URL de retour en cas d'annulation */
  cancelHref?: string
  /** État de chargement global */
  isSubmitting?: boolean
}

export function DepotForm({
  mode,
  initialValues,
  onSuccess,
  cancelHref,
  isSubmitting = false,
}: DepotFormProps) {
  const [serverError, setServerError] = useState<string | null>(null)

  const form = useForm<DepotFormValues>({
    resolver: zodResolver(depotFormSchema),
    defaultValues: {
      ...defaultDepotFormValues,
      ...initialValues,
    },
  })

  const isEdit = mode === "edit"
  const watched = useWatch({ control: form.control })

  // « Mes services » : propositions tarifaires locales (prix en chaîne
  // pendant la saisie), initialisées depuis les tarifs déjà enregistrés.
  const [exchangePropositions, setExchangePropositions] = useState<TarifPropositionDraft[]>(
    () => initPropositions(initialValues?.exchangeTarifs),
  )
  const [gasSalePropositions, setGasSalePropositions] = useState<TarifPropositionDraft[]>(
    () => initPropositions(initialValues?.gasSaleTarifs),
  )
  const { brands: catalogBrands, formats: catalogFormats, addCatalogValue } =
    useServiceCatalog()

  const tarifBrands = useMemo(
    () => mergeServiceCatalogValues(catalogBrands, watched.brands ?? []),
    [catalogBrands, watched.brands],
  )

  const setExchangeField = useCallback(
    (index: number, field: "brand" | "format" | "price", value: string) => {
      setExchangePropositions((prev) => {
        if (!prev[index]) return prev
        const next = [...prev]
        next[index] = { ...next[index], [field]: value }
        return next
      })
    },
    [],
  )
  const setGasSaleField = useCallback(
    (index: number, field: "brand" | "format" | "price", value: string) => {
      setGasSalePropositions((prev) => {
        if (!prev[index]) return prev
        const next = [...prev]
        next[index] = { ...next[index], [field]: value }
        return next
      })
    },
    [],
  )

  // Parcours guidé en trois étapes. L'état du formulaire et les propositions
  // tarifaires vivent au dessus des étapes : naviguer ne perd jamais les
  // données saisies, et une seule étape est affichée à la fois.
  const [currentStep, setCurrentStep] = useState(0)
  const [maxReachedStep, setMaxReachedStep] = useState(0)
  const [validatedStep, setValidatedStep] = useState(-1)
  const [advancing, setAdvancing] = useState(false)
  const advancingRef = useRef(false)
  const submittingRef = useRef(false)
  const topRef = useRef<HTMLDivElement | null>(null)

  const busy = isSubmitting || advancing

  const goToStep = useCallback(
    (index: number) => {
      if (busy) return
      if (!canNavigateToStep(index, maxReachedStep)) return
      setCurrentStep(index)
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    },
    [busy, maxReachedStep],
  )

  /**
   * Valide l'étape « Mes services » : champs du formulaire (livraison) puis
   * tarifs des services activés. Retourne un message d'erreur ou null.
   */
  const validateServicesStep = useCallback(async (): Promise<string | null> => {
    const serviceFields = DEPOT_FORM_STEPS[1]?.fields ?? []
    const fieldsOk = await form.trigger(serviceFields)
    if (!fieldsOk) return "Certains champs des services sont invalides."
    try {
      const values = form.getValues()
      resolveTarifsToSend(exchangePropositions, values.exchangeEnabled, "Échange de bouteilles")
      resolveTarifsToSend(gasSalePropositions, values.gasSaleEnabled, "Achat de bouteille chargée")
    } catch (err) {
      return err instanceof Error ? err.message : "Les tarifs des services sont invalides."
    }
    return null
  }, [exchangePropositions, form, gasSalePropositions])

  /** Avance à l'étape suivante seulement si l'étape actuelle est valide. */
  const goNext = useCallback(async () => {
    if (advancingRef.current || busy) return
    advancingRef.current = true
    setAdvancing(true)
    try {
      if (currentStep === 0) {
        const generalFields = DEPOT_FORM_STEPS[0]?.fields ?? []
        const ok = await form.trigger(generalFields)
        if (!ok) {
          toast.error("Veuillez corriger les informations générales requises.")
          return
        }
      } else if (currentStep === 1) {
        const error = await validateServicesStep()
        if (error) {
          toast.error(error)
          return
        }
      }
      const next = nextStepIndex(currentStep)
      setValidatedStep((prev) => Math.max(prev, currentStep))
      setMaxReachedStep((prev) => Math.max(prev, next))
      setCurrentStep(next)
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    } finally {
      advancingRef.current = false
      setAdvancing(false)
    }
  }, [busy, currentStep, form, validateServicesStep])

  const goPrevious = useCallback(() => {
    if (busy) return
    setCurrentStep((prev) => previousStepIndex(prev))
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }, [busy])

  /**
   * Enregistrement final (étape récapitulatif uniquement). Les étapes
   * précédentes passent par la même soumission du formulaire (touche Entrée)
   * mais ne font qu'avancer : aucun point de vente incomplet n'est créé.
   * La garde `submittingRef` empêche les doubles soumissions, et les données
   * restent en place si le réseau échoue (l'utilisateur peut réessayer).
   */
  const submitFinalValues = async (values: DepotFormValues) => {
    if (submittingRef.current) return
    submittingRef.current = true
    setServerError(null)
    try {
      const exchangeTarifs = resolveTarifsToSend(
        exchangePropositions,
        values.exchangeEnabled,
        "Échange de bouteilles",
      )
      const gasSaleTarifs = resolveTarifsToSend(
        gasSalePropositions,
        values.gasSaleEnabled,
        "Achat de bouteille chargée",
      )
      await onSuccess({ ...values, exchangeTarifs, gasSaleTarifs })
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Une erreur est survenue lors de l'enregistrement."
      setServerError(message)
      toast.error(message)
    } finally {
      submittingRef.current = false
    }
  }

  const handleFormSubmit = async (values: DepotFormValues) => {
    if (currentStep < LAST_DEPOT_FORM_STEP_INDEX) {
      await goNext()
      return
    }
    await submitFinalValues(values)
  }

  return (
    <Form {...form}>
      <form
        onSubmit={(event) => {
          void form.handleSubmit(handleFormSubmit)(event)
        }}
        className="min-w-0 space-y-4 sm:space-y-6"
      >
        {/* En-tête du formulaire */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-semibold">
              {isEdit ? "Modifier le point de vente" : "Nouveau point de vente"}
            </CardTitle>
            <CardDescription>
              {isEdit
                ? "Mettez à jour les informations de votre dépôt en suivant les étapes."
                : "Renseignez les informations de votre établissement en suivant les étapes. Les champs marqués d'un astérisque sont obligatoires."}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <div ref={topRef}>
              <DepotFormStepper
                currentStep={currentStep}
                maxReachedStep={maxReachedStep}
                validatedStep={validatedStep}
                onSelectStep={goToStep}
                disabled={busy}
              />
            </div>
          </CardContent>
        </Card>

        {currentStep === 0 && (
          <div key="step-general" className="space-y-4 sm:space-y-6 animate-in fade-in duration-200 motion-reduce:animate-none">

        {/* SECTION A — Informations générales */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <Store className="size-5 text-primary" aria-hidden />
              <h2 className="font-semibold text-foreground">Informations générales</h2>
            </div>
          </CardHeader>
          <CardContent className="p-3 sm:p-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nom du point de vente <span className="text-destructive">*</span></FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Ex: Dépôt Gaz Central" className="min-h-11 sm:min-h-9" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="isActive"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Statut du point de vente</FormLabel>
                    <div className="space-y-1 pt-2">
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          aria-label="Actif / Inactif"
                        />
                        <span className="text-sm font-medium text-foreground">
                          {field.value ? "Actif" : "Inactif"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Un dépôt inactif ne peut pas recevoir de nouvelles disponibilités.
                      </p>
                    </div>
                  </FormItem>
                )}
              />
            </div>
          </CardContent>
        </Card>

        {/* SECTION B — Localisation */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <MapPin className="size-5 text-primary" aria-hidden />
              <h2 className="font-semibold text-foreground">Localisation</h2>
            </div>
          </CardHeader>
          <CardContent className="p-3 sm:p-4 space-y-4">
            <FormField
              control={form.control}
              name="district"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Quartier / Ville <span className="text-destructive">*</span></FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Ex: Bonanjo, Douala" className="min-h-11 sm:min-h-9" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Adresse détaillée <span className="text-destructive">*</span></FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Ex: Rue des Fleurs, immeuble A, 2e étage" className="min-h-11 sm:min-h-9" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="addressComplement"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Indications complémentaires</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      placeholder="Ex: Derrière la station Total, près du marché central"
                      rows={2}
                    />
                  </FormControl>
                  <FormMessage />
                  <p className="text-xs text-muted-foreground">
                    Précisions pour aider les clients à retrouver le dépôt (facultatif).
                  </p>
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {/* SECTION C — Coordonnées */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <Phone className="size-5 text-primary" aria-hidden />
              <h2 className="font-semibold text-foreground">Coordonnées</h2>
            </div>
          </CardHeader>
          <CardContent className="p-3 sm:p-4 space-y-4">
            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Numéro de téléphone</FormLabel>
                  <FormControl>
                    <Input {...field} type="tel" placeholder="Ex: +237 6XX XXX XXX" className="min-h-11 sm:min-h-9" />
                  </FormControl>
                  <FormMessage />
                  <p className="text-xs text-muted-foreground">
                    Ce numéro sera affiché sur vos disponibilités (facultatif).
                  </p>
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {/* SECTION D — Catalogue de bouteilles */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <Package className="size-5 text-primary" aria-hidden />
              <h2 className="font-semibold text-foreground">Catalogue de bouteilles</h2>
            </div>
          </CardHeader>
          <CardContent className="p-3 sm:p-4 space-y-4">
            <FormField
              control={form.control}
              name="brands"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Marques de bouteilles <span className="text-destructive">*</span></FormLabel>
                  <FormControl>
                    <BrandListInput
                      values={field.value}
                      onChange={field.onChange}
                      disabled={isSubmitting}
                      error={form.formState.errors.brands?.message}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="formats"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Grammages <span className="text-destructive">*</span></FormLabel>
                  <FormControl>
                    <FormatListInput
                      values={field.value}
                      onChange={field.onChange}
                      disabled={isSubmitting}
                      error={form.formState.errors.formats?.message}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

          </div>
        )}

        {/* Étape 2 — SECTION E : Mes services */}
        {currentStep === 1 && (
          <div key="step-services" className="space-y-4 sm:space-y-6 animate-in fade-in duration-200 motion-reduce:animate-none">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <Wrench className="size-5 text-primary" aria-hidden />
              <h2 className="font-semibold text-foreground">Mes services</h2>
            </div>
          </CardHeader>
          <CardContent className="p-3 sm:p-4 space-y-4">
            <p className="text-sm text-muted-foreground">
              Activez les services proposés par ce point de vente. Les tarifs sont
              enregistrés par marque et grammage ; un service désactivé conserve sa
              configuration sans être présenté aux clients.
            </p>
            <DepotServicesSection
              deliveryEnabled={Boolean(watched.deliveryEnabled)}
              onDeliveryEnabledChange={(checked) =>
                form.setValue("deliveryEnabled", checked, { shouldDirty: true, shouldValidate: true })
              }
              deliveryFee={watched.deliveryFee ?? ""}
              onDeliveryFeeChange={(value) =>
                form.setValue("deliveryFee", value, { shouldDirty: true, shouldValidate: true })
              }
              deliveryFeeError={form.formState.errors.deliveryFee?.message}
              deliveryDescription={watched.deliveryDescription ?? ""}
              onDeliveryDescriptionChange={(value) =>
                form.setValue("deliveryDescription", value, { shouldDirty: true })
              }
              exchange={{
                enabled: Boolean(watched.exchangeEnabled),
                onEnabledChange: (checked) =>
                  form.setValue("exchangeEnabled", checked, { shouldDirty: true }),
                propositions: exchangePropositions,
                onField: setExchangeField,
                onAdd: () => setExchangePropositions((prev) => [...prev, emptyProposition()]),
                onRemove: (key) =>
                  setExchangePropositions((prev) => prev.filter((row) => row.key !== key)),
                onToggleActive: (key) =>
                  setExchangePropositions((prev) =>
                    prev.map((row) => (row.key === key ? { ...row, isActive: !row.isActive } : row)),
                  ),
              }}
              gasSale={{
                enabled: Boolean(watched.gasSaleEnabled),
                onEnabledChange: (checked) =>
                  form.setValue("gasSaleEnabled", checked, { shouldDirty: true }),
                propositions: gasSalePropositions,
                onField: setGasSaleField,
                onAdd: () => setGasSalePropositions((prev) => [...prev, emptyProposition()]),
                onRemove: (key) =>
                  setGasSalePropositions((prev) => prev.filter((row) => row.key !== key)),
                onToggleActive: (key) =>
                  setGasSalePropositions((prev) =>
                    prev.map((row) => (row.key === key ? { ...row, isActive: !row.isActive } : row)),
                  ),
              }}
              brands={tarifBrands}
              formats={catalogFormats}
              onCreateCatalogValue={addCatalogValue}
              disabled={isSubmitting}
            />
          </CardContent>
        </Card>

          </div>
        )}

        {/* Étape 3 — SECTION F : Tarifs et récapitulatif */}
        {currentStep === 2 && (
          <div key="step-summary" className="space-y-4 sm:space-y-6 animate-in fade-in duration-200 motion-reduce:animate-none">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <Info className="size-5 text-primary" aria-hidden />
              <h2 className="font-semibold text-foreground">Tarifs et récapitulatif</h2>
            </div>
            <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => goToStep(0)}
                className="min-h-11 sm:min-h-7"
              >
                <Pencil className="size-3.5" aria-hidden />
                Informations
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => goToStep(1)}
                className="min-h-11 sm:min-h-7"
              >
                <Pencil className="size-3.5" aria-hidden />
                Services
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-3 sm:p-4 space-y-4">
            <div className="bg-muted/50 rounded-lg p-3 sm:p-4 border border-border/60">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm [&>div]:min-w-0 [&_p]:break-words">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase">Nom</p>
                  <p className="text-foreground">{watched.name || "—"}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase">Quartier / Ville</p>
                  <p className="text-foreground">{watched.district || "—"}</p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs font-medium text-muted-foreground uppercase">Adresse</p>
                  <p className="text-foreground line-clamp-2">
                    {watched.address || "—"}
                    {watched.addressComplement ? ` — ${watched.addressComplement}` : ""}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase">Téléphone</p>
                  <p className="text-foreground">
                    {watched.phone || "Non renseigné"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase">Marques</p>
                  <p className="text-foreground">
                    {watched.brands?.length ? watched.brands.join(", ") : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase">Grammages</p>
                  <p className="text-foreground">
                    {watched.formats?.length ? watched.formats.join(", ") : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase">Statut</p>
                  <p className="text-foreground">
                    {watched.isActive ? "Actif" : "Inactif"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase">Livraison</p>
                  <p className="text-foreground">
                    {watched.deliveryEnabled
                      ? `${watched.deliveryFee || "—"} FCFA`
                      : "Désactivée"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase">Échange</p>
                  <p className="text-foreground">
                    {watched.exchangeEnabled
                      ? `${exchangePropositions.filter((row) => row.brand.trim() || row.format.trim()).length} tarif(s)`
                      : "Désactivé"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase">Bouteille chargée</p>
                  <p className="text-foreground">
                    {watched.gasSaleEnabled
                      ? `${gasSalePropositions.filter((row) => row.brand.trim() || row.format.trim()).length} tarif(s)`
                      : "Désactivée"}
                  </p>
                </div>
              </div>
            </div>

            {/* Détail des services et tarifs (étape 3) */}
            <div className="space-y-3">
              <DepotSummaryTarifs
                title="Livraison à domicile"
                enabled={Boolean(watched.deliveryEnabled)}
                lines={
                  watched.deliveryEnabled
                    ? [
                        `${watched.deliveryFee || "—"} FCFA` +
                          (watched.deliveryDescription?.trim()
                            ? ` — ${watched.deliveryDescription.trim()}`
                            : ""),
                      ]
                    : []
                }
              />
              <DepotSummaryTarifs
                title="Échange de bouteilles (consigne)"
                enabled={Boolean(watched.exchangeEnabled)}
                propositions={exchangePropositions}
              />
              <DepotSummaryTarifs
                title="Achat de bouteille chargée"
                enabled={Boolean(watched.gasSaleEnabled)}
                propositions={gasSalePropositions}
              />
              <p className="text-xs text-muted-foreground">
                Un service désactivé conserve sa configuration enregistrée sans être
                présenté aux clients. Aucune information n'est redemandée : utilisez
                les boutons ci-dessus pour corriger une étape précédente.
              </p>
            </div>

            {serverError && (
              <div className="rounded-lg border border-destructive/25 bg-destructive/5 p-3">
                <div className="flex items-start gap-2 text-sm text-destructive">
                  <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden />
                  <span>{serverError}</span>
                </div>
              </div>
            )}

          </CardContent>
        </Card>
          </div>
        )}

        {/* Navigation du parcours : toujours visible, sous l'étape affichée */}
        <nav
          aria-label="Navigation du formulaire"
          className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              className="min-h-11 w-full justify-center sm:min-h-9 sm:w-auto"
              render={
                <Link href={cancelHref ?? "#"}>
                  <X className="size-4 mr-2" aria-hidden />
                  Annuler
                </Link>
              }
            />
            {currentStep > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={goPrevious}
                disabled={busy}
                className="min-h-11 w-full justify-center sm:min-h-9 sm:w-auto"
              >
                <ChevronLeft className="size-4" aria-hidden />
                Précédent
              </Button>
            )}
          </div>

          {currentStep < LAST_DEPOT_FORM_STEP_INDEX ? (
            <Button
              type="button"
              size="sm"
              onClick={() => void goNext()}
              disabled={busy}
              className="flex min-h-11 w-full items-center justify-center gap-2 sm:min-h-9 sm:w-auto"
            >
              {advancing ? "Validation…" : "Suivant"}
              <ChevronRight className="size-4" aria-hidden />
            </Button>
          ) : (
            <Button
              type="submit"
              size="sm"
              disabled={busy || form.formState.isSubmitting}
              className="flex min-h-11 w-full items-center justify-center gap-2 bg-primary text-primary-foreground hover:bg-primary/80 sm:min-h-9 sm:w-auto"
            >
              {isSubmitting || form.formState.isSubmitting ? (
                <>
                  <Save className="size-4" aria-hidden />
                  Enregistrement…
                </>
              ) : (
                <>
                  <Save className="size-4" aria-hidden />
                  {isEdit ? "Enregistrer les modifications" : "Créer le point de vente"}
                </>
              )}
            </Button>
          )}
        </nav>
      </form>
    </Form>
  )
}

/**
 * Bloc « service et ses tarifs » du récapitulatif (étape 3).
 * Service activé : lignes marque — grammage : prix des propositions
 * renseignées. Service désactivé : mention explicite, configuration
 * conservée mais non présentée aux clients.
 */
function DepotSummaryTarifs({
  title,
  enabled,
  propositions,
  lines,
}: {
  title: string
  enabled: boolean
  propositions?: TarifPropositionDraft[]
  lines?: string[]
}) {
  const tarifLines: string[] = [...(lines ?? [])]
  if (propositions) {
    for (const row of propositions) {
      const brand = row.brand.trim()
      const format = row.format.trim()
      if (!brand && !format) continue
      const price = normalizePriceInput(row.price)
      const label = [brand, format].filter(Boolean).join(" — ") || "Tarif à compléter"
      tarifLines.push(
        price === null
          ? `${label} : prix à compléter`
          : `${label} : ${price.toLocaleString("fr-FR")} FCFA${row.isActive === false ? " (masqué)" : ""}`,
      )
    }
  }

  return (
    <div className="rounded-lg border border-border/60 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <span
          className={
            enabled
              ? "text-xs font-medium text-primary"
              : "text-xs font-medium text-muted-foreground"
          }
        >
          {enabled ? "Activé" : "Désactivé"}
        </span>
      </div>
      {enabled ? (
        tarifLines.length > 0 ? (
          <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
            {tarifLines.map((line, index) => (
              <li key={`${line}-${index}`} className="break-words">
                {line}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            Aucun tarif renseigné pour ce service.
          </p>
        )
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          Service désactivé : configuration conservée, non présentée aux clients.
        </p>
      )}
    </div>
  )
}

