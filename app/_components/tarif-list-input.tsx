"use client"

import { useCallback, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Trash2, Plus, AlertCircle } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { DepotTarifForm } from "@/lib/vendor-depot-form-state"
import { cn } from "@/lib/utils"

export function TarifListInput({
  values,
  onChange,
  disabled = false,
  error,
  label = "Tarifs par marque et grammage",
  hint,
  brandOptions = [],
  formatOptions = [],
}: {
  values: DepotTarifForm[]
  onChange: (values: DepotTarifForm[]) => void
  disabled?: boolean
  error?: string
  label?: string
  hint?: string
  brandOptions?: readonly string[]
  formatOptions?: readonly string[]
}) {
  const [tempRows, setTempRows] = useState<Array<{ id: string } & DepotTarifForm>>(
    values.map((v, i) => ({ id: `row-${i}`, ...v }))
  )

  const [newBrand, setNewBrand] = useState("")
  const [newFormat, setNewFormat] = useState("")
  const [newPrice, setNewPrice] = useState("")

  const knownBrands = useMemo(
    () => new Set((brandOptions ?? []).map((b) => b.trim().toLowerCase())),
    [brandOptions]
  )
  const knownFormats = useMemo(
    () => new Set((formatOptions ?? []).map((f) => f.trim().toLowerCase())),
    [formatOptions]
  )

  const allBrands = useMemo(() => {
    const extras = tempRows.filter(
      (r) => r.brand.trim() && !knownBrands.has(r.brand.trim().toLowerCase())
    )
    return [...(brandOptions ?? []), ...extras.map((r) => r.brand)]
  }, [brandOptions, knownBrands, tempRows])

  const allFormats = useMemo(() => {
    const extras = tempRows.filter(
      (r) => r.format.trim() && !knownFormats.has(r.format.trim().toLowerCase())
    )
    return [...(formatOptions ?? []), ...extras.map((r) => r.format)]
  }, [formatOptions, knownFormats, tempRows])

  const setTempRowsUpdater = useCallback(
    (updater: (next: Array<{ id: string } & DepotTarifForm>) => void) => {
      setTempRows((prev) => {
        const next = [...prev]
        updater(next)
        onChange(next.map((row) => ({ brand: row.brand, format: row.format, price: row.price })))
        return next
      })
    },
    [onChange]
  )

  const addEmptyRow = () => {
    setTempRowsUpdater((next) => {
      next.push({ id: `row-${Date.now()}`, brand: "", format: "", price: "" })
    })
  }

  const removeRow = (id: string) => {
    setTempRowsUpdater((next) => {
      const idx = next.findIndex((r) => r.id === id)
      if (idx >= 0) next.splice(idx, 1)
    })
  }

  const updateField = (
    id: string,
    field: "brand" | "format" | "price",
    value: string
  ) => {
    setTempRowsUpdater((next) => {
      const row = next.find((r) => r.id === id)
      if (row) row[field] = value
    })
  }

  // Détection des doublons marque + grammage (insensible à la casse)
  const duplicateRowIds = useMemo(() => {
    const seen = new Set<string>()
    const dups = new Set<string>()
    for (const r of tempRows) {
      const key = `${r.brand.trim().toLowerCase()}|${r.format.trim().toLowerCase()}`
      if (!key.includes("|")) continue
      if (seen.has(key)) dups.add(r.id)
      seen.add(key)
    }
    return dups
  }, [tempRows])

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Label>{label}</Label>
          <p className="mt-1 text-xs text-muted-foreground">
            {hint ??
              "Chaque ligne associe une marque, un grammage et un prix en FCFA."}
          </p>
        </div>
        {!disabled && (
          <Button type="button" variant="outline" size="sm" onClick={addEmptyRow} className="h-9 px-3">
            <Plus className="size-4" /> Ajouter un tarif
          </Button>
        )}
      </div>

      <div className="rounded-lg border border-border bg-muted/20 p-3 max-h-[300px] overflow-y-auto">
        {tempRows.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">
            Aucun tarif configuré. Ajoutez au moins une combinaison marque /
            grammage avec son prix.
          </p>
        ) : (
          <div className="space-y-2">
            {tempRows.map((row) => {
              const isDup = duplicateRowIds.has(row.id)
              const brandMissing = !row.brand.trim()
              const formatMissing = !row.format.trim()
              const priceMissing = !row.price.trim()
              const priceInvalid =
                row.price.trim() &&
                (!Number.isInteger(Number(row.price)) || Number(row.price) < 0)
              const rowError =
                isDup || brandMissing || formatMissing || priceMissing || priceInvalid

              return (
                <div
                  key={row.id}
                  className={cn("flex items-center gap-2 rounded-lg border p-2 bg-card", rowError && "border-destructive/20 bg-destructive/5")}
                >
                  <div className="flex-1 min-w-0">
                    <Label htmlFor={`tarif-brand-${row.id}`} className="text-xs text-muted-foreground">
                      Marque
                    </Label>
                    <Select
                      disabled={disabled}
                      value={row.brand}
                      onValueChange={(value) =>
                        updateField(row.id, "brand", typeof value === "string" ? value : "")
                      }
                    >
                      <SelectTrigger className="h-9 text-sm">
                        <SelectValue placeholder="Marque" />
                      </SelectTrigger>
                      <SelectContent>
                        {allBrands.map((b) => (
                          <SelectItem key={b} value={b}>
                            {b}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex-1 min-w-0">
                    <Label htmlFor={`tarif-format-${row.id}`} className="text-xs text-muted-foreground">
                      Grammage
                    </Label>
                    <Select
                      disabled={disabled}
                      value={row.format}
                      onValueChange={(value) =>
                        updateField(row.id, "format", typeof value === "string" ? value : "")
                      }
                    >
                      <SelectTrigger className="h-9 text-sm">
                        <SelectValue placeholder="Grammage" />
                      </SelectTrigger>
                      <SelectContent>
                        {allFormats.map((f) => (
                          <SelectItem key={f} value={f}>
                            {f}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="min-w-[110px]">
                    <Label htmlFor={`tarif-price-${row.id}`} className="text-xs text-muted-foreground">
                      Prix (FCFA)
                    </Label>
                    <Input
                      id={`tarif-price-${row.id}`}
                      type="number"
                      min={0}
                      disabled={disabled}
                      value={row.price}
                      onChange={(e) => updateField(row.id, "price", e.target.value)}
                      placeholder="Ex: 2000"
                      className="h-9 text-sm"
                    />
                  </div>
                  {!disabled && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-9 size-9"
                      aria-label="Retirer ce tarif"
                      onClick={() => removeRow(row.id)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {!disabled && (
        <div className="space-y-1 rounded-lg border border-dashed border-border p-3">
          <div className="flex gap-2">
            <Input
              id="tarif-new-brand"
              type="text"
              maxLength={50}
              disabled={disabled}
              placeholder="Marque"
              value={newBrand}
              onChange={(e) => setNewBrand(e.target.value)}
              className="flex-1 h-9 text-sm"
            />
            <Input
              id="tarif-new-format"
              type="text"
              maxLength={30}
              disabled={disabled}
              placeholder="Grammage"
              value={newFormat}
              onChange={(e) => setNewFormat(e.target.value)}
              className="flex-1 h-9 text-sm"
            />
            <Input
              id="tarif-new-price"
              type="number"
              min={0}
              disabled={disabled}
              placeholder="Prix FCFA"
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              className="w-32 h-9 text-sm"
            />
            <Button
              type="button"
              variant="outline"
              disabled={
                disabled ||
                !newBrand.trim() ||
                !newFormat.trim() ||
                !newPrice.trim() ||
                !Number.isInteger(Number(newPrice)) ||
                Number(newPrice) < 0
              }
              onClick={() => {
                const brand = newBrand.trim()
                const format = newFormat.trim()
                const price = newPrice.trim()
                if (!brand || !format || !price) return
                if (!Number.isInteger(Number(price)) || Number(price) < 0) return
                setTempRowsUpdater((next) => {
                  next.push({ id: `row-${Date.now()}`, brand, format, price })
                })
                setNewBrand("")
                setNewFormat("")
                setNewPrice("")
              }}
              className="h-9"
            >
              <Plus className="size-4" /> Ajouter
            </Button>
          </div>
        </div>
      )}

      {error && (
        <p
          id="tarif-list-error"
          className="flex items-center gap-1.5 text-sm text-destructive"
          role="alert"
        >
          <AlertCircle className="size-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  )
}
