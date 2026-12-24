"use client"

import { useState, useEffect, useCallback } from "react"
import { MapPin, Package, Plus } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  VendorEmptyState,
  VendorPageHeader,
  VendorSectionCard,
} from "@/app/_components/vendor/vendor-ui"
import { useDashboardSession } from "@/lib/auth-session"
import { cn } from "@/lib/utils"
import {
  availabilityBadgeClass,
  availabilityLabel,
  formatPrice,
} from "@/lib/gaz"
import type { AvailabilityStatus } from "@/db/schema"
import { PointDeVenteDropdown } from "@/app/_components/vendor/point-de-vente-dropdown"

/**
 * Ligne retournée par GET /api/disponibilite/mine : la disponibilité est
 * jointe à son point de vente (pointName / pointDistrict / pointAddress).
 * Les libellés `name` / `district` / `address` n'existent pas dans la
 * réponse de l'API : c'est ce décalage qui rendait les cartes vides.
 */
interface DisponibiliteListItem {
  id: string
  pointId: string
  brand: string | null
  format: string | null
  quantity: number | null
  reservedQuantity: number | null
  price: number | null
  status: string
  pointName: string | null
  pointDistrict: string | null
  pointAddress: string | null
}

interface DisponibiliteCardProps {
  id: string
  name: string
  district: string
  address: string
  brand: string | null
  format: string | null
  quantity: number | null
  price: number | null
  status: string
}

function formatStatus(status: string) {
  return availabilityLabel[status as AvailabilityStatus] ?? status
}

function formatBadgeClass(status: string) {
  return (
    availabilityBadgeClass[status as AvailabilityStatus] ??
    availabilityBadgeClass.indisponible
  )
}

function formatQuantity(quantity: number | null) {
  if (quantity === null) return "Non renseignée"
  if (quantity === 1) return "1 bouteille"
  return `${quantity} bouteilles`
}

function formatPriceFCFA(price: number | null) {
  if (price === null) return "Non renseigné"
  return formatPrice(price)
}

export function DisponibiliteCard({
  id,
  name,
  district,
  address,
  brand,
  format,
  quantity,
  price,
  status,
}: DisponibiliteCardProps) {
  const detailHref = `/dashboard/vendeur/disponibilites/${id}`

  return (
    <Card
      key={id}
      role="button"
      tabIndex={0}
      aria-label={`Voir la disponibilité ${name}`}
      className="group relative overflow-hidden border-border shadow-sm transition-hover hover:border-primary/50 focus-within:border-primary/50"
      onClick={() => window.location.href = detailHref}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          window.location.href = detailHref
        }
      }}
    >
      <CardContent className="flex flex-col gap-3 p-4">
        {/* Header with name and status */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-semibold text-foreground truncate">{name}</p>
            <p className="text-xs text-muted-foreground truncate">{district}</p>
          </div>
          <Badge
            variant="outline"
            className={cn("whitespace-nowrap", formatBadgeClass(status))}
          >
            {formatStatus(status)}
          </Badge>
        </div>

        {/* Brand and format */}
        {(brand || format) && (
          <div className="flex items-center gap-2 text-xs">
            {brand && <span className="font-medium text-foreground">{brand}</span>}
            {format && <span className="text-muted-foreground">{format}</span>}
          </div>
        )}

        {/* Localization */}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="line-clamp-1">{address}</span>
        </div>
      </CardContent>
    </Card>
  )
}

interface CreationFormState {
  pointId: string
  brand: string
  format: string
  quantity: number
  price: number | null
  status: "disponible" | "a_confirmer" | "indisponible"
}

export default function DisponibilitesPage() {
  const { user, isLoading: sessionLoading } = useDashboardSession()
  const [disponibilites, setDisponibilites] = useState<DisponibiliteListItem[]>([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showCreationModal, setShowCreationModal] = useState(false)
  const [creationForm, setCreationForm] = useState<CreationFormState>({
    pointId: "",
    brand: "",
    format: "",
    quantity: 1,
    price: null,
    status: "disponible",
  })
  const [creating, setCreating] = useState(false)
  // Incrémenté après une création pour recharger la liste sans rechargement global.
  const [refreshKey, setRefreshKey] = useState(0)

  // Chargement initial : indépendant du reste de la page.
  useEffect(() => {
    // Tant que la session n'est pas résolue on n'envoie aucune requête.
    if (sessionLoading) return
    if (!user) {
      // Session absente : on ne reste pas bloqué sur l'état "Chargement…".
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(false)
      return
    }

    let cancelled = false

    void (async () => {
      try {
        setLoading(true)
        const response = await fetch(`/api/disponibilite/mine`, {
          headers: { Accept: "application/json" },
        })
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as {
            error?: string
          } | null
          throw new Error(
            payload?.error || "Impossible de charger les disponibilités"
          )
        }
        const data = await response.json()
        if (cancelled) return
        setDisponibilites(
          Array.isArray(data.disponibilites) ? data.disponibilites : []
        )
        setError(null)
      } catch (err) {
        console.error("[disponibilites/page] Erreur:", err)
        if (cancelled) return
        setError(
          err instanceof Error && err.message
            ? err.message
            : "Impossible de charger vos disponibilités. Réessayez."
        )
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [sessionLoading, user?.id, refreshKey])

  // Handle form submission
  const handleCreate = useCallback(async () => {
    if (!user || creationForm.quantity <= 0) return

    setCreating(true)
    setError(null)

    try {
      const response = await fetch("/api/disponibilite/mine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pointId: creationForm.pointId,
          brand: creationForm.brand,
          format: creationForm.format,
          quantity: creationForm.quantity,
          price: creationForm.price,
          status: creationForm.status,
        }),
      })

      if (!response.ok) {
        const errorData = (await response.json().catch(() => null)) as {
          error?: string
        } | null
        throw new Error(errorData?.error || "Erreur lors de la création")
      }

      setShowCreationModal(false)
      setCreationForm({
        pointId: "",
        brand: "",
        format: "",
        quantity: 1,
        price: null,
        status: "disponible",
      })
      setError(null)
      // Rechargement : la réponse de création ne contient pas la jointure
      // point de vente, on repasse par la liste (source de vérité unique).
      setRefreshKey((key) => key + 1)
    } catch (err) {
      console.error("[disponibilites/page] Erreur création:", err)
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Impossible de créer la disponibilité. Réessayez."
      )
    } finally {
      setCreating(false)
    }
  }, [user, creationForm])

  // État d'attente de la session : pas de faux message "Connectez-vous".
  if (sessionLoading) {
    return (
      <div className="h-96 flex items-center justify-center text-muted-foreground">
        Chargement…
      </div>
    )
  }

  // If no user, show empty state
  if (!user) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">Connectez-vous pour voir vos disponibilités.</p>
      </div>
    )
  }

  // Section A: Ajouter une disponibilité card
  const handleOpenCreationModal = () => {
    setShowCreationModal(true)
    // Reset form
    setCreationForm({
      pointId: "",
      brand: "",
      format: "",
      quantity: 1,
      price: null,
      status: "disponible",
    })
  }

  const handleCloseCreationModal = () => {
    setShowCreationModal(false)
    setCreationForm({
      pointId: "",
      brand: "",
      format: "",
      quantity: 1,
      price: null,
      status: "disponible",
    })
  }

  return (
    <div className="space-y-4">
      <VendorPageHeader
        title="Mes disponibilités"
        description="Gérez la disponibilité de vos bouteilles de gaz"
        actions={
          <Button
            size="sm"
            onClick={handleOpenCreationModal}
            className="flex items-center gap-2"
            aria-label="Ajouter une disponibilité"
          >
            <Plus className="size-4" aria-hidden />
            Ajouter une disponibilité
          </Button>
        }
      />

      {/* Creation Modal */}
      {showCreationModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl p-6 space-y-4">
            <h2 className="text-xl font-bold">Nouvelle disponibilité</h2>
            
            <form onSubmit={handleCreate} className="space-y-4">
              {/* Point de vente dropdown */}
              <div>
                <Label htmlFor="point-de-vente">Sélectionner un point de vente</Label>
                <PointDeVenteDropdown
                  selectedId={creationForm.pointId}
                  onSelect={(id) => setCreationForm((prev) => ({ ...prev, pointId: id }))}
                />
              </div>

              {/* Marque */}
              <div>
                <Label htmlFor="marque">Marque de gaz</Label>
                <Input
                  id="marque"
                  type="text"
                  value={creationForm.brand}
                  onChange={(e) =>
                    setCreationForm((prev) => ({ ...prev, brand: e.target.value }))
                  }
                  placeholder="Ex: TotalEnergies"
                  maxLength={50}
                  disabled={creating}
                  required
                />
              </div>

              {/* Format */}
              <div>
                <Label htmlFor="format">Format de bouteille</Label>
                <Input
                  id="format"
                  type="text"
                  value={creationForm.format}
                  onChange={(e) =>
                    setCreationForm((prev) => ({ ...prev, format: e.target.value }))
                  }
                  placeholder="Ex: 6 kg, 12,5 kg"
                  maxLength={20}
                  disabled={creating}
                  required
                />
              </div>

              {/* Quantité */}
              <div>
                <Label htmlFor="quantite">Quantité disponible</Label>
                <Input
                  id="quantite"
                  type="number"
                  min={1}
                  value={creationForm.quantity}
                  onChange={(e) =>
                    setCreationForm((prev) => ({ ...prev, quantity: Number(e.target.value )} ))
                  }
                  disabled={creating}
                  required
                />
                <p className="text-xs text-muted-foreground">Nombre de bouteilles disponibles à la vente</p>
              </div>

              {/* Prix */}
              <div>
                <Label htmlFor="prix">Prix (FCFA)</Label>
                <Input
                  id="prix"
                  type="number"
                  min={0}
                  step={100}
                  value={creationForm.price != null ? String(creationForm.price) : ""}
                  onChange={(e) => {
                    const val = e.target.value === "" ? null : Number(e.target.value)
                    setCreationForm((prev) => ({ ...prev, price: val }))
                  }}
                  disabled={creating}
                  placeholder="Laisser vide si non renseigné"
                />
                <p className="text-xs text-muted-foreground">Laisser vide si non renseigné</p>
              </div>

              {/* Statut */}
              <div>
                <Label htmlFor="statut">Statut de disponibilité</Label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    className={cn(
                      "rounded-lg border p-2",
                      creationForm.status === "disponible"
                        ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30"
                        : ""
                    )}
                    onClick={() =>
                      setCreationForm((prev) => ({ ...prev, status: "disponible" }))
                    }
                  >
                    Disponible
                  </button>
                  <button
                    type="button"
                    className={cn(
                      "rounded-lg border p-2",
                      creationForm.status === "a_confirmer"
                        ? "bg-amber-500/10 text-amber-600 border-amber-500/30"
                        : ""
                    )}
                    onClick={() =>
                      setCreationForm((prev) => ({ ...prev, status: "a_confirmer" }))
                    }
                  >
                    À confirmer
                  </button>
                  <button
                    type="button"
                    className={cn(
                      "rounded-lg border p-2",
                      creationForm.status === "indisponible"
                        ? "bg-red-500/10 text-red-600 border-red-500/30"
                        : ""
                    )}
                    onClick={() =>
                      setCreationForm((prev) => ({ ...prev, status: "indisponible" }))
                    }
                  >
                    Indisponible
                  </button>
                </div>
              </div>

              {/* Submit button */}
              <div>
                <Button
                  type="submit"
                  disabled={creating || !creationForm.pointId || !creationForm.brand || !creationForm.format}
                  className="w-full"
                >
                  {creating ? "Enregistrement…" : "Enregistrer la disponibilité"}
                </Button>
              </div>
            </form>

            <Button
              size="sm"
              variant="outline"
              onClick={handleCloseCreationModal}
              className="w-full mt-2"
            >
              Annuler
            </Button>
          </div>
        </div>
      )}

      {/* Section B: Disponibilités enregistrées */}
      <VendorSectionCard
        title="Disponibilités enregistrées"
        description="Toutes vos disponibilités de bouteilles de gaz"
        className="pt-0"
      >
        {loading && (
          <div className="h-96 flex items-center justify-center text-muted-foreground">
            Chargement…
          </div>
        )}

        {error && (
          <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-lg">
            <p className="text-sm text-destructive">{error}</p>
          </div>
        )}

        {disponibilites.length === 0 ? (
          <VendorEmptyState
            icon={Package}
            title="Aucune disponibilité enregistrée"
            description="Cliquez sur « Ajouter une disponibilité » pour en créer une nouvelle."
            actions={
              <Button
                size="sm"
                onClick={handleOpenCreationModal}
                className="mt-2"
              >
                <Plus className="size-4 mr-2" aria-hidden />
                Créer ma première disponibilité
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {disponibilites.map((d) => (
              <DisponibiliteCard
                key={d.id}
                id={d.id}
                name={d.pointName || "Point de vente"}
                district={d.pointDistrict || ""}
                address={d.pointAddress || ""}
                brand={d.brand}
                format={d.format}
                quantity={d.quantity}
                price={d.price}
                status={d.status}
              />
            ))}
          </div>
        )}
      </VendorSectionCard>
    </div>
  )
}