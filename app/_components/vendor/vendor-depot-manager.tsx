"use client"

import { useCallback, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  LocateFixed,
  MapPin,
  RefreshCcw,
  Save,
  Store,
  Truck,
  Plus,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { BrandListInput } from "@/app/_components/brand-list-input"
import { FormatListInput } from "@/app/_components/format-list-input"
import {
  VendorErrorState,
  VendorPageHeader,
  VendorSectionCard,
} from "@/app/_components/vendor/vendor-ui"
import { TarifListInput } from "@/app/_components/tarif-list-input"
import { requestJson } from "@/lib/client-request"
import { cn } from "@/lib/utils"
import {
  buildDepotFormState,
  type DepotFormMode,
  type DepotFormState,
  type DepotTarifForm,
  OFFICIAL_GAS_BRANDS,
  OFFICIAL_GAS_FORMATS,
} from "@/lib/vendor-depot-form-state"
import type { VendorDepotDto } from "@/lib/vendor-dashboard"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

// Étapes du formulaire multiétapes
const STEPS = [
  { id: 1, title: "Informations du point de vente", description: "Nom, localisation et contact" },
  { id: 2, title: "Marques et formats de bouteilles", description: "Sélectionnez les bouteilles proposées" },
  { id: 3, title: "Configuration des services", description: "Échange de bouteilles et vente de gaz en bouteille" },
] as const

export function VendorDepotManager({
  mode,
  depot: initialDepot,
}: {
  mode: DepotFormMode
  depot: VendorDepotDto | null
}) {
  const router = useRouter()
  const formRef = useRef<HTMLFormElement | null>(null)

  const [currentStep, setCurrentStep] = useState(1)
  const [form, setForm] = useState<DepotFormState>(() =>
    buildDepotFormState(mode, initialDepot)
  )

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)

  // Resync quand les props serveur changent (après une navigation serveur)
  const [syncedSource, setSyncedSource] = useState({
    mode,
    depot: initialDepot,
  })
  if (syncedSource.mode !== mode || syncedSource.depot !== initialDepot) {
    setSyncedSource({ mode, depot: initialDepot })
    setForm(buildDepotFormState(mode, initialDepot))
    setCurrentStep(1)
    setError(null)
  }

  const isCreation = mode === "create"
  const depotId = isCreation ? undefined : initialDepot?.id

  // ---------- Validation par étape ----------
  // Fonction PURE : elle retourne le message d'erreur (ou null) sans jamais
  // appeler un setter. Elle est appelée pendant le rendu (barre de progression,
  // bouton « Continuer ») : un setError ici provoquerait une boucle de rendu
  // infinie (« Too many re-renders »).
  const validateStep = (step: number): string | null => {
    switch (step) {
      case 1:
        if (!form.name.trim()) return "Le nom du dépôt est obligatoire."
        if (!form.district.trim()) return "Le quartier ou la ville est obligatoire."
        if (!form.address.trim()) return "L'adresse complète est obligatoire."
        return null
      case 2:
        if (form.brands.length === 0) {
          return "Sélectionnez au moins une marque de bouteilles."
        }
        if (form.formats.length === 0) {
          return "Sélectionnez au moins un grammage de bouteilles."
        }
        return null
      case 3:
        if (form.deliveryEnabled && !form.deliveryFee.trim()) {
          return "Les frais de livraison sont obligatoires quand la livraison est activée."
        }
        if (form.deliveryEnabled && isNaN(Number(form.deliveryFee))) {
          return "Les frais de livraison doivent être un nombre valide."
        }
        if (form.exchangeEnabled && form.exchangeFee.trim() && (!Number.isInteger(Number(form.exchangeFee)) || Number(form.exchangeFee) < 0)) {
          return "Le prix du service d'échange doit être un nombre entier valide."
        }
        if (form.gasSaleEnabled && form.gasSaleFee.trim() && (!Number.isInteger(Number(form.gasSaleFee)) || Number(form.gasSaleFee) < 0)) {
          return "Le prix du service de vente de gaz doit être un nombre entier valide."
        }
        return null
    }
  }

  const canGoTo = (step: number): boolean => {
    // On ne peut accéder qu'à l'étape actuelle ou aux étapes précédentes déjà validées
    return step <= currentStep
  }

  const goToStep = (step: number) => {
    if (!canGoTo(step)) return
    setError(null)
    setCurrentStep(step)
  }

  const nextStep = () => {
    const stepError = validateStep(currentStep)
    if (stepError) {
      setError(stepError)
      return
    }
    setError(null)
    if (currentStep < STEPS.length) {
      setCurrentStep(currentStep + 1)
    }
  }

  const prevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1)
      setError(null)
    }
  }

  // ---------- Gestion de la géolocalisation (optionnelle, pas dans l'interface form) ----------
  const useCurrentPosition = () => {
    if (!navigator.geolocation) {
      setError("La géolocalisation n'est pas disponible sur cet appareil.")
      return
    }
    setLocating(true)
    setError(null)
    navigator.geolocation.getCurrentPosition(
      () => {
        setLocating(false)
        toast.success("Position détectée (utilisée pour l'affichage sur la carte).")
      },
      () => {
        setLocating(false)
        setError("Impossible d'obtenir votre position. Vous pouvez continuer sans géolocalisation.")
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  // ---------- Mise à jour d'une marque à l'index donné ----------
  const updateBrand = useCallback((index: number, value: string) => {
    setForm(prev => {
      const next = [...prev.brands]
      next[index] = value
      return { ...prev, brands: next }
    })
  }, [])

  // ---------- Mise à jour d'un format à l'index donné ----------
  const updateFormat = useCallback((index: number, value: string) => {
    setForm(prev => {
      const next = [...prev.formats]
      next[index] = value
      return { ...prev, formats: next }
    })
  }, [])

  // ---------- Supprimer une marque à l'index donné ----------
  const removeBrand = useCallback((index: number) => {
    setForm(prev => {
      const next = [...prev.brands]
      next.splice(index, 1)
      return { ...prev, brands: next }
    })
  }, [])

  // ---------- Supprimer un format à l'index donné ----------
  const removeFormat = useCallback((index: number) => {
    setForm(prev => {
      const next = [...prev.formats]
      next.splice(index, 1)
      return { ...prev, formats: next }
    })
  }, [])

  // ---------- Soumission ----------
  const handleSubmit = useCallback(async (event: React.FormEvent) => {
    event.preventDefault()
    const stepError = validateStep(currentStep)
    if (stepError) {
      setError(stepError)
      return
    }

    setSaving(true)
    setError(null)

    try {
      const body = {
        name: form.name.trim(),
        district: form.district.trim(),
        address: form.address.trim(),
        phone: form.phone.trim() || null,
        brands: form.brands,
        formats: form.formats,
        deliveryEnabled: form.deliveryEnabled,
        deliveryFee: form.deliveryEnabled && form.deliveryFee.trim()
          ? Number(form.deliveryFee)
          : 0,
        exchangeEnabled: form.exchangeEnabled,
        exchangeFee: form.exchangeEnabled && form.exchangeFee.trim()
          ? Number(form.exchangeFee)
          : null,
        exchangeBrands: form.exchangeEnabled ? form.exchangeBrands : [],
        exchangeFormats: form.exchangeEnabled ? form.exchangeFormats : [],
        gasSaleEnabled: form.gasSaleEnabled,
        gasSaleBrands: form.gasSaleBrands || [],
        gasSaleFormats: form.gasSaleFormats || [],
        gasSaleFee: form.gasSaleFee || "",
        // Les tarifs sont envoyés même quand le service est désactivé :
        // désactiver un service ne doit pas masquer ses tarifs enregistrés
        // (le drapeau du service masque déjà toute la section côté client).
      }

      if (isCreation) {
        await requestJson("/api/depot/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(body),
        })
      } else if (depotId) {
        await requestJson(`/api/depot/${depotId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(body),
        })
      } else {
        throw new Error("Point de vente introuvable. Rechargez la page et réessayez.")
      }

      toast.success(isCreation ? "Point de vente créé" : "Point de vente mis à jour")
      router.push(
        isCreation
          ? "/dashboard/depot/points?created=1"
          : `/dashboard/depot/points/${depotId}?updated=1`
      )
    } catch (submitError) {
      // En développement, logger la réponse complète du serveur pour diagnostic
      if (process.env.NODE_ENV !== "production") {
        console.error("[vendor-depot-manager] Erreur soumission:", submitError)
        if (submitError && typeof submitError === "object" && "kind" in submitError) {
          const err = submitError as { status?: number | null; kind?: string; details?: unknown }
          console.error("[vendor-depot-manager] Détails:", {
            status: err.status,
            kind: err.kind,
            details: err.details,
          })
        }
      }
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Impossible d'enregistrer le point de vente. Réessayez."
      )
    } finally {
      setSaving(false)
    }
  })


  // ---------- En-tête de navigation ----------
  const stepIndicators = [
    { id: 1, title: "Informations", active: currentStep === 1 },
    { id: 2, title: "Marques & formats", active: currentStep === 2 },
    { id: 3, title: "Services", active: currentStep === 3 },
  ]

  return (
    <form
      className="space-y-4"
      onSubmit={handleSubmit}
      noValidate
    >
      <div className="space-y-4">
        {/* Indicateur de progression en haut */}
        <div className="flex justify-between text-xs text-muted-foreground mb-4">
          {stepIndicators.map((step) => (
            <div
              key={step.id}
              className={cn(
                "flex items-center gap-2",
                step.active
                  ? "text-foreground font-medium"
                  : "hover:text-foreground transition-colors cursor-pointer"
              )}
            >
              <span className="w-1 h-1 rounded-full bg-foreground/60 animate-pulse" />
              {step.active && <span className="w-1 h-1 rounded-full bg-foreground" />}
              {step.id} {step.title}
            </div>
          ))}
        </div>

        {/* ÉTAPE 1 : Informations du point de vente */}
        {currentStep === 1 && (
          <VendorSectionCard title="Informations du point de vente" description="Nom, localisation et contact">
            <div className="p-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs">Nom du dépôt</Label>
                  <Input
                    value={form.name}
                    onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="Nom du dépôt"
                  />
                </div>
                <div>
                  <Label className="text-xs">Quartier ou ville</Label>
                  <Input
                    value={form.district}
                    onChange={(e) => setForm((prev) => ({ ...prev, district: e.target.value }))}
                    placeholder="Quartier ou ville"
                  />
                </div>
                <div>
                  <Label className="text-xs">Adresse</Label>
                  <Textarea
                    value={form.address}
                    onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                    placeholder="Adresse complète"
                    rows={3}
                  />
                </div>
                <div>
                  <Label className="text-xs">Téléphone</Label>
                  <Input
                    value={form.phone}
                    onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                    placeholder="Téléphone"
                  />
                </div>
              </div>
            </div>
          </VendorSectionCard>
        )}

        {/* ÉTAPE 2 : Marques et formats de bouteilles */}
        {currentStep === 2 && (
          <VendorSectionCard title="Marques et formats de bouteilles" description="Sélectionnez les bouteilles proposées">
            <div className="p-4">
              {/* Ligne des marques - avec sélecteurs dropdown */}
              <div className="bg-card p-3 rounded-md mb-4">
                <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider block mb-1">Marques</Label>
                <div className="flex flex-wrap gap-2">
                  {form.brands.map((brand, index) => (
                    <div
                      key={index}
                      className="flex items-center gap-1.5 rounded-lg border p-1 bg-card hover:bg-primary/5 transition-colors"
                    >
                      <Select
                        className="min-w-[140px]"
                        value={brand}
                        onValueChange={(value) => updateBrand(index, typeof value === "string" ? value : "")}
                      >
                        <SelectTrigger className="h-9 text-sm w-full">
                          <SelectValue placeholder="Marque" />
                        </SelectTrigger>
                        <SelectContent>
                          {OFFICIAL_GAS_BRANDS.map((b) => (
                            <SelectItem key={b} value={b}>
                              {b}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        variant="destructive"
                        size="icon"
                        className="h-8 size-8"
                        aria-label="Retirer cette marque"
                        onClick={() => removeBrand(index)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex items-center gap-1.5 px-3 py-1 text-sm"
                    onClick={() => setForm(prev => ({
                      ...prev,
                      brands: prev.brands.concat(""),
                    }))}
                  >
                    +
                  </Button>
                </div>
              </div>

              {/* Ligne des grammages - avec sélecteurs dropdown */}
              <div className="bg-card p-3 rounded-md">
                <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider block mb-1">Grammages</Label>
                <div className="flex flex-wrap gap-2">
                  {form.formats.map((fmt, index) => (
                    <div
                      key={index}
                      className="flex items-center gap-1.5 rounded-lg border p-1 bg-card hover:bg-primary/5 transition-colors"
                    >
                      <Select
                        className="min-w-[140px]"
                        value={fmt}
                        onValueChange={(value) => updateFormat(index, typeof value === "string" ? value : "")}
                      >
                        <SelectTrigger className="h-9 text-sm w-full">
                          <SelectValue placeholder="Grammage" />
                        </SelectTrigger>
                        <SelectContent>
                          {OFFICIAL_GAS_FORMATS.map((f) => (
                            <SelectItem key={f} value={f}>
                              {f}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        variant="destructive"
                        size="icon"
                        className="h-8 size-8"
                        aria-label="Retirez ce grammage"
                        onClick={() => removeFormat(index)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex items-center gap-1.5 px-3 py-1 text-sm"
                    onClick={() => setForm(prev => ({
                      ...prev,
                      formats: prev.formats.concat(""),
                    }))}
                  >
                    +
                  </Button>
                </div>
              </div>
            </div>
          </VendorSectionCard>
        )}

        {/* ÉTAPE 3 : Configuration des services */}
        {currentStep === 3 && (
          <VendorSectionCard title="Configuration des services" description="Échange de bouteilles et vente de gaz en bouteille">
            <div className="p-4">
              {/* Service Échange */}
              <div className="bg-card p-4 rounded-lg">
                <h3 className="font-semibold mb-2">Échange de bouteilles</h3>
                <p className="text-sm text-muted-foreground">
                  Chaque proposition associe une marque, un grammage et un prix.
                </p>
                <TarifListInput
                  values={form.exchangeTarifs || []}
                  onChange={(values) =>
                    setForm((prev) => ({ ...prev, exchangeTarifs: values }))
                  }
                  disabled={saving}
                  label="Prix de l'échange par marque et grammage (FCFA)"
                  hint="Chaque ligne associe une marque de bouteille, un grammage et le prix de l'échange."
                  brandOptions={form.brands.length > 0 ? form.brands : OFFICIAL_GAS_BRANDS}
                  formatOptions={form.formats.length > 0 ? form.formats : OFFICIAL_GAS_FORMATS}
                />
              </div>
              {/* Service Vente */}
              <div className="bg-card p-4 rounded-lg">
                <h3 className="font-semibold mb-2">Vente de bouteilles complètes</h3>
                <p className="text-sm text-muted-foreground">
                  Chaque proposition associe une marque, un grammage et un prix.
                </p>
                <TarifListInput
                  values={form.gasSaleTarifs || []}
                  onChange={(values) =>
                    setForm((prev) => ({ ...prev, gasSaleTarifs: values }))
                  }
                  disabled={saving}
                  label="Prix de vente par marque et grammage (FCFA)"
                  hint="Chaque ligne associe une marque de bouteille, un grammage et le prix de vente."
                  brandOptions={form.brands.length > 0 ? form.brands : OFFICIAL_GAS_BRANDS}
                  formatOptions={form.formats.length > 0 ? form.formats : OFFICIAL_GAS_FORMATS}
                />
              </div>
              {/* Service Livraison */}
              <div className="bg-card p-4 rounded-lg">
                <h3 className="font-semibold mb-2">Livraison à domicile</h3>
                <p className="text-sm text-muted-foreground">
                  Tarif de livraison pour les bouteilles commandées.
                </p>
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <Label className="text-xs">Activer la livraison</Label>
                    <Switch
                      checked={form.deliveryEnabled}
                      onValueChange={(value) => setForm(prev => ({ ...prev, deliveryEnabled: value }))}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Tarif de livraison (FCFA)</Label>
                    <Input
                      type="number"
                      value={form.deliveryFee || ""}
                      onChange={(e) => setForm(prev => ({ ...prev, deliveryFee: e.target.value || "" }))}
                      min={0}
                      placeholder="0"
                      className="h-9 text-sm"
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Le tarif doit être supérieur ou égal à zéro quand le service est activé.
                </p>
              </div>
            </div>
          </VendorSectionCard>
        )}

        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            onClick={prevStep}
            disabled={currentStep === 1 || saving}
          >
            Précédent
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={saving}
            className="bg-primary hover:bg-primary/90"
          >
            {currentStep < STEPS.length ? "Suivant" : "Valider et enregistrer"}
            <ArrowRight className="size-3 ml-1 opacity-80" />
          </Button>
        </div>
      </div>
    </form>
  )
}