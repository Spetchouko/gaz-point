"use client"

export const dynamic = "force-dynamic"

import { useCallback, useEffect, useRef, useState } from "react"
import { useDebouncedValue } from "@/lib/use-debounced-value"
import Link from "next/link"
import { Search, Calendar, AlertCircle, ArrowLeft, Package, Truck, User, Clock, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { Spinner } from "@/app/_components/spinner"
import { TablePagination, type TablePaginationData } from "@/app/_components/dashboard/admin/table-pagination"
import { toast } from "sonner"

interface AdminReservation {
  id: string
  reservationCode: string
  status: string
  brand: string
  format: string
  quantity: number
  amount: number
  amountType: string
  reservedAt: string
  collectedAt: string | null
  cancelledAt: string | null
  expiresAt: string | null
  clientName: string
  clientPhone: string | null
  clientUserName: string | null
  clientUserEmail: string | null
  vendorId: string
  pointId: string
  pointName: string | null
  pointDistrict: string | null
}

const statusLabel = (status: string) => {
  switch (status) {
    case "confirmed": return "Confirmée"
    case "collected": return "Récupérée"
    case "cancelled": return "Annulée"
    case "pending": return "En attente"
    case "expired": return "Expirée"
    default: return status
  }
}

const statusVariant = (status: string) => {
  switch (status) {
    case "confirmed": return "default"
    case "collected": return "secondary"
    case "cancelled": return "destructive"
    case "pending": return "outline"
    case "expired": return "destructive"
    default: return "outline"
  }
}

function SkeletonRow() {
  return (
    <tr className="border-b animate-pulse">
      <td className="py-3 px-4"><div className="h-4 w-24 rounded bg-muted" /></td>
      <td className="py-3 px-4"><div className="h-4 w-32 rounded bg-muted" /></td>
      <td className="py-3 px-4"><div className="h-4 w-24 rounded bg-muted" /></td>
      <td className="py-3 px-4"><div className="h-4 w-32 rounded bg-muted" /></td>
      <td className="py-3 px-4"><div className="h-5 w-16 rounded-full bg-muted" /></td>
      <td className="py-3 px-4"><div className="h-4 w-24 rounded bg-muted" /></td>
      <td className="py-3 px-4 text-right"><div className="h-4 w-20 rounded bg-muted" /></td>
    </tr>
  )
}

export default function AdminReservationsPage() {
  const [filterStatus, setFilterStatus] = useState<string>("all")
  const [searchQuery, setSearchQuery] = useState("")
  const debouncedSearch = useDebouncedValue(searchQuery, 300)
  const [reservations, setReservations] = useState<AdminReservation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState<Set<string>>(new Set())
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState<TablePaginationData>({ page: 1, pageSize: 50, total: 0, totalPages: 1 })

  const abortControllerRef = useRef<AbortController | null>(null)

  const loadReservations = useCallback(async () => {
    // Annuler la requête précédente
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    abortControllerRef.current = new AbortController()

    setLoading(true)
    setError(null)

    try {
      const params = new URLSearchParams()
      if (filterStatus !== "all") params.set("status", filterStatus)
      if (debouncedSearch) params.set("search", debouncedSearch)
      params.set("page", String(page))
      params.set("pageSize", "50")

      const res = await fetch(`/api/admin/reservations?${params.toString()}`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
        credentials: "include",
        signal: abortControllerRef.current.signal,
      })
      if (!res.ok) throw new Error("Impossible de charger les réservations")
      const data = await res.json()
      setReservations(data.reservations ?? [])
      setPagination(data.pagination ?? { page, pageSize: 50, total: 0, totalPages: 1 })
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return
      setError(err instanceof Error ? err.message : "Impossible de charger les réservations")
      console.error("[admin/reservations] load error:", err)
    } finally {
      setLoading(false)
    }
  }, [filterStatus, debouncedSearch, page])

  useEffect(() => {
    loadReservations()
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
  }, [loadReservations])

  const updateStatus = async (id: string, status: string) => {
    setSaving((prev) => new Set([...prev, id]))
    try {
      const res = await fetch(`/api/admin/reservations/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status }),
      })
      if (!res.ok) throw new Error("Échec de la modification")
      setReservations((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status } : r))
      )
      toast.success("Réservation mise à jour avec succès")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la modification")
    } finally {
      setSaving((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    }
  }

  const deleteReservation = async (id: string, code: string) => {
    if (!confirm(`Supprimer définitivement la réservation ${code} ? Cette action est irréversible.`)) return
    setSaving((prev) => new Set([...prev, id]))
    try {
      const res = await fetch(`/api/reservation/${id}`, {
        method: "DELETE",
        credentials: "include",
      })
      if (!res.ok) throw new Error("Échec de la suppression")
      setReservations((prev) => prev.filter((r) => r.id !== id))
      toast.success(`Réservation ${code} supprimée`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la suppression")
    } finally {
      setSaving((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    }
  }

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "—"
    return new Date(dateString).toLocaleDateString("fr-FR", {
      day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    })
  }

  return (
    <div className="space-y-6">
      {/* En-tête toujours visible, même pendant le chargement */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">Gestion des réservations</h1>
        <Link href="/dashboard/admin">
          <Button variant="outline">
            <ArrowLeft className="size-4 mr-2" /> Retour
          </Button>
        </Link>
      </div>

      {error && (
        <Card className="border border-destructive/20 bg-destructive/5">
          <CardContent className="p-4">
            <AlertCircle className="size-4 mr-2 text-destructive" />
            <span className="text-sm text-destructive">{error}</span>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Toutes les réservations</CardTitle>
          <CardDescription>
            Consultez, filtrez et modifiez le statut de toutes les réservations
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                placeholder="Rechercher par code, client, marque..."
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setPage(1) }}
                className="pl-10"
                disabled={loading}
              />
            </div>
            <Select value={filterStatus} onValueChange={(value) => { setFilterStatus(value ?? "all"); setPage(1) }} disabled={loading}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Tous les statuts" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les statuts</SelectItem>
                <SelectItem value="confirmed">Confirmées</SelectItem>
                <SelectItem value="collected">Récupérées</SelectItem>
                <SelectItem value="cancelled">Annulées</SelectItem>
                <SelectItem value="pending">En attente</SelectItem>
                <SelectItem value="expired">Expirées</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted-foreground border-b">
                  <th className="text-left py-3 px-4">Code</th>
                  <th className="text-left py-3 px-4">Client</th>
                  <th className="text-left py-3 px-4">Bouteille</th>
                  <th className="text-left py-3 px-4">Point de vente</th>
                  <th className="text-left py-3 px-4">Statut</th>
                  <th className="text-left py-3 px-4">Réservée le</th>
                  <th className="text-right py-3 px-4">Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <SkeletonRow key={i} />
                  ))
                ) : reservations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-muted-foreground">
                      Aucune réservation trouvée
                    </td>
                  </tr>
                ) : (
                  reservations.map((r) => (
                    <tr key={r.id} className="border-b">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <Package className="size-4 text-muted-foreground shrink-0" />
                          <span className="font-mono font-medium text-foreground">
                            {r.reservationCode}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div>
                            <p className="font-medium text-foreground">{r.clientName}</p>
                            {r.clientPhone && (
                              <p className="text-xs text-muted-foreground">{r.clientPhone}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div>
                            <p className="font-medium text-foreground">{r.brand} {r.format}</p>
                            <p className="text-xs text-muted-foreground">
                              {r.quantity} bouteille{r.quantity > 1 ? "s" : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">
                        {r.pointName || "—"}
                        {r.pointDistrict && (
                          <p className="text-xs">{r.pointDistrict}</p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant={statusVariant(r.status)}>
                          {statusLabel(r.status)}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-muted-foreground text-xs">
                        {formatDate(r.reservedAt)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Select
                            value={r.status}
                            onValueChange={(value) => updateStatus(r.id, value ?? r.status)}
                            disabled={saving.has(r.id) || loading}
                          >
                            <SelectTrigger className="w-[130px]">
                              <SelectValue placeholder={statusLabel(r.status)} />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="pending">En attente</SelectItem>
                              <SelectItem value="confirmed">Confirmée</SelectItem>
                              <SelectItem value="collected">Récupérée</SelectItem>
                              <SelectItem value="cancelled">Annulée</SelectItem>
                            </SelectContent>
                          </Select>
                          <Button
                            size="xs"
                            variant="destructive"
                            disabled={saving.has(r.id) || loading}
                            onClick={() => deleteReservation(r.id, r.reservationCode)}
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                            Supprimer
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination pagination={pagination} onPageChange={setPage} />
        </CardContent>
      </Card>
    </div>
  )
}
