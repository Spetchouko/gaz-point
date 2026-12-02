"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Search, Store, Clock, ShieldCheck, ShieldAlert, Loader2, Plus, XCircle, Calendar, UserCheck, UserX, AlertTriangle } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import { useDebouncedValue } from "@/lib/use-debounced-value"
import { TablePagination, type TablePaginationData } from "@/app/_components/dashboard/admin/table-pagination"
import { format } from "date-fns"
import { fr } from "date-fns/locale"

interface PromoAccess {
  id: string
  vendorId: string
  vendorName: string
  vendorEmail: string
  grantedBy: string
  revokedBy: string | null
  status: "active" | "revoked" | "expired"
  periodStart: string
  periodEnd: string
  durationDays: number
  reason: string | null
  createdAt: string
  updatedAt: string
  revokedAt: string | null
  grantedByAdmin: { id: string; name: string; email: string } | null
  revokedByAdmin: { id: string; name: string; email: string } | null
  isExpired: boolean
  daysRemaining: number
}

const statusLabel = (status: string) => {
  switch (status) {
    case "active": return "Actif"
    case "revoked": return "Révoqué"
    case "expired": return "Expiré"
    default: return status
  }
}

const statusVariant = (status: string) => {
  switch (status) {
    case "active": return "default"
    case "revoked": return "destructive"
    case "expired": return "secondary"
    default: return "outline"
  }
}

export default function AdminPromoAccessPage() {
  const [filterStatus, setFilterStatus] = useState<string>("all")
  const [searchQuery, setSearchQuery] = useState("")
  const debouncedSearch = useDebouncedValue(searchQuery, 300)
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState<TablePaginationData>({ page: 1, pageSize: 20, total: 0, totalPages: 1 })
  const [promoAccess, setPromoAccess] = useState<PromoAccess[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState<Set<string>>(new Set())

  // Dialog state for granting new promo access
  const [grantDialogOpen, setGrantDialogOpen] = useState(false)
  const [grantVendorId, setGrantVendorId] = useState("")
  const [grantDurationDays, setGrantDurationDays] = useState(30)
  const [grantPeriodStart, setGrantPeriodStart] = useState("")
  const [grantReason, setGrantReason] = useState("")
  const [grantLoading, setGrantLoading] = useState(false)
  const [vendors, setVendors] = useState<{ id: string; name: string; email: string }[]>([])
  const [vendorsLoading, setVendorsLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function loadPromoAccess() {
      try {
        setLoading(true)
        const params = new URLSearchParams()
        params.set("page", String(page))
        params.set("pageSize", "20")
        if (debouncedSearch) params.set("search", debouncedSearch)
        if (filterStatus !== "all") params.set("status", filterStatus)

        const res = await fetch(`/api/admin/vendors/promo-access?${params.toString()}`, {
          headers: { Accept: "application/json" },
          cache: "no-store",
        })
        if (!res.ok) throw new Error("Impossible de charger les accès promotionnels")
        const data = await res.json()
        if (!cancelled) {
          setPromoAccess(data.promoAccess ?? [])
          setPagination(data.pagination ?? { page, pageSize: 20, total: 0, totalPages: 1 })
          setError(null)
        }
      } catch {
        if (!cancelled) setError("Impossible de charger les accès promotionnels")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadPromoAccess()
    return () => { cancelled = true }
  }, [debouncedSearch, filterStatus, page])

  // Load vendors for the grant dialog
  const loadVendors = async () => {
    if (vendors.length > 0) return
    setVendorsLoading(true)
    try {
      const res = await fetch("/api/admin/vendors/approvals?pageSize=200", {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
      if (res.ok) {
        const data = await res.json()
        setVendors(data.approvals?.map((v: any) => ({ id: v.id, name: v.name, email: v.email })) ?? [])
      }
    } catch {
      // Ignore
    } finally {
      setVendorsLoading(false)
    }
  }

  const handleRevoke = async (id: string) => {
    if (!confirm("Révoquer cet accès promotionnel ? Le vendeur perdra immédiatement son accès s'il n'a pas d'abonnement actif.")) {
      return
    }
    setSaving((prev) => new Set([...prev, id]))
    try {
      const res = await fetch(`/api/admin/vendors/promo-access/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "revoke" }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || "Échec de la révocation")
      }
      setPromoAccess((prev) =>
        prev.map((p) =>
          p.id === id ? { ...p, status: "revoked", revokedAt: new Date().toISOString() } : p
        )
      )
      toast.success("Accès promotionnel révoqué")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la révocation")
    } finally {
      setSaving((prev) => { const next = new Set(prev); next.delete(id); return next })
    }
  }

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!grantVendorId) {
      toast.error("Veuillez sélectionner un vendeur")
      return
    }
    setGrantLoading(true)
    try {
      const res = await fetch("/api/admin/vendors/promo-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorId: grantVendorId,
          durationDays: grantDurationDays,
          periodStart: grantPeriodStart || undefined,
          reason: grantReason || undefined,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || "Impossible d'accorder l'accès")
      }
      toast.success("Accès promotionnel accordé")
      setGrantDialogOpen(false)
      setGrantVendorId("")
      setGrantDurationDays(30)
      setGrantPeriodStart("")
      setGrantReason("")
      // Refresh list
      window.location.reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l'opération")
    } finally {
      setGrantLoading(false)
    }
  }

  const formatDate = (dateString: string) => {
    return format(new Date(dateString), "dd/MM/yyyy HH:mm", { locale: fr })
  }

  const formatDateShort = (dateString: string) => {
    return format(new Date(dateString), "dd/MM/yyyy", { locale: fr })
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Gestion des accès promotionnels</h1>
          <p className="text-muted-foreground mt-1">
            Accordez un accès gratuit temporaire aux vendeurs sans abonnement
          </p>
        </div>
        <Dialog open={grantDialogOpen} onOpenChange={setGrantDialogOpen}>
          <DialogTrigger>
            <Button onClick={loadVendors}>
              <Plus className="size-4 mr-2" />
              Accorder un accès
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Accorder un accès promotionnel</DialogTitle>
              <DialogDescription>
                Le vendeur bénéficiera d'un accès gratuit au dashboard pendant la durée définie.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleGrant}>
              <div className="grid gap-4 py-4">
                <div>
                  <Label htmlFor="vendor">Vendeur *</Label>
                  <Select value={grantVendorId} onValueChange={(value) => setGrantVendorId(value ?? "")} required>
                    <SelectTrigger>
                      <SelectValue placeholder="Sélectionner un vendeur" />
                    </SelectTrigger>
                    <SelectContent>
                      {vendorsLoading ? (
                        <SelectItem value="" disabled>Chargement...</SelectItem>
                      ) : (
                        vendors.map((v) => (
                          <SelectItem key={v.id} value={v.id}>
                            {v.name} ({v.email})
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="duration">Durée (jours) *</Label>
                    <Input
                      id="duration"
                      type="number"
                      min="1"
                      max="365"
                      value={grantDurationDays}
                      onChange={(e) => setGrantDurationDays(Number(e.target.value))}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="startDate">Date de début (optionnel)</Label>
                    <Input
                      id="startDate"
                      type="datetime-local"
                      value={grantPeriodStart}
                      onChange={(e) => setGrantPeriodStart(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor="reason">Motif (optionnel)</Label>
                  <Textarea
                    id="reason"
                    value={grantReason}
                    onChange={(e) => setGrantReason(e.target.value)}
                    placeholder="Note interne pour l'administrateur..."
                    rows={3}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setGrantDialogOpen(false)}>
                  Annuler
                </Button>
                <Button type="submit" disabled={grantLoading}>
                  {grantLoading ? <Loader2 className="size-4 mr-2 animate-spin" /> : <ShieldCheck className="size-4 mr-2" />}
                  Accorder l'accès
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {error && (
        <Card className="border border-destructive/20 bg-destructive/5">
          <CardContent className="p-4">
            <AlertTriangle className="size-4 mr-2 text-destructive" />
            <span className="text-sm text-destructive">{error}</span>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Accès promotionnels accordés</CardTitle>
          <CardDescription>
            Liste de tous les accès promotionnels accordés aux vendeurs
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                placeholder="Rechercher par vendeur..."
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setPage(1) }}
                className="pl-10"
              />
            </div>
            <Select value={filterStatus} onValueChange={(value) => { setFilterStatus(value ?? "all"); setPage(1) }}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Tous les statuts" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous</SelectItem>
                <SelectItem value="active">Actifs</SelectItem>
                <SelectItem value="revoked">Révoqués</SelectItem>
                <SelectItem value="expired">Expirés</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted-foreground border-b">
                  <th className="text-left py-3 px-4">Vendeur</th>
                  <th className="text-left py-3 px-4">Statut</th>
                  <th className="text-left py-3 px-4">Période</th>
                  <th className="text-left py-3 px-4">Jours restants</th>
                  <th className="text-left py-3 px-4">Accordé par</th>
                  <th className="text-left py-3 px-4">Le</th>
                  <th className="text-right py-3 px-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {promoAccess.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-muted-foreground">
                      Aucun accès promotionnel trouvé
                    </td>
                  </tr>
                ) : (
                  promoAccess.map((p) => {
                    const currentStatus = p.isExpired && p.status === "active" ? "expired" : p.status
                    return (
                      <tr key={p.id} className="border-b">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground">
                              <Store className="size-4" />
                            </div>
                            <div>
                              <p className="font-medium text-foreground">{p.vendorName}</p>
                              <p className="text-xs text-muted-foreground">{p.vendorEmail}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant={statusVariant(currentStatus)}>
                            {statusLabel(currentStatus)}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-muted-foreground text-xs">
                          {formatDateShort(p.periodStart)} → {formatDateShort(p.periodEnd)}
                          <br />({p.durationDays} jours)
                        </td>
                        <td className="py-3 px-4">
                          {currentStatus === "active" && !p.isExpired ? (
                            <span className="font-medium text-primary">{p.daysRemaining} j</span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-muted-foreground text-xs">
                          {p.grantedByAdmin?.name ?? "—"}
                        </td>
                        <td className="py-3 px-4 text-muted-foreground text-xs">
                          {formatDate(p.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center gap-2 justify-end">
                            {p.status === "active" && !p.isExpired && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleRevoke(p.id)}
                                disabled={saving.has(p.id)}
                              >
                                {saving.has(p.id) ? <Loader2 className="size-4" /> : <ShieldAlert className="size-4" />}
                              </Button>
                            )}
                            {p.status === "revoked" && p.revokedByAdmin && (
                              <span className="text-xs text-muted-foreground">
                                Révoqué par {p.revokedByAdmin.name}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })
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