"use client"

import { useMemo, useState } from "react"
import {
  Bike,
  Eye,
  EyeOff,
  Package,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import {
  buildTarifPayload,
  type TarifPropositionDraft,
} from "@/lib/vendor-tarif-form"
import {
  MIN_DELIVERY_FEE_FCFA,
  type ServiceCatalogKind,
} from "@/lib/vendor-service-catalog"

const ADD_BRAND_VALUE = "__add_brand__"
const ADD_FORMAT_VALUE = "__add_format__"

export type ServiceTarifControl = {
  enabled: boolean
  onEnabledChange: (checked: boolean) => void
  propositions: TarifPropositionDraft[]
  onField: (index: number, field: "brand" | "format" | "price", value: string) => void
  onAdd: () => void
  onRemove: (key: string) => void
  onToggleActive: (key: string) => void
}

export type DepotServicesSectionProps = {
  deliveryEnabled: boolean
  onDeliveryEnabledChange: (checked: boolean) => void
  deliveryFee: string
  onDeliveryFeeChange: (value: string) => void
  deliveryFeeError?: string
  deliveryDescription: string
  onDeliveryDescriptionChange: (value: string) => void
  exchange: ServiceTarifControl
  gasSale: ServiceTarifControl
  brands: readonly string[]
  formats: readonly string[]
  onCreateCatalogValue: (
    kind: ServiceCatalogKind,
    value: string,
  ) => Promise<{ value: string; duplicate: boolean }>
  disabled?: boolean
}

type CatalogDialogState = {
  kind: ServiceCatalogKind
  serviceId: "exchange" | "gasSale"
  index: number
} | null

/**
 * Section « Mes services » partagée par le formulaire de point de vente
 * (création/modification) et la page services du vendeur : trois cartes
 * indépendantes (livraison, échange de bouteilles, bouteille complète).
 * Les champs d'un service ne sont visibles que lorsque son interrupteur
 * est activé ; sa configuration reste conservée quand il est désactivé.
 */
export function DepotServicesSection({
  deliveryEnabled,
  onDeliveryEnabledChange,
  deliveryFee,
  onDeliveryFeeChange,
  deliveryFeeError,
  deliveryDescription,
  onDeliveryDescriptionChange,
  exchange,
  gasSale,
  brands,
  formats,
  onCreateCatalogValue,
  disabled = false,
}: DepotServicesSectionProps) {
  const [catalogDialog, setCatalogDialog] = useState<CatalogDialogState>(null)
  const [catalogValue, setCatalogValue] = useState("")
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [catalogSaving, setCatalogSaving] = useState(false)

  const openCatalogDialog = (
    kind: ServiceCatalogKind,
    serviceId: "exchange" | "gasSale",
    index: number,
  ) => {
    setCatalogDialog({ kind, serviceId, index })
    setCatalogValue("")
    setCatalogError(null)
  }

  const closeCatalogDialog = () => {
    if (catalogSaving) return
    setCatalogDialog(null)
    setCatalogValue("")
    setCatalogError(null)
  }

  const submitCatalogValue = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!catalogDialog) return
    const value = catalogValue.trim()
    if (!value) {
      setCatalogError(
        catalogDialog.kind === "brand"
          ? "Saisissez le nom de la marque."
          : "Saisissez le grammage (ex : 9 kg).",
      )
      return
    }
    if (value.length > (catalogDialog.kind === "brand" ? 50 : 30)) {
      setCatalogError("Valeur trop longue.")
      return
    }
    setCatalogSaving(true)
    setCatalogError(null)
    try {
      const result = await onCreateCatalogValue(catalogDialog.kind, value)
      const control = catalogDialog.serviceId === "exchange" ? exchange : gasSale
      control.onField(catalogDialog.index, catalogDialog.kind === "brand" ? "brand" : "format", result.value)
      setCatalogDialog(null)
      setCatalogValue("")
      toast.success(
        result.duplicate
          ? `${result.value} existe déjà dans le catalogue : elle a été sélectionnée.`
          : `${result.value} ajouté(e) au catalogue et sélectionné(e).`,
      )
    } catch (err) {
      const message = err instanceof Error ? err.message : "Impossible d'ajouter cette valeur."
      setCatalogError(message)
      toast.error(message)
    } finally {
      setCatalogSaving(false)
    }
  }

  const requestAddValue = (
    kind: ServiceCatalogKind,
    serviceId: "exchange" | "gasSale",
    index: number,
  ) => openCatalogDialog(kind, serviceId, index)

  return (
    <div className="space-y-4">
      {/* Livraison à domicile */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Bike className="size-5 shrink-0 text-primary" aria-hidden />
              <div className="min-w-0">
                <CardTitle className="text-base font-semibold">Livraison à domicile</CardTitle>
                <CardDescription>
                  Proposez la livraison de bouteilles à domicile avec vos conditions.
                </CardDescription>
              </div>
            </div>
            <Switch
              checked={deliveryEnabled}
              onCheckedChange={onDeliveryEnabledChange}
              disabled={disabled}
              aria-label="Activer la livraison à domicile"
              className="shrink-0"
            />
          </div>
        </CardHeader>
        {deliveryEnabled ? (
          <CardContent className="space-y-4">
            <div className="grid gap-2 sm:max-w-sm">
              <Label htmlFor="depot-delivery-fee">
                Frais de livraison (FCFA) <span className="text-destructive">*</span>
              </Label>
              <Input
                id="depot-delivery-fee"
                type="text"
                inputMode="numeric"
                min={MIN_DELIVERY_FEE_FCFA}
                value={deliveryFee}
                onChange={(event) => onDeliveryFeeChange(event.target.value)}
                disabled={disabled}
                placeholder="Ex : 1000"
                aria-invalid={deliveryFeeError ? true : undefined}
                className="min-h-11 sm:min-h-9"
              />
              {deliveryFeeError ? (
                <p className="text-xs text-destructive" role="alert">{deliveryFeeError}</p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Au moins {MIN_DELIVERY_FEE_FCFA} FCFA. Ce tarif sera affiché à vos clients.
                </p>
              )}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="depot-delivery-description">
                Conditions de livraison (facultatif)
              </Label>
              <Textarea
                id="depot-delivery-description"
                value={deliveryDescription}
                onChange={(event) => onDeliveryDescriptionChange(event.target.value)}
                disabled={disabled}
                placeholder="Ex : Livraison dans un rayon de 10 km, 1 h à 48 h selon le secteur. Gratuite à partir de 3 bouteilles…"
                rows={3}
                maxLength={500}
              />
              <p className="text-xs text-muted-foreground">
                Précisez les zones, délais ou conditions particulières (facultatif).
              </p>
            </div>
          </CardContent>
        ) : (
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Service désactivé : vos conditions restent enregistrées mais ne sont pas
              présentées aux clients.
            </p>
          </CardContent>
        )}
      </Card>

      <TarifServiceCard
        serviceId="exchange"
        title="Échange de bouteilles"
        description="Le client remet sa bouteille et reçoit une bouteille du dépôt, au tarif de consigne indiqué par marque et grammage."
        icon={<RotateCcw className="size-5 text-primary" aria-hidden />}
        control={exchange}
        brands={brands}
        formats={formats}
        disabled={disabled}
        onRequestAddValue={requestAddValue}
      />

      <TarifServiceCard
        serviceId="gasSale"
        title="Achat de bouteille chargée"
        description="Vente d'une bouteille déjà chargée, sans échange. Le prix indiqué est le prix total (bouteille + gaz)."
        icon={<Package className="size-5 text-primary" aria-hidden />}
        control={gasSale}
        brands={brands}
        formats={formats}
        disabled={disabled}
        onRequestAddValue={requestAddValue}
      />

      {catalogDialog && (
        <Dialog open onOpenChange={() => closeCatalogDialog()}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {catalogDialog.kind === "brand" ? "Ajouter une marque" : "Ajouter un grammage"}
              </DialogTitle>
              <DialogDescription>
                {catalogDialog.kind === "brand"
                  ? "La marque sera enregistrée dans le catalogue et réutilisable ensuite dans tous vos tarifs."
                  : "Le grammage sera enregistré dans le catalogue et réutilisable ensuite dans tous vos tarifs."}{" "}
                Si elle existe déjà (casse et espaces ignorés), elle sera simplement sélectionnée.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={submitCatalogValue} className="space-y-3">
              <div className="grid gap-2">
                <Label htmlFor="catalog-entry-value">
                  {catalogDialog.kind === "brand" ? "Nom de la marque" : "Grammage"}
                </Label>
                <Input
                  id="catalog-entry-value"
                  value={catalogValue}
                  onChange={(event) => setCatalogValue(event.target.value)}
                  placeholder={catalogDialog.kind === "brand" ? "Ex : Sahel Gaz" : "Ex : 9 kg"}
                  maxLength={catalogDialog.kind === "brand" ? 50 : 30}
                  disabled={catalogSaving}
                  autoFocus
                  className="min-h-11 sm:min-h-9"
                />
                {catalogError && (
                  <p className="text-xs text-destructive" role="alert">{catalogError}</p>
                )}
              </div>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={closeCatalogDialog}
                  disabled={catalogSaving}
                  className="min-h-11 w-full justify-center sm:min-h-7 sm:w-auto"
                >
                  Annuler
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={catalogSaving || !catalogValue.trim()}
                  className="min-h-11 w-full justify-center sm:min-h-7 sm:w-auto"
                >
                  {catalogSaving ? "Enregistrement…" : "Ajouter au catalogue"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

function TarifServiceCard({
  serviceId,
  title,
  description,
  icon,
  control,
  brands,
  formats,
  disabled,
  onRequestAddValue,
}: {
  serviceId: "exchange" | "gasSale"
  title: string
  description: string
  icon: React.ReactNode
  control: ServiceTarifControl
  brands: readonly string[]
  formats: readonly string[]
  disabled: boolean
  onRequestAddValue: (kind: ServiceCatalogKind, serviceId: "exchange" | "gasSale", index: number) => void
}) {
  const payload = useMemo(
    () => buildTarifPayload(control.propositions, title),
    [control.propositions, title],
  )
  const hasError = !payload.ok

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {icon}
            <div className="min-w-0">
              <CardTitle className="text-base font-semibold">{title}</CardTitle>
              <CardDescription>{description}</CardDescription>
            </div>
          </div>
          <Switch
            checked={control.enabled}
            onCheckedChange={control.onEnabledChange}
            disabled={disabled}
            aria-label={`Activer : ${title}`}
            className="shrink-0"
          />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {control.enabled ? (
          <div className="space-y-3">
            {control.propositions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-4 text-center">
                <p className="text-sm text-muted-foreground">
                  Aucun tarif pour le moment. Ajoutez un premier tarif pour proposer ce service.
                </p>
              </div>
            ) : (
              control.propositions.map((proposition, index) => (
                <TarifRow
                  key={proposition.key}
                  serviceId={serviceId}
                  displayNumber={index + 1}
                  proposition={proposition}
                  brands={brands}
                  formats={formats}
                  disabled={disabled}
                  hasError={hasError}
                  onBrandChange={(value) => control.onField(index, "brand", value)}
                  onFormatChange={(value) => control.onField(index, "format", value)}
                  onPriceChange={(value) => control.onField(index, "price", value)}
                  onRequestAddBrand={() => onRequestAddValue("brand", serviceId, index)}
                  onRequestAddFormat={() => onRequestAddValue("format", serviceId, index)}
                  onToggleActive={() => control.onToggleActive(proposition.key)}
                  onRemove={() => control.onRemove(proposition.key)}
                />
              ))
            )}
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={control.onAdd}
              disabled={disabled}
              className="min-h-11 w-full items-center justify-center gap-2 sm:min-h-8 sm:w-auto"
              aria-label={`Ajouter un tarif ${title}`}
            >
              <Plus className="size-4" aria-hidden />
              Ajouter un tarif
            </Button>
            {!payload.ok && payload.kind === "duplicate" && (
              <p className="text-xs text-destructive" role="alert">
                Un même couple marque + grammage ne peut pas être renseigné deux fois pour ce service.
              </p>
            )}
            {!payload.ok && payload.kind === "price" && (
              <p className="text-xs text-destructive" role="alert">{payload.message}</p>
            )}
            {!payload.ok && payload.kind === "incomplete" && (
              <p className="text-xs text-muted-foreground" role="status">{payload.message}</p>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Service désactivé : vos tarifs restent enregistrés mais ne sont pas présentés
            aux clients.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

function TarifRow({
  serviceId,
  displayNumber,
  proposition,
  brands,
  formats,
  disabled,
  hasError,
  onBrandChange,
  onFormatChange,
  onPriceChange,
  onRequestAddBrand,
  onRequestAddFormat,
  onToggleActive,
  onRemove,
}: {
  serviceId: "exchange" | "gasSale"
  displayNumber: number
  proposition: TarifPropositionDraft
  brands: readonly string[]
  formats: readonly string[]
  disabled: boolean
  hasError: boolean
  onBrandChange: (value: string) => void
  onFormatChange: (value: string) => void
  onPriceChange: (value: string) => void
  onRequestAddBrand: () => void
  onRequestAddFormat: () => void
  onToggleActive: () => void
  onRemove: () => void
}) {
  const rowId = `${serviceId}-${proposition.key.replace(/[^a-zA-Z0-9_-]/g, "")}`

  const brandItems = useMemo(() => {
    const list = [...brands]
    if (proposition.brand && !list.includes(proposition.brand)) {
      list.push(proposition.brand)
    }
    return list
  }, [brands, proposition.brand])

  const formatItems = useMemo(() => {
    const list = [...formats]
    if (proposition.format && !list.includes(proposition.format)) {
      list.push(proposition.format)
    }
    return list
  }, [formats, proposition.format])

  return (
    <div
      className={cn(
        "rounded-lg border p-3 space-y-3",
        hasError ? "border-destructive/25 bg-destructive/5" : "border-border",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          Tarif {displayNumber}
          {proposition.id ? " · enregistré" : " · nouveau"}
        </p>
        <div className="flex items-center gap-2">
          <Badge variant={proposition.isActive ? "default" : "secondary"} className="text-xs whitespace-nowrap">
            {proposition.isActive ? "Actif" : "Masqué"}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11 shrink-0 sm:size-8"
            onClick={onToggleActive}
            disabled={disabled}
            aria-label={
              proposition.isActive
                ? `Masquer le tarif ${displayNumber}`
                : `Réactiver le tarif ${displayNumber}`
            }
          >
            {proposition.isActive ? (
              <EyeOff className="size-4" aria-hidden />
            ) : (
              <Eye className="size-4" aria-hidden />
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11 shrink-0 text-muted-foreground hover:text-destructive hover:border-destructive/50 sm:size-8"
            onClick={onRemove}
            disabled={disabled}
            aria-label={`Supprimer le tarif ${displayNumber}`}
          >
            <Trash2 className="size-4" aria-hidden />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${rowId}-brand`} className="text-xs">Marque</Label>
          <Select
            disabled={disabled}
            value={proposition.brand || null}
            onValueChange={(value) => {
              if (value === ADD_BRAND_VALUE) {
                onRequestAddBrand()
                return
              }
              if (typeof value === "string" && value !== "") onBrandChange(value)
            }}
          >
            <SelectTrigger id={`${rowId}-brand`} className="min-h-11 w-full sm:min-h-9" aria-label={`Marque du tarif ${displayNumber}`}>
              <SelectValue placeholder="Choisir une marque" />
            </SelectTrigger>
            <SelectContent>
              {brandItems.map((brand) => (
                <SelectItem key={brand} value={brand}>{brand}</SelectItem>
              ))}
              <SelectItem value={ADD_BRAND_VALUE}>+ Ajouter une marque…</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${rowId}-format`} className="text-xs">Grammage</Label>
          <Select
            disabled={disabled}
            value={proposition.format || null}
            onValueChange={(value) => {
              if (value === ADD_FORMAT_VALUE) {
                onRequestAddFormat()
                return
              }
              if (typeof value === "string" && value !== "") onFormatChange(value)
            }}
          >
            <SelectTrigger id={`${rowId}-format`} className="min-h-11 w-full sm:min-h-9" aria-label={`Grammage du tarif ${displayNumber}`}>
              <SelectValue placeholder="Choisir un grammage" />
            </SelectTrigger>
            <SelectContent>
              {formatItems.map((format) => (
                <SelectItem key={format} value={format}>{format}</SelectItem>
              ))}
              <SelectItem value={ADD_FORMAT_VALUE}>+ Ajouter un grammage…</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${rowId}-price`} className="text-xs">Prix (FCFA)</Label>
          <Input
            id={`${rowId}-price`}
            type="text"
            inputMode="numeric"
            value={proposition.price}
            onChange={(event) => onPriceChange(event.target.value)}
            disabled={disabled}
            placeholder="Ex : 2000"
            className="min-h-11 w-full sm:min-h-9"
            aria-label={`Prix du tarif ${displayNumber} en FCFA`}
          />
        </div>
      </div>
    </div>
  )
}
