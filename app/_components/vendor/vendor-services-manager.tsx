"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Bike,
  Eye,
  EyeOff,
  Mail,
  MapPin,
  Package,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import {
  VendorEmptyState,
  VendorErrorState,
  VendorNotice,
  VendorPageHeader,
  VendorSectionCard,
} from "@/app/_components/vendor/vendor-ui"
import { requestJson } from "@/lib/client-request"
import { formatPrice } from "@/lib/gaz"
import { GAS_BOTTLE_FORMATS } from "@/lib/vendor-catalog"
import type { VendorDepotDto, VendorDepotTarifDto } from "@/lib/vendor-dashboard"
import {
  buildTarifPayload,
  emptyProposition,
  initPropositions,
  reconcilePropositionIds,
} from "@/lib/vendor-tarif-form"
import type { TarifPropositionDraft } from "@/lib/vendor-tarif-form"

type TarifProposition = TarifPropositionDraft

const DEFAULT_BRANDS = [
  "TotalEnergies",
  "Camgaz",
  "Afrigaz",
  "Glocal Gaz",
  "Tradex",
  "Bocom",
  "Neptune Oil",
  "SCTM",
  "Blessing",
  "MRS",
  "OLA Energy",
  "Green Oil",
  "Tank Oil",
  "Afrique Gas",
  "Afrique Gaz",
  "Glencore",
  "Gulf",
  "NP Gas",
  "Oryx",
  "Petrolex",
  "Sahara",
  "SCDP",
  "SPM",
  "Total",
] as const

type ServicesSaveResponse = {
  point?: {
    consigneTarifs?: VendorDepotTarifDto[]
    gasSaleTarifs?: VendorDepotTarifDto[]
  } | null
}

export function VendorServicesManager({ depot }: { depot: VendorDepotDto | null }) {
  const router = useRouter()
  const formRef = useRef<HTMLFormElement | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [deliveryEnabled, setDeliveryEnabled] = useState(depot?.deliveryEnabled ?? false)
  const [deliveryFee, setDeliveryFee] = useState(String(depot?.deliveryFee ?? 0))
  const [exchangeEnabled, setExchangeEnabled] = useState(depot?.exchangeEnabled ?? false)
  const [gasSaleEnabled, setGasSaleEnabled] = useState(depot?.gasSaleEnabled ?? false)

  const [exchangePropositions, setExchangePropositions] = useState<TarifProposition[]>(
    () => initPropositions(depot?.consigneTarifs),
  )
  const [gasSalePropositions, setGasSalePropositions] = useState<TarifProposition[]>(
    () => initPropositions(depot?.gasSaleTarifs),
  )

  // Confirmation du retrait d'un tarif déjà enregistré (le retrait masque le
  // tarif côté client, il n'est jamais supprimé de la base).
  const [pendingDelete, setPendingDelete] = useState<{
    service: "exchange" | "gasSale"
    key: string
  } | null>(null)

  // Aucun resync en phase de rendu : l'état local est la source de vérité du
  // formulaire. Le serveur n'est réintégré que lorsque la prop `depot` change
  // réellement (refresh du routeur après sauvegarde, changement de dépôt), et
  // uniquement pour adopter les identifiants — jamais pour écraser la saisie.
  const lastDepotIdRef = useRef<string | null>(depot?.id ?? null)
  const lastTarifSignatureRef = useRef<string>(
    JSON.stringify([depot?.consigneTarifs ?? [], depot?.gasSaleTarifs ?? []]),
  )

  useEffect(() => {
    if (!depot) return
    const tarifSignature = JSON.stringify([
      depot.consigneTarifs ?? [],
      depot.gasSaleTarifs ?? [],
    ])
    const idChanged = lastDepotIdRef.current !== depot.id
    const tarifsChanged = lastTarifSignatureRef.current !== tarifSignature
    lastDepotIdRef.current = depot.id
    lastTarifSignatureRef.current = tarifSignature
    if (!idChanged && !tarifsChanged) return

    if (idChanged) {
      // Autre dépôt : réinitialisation complète.
      setExchangePropositions(initPropositions(depot.consigneTarifs))
      setGasSalePropositions(initPropositions(depot.gasSaleTarifs))
      return
    }
    // Même dépôt, données rafraîchies : on adopte les ids renvoyés par le
    // serveur en conservant les valeurs locales (y compris en cours de saisie).
    setExchangePropositions((rows) => reconcilePropositionIds(rows, depot.consigneTarifs))
    setGasSalePropositions((rows) => reconcilePropositionIds(rows, depot.gasSaleTarifs))
  }, [depot])

  const setExchangePropositionsField = useCallback(
    (index: number, field: keyof TarifProposition, value: string | boolean) => {
      setExchangePropositions((prev) => {
        if (!prev[index]) return prev
        const next = [...prev]
        next[index] = { ...next[index], [field]: value }
        return next
      })
    },
    [],
  )

  const setGasSalePropositionsField = useCallback(
    (index: number, field: keyof TarifProposition, value: string | boolean) => {
      setGasSalePropositions((prev) => {
        if (!prev[index]) return prev
        const next = [...prev]
        next[index] = { ...next[index], [field]: value }
        return next
      })
    },
    [],
  )

  const addExchangeProposition = useCallback(() => {
    setExchangePropositions((prev) => [...prev, emptyProposition()])
  }, [])

  const addGasSaleProposition = useCallback(() => {
    setGasSalePropositions((prev) => [...prev, emptyProposition()])
  }, [])

  const doRemoveProposition = useCallback(
    (service: "exchange" | "gasSale", key: string) => {
      const remove = (rows: TarifProposition[]) => {
        // La première proposition ne peut jamais être retirée
        const index = rows.findIndex((row) => row.key === key)
        if (index <= 0) return rows
        return rows.filter((_, i) => i !== index)
      }
      if (service === "exchange") {
        setExchangePropositions(remove)
      } else {
        setGasSalePropositions(remove)
      }
      setPendingDelete(null)
    },
    [],
  )

  const requestRemoveProposition = useCallback(
    (service: "exchange" | "gasSale", key: string) => {
      const rows = service === "exchange" ? exchangePropositions : gasSalePropositions
      const index = rows.findIndex((row) => row.key === key)
      // La première proposition ne peut jamais être retirée
      if (index <= 0) return
      const prop = rows[index]
      // Tarif déjà enregistré : confirmation (le retrait le masquera)
      if (prop.id) {
        setPendingDelete({ service, key })
        return
      }
      doRemoveProposition(service, key)
    },
    [exchangePropositions, gasSalePropositions, doRemoveProposition],
  )

  const confirmDelete = useCallback(() => {
    if (!pendingDelete) return
    doRemoveProposition(pendingDelete.service, pendingDelete.key)
  }, [pendingDelete, doRemoveProposition])

  const cancelDelete = useCallback(() => {
    setPendingDelete(null)
  }, [])

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!depot) return
    setError(null)

    const fee = Number(deliveryFee)
    if (!Number.isInteger(fee) || fee < 0) {
      const message = "Les frais de livraison doivent être un montant entier positif."
      setError(message)
      toast.error(message)
      return
    }

    const exchangePayload = buildTarifPayload(exchangePropositions, "d'échange")
    if (!exchangePayload.ok) {
      toast.error(exchangePayload.message)
      return
    }

    const gasSalePayload = buildTarifPayload(gasSalePropositions, "de vente complète")
    if (!gasSalePayload.ok) {
      toast.error(gasSalePayload.message)
      return
    }

    void (async () => {
      setSaving(true)
      try {
        const data = await requestJson<ServicesSaveResponse>(
          `/api/depot/${depot.id}/services`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              deliveryEnabled,
              deliveryFee: fee,
              exchangeEnabled,
              gasSaleEnabled,
              consigneTarifs: exchangePayload.tarifs,
              gasSaleTarifs: gasSalePayload.tarifs,
              exchangeBrands: [],
              exchangeFormats: [],
              gasSaleBrands: [],
              gasSaleFormats: [],
            }),
          },
        )
        // Adopte immédiatement les ids renvoyés par le serveur (les lignes
        // créées deviennent modifiables/masquables individuellement), puis
        // rafraîchit la page côté serveur.
        const savedPoint = data?.point
        if (savedPoint) {
          setExchangePropositions((rows) =>
            reconcilePropositionIds(rows, savedPoint.consigneTarifs),
          )
          setGasSalePropositions((rows) =>
            reconcilePropositionIds(rows, savedPoint.gasSaleTarifs),
          )
        }
        toast.success("Services mis à jour")
        router.refresh()
      } catch (saveError) {
        const message =
          saveError instanceof Error
            ? saveError.message
            : "Impossible d'enregistrer les services. Réessayez."
        setError(message)
        toast.error(message)
      } finally {
        setSaving(false)
      }
    })()
  }

  const depotBrandList = useMemo(() => {
    if (!depot) return [...DEFAULT_BRANDS]
    const seen = new Set<string>()
    const result: string[] = []
    for (const brand of depot.brands) {
      if (!seen.has(brand)) {
        seen.add(brand)
        result.push(brand)
      }
    }
    for (const brand of DEFAULT_BRANDS) {
      if (!seen.has(brand)) {
        seen.add(brand)
        result.push(brand)
      }
    }
    return result
  }, [depot])

  if (!depot) {
    return (
      <div className="space-y-4">
        <VendorPageHeader
          title="Mes services"
          description="Configurez les services proposés par votre point de vente."
        />
        <VendorSectionCard title="Aucun dépôt configuré">
          <VendorEmptyState
            icon={Package}
            title="Services indisponibles"
            description="Créez d'abord votre point de vente pour activer vos services."
            actions={
              <Button
                size="sm"
                render={<Link prefetch={false} href="/dashboard/depot/points/nouveau">Créer mon point de vente</Link>}
              />
            }
          />
        </VendorSectionCard>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <VendorPageHeader
        title="Mes services"
        description={`Services proposés par ${depot.name}`}
        actions={
          <Button
            variant="outline"
            size="sm"
            render={<Link prefetch={false} href={`/dashboard/depot/points/${depot.id}/modifier`}>Modifier le point de vente</Link>}
          />
        }
      />

      <VendorNotice>
        La livraison et le service coursier utilisent la même configuration. Les
        prix sont confirmés avec le client au moment de la commande.
      </VendorNotice>

      {error && (
        <VendorErrorState
          message={error}
          onRetry={() => formRef.current?.requestSubmit()}
        />
      )}

      <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
        <VendorSectionCard
          title="Livraison et coursier"
          description="Proposez la livraison de bouteilles à domicile."
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-3 py-3">
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Bike className="size-4" aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Activer la livraison / coursier
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Le service apparaîtra sur votre fiche publique.
                  </p>
                </div>
              </div>
              <Switch
                checked={deliveryEnabled}
                onCheckedChange={setDeliveryEnabled}
                disabled={saving}
                aria-label="Activer la livraison"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-[220px_1fr] sm:items-center">
              <div className="space-y-1.5">
                <Label htmlFor="delivery-fee">Frais de livraison (FCFA)</Label>
                <Input
                  id="delivery-fee"
                  type="number"
                  min={0}
                  step={1}
                  value={deliveryFee}
                  onChange={(event) => setDeliveryFee(event.target.value)}
                  disabled={saving || !deliveryEnabled}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Montant indicatif actuel : {formatPrice(depot.deliveryFee)}. Il
                peut être ajusté avec chaque client.
              </p>
            </div>
          </div>
        </VendorSectionCard>

        <TarifPropositionsSection
          depotBrands={depotBrandList}
          service={{
            id: "exchange",
            label: "Échange de bouteilles",
            description:
              "Permet au client de remettre une bouteille d'une autre marque et de recevoir une bouteille de la marque proposée par le dépôt, selon les conditions de l'échange.",
            icon: <RotateCcw className="size-4" aria-hidden />,
            iconLabel: "Activer l'échange",
            enabled: exchangeEnabled,
            setEnabled: setExchangeEnabled,
            propositions: exchangePropositions,
            setField: setExchangePropositionsField,
            addProposition: addExchangeProposition,
            removeProposition: (key: string) => requestRemoveProposition("exchange", key),
            toggleActive: (key: string) =>
              setExchangePropositions((prev) =>
                prev.map((row) => (row.key === key ? { ...row, isActive: !row.isActive } : row)),
              ),
            saving,
          }}
        />

        <TarifPropositionsSection
          depotBrands={depotBrandList}
          service={{
            id: "gasSale",
            label: "Vente de bouteilles de gaz complètes",
            description:
              "Vente de bouteilles déjà chargées, sans bouteille à échanger. Le prix inclut la bouteille et le gaz.",
            icon: <Package className="size-4" aria-hidden />,
            iconLabel: "Activer la vente de bouteilles avec gaz",
            enabled: gasSaleEnabled,
            setEnabled: setGasSaleEnabled,
            propositions: gasSalePropositions,
            setField: setGasSalePropositionsField,
            addProposition: addGasSaleProposition,
            removeProposition: (key: string) => requestRemoveProposition("gasSale", key),
            toggleActive: (key: string) =>
              setGasSalePropositions((prev) =>
                prev.map((row) => (row.key === key ? { ...row, isActive: !row.isActive } : row)),
              ),
            saving,
          }}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3 shadow-sm">
          <p className="text-xs text-muted-foreground">
            Enregistrez pour rendre les services visibles sur votre fiche publique.
          </p>
          <Button type="submit" size="sm" disabled={saving}>
            <Save className="size-4" aria-hidden />
            {saving ? "Enregistrement…" : "Enregistrer les services"}
          </Button>
        </div>
      </form>

      {pendingDelete && (
        <Dialog open onOpenChange={cancelDelete}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Retirer cette proposition ?</DialogTitle>
              <DialogDescription>
                Ce tarif est déjà enregistré. Le retirer le masquera côté clients
                — il restera visible dans votre tableau de bord et vous pourrez
                le réactiver à tout moment. Aucune donnée n&apos;est supprimée.
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={cancelDelete}>
                Annuler
              </Button>
              <Button variant="destructive" size="sm" onClick={confirmDelete}>
                Masquer et retirer
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      <VendorSectionCard
        title="Contact du dépôt"
        description="Ces informations sont affichées aux clients."
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="flex items-start gap-2 rounded-lg border border-border p-3">
            <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Adresse</p>
              <p className="truncate text-sm text-foreground">{depot.address}</p>
              <p className="text-xs text-muted-foreground">{depot.district}</p>
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-lg border border-border p-3">
            <Phone className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Téléphone</p>
              <p className="truncate text-sm text-foreground">{depot.phone ?? "Non renseigné"}</p>
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-lg border border-border p-3">
            <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Dépôt</p>
              <p className="truncate text-sm text-foreground">{depot.name}</p>
            </div>
          </div>
        </div>
      </VendorSectionCard>
    </div>
  )
}

type TarifPropositionsSectionProps = {
  depotBrands: string[]
  service: {
    id: string
    label: string
    description: string
    icon: React.ReactNode
    iconLabel: string
    enabled: boolean
    setEnabled: (checked: boolean) => void
    propositions: TarifProposition[]
    setField: (index: number, field: keyof TarifProposition, value: string | boolean) => void
    addProposition: () => void
    removeProposition: (key: string) => void
    toggleActive: (key: string) => void
    saving: boolean
  }
}

function TarifPropositionsSection({
  depotBrands,
  service: {
    label,
    description,
    icon,
    iconLabel,
    enabled,
    setEnabled,
    propositions,
    setField,
    addProposition,
    removeProposition,
    toggleActive,
    saving,
  },
}: TarifPropositionsSectionProps) {
  const [customFormat, setCustomFormat] = useState("")
  const [customFormatKey, setCustomFormatKey] = useState<string | null>(null)

  const handleFormatChange = (index: number, value: string) => {
    const row = propositions[index]
    setField(index, "format", value)
    if (value === "Autre") {
      setCustomFormatKey(row?.key ?? null)
      setCustomFormat("")
    } else if (customFormatKey === row?.key) {
      setCustomFormatKey(null)
      setCustomFormat("")
    }
  }

  const handleCustomFormatChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setCustomFormat(event.target.value)
  }

  const saveCustomFormat = (index: number, rowKey: string) => {
    // Le blur précède le clic sur « + » : si la ligne n'est plus en mode
    // personnalisé, la valeur vient déjà d'être enregistrée — ne rien écraser.
    if (customFormatKey !== rowKey) return
    const text = customFormat.trim()
    if (!text) {
      // Saisie abandonnée : on referme le champ sans garder « Autre » comme
      // grammage final (il serait enregistré tel quel).
      setCustomFormatKey(null)
      setField(index, "format", "")
      return
    }
    setField(index, "format", text)
    setCustomFormatKey(null)
    setCustomFormat("")
  }

  const payload = useMemo(
    () => buildTarifPayload(propositions, label),
    [propositions, label],
  )
  const hasError = !payload.ok

  return (
    <VendorSectionCard title={label} description={description}>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-3 py-3">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              {icon}
            </span>
            <div>
              <p className="text-sm font-medium text-foreground">{iconLabel}</p>
              <p className="text-xs text-muted-foreground">
                Ajoutez autant de combinaisons marque + grammage que nécessaire.
              </p>
            </div>
          </div>
          <Switch
            checked={enabled}
            onCheckedChange={setEnabled}
            disabled={saving}
            aria-label={iconLabel}
          />
        </div>

        {enabled && (
          <div className="space-y-4">
            {propositions.map((prop, index) => {
              const isCustom = customFormatKey === prop.key
              return (
                <TarifPropositionRow
                  key={prop.key}
                  displayNumber={index + 1}
                  isFirst={index === 0}
                  proposition={prop}
                  brands={depotBrands}
                  formats={GAS_BOTTLE_FORMATS}
                  isCustom={isCustom}
                  customFormat={isCustom ? customFormat : ""}
                  onBrandChange={(value) => setField(index, "brand", value)}
                  onFormatChange={(value) => handleFormatChange(index, value)}
                  onCustomFormatChange={handleCustomFormatChange}
                  onSaveCustomFormat={() => saveCustomFormat(index, prop.key)}
                  onPriceChange={(value) => setField(index, "price", value)}
                  onToggleActive={() => toggleActive(prop.key)}
                  onRemove={() => removeProposition(prop.key)}
                  disabled={saving}
                  hasError={hasError}
                />
              )
            })}

            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={addProposition}
              disabled={saving}
              className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white"
            >
              <Plus className="size-4" aria-hidden />
              Ajouter une autre proposition
            </Button>

            {!payload.ok && payload.kind === "duplicate" && (
              <p className="text-xs text-destructive" role="alert">
                ⚠ Un même grammage ne peut pas être renseigné deux fois pour ce service.
              </p>
            )}
            {!payload.ok && payload.kind === "price" && (
              <p className="text-xs text-destructive" role="alert">
                {payload.message}
              </p>
            )}
            {!payload.ok && payload.kind === "incomplete" && (
              <p className="text-xs text-muted-foreground" role="status">
                {payload.message}
              </p>
            )}
          </div>
        )}
      </div>
    </VendorSectionCard>
  )
}

function TarifPropositionRow({
  displayNumber,
  isFirst,
  proposition,
  brands,
  formats,
  isCustom,
  customFormat,
  onBrandChange,
  onFormatChange,
  onCustomFormatChange,
  onSaveCustomFormat,
  onPriceChange,
  onToggleActive,
  onRemove,
  disabled,
  hasError,
}: {
  displayNumber: number
  isFirst: boolean
  proposition: TarifProposition
  brands: readonly string[]
  formats: readonly string[]
  isCustom: boolean
  customFormat: string
  onBrandChange: (value: string) => void
  onFormatChange: (value: string) => void
  onCustomFormatChange: (event: React.ChangeEvent<HTMLInputElement>) => void
  onSaveCustomFormat: () => void
  onPriceChange: (value: string) => void
  onToggleActive: () => void
  onRemove: () => void
  disabled: boolean
  hasError: boolean
}) {
  // Les valeurs déjà enregistrées peuvent ne pas figurer dans les listes
  // prédéfinies (grammage personnalisé, marque hors catalogue) : on les ajoute
  // pour que le Select contrôlé affiche bien la valeur courante.
  const brandItems = useMemo(() => {
    const list = [...brands]
    if (proposition.brand && !list.includes(proposition.brand)) {
      list.push(proposition.brand)
    }
    return list
  }, [brands, proposition.brand])

  const formatItems = useMemo(() => {
    const list = [...formats]
    if (proposition.format && proposition.format !== "Autre" && !list.includes(proposition.format)) {
      list.push(proposition.format)
    }
    if (!list.includes("Autre")) list.push("Autre")
    return list
  }, [formats, proposition.format])

  return (
    <div
      className={cn(
        "rounded-lg border p-3 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3",
        hasError ? "border-destructive/25 bg-destructive/5" : "border-border",
      )}
    >
      {!isFirst && (
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive hover:border-destructive/50"
          onClick={onRemove}
          disabled={disabled}
          aria-label={`Retirer la proposition ${displayNumber}`}
        >
          <Trash2 className="size-4" aria-hidden />
        </Button>
      )}

      <div className="flex flex-col sm:flex-row gap-3 sm:min-w-0 flex-1">
        <div className="flex flex-col gap-1.5 sm:w-[150px]">
          <Label className="text-xs">Marque</Label>
          <Select
            disabled={disabled}
            onValueChange={(value) => {
              if (typeof value === "string" && value !== "") onBrandChange(value)
            }}
            value={proposition.brand}
          >
            <SelectTrigger className="h-9 w-full">
              <SelectValue placeholder="Marque" />
            </SelectTrigger>
            <SelectContent>
              {brandItems.map((brand) => (
                <SelectItem key={brand} value={brand}>
                  {brand}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5 sm:w-[150px]">
          <Label className="text-xs">Grammage</Label>
          <Select
            disabled={disabled}
            onValueChange={(value) => {
              if (typeof value === "string" && value !== "") onFormatChange(value)
            }}
            value={proposition.format}
          >
            <SelectTrigger className="h-9 w-full">
              <SelectValue placeholder="Grammage" />
            </SelectTrigger>
            <SelectContent>
              {formatItems.map((format) => (
                <SelectItem key={format} value={format}>
                  {format === "Autre" ? "Autre grammage" : format}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {isCustom && (
            <div className="flex gap-2">
              <Input
                type="text"
                value={customFormat}
                onChange={onCustomFormatChange}
                onBlur={onSaveCustomFormat}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault()
                    onSaveCustomFormat()
                  }
                }}
                disabled={disabled}
                placeholder="Ex: 25 kg"
                maxLength={30}
                className="flex-1 h-9"
                aria-label="Grammage personnalisé"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onSaveCustomFormat}
                disabled={disabled || !customFormat.trim()}
                aria-label="Valider le grammage personnalisé"
              >
                <Plus className="size-3" aria-hidden />
              </Button>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1.5 sm:w-[140px]">
          <Label className="text-xs">Prix (FCFA)</Label>
          <Input
            type="text"
            inputMode="numeric"
            value={proposition.price}
            onChange={(event) => onPriceChange(event.target.value)}
            disabled={disabled}
            placeholder="0"
            className="h-9 w-full"
            aria-label={`Prix de la proposition ${displayNumber} en FCFA`}
          />
        </div>

        <div className="flex flex-col gap-1.5 items-end">
          <Badge
            variant={proposition.isActive ? "default" : "secondary"}
            className="text-xs whitespace-nowrap"
          >
            {proposition.isActive ? "Actif" : "Masqué"}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8 shrink-0"
            onClick={onToggleActive}
            disabled={disabled}
            aria-label={
              proposition.isActive
                ? `Masquer la proposition ${displayNumber}`
                : `Activer la proposition ${displayNumber}`
            }
          >
            {proposition.isActive ? (
              <EyeOff className="size-4" aria-hidden />
            ) : (
              <Eye className="size-4" aria-hidden />
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
