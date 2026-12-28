"use client"

import { useMemo, useRef, useState } from "react"
import Link from "next/link"
import { Loader2, Package, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  VendorEmptyState,
  VendorErrorState,
  VendorNotice,
  VendorPageHeader,
  VendorSectionCard,
} from "@/app/_components/vendor/vendor-ui"
import { requestJson } from "@/lib/client-request"
import type { VendorDepotDto } from "@/lib/vendor-dashboard"
import { CatalogCombobox } from "@/app/_components/catalog-combobox"

type CatalogBrand = { id: string; name: string; nameKey: string }
type CatalogFormat = { id: string; name: string; nameKey: string }

type ActionError = {
  message: string
  retry: () => void
}

const REGISTERED_HREF = "/dashboard/depot/disponibilites-enregistrees"

export function VendorAvailabilityCreate({
  depots,
  isCompact = false,
  catalogBrands,
  catalogFormats,
}: {
  depots: VendorDepotDto[]
  isCompact?: boolean
  catalogBrands: CatalogBrand[]
  catalogFormats: CatalogFormat[]
}) {
  const formRef = useRef<HTMLFormElement | null>(null)
  const [selectedDepotId, setSelectedDepotId] = useState<string>(depots[0]?.id ?? "")
  const [brand, setBrand] = useState(depots[0]?.brands[0] ?? "")
  const [format, setFormat] = useState(depots[0]?.formats[0] ?? "")
  const [quantity, setQuantity] = useState("1")
  const [price, setPrice] = useState("")
  const [note, setNote] = useState("")
  const [status, setStatus] = useState<"disponible" | "indisponible">("disponible")
  const [savingAdd, setSavingAdd] = useState(false)
  const [error, setError] = useState<ActionError | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const depot = useMemo(
    () => depots.find((d) => d.id === selectedDepotId) ?? depots[0] ?? null,
    [depots, selectedDepotId]
  )

  // Quand le dépôt change, réinitialise marque/format vers ses premières valeurs.
  const [prevDepotId, setPrevDepotId] = useState<string | null>(depot?.id ?? null)
  if ((depot?.id ?? null) !== prevDepotId) {
    setPrevDepotId(depot?.id ?? null)
    setBrand(depot?.brands[0] ?? "")
    setFormat(depot?.formats[0] ?? "")
  }

  // Options du combobox : toutes les marques/formats du catalogue DB.
  const brandOptions = useMemo<{ value: string; label: string }[]>(
    () => catalogBrands.map((b) => ({ value: b.name, label: b.name })),
    [catalogBrands]
  )
  const formatOptions = useMemo<{ value: string; label: string }[]>(
    () => catalogFormats.map((f) => ({ value: f.name, label: f.name })),
    [catalogFormats]
  )

  const handleAdd = (event: React.FormEvent) => {
    event.preventDefault()
    if (!depot) return
    if (!brand || !format) {
      setSuccess(null)
      setError({
        message: "Sélectionnez une marque et un grammage déclarés pour votre dépôt.",
        retry: () => formRef.current?.requestSubmit(),
      })
      return
    }

    const parsedQuantity = Number(quantity)
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 1) {
      setSuccess(null)
      setError({
        message: "Indiquez une quantité entière supérieure à zéro.",
        retry: () => formRef.current?.requestSubmit(),
      })
      return
    }

    const body = {
      pointId: depot.id,
      brand,
      format,
      status,
      quantity: parsedQuantity,
      price: price ? Number(price) : null,
      note: note.trim() || null,
    }

    void (async () => {
      setSavingAdd(true)
      setError(null)
      try {
        await requestJson("/api/disponibilite/mine", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
        setQuantity("1")
        setPrice("")
        setNote("")
        setSuccess(
          `${brand} ${format} enregistrée pour ${depot.name}. Retrouvez-la dans « Disponibilités enregistrées ».`
        )
      } catch (addError) {
        setSuccess(null)
        setError({
          message:
            addError instanceof Error
              ? addError.message
              : "Impossible d'enregistrer la disponibilité. Réessayez.",
          retry: () => formRef.current?.requestSubmit(),
        })
      } finally {
        setSavingAdd(false)
      }
    })()
  }

  return (
    <div className="space-y-4">
      <VendorPageHeader
        title="Ajouter une disponibilité"
        description={
          depot
            ? `Dépôt associé : ${depot.name} · ${depot.district}`
            : "Créez d'abord votre point de vente pour publier vos stocks."
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              render={<Link prefetch={false} href={REGISTERED_HREF}>Disponibilités enregistrées</Link>}
            />
            <Button
              variant="ghost"
              size="sm"
              render={<Link prefetch={false} href={depot ? `/dashboard/depot/points/${depot.id}` : "/dashboard/depot/points/nouveau"}>Gérer mes points de vente</Link>}
            />
          </>
        }
      />

      {error && <VendorErrorState message={error.message} onRetry={error.retry} />}

      {success && (
        <div role="status" aria-live="polite">
          <VendorNotice tone="success">{success}</VendorNotice>
        </div>
      )}

      {!depot || depots.length === 0 ? (
        <VendorSectionCard title="Aucun dépôt configuré">
          <VendorEmptyState
            icon={Package}
            title="Aucune disponibilité possible"
            description="Vous devez créer votre point de vente avant de renseigner vos disponibilités."
            actions={
              <Button
                size="sm"
                render={<Link prefetch={false} href="/dashboard/depot/points/nouveau">Créer mon point de vente</Link>}
              />
            }
          />
        </VendorSectionCard>
      ) : (
        <div className="mx-auto max-w-2xl">
          <VendorSectionCard
            title="Nouvelle disponibilité"
            description="Sélectionnez votre dépôt, puis la marque et le grammage à publier."
            contentClassName={isCompact ? "space-y-2.5 p-4" : "space-y-3 p-6"}
          >
            <form ref={formRef} onSubmit={handleAdd} className={isCompact ? "space-y-2.5" : "space-y-3"}>
              {depots.length > 1 && (
                <div className="space-y-1">
                  <Label htmlFor="dispo-depot" className={isCompact ? "text-sm" : undefined}>
                    Point de vente
                  </Label>
                  <Select
                    value={selectedDepotId}
                    onValueChange={(value) => setSelectedDepotId(value ?? "")}
                    disabled={savingAdd}
                  >
                    <SelectTrigger id="dispo-depot" className="w-full">
                      <SelectValue placeholder="Choisir un dépôt" />
                    </SelectTrigger>
                    <SelectContent>
                      {depots.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name} — {d.district}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="dispo-brand" className={isCompact ? "text-sm" : undefined}>
                    Marque
                  </Label>
                  <CatalogCombobox
                      id="dispo-brand"
                      label="Marque"
                      value={brand}
                      onValueChange={(value) => setBrand(value ?? "")}
                      options={brandOptions}
                      placeholder="Rechercher ou saisir une marque…"
                      disabled={savingAdd}
                      addLabel="Ajouter"
                      noMatchLabel="Aucune marque trouvée"
                    />
                  {(depot?.brands.length ?? 0) === 0 && (
                    <p className="text-xs text-muted-foreground">
                      Modifiez ce dépôt pour y ajouter des marques.
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="dispo-format" className={isCompact ? "text-sm" : undefined}>
                    Grammage
                  </Label>
                  <CatalogCombobox
                      id="dispo-format"
                      label="Grammage"
                      value={format}
                      onValueChange={(value) => setFormat(value ?? "")}
                      options={formatOptions}
                      placeholder="Rechercher ou saisir un grammage…"
                      disabled={savingAdd}
                      addLabel="Ajouter"
                      noMatchLabel="Aucun format trouvé"
                    />
                  {(depot?.formats.length ?? 0) === 0 && (
                    <p className="text-xs text-muted-foreground">
                      Modifiez ce dépôt pour y ajouter des grammages.
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <Label htmlFor="dispo-quantity" className={isCompact ? "text-sm" : undefined}>
                    Quantité
                  </Label>
                  <Input
                    id="dispo-quantity"
                    type="number"
                    min={1}
                    step={1}
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    disabled={savingAdd}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="dispo-price" className={isCompact ? "text-sm" : undefined}>
                    Prix (FCFA)
                  </Label>
                  <Input
                    id="dispo-price"
                    type="number"
                    min={0}
                    step={1}
                    value={price}
                    onChange={(event) => setPrice(event.target.value)}
                    placeholder="Facultatif"
                    disabled={savingAdd}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="dispo-note" className={isCompact ? "text-sm" : undefined}>
                  Note
                </Label>
                <Textarea
                  id="dispo-note"
                  rows={2}
                  maxLength={500}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Facultatif"
                  disabled={savingAdd}
                />
              </div>

              <div className={isCompact ? "flex items-center justify-between rounded-lg border border-border px-2.5 py-1.5" : "flex items-center justify-between rounded-lg border border-border px-3 py-2"}>
                <Label htmlFor="dispo-status" className="text-xs">
                  Publier immédiatement
                </Label>
                <Switch
                  id="dispo-status"
                  checked={status === "disponible"}
                  onCheckedChange={(checked) =>
                    setStatus(checked ? "disponible" : "indisponible")
                  }
                  disabled={savingAdd}
                />
              </div>

              <Button
                type="submit"
                size="sm"
                className="w-full"
                disabled={savingAdd || !brand || !format}
              >
                {savingAdd ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Plus className="size-4" aria-hidden />
                )}
                {savingAdd ? "Enregistrement…" : "Ajouter la disponibilité"}
              </Button>
            </form>

            <div className={isCompact ? "mt-2 flex items-center justify-between gap-2 border-t border-border/70 pt-2 text-xs text-muted-foreground" : "mt-3 flex items-center justify-between gap-3 border-t border-border/70 pt-3 text-xs text-muted-foreground"}>
              <span>La liste complète est gérée sur une page séparée.</span>
              <Button
                variant="link"
                size="sm"
                className="h-auto p-0 text-xs"
                render={<Link prefetch={false} href={REGISTERED_HREF}>Voir la liste</Link>}
              />
            </div>
          </VendorSectionCard>
        </div>
      )}
    </div>
  )
}
