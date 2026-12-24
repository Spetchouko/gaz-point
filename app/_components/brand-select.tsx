"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Plus, AlertCircle } from "lucide-react"
import { cn } from "@/lib/utils"

export type BrandOption = {
  id: string
  name: string
  status: "active" | "pending"
}

interface BrandSelectProps {
  value: string | null
  onChange: (value: string | null) => void
  disabled?: boolean
  label?: string
  placeholder?: string
}

export function BrandSelect({
  value,
  onChange,
  disabled = false,
  label = "Marque",
  placeholder = "Choisir une marque",
}: BrandSelectProps) {
  const [brands, setBrands] = useState<BrandOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Ajout de marque
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [newBrandName, setNewBrandName] = useState("")
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)

  // Charger les marques actives
  const loadBrands = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await fetch("/api/brands", {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
      if (!res.ok) throw new Error("Impossible de charger les marques")
      const data = await res.json()
      setBrands((data.brands ?? []).map((b: BrandOption) => ({
        id: b.id,
        name: b.name,
        status: b.status,
      })))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de chargement")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const load = async () => {
      await loadBrands()
    }
    void load()
  }, [loadBrands])

  const findBrandByName = useCallback(
    (name: string) => brands.find((b) => b.name.toLowerCase() === name.toLowerCase()),
    [brands]
  )

  const handleAddBrand = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newBrandName.trim()) return
    setAddError(null)
    setAdding(true)
    try {
      const res = await fetch("/api/brands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newBrandName.trim() }),
      })
      const data = await res.json()
      if (!res.ok) {
        setAddError(data.error || "Impossible d'ajouter la marque")
        setAdding(false)
        return
      }
      if (data.duplicate) {
        // Marque existante : la sélectionner directement
        const existing = findBrandByName(data.name)
        if (existing) {
          onChange(existing.id)
          setNewBrandName("")
          setAddDialogOpen(false)
        }
        setAdding(false)
        return
      }
      // Nouvelle marque ajoutée : l'ajouter à la liste et la sélectionner
      const newBrand: BrandOption = {
        id: data.id,
        name: data.name,
        status: data.status,
      }
      setBrands((prev) => [...prev, newBrand])
      onChange(data.id)
      setNewBrandName("")
      setAddDialogOpen(false)
    } catch (err) {
      setAddError(err instanceof Error ? err.message : "Erreur lors de l'ajout")
    } finally {
      setAdding(false)
    }
  }

  const handleOpenAdd = () => {
    setAddError(null)
    setNewBrandName("")
    setAddDialogOpen(true)
  }

  const handleSelectChange = useCallback(
    (value: string | null) => {
      if (value === null || value === "__add_new__") {
        if (value === "__add_new__") {
          handleOpenAdd()
        }
        // null = désélection : on ne change rien (on garde la valeur actuelle)
        return
      }
      onChange(value)
    },
    [onChange, handleOpenAdd]
  )

  const brandItems = useMemo(
    () =>
      brands.map((b) => (
        <SelectItem key={b.id} value={b.id}>
          {b.name}
        </SelectItem>
      )),
    [brands]
  )

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ajouter une marque</DialogTitle>
            <DialogDescription>
              Saisissez le nom de la marque à ajouter. Elle sera enregistrée
              avec le statut « en attente » et validée par l&rsquo;équipe GazPoints.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddBrand} className="space-y-4 pt-4">
            <Label htmlFor="new-brand-name">Nom de la marque</Label>
            <Input
              id="new-brand-name"
              value={newBrandName}
              onChange={(e) => setNewBrandName(e.target.value)}
              placeholder="Ex: Camgaz"
              maxLength={50}
              disabled={adding}
            />
            {addError && (
              <p className="text-xs text-destructive" role="alert">
                <AlertCircle className="size-4 shrink-0 mr-1" />
                {addError}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddDialogOpen(false)}
                disabled={adding}
              >
                Annuler
              </Button>
              <Button
                type="submit"
                disabled={adding || !newBrandName.trim()}
              >
                {adding ? <Plus className="size-4 animate-spin mr-2" /> : <Plus className="size-4 mr-2" />}
                Ajouter
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Select
        onValueChange={handleSelectChange}
        value={value ?? ""}
        disabled={disabled || loading}
      >
        <SelectTrigger>
          <SelectValue placeholder={loading ? "Chargement…" : placeholder} />
        </SelectTrigger>
        <SelectContent>
          {error && (
            <SelectItem disabled className="text-xs text-destructive">
              {error}
            </SelectItem>
          )}
          {!loading && brands.length === 0 && (
            <SelectItem disabled className="text-xs text-muted-foreground">
              Aucune marque disponible
            </SelectItem>
          )}
          {brandItems}
          <SelectItem value="__add_new__" className="text-sm">
            <Plus className="size-4 mr-2" /> + Ajouter une marque
          </SelectItem>
        </SelectContent>
      </Select>
    </div>
  )
}
