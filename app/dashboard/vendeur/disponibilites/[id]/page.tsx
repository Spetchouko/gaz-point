"use client"

import { useParams } from "next/navigation"
import { useState, useEffect, useCallback } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { useDashboardSession } from "@/lib/auth-session"
import { cn } from "@/lib/utils"
import {
  availabilityBadgeClass,
  availabilityLabel,
  formatPrice,
} from "@/lib/gaz"
import type { AvailabilityStatus } from "@/db/schema"

/**
 * Contrat de GET /api/disponibilite/[id] : la disponibilité et son point de
 * vente sont renvoyés dans deux objets distincts. Lire `disponibilite.pointName`
 * renvoyait `undefined` (les libellés affichés étaient vides).
 */
interface DisponibiliteDetail {
  id: string
  pointId: string
  status: string
  note: string | null
  quantity: number | null
  reservedQuantity: number | null
  availableQuantity: number | null
  price: number | null
  format: string | null
  brand: string | null
  expiresAt: Date | string | null
  phone: string | null
  delivery: boolean
  exchange: boolean
  gasSale: boolean
  createdAt: Date | string
  updatedAt: Date | string
}

interface PointDeVenteSummary {
  id: string
  name: string | null
  district: string | null
  address: string | null
}

type DetailResponse = {
  disponibilite: DisponibiliteDetail
  pointDeVente: PointDeVenteSummary
}

type PendingAction = "hide" | "delete" | null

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

export default function DisponibiliteDetailPage() {
  const params = useParams<{ id: string }>()
  const id = params?.id
  const { user, isLoading: sessionLoading } = useDashboardSession()

  const [detail, setDetail] = useState<DetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<PendingAction>(null)
  const [acting, setActing] = useState(false)

  // Load the availability details
  useEffect(() => {
    if (sessionLoading) return
    if (!id) return
    if (!user) {
      setLoading(false)
      setError("Connectez-vous pour consulter cette disponibilité.")
      return
    }

    let cancelled = false

    async function loadDisponibilite() {
      try {
        setLoading(true)
        const response = await fetch(`/api/disponibilite/${id}`, {
          headers: { Accept: "application/json" },
        })
        if (!response.ok) {
          throw new Error("Disponibilité introuvable")
        }
        const data = (await response.json()) as DetailResponse
        if (cancelled) return
        setDetail(data)
        setError(null)
      } catch (err) {
        console.error("[disponibilite/detail] Erreur:", err)
        if (cancelled) return
        setError("Impossible de charger les détails de la disponibilité.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadDisponibilite()
    return () => {
      cancelled = true
    }
  }, [id, user?.id, sessionLoading])

  // Handle action (hide / delete)
  const handleAction = useCallback(
    async (action: "hide" | "delete") => {
      if (!detail || !user || !id) return

      setActing(true)
      setPendingAction(action)
      setActionSuccess(null)
      setActionError(null)

      try {
        let response: Response

        if (action === "hide") {
          // "Masquer" = à confirmer ; "Réactiver" = disponible.
          // Utilise la route existante PATCH /api/disponibilite/[id]/status
          // qui invalide le cache de recherche.
          const currentStatus = detail.disponibilite.status
          const targetStatus: AvailabilityStatus =
            currentStatus === "disponible" ? "a_confirmer" : "disponible"
          response = await fetch(`/api/disponibilite/${id}/status`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: targetStatus }),
          })
        } else {
          response = await fetch(`/api/disponibilite/${id}`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
          })
        }

        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as {
            error?: string
          } | null
          throw new Error(payload?.error || "L'opération a échoué")
        }

        setActionSuccess(
          action === "hide"
            ? detail.disponibilite.status === "disponible"
              ? "Disponibilité masquée avec succès"
              : "Disponibilité réactivée avec succès"
            : "Disponibilité supprimée avec succès"
        )
        setPendingAction(null)

        if (action === "delete") {
          // Retour à la liste après suppression.
          window.setTimeout(() => {
            window.location.href = "/dashboard/vendeur/disponibilites"
          }, 900)
        } else {
          // Rechargement léger de la seule section concernée.
          window.setTimeout(() => window.location.reload(), 900)
        }
      } catch (err) {
        console.error("[disponibilite/detail] Erreur action:", err)
        setActionError(
          err instanceof Error ? err.message : "Une erreur est survenue"
        )
        setPendingAction(null)
      } finally {
        setActing(false)
      }
    },
    [detail, user, id]
  )

  if (sessionLoading || (loading && !detail)) {
    return (
      <div className="p-8">
        <p className="text-muted-foreground">Chargement…</p>
      </div>
    )
  }

  if (error && !detail) {
    return (
      <div className="p-8">
        <p className="text-destructive">{error}</p>
        <Button
          size="sm"
          variant="outline"
          className="mt-4"
          onClick={() => (window.location.href = "/dashboard/vendeur/disponibilites")}
        >
          Retour aux disponibilités
        </Button>
      </div>
    )
  }

  if (!detail) return null

  const { disponibilite, pointDeVente } = detail
  const isAvailable = disponibilite.status === "disponible"

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Détails de la disponibilité</h1>
          <p className="text-muted-foreground">ID: {disponibilite.id}</p>
        </div>
        <Badge
          variant="outline"
          className={cn("whitespace-nowrap", formatBadgeClass(disponibilite.status))}
        >
          {formatStatus(disponibilite.status)}
        </Badge>
      </div>

      {actionSuccess && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700">
          {actionSuccess}
        </div>
      )}
      {actionError && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {actionError}
        </div>
      )}

      {/* Availability details */}
      <Card>
        <CardContent className="p-6">
          {/* Status and quantity */}
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Statut</p>
              <p className="font-semibold text-foreground">{formatStatus(disponibilite.status)}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Quantité</p>
              <p>{formatQuantity(disponibilite.quantity)}</p>
            </div>
          </div>

          {/* Brand and format */}
          {(disponibilite.brand || disponibilite.format) && (
            <div className="grid grid-cols-2 gap-4 mb-6">
              {disponibilite.brand && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Marque</p>
                  <p className="font-medium text-foreground">{disponibilite.brand}</p>
                </div>
              )}
              {disponibilite.format && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Format</p>
                  <p>{disponibilite.format}</p>
                </div>
              )}
            </div>
          )}

          {/* Price */}
          {disponibilite.price != null && (
            <div className="mb-6">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Prix</p>
              <p className="font-medium text-foreground">{formatPriceFCFA(disponibilite.price)}</p>
            </div>
          )}

          {/* Point de vente */}
          <div className="mb-6">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Point de vente</p>
            <p>
              <strong>{pointDeVente.name ?? "Point de vente"}</strong>
              {pointDeVente.district ? ` — ${pointDeVente.district}` : ""}
            </p>
            {pointDeVente.address && (
              <p className="text-sm text-muted-foreground">{pointDeVente.address}</p>
            )}
          </div>

          {/* Services */}
          {disponibilite.delivery && (
            <div className="mt-4 p-3 rounded-lg bg-green-50 border border-green-200">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-green-800">Livraison à domicile</p>
              <p className="text-sm text-green-700">Le dépôt vous livre la bouteille chez vous</p>
            </div>
          )}

          {disponibilite.exchange && (
            <div className="mt-4 p-3 rounded-lg bg-green-50 border border-green-200">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-green-800">Échange de bouteille</p>
              <p className="text-sm text-green-700">Permet au client de choisir une autre marque</p>
            </div>
          )}

          {disponibilite.gasSale && (
            <div className="mt-4 p-3 rounded-lg bg-green-50 border border-green-200">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-green-800">Vente bouteille chargée</p>
              <p className="text-sm text-green-700">Achat d'une bouteille pleine au dépôt</p>
            </div>
          )}

          {/* Actions */}
          <div className="mt-8 pt-6 border-t border-border">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Actions</h3>
            <div className="grid gap-3 sm:grid-cols-2 mb-4">
              <Button
                size="sm"
                onClick={() => setPendingAction("hide")}
                disabled={acting || pendingAction !== null}
                className="flex-1"
              >
                {isAvailable ? "Masquer la disponibilité" : "Réactiver la disponibilité"}
              </Button>

              <Button
                size="sm"
                variant="outline"
                render={
                  <a href="/dashboard/depot/disponibilites-enregistrees">
                    Modifier
                  </a>
                }
                className="flex-1"
              />

              <Button
                size="sm"
                variant="destructive"
                onClick={() => setPendingAction("delete")}
                disabled={acting || pendingAction !== null}
                className="flex-1"
              >
                Supprimer
              </Button>
            </div>

            {/* Confirmation modal */}
            {pendingAction && (
              <div className="rounded-lg border p-4 mb-4">
                <p className="text-sm mb-3">
                  Êtes-vous sûr de vouloir{" "}
                  {pendingAction === "hide"
                    ? isAvailable
                      ? "masquer"
                      : "réactiver"
                    : "supprimer"}{" "}
                  cette disponibilité ?
                </p>

                <div className="flex gap-3">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={acting}
                    onClick={() => setPendingAction(null)}
                  >
                    Annuler
                  </Button>
                  <Button
                    size="sm"
                    disabled={acting}
                    onClick={() => {
                      void handleAction(pendingAction)
                    }}
                  >
                    {acting
                      ? "Traitement…"
                      : pendingAction === "hide"
                        ? "Confirmer"
                        : "Supprimer"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
