"use client"

export const dynamic = "force-dynamic"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import { Search, Store, AlertCircle, ArrowLeft, CheckCircle2, Clock, Package, Truck, Trash2, Edit2, ShieldCheck, ShieldAlert, Loader2, Shield, ShieldOff, RotateCw, Zap } from "lucide-react"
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
import { toast } from "sonner"
import { useDebouncedValue } from "@/lib/use-debounced-value"
import { TablePagination, type TablePaginationData } from "@/app/_components/dashboard/admin/table-pagination"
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

interface PromoAccessInfo {
  status: "active" | "expired" | "revoked" | "suspended" | "none"
  periodEnd: string | null
  daysRemaining: number | null
  effectiveStatus: "active" | "expired" | "revoked" | "suspended" | "none"
  id: string | null
}

interface VendorApproval {
  id: string
  name: string
  email: string
  phoneNumber: string | null
  role: string
  isActive: boolean
  approvalStatus: "none" | "pending" | "approved" | "rejected"
  approvalRequestedAt: string | null
  approvalProcessedAt: string | null
  approvalProcessedBy: string | null
  rejectionReason: string | null
  points: Array<{
    id: string
    name: string
    district: string
    address: string
    phone: string | null
    brands: string[] | null
    formats: string[] | null
    deliveryEnabled: boolean
    deliveryFee: number
    exchangeEnabled: boolean
    gasSaleEnabled: boolean
    isActive: boolean
  }>
  promoAccess: PromoAccessInfo
  subscription: {
    status: string | null
    currentPeriodEnd: string | null
    currentPeriodStart: string | null
    activationSource: string | null
    lastPaymentReference: string | null
  } | null
}

const statusLabel = (status: string) => {
  switch (status) {
    case "pending": return "En attente"
    case "approved": return "Approuvé"
    case "rejected": return "Rejeté"
    case "none": return "Non demandé"
    default: return status
  }
}

const statusVariant = (status: string) => {
  switch (status) {
    case "approved": return "default"
    case "pending": return "outline"
    case "rejected": return "destructive"
    case "none": return "secondary"
    default: return "outline"
  }
}

const promoStatusLabel = (status: string) => {
  switch (status) {
    case "active": return "Accès promo actif"
    case "expired": return "Accès promo expiré"
    case "revoked": return "Accès promo révoqué"
    case "suspended": return "Accès promo suspendu"
    case "none": return "Aucun accès promo"
    default: return status
  }
}

const promoStatusVariant = (status: string) => {
  switch (status) {
    case "active": return "default"
    case "expired": return "outline"
    case "revoked": return "destructive"
    case "suspended": return "secondary"
    case "none": return "outline"
    default: return "outline"
  }
}

const promoStatusIcon = (status: string) => {
  switch (status) {
    case "active": return <ShieldCheck className="size-3.5 text-green-600" />
    case "expired": return <Clock className="size-3.5 text-amber-600" />
    case "revoked": return <ShieldAlert className="size-3.5 text-red-600" />
    case "suspended": return <ShieldOff className="size-3.5 text-gray-600" />
    case "none": return <ShieldOff className="size-3.5 text-muted-foreground" />
    default: return <ShieldOff className="size-3.5 text-muted-foreground" />
  }
}

export default function AdminVendeursPage() {
  const [filterStatus, setFilterStatus] = useState<string>("all")
  const [filterActivationSource, setFilterActivationSource] = useState<string>("all")
  const [searchQuery, setSearchQuery] = useState("")
  const debouncedSearch = useDebouncedValue(searchQuery, 300)
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState<TablePaginationData>({ page: 1, pageSize: 50, total: 0, totalPages: 1 })
  const [vendors, setVendors] = useState<VendorApproval[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState<Set<string>>(new Set())

  // Modal state for access management (promo or paid)
  const [promoModalOpen, setPromoModalOpen] = useState(false)
  const [promoAction, setPromoAction] = useState<"reactivate" | "extend" | "grant">("grant")
  const [accessType, setAccessType] = useState<"promo" | "paid">("promo")
  const [promoAccessId, setPromoAccessId] = useState<string>("")
  const [promoVendorId, setPromoVendorId] = useState<string>("")
  const [promoVendorName, setPromoVendorName] = useState<string>("")
  const [promoDuration, setPromoDuration] = useState(30)
  const [promoPeriodStart, setPromoPeriodStart] = useState<string>("")
  const [promoReason, setPromoReason] = useState<string>("")
  const [promoLoading, setPromoLoading] = useState(false)

  const handleOpenPromoAction = useCallback((action: "reactivate" | "extend" | "grant", vendorId: string, vendorName: string, promoAccessId?: string, initialType: "promo" | "paid" = "promo") => {
    setPromoAction(action)
    setAccessType(initialType)
    setPromoVendorId(vendorId)
    setPromoVendorName(vendorName)
    setPromoAccessId(promoAccessId || "")
    setPromoDuration(30)
    setPromoPeriodStart("")
    setPromoReason(
      action === "grant"
        ? (initialType === "paid" ? "Activation manuelle de l'abonnement paye" : "Nouvel acces promotionnel")
        : "Reactivation / prolongation de l'acces promotionnel"
    )
    setPromoModalOpen(true)
  }, [])

  const handlePromoAction = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!promoVendorId) {
      toast.error("Vendeur non sélectionné")
      return
    }
    setPromoLoading(true)
    try {
      let res: Response
      if (promoAction === "grant") {
        if (accessType === "paid") {
          res = await fetch(`/api/admin/vendors/${promoVendorId}/subscription`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type: "payment",
              months: Math.max(1, Math.round(promoDuration / 30)),
              durationDays: promoDuration,
              reason: promoReason || undefined,
            }),
          })
        } else {
          // Create new promo access
          res = await fetch("/api/admin/vendors/promo-access", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              vendorId: promoVendorId,
              durationDays: promoDuration,
              periodStart: promoPeriodStart || undefined,
              reason: promoReason || undefined,
            }),
          })
        }
      } else {
        // Reactivate or extend existing promo access
        if (!promoAccessId) {
          throw new Error("ID d'accès promotionnel manquant")
        }
        res = await fetch(`/api/admin/vendors/promo-access/${promoAccessId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: promoAction === "reactivate" ? "reactivate" : "extend",
            durationDays: promoDuration,
            periodStart: promoPeriodStart || undefined,
            reason: promoReason || undefined,
          }),
        })
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || `Echec de l'action: ${promoAction}`)
      }
      const actionLabels = { grant: "accorde", reactivate: "reactive", extend: "prolonge" }
      const typeLabel = accessType === "paid" && promoAction === "grant" ? "Abonnement paye" : "Acces promotionnel"
      toast.success(`${typeLabel} ${actionLabels[promoAction]}`)
      setPromoModalOpen(false)
      setPromoAction("grant")
      setAccessType("promo")
      setPromoAccessId("")
      setPromoVendorId("")
      setPromoVendorName("")
      setPromoDuration(30)
      setPromoPeriodStart("")
      setPromoReason("")
      // Reload vendors to update status
      const params = new URLSearchParams()
      params.set("page", String(page))
      params.set("pageSize", "50")
      if (debouncedSearch) params.set("search", debouncedSearch)
      if (filterStatus !== "all") params.set("status", filterStatus)
      const res2 = await fetch(`/api/admin/vendors/approvals?${params.toString()}`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
      if (res2.ok) {
        const data = await res2.json()
        setVendors(data.approvals ?? [])
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l'opération")
    } finally {
      setPromoLoading(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    async function loadVendors() {
      try {
        setLoading(true)
        const params = new URLSearchParams()
        params.set("page", String(page))
        params.set("pageSize", "50")
        if (debouncedSearch) params.set("search", debouncedSearch)
        if (filterStatus !== "all") params.set("status", filterStatus)

        const res = await fetch(`/api/admin/vendors/approvals?${params.toString()}`, {
          headers: { Accept: "application/json" },
          cache: "no-store",
        })
        if (!res.ok) throw new Error("Impossible de charger les vendeurs")
        const data = await res.json()
        if (!cancelled) {
          setVendors(data.approvals ?? [])
          setPagination(data.pagination ?? { page, pageSize: 50, total: 0, totalPages: 1 })
          setError(null)
        }
      } catch {
        if (!cancelled) setError("Impossible de charger les vendeurs")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadVendors()
    return () => {
      cancelled = true
    }
  }, [debouncedSearch, filterStatus, page])

  const filteredVendors = vendors.filter((v) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      return v.name.toLowerCase().includes(q) || v.email.toLowerCase().includes(q)
    }
    return true
  }).filter((v) => {
    if (filterStatus === "pending") return v.approvalStatus === "pending"
    if (filterStatus === "approved") return v.approvalStatus === "approved"
    if (filterStatus === "rejected") return v.approvalStatus === "rejected"
    if (filterStatus === "none") return v.approvalStatus === "none"
    return true
  }).filter((v) => {
    if (filterActivationSource === "payment") {
      return v.subscription?.activationSource === "payment" && v.subscription?.status === "active"
    }
    if (filterActivationSource === "promotion") {
      return v.promoAccess.effectiveStatus === "active"
    }
    if (filterActivationSource === "none") {
      return !v.subscription?.activationSource && v.promoAccess.effectiveStatus === "none"
    }
    return true
  })

  const updateApproval = async (id: string, action: "approve" | "reject") => {
    setSaving((prev) => new Set([...prev, id]))
    try {
      const res = await fetch(action === "approve"
        ? "/api/admin/vendors/approve"
        : "/api/admin/vendors/reject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vendorId: id }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || "Échec de l'opération")
      }
      setVendors((prev) =>
        prev.map((v) =>
          v.id === id
            ? { ...v, approvalStatus: action === "approve" ? "approved" : "rejected", approvalProcessedAt: new Date().toISOString() }
            : v
        )
      )
      toast.success(action === "approve" ? "Vendeur approuvé avec succès" : "Vendeur rejeté")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l'opération")
    } finally {
      setSaving((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    }
  }

  const togglePointStatus = async (pointId: string, currentActive: boolean) => {
    setSaving((prev) => new Set([...prev, pointId]))
    try {
      const res = await fetch(`/api/admin/points-de-vente/${pointId}/toggle`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !currentActive }),
      })
      if (!res.ok) throw new Error("Échec de la modification")
      setVendors((prev) =>
        prev.map((v) => ({
          ...v,
          points: v.points.map((p) =>
            p.id === pointId ? { ...p, isActive: !currentActive } : p
          ),
        }))
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la modification")
    } finally {
      setSaving((prev) => {
        const next = new Set(prev)
        next.delete(pointId)
        return next
      })
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Spinner size="lg" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">Gestion des vendeurs</h1>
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
          <CardTitle>Vendeurs inscrits</CardTitle>
          <CardDescription>
            Consultez et gérez les demandes d&apos;approbation des vendeurs et leurs dépôts
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                placeholder="Rechercher par nom ou email..."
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
                <SelectItem value="pending">En attente</SelectItem>
                <SelectItem value="approved">Approuvés</SelectItem>
                <SelectItem value="rejected">Rejetés</SelectItem>
                <SelectItem value="none">Non demandé</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterActivationSource} onValueChange={(value) => { setFilterActivationSource(value ?? "all"); setPage(1) }}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Toutes les origines" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes</SelectItem>
                <SelectItem value="payment">Payant</SelectItem>
                <SelectItem value="promotion">Offert (promotion)</SelectItem>
                <SelectItem value="none">Aucun abonnement</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted-foreground border-b">
                  <th className="text-left py-3 px-4">Vendeur</th>
                  <th className="text-left py-3 px-4">Email</th>
                  <th className="text-left py-3 px-4">Statut approbation</th>
                  <th className="text-left py-3 px-4">Origine d&apos;activation</th>
                  <th className="text-left py-3 px-4">Accès promo</th>
                  <th className="text-left py-3 px-4">Demandé le</th>
                  <th className="text-left py-3 px-4">Points de vente</th>
                  <th className="text-right py-3 px-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredVendors.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-muted-foreground">
                      Aucun vendeur trouvé
                    </td>
                  </tr>
                ) : (
                  filteredVendors.map((v) => {
                    const promo = v.promoAccess || { status: "none", periodEnd: null, daysRemaining: null, effectiveStatus: "none", id: null }
                    const isAdminBlocked = !v.isActive // Admin block takes priority
                    const showReactivate = promo.effectiveStatus === "expired" || promo.effectiveStatus === "revoked" || promo.effectiveStatus === "suspended"
                    const showExtend = promo.effectiveStatus === "active"
                    const showGrant = promo.effectiveStatus === "none"
                    return (
                      <tr key={v.id} className="border-b">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground">
                              <Store className="size-4" />
                            </div>
                            <div>
                              <p className="font-medium text-foreground">{v.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {v.role} • {v.points.length} point(s) de vente
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-muted-foreground">{v.email}</td>
                        <td className="py-3 px-4">
                          <Badge variant={statusVariant(v.approvalStatus)}>
                            {statusLabel(v.approvalStatus)}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          {(() => {
                            const sub = v.subscription
                            const promo = v.promoAccess
                            // Déterminer l'origine d&apos;activation
                            if (sub?.status === "active" && sub.activationSource === "payment") {
                              return (
                                <Badge variant="default" className="text-xs">
                                  Payant
                                </Badge>
                              )
                            }
                            if (promo.effectiveStatus === "active") {
                              return (
                                <Badge variant="outline" className="text-xs">
                                  Offert
                                </Badge>
                              )
                            }
                            if (sub?.activationSource === "payment" || promo.effectiveStatus !== "none") {
                              return (
                                <Badge variant="secondary" className="text-xs">
                                  Inactif
                                </Badge>
                              )
                            }
                            return (
                              <Badge variant="outline" className="text-xs">
                                Aucun
                              </Badge>
                            )
                          })()}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            {promoStatusIcon(promo.effectiveStatus)}
                            <div className="flex flex-col">
                              <span className="font-medium text-xs">{promoStatusLabel(promo.effectiveStatus)}</span>
                              {promo.periodEnd && (
                                <span className="text-xs text-muted-foreground">
                                  {promo.effectiveStatus === "active"
                                    ? `Expire le ${new Date(promo.periodEnd).toLocaleDateString("fr-FR")} (${promo.daysRemaining ?? 0} j)`
                                    : promo.effectiveStatus === "expired" || promo.effectiveStatus === "revoked" || promo.effectiveStatus === "suspended"
                                      ? `Expiré le ${new Date(promo.periodEnd).toLocaleDateString("fr-FR")}`
                                      : `Terminé le ${new Date(promo.periodEnd).toLocaleDateString("fr-FR")}`}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-muted-foreground text-xs">
                          {v.approvalRequestedAt
                            ? new Date(v.approvalRequestedAt).toLocaleDateString("fr-FR", {
                              day: "2-digit", month: "2-digit", year: "numeric",
                            })
                            : "—"}
                        </td>
                        <td className="py-3 px-4 text-muted-foreground">
                          {v.points.map((p) => p.name).join(", ") || "—"}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center gap-2 justify-end">
                            {/* Approval actions */}
                            {v.approvalStatus === "pending" ? (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => updateApproval(v.id, "approve")}
                                  disabled={saving.has(v.id)}
                                >
                                  {saving.has(v.id) ? <Loader2 className="size-4" /> : <ShieldCheck className="size-4" />}
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => updateApproval(v.id, "reject")}
                                  disabled={saving.has(v.id)}
                                >
                                  {saving.has(v.id) ? <Loader2 className="size-4" /> : <ShieldAlert className="size-4" />}
                                </Button>
                              </>
                            ) : (
                              <Button variant="outline" size="sm" disabled>
                                Déjà traité
                              </Button>
                            )}
                            {/* Access actions */}
                            {isAdminBlocked ? (
                              <Badge variant="destructive" className="text-xs">
                                Bloque admin
                              </Badge>
                            ) : (
                              <>
                                {showReactivate ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleOpenPromoAction("reactivate", v.id, v.name, promo.id || undefined, "promo")}
                                    disabled={saving.has(v.id) || promoLoading}
                                  >
                                    {promoLoading && promoAccessId === promo.id ? <Loader2 className="size-4" /> : <RotateCw className="size-3.5 mr-1" />}
                                    {promo.effectiveStatus === "expired" ? "Reactiver promo" : "Activer promo"}
                                  </Button>
                                ) : showExtend ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleOpenPromoAction("extend", v.id, v.name, promo.id || undefined, "promo")}
                                    disabled={saving.has(v.id) || promoLoading}
                                  >
                                    <Zap className="size-3.5 mr-1" /> Prolonger promo
                                  </Button>
                                ) : showGrant ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleOpenPromoAction("grant", v.id, v.name, undefined, "promo")}
                                    disabled={saving.has(v.id) || promoLoading}
                                  >
                                    <Shield className="size-3.5 mr-1" /> Accorder promo
                                  </Button>
                                ) : null}
                                {(!v.subscription || v.subscription.status !== "active" || v.subscription.activationSource !== "payment") && (
                                  <Button
                                    variant="default"
                                    size="sm"
                                    onClick={() => handleOpenPromoAction("grant", v.id, v.name, undefined, "paid")}
                                    disabled={saving.has(v.id) || promoLoading}
                                  >
                                    <CheckCircle2 className="size-3.5 mr-1" /> Activer paye
                                  </Button>
                                )}
                              </>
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

      {/* Détails des points de vente par vendeur */}
      <section className="mt-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Points de vente (dépôts)</h2>
          <Link href="/dashboard/admin/points-de-vente">
            <Button variant="outline" size="sm">Gérer tous les dépôts</Button>
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredVendors.flatMap((v) =>
            v.points.map((p) => (
              <Card key={p.id} className="shadow-sm border border-border">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <p className="font-medium text-foreground">{p.name}</p>
                      <p className="text-xs text-muted-foreground">{p.district}</p>
                      <p className="text-xs text-muted-foreground">{p.address}</p>
                      {p.phone && (
                        <p className="text-xs text-muted-foreground mt-1">{p.phone}</p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-1">
                        {(p.brands || []).map((b) => (
                          <span key={b} className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground">
                            {b}
                          </span>
                        ))}
                        {(p.formats || []).map((f) => (
                          <span key={f} className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground">
                            {f}
                          </span>
                        ))}
                      </div>
                      <div className="mt-2 flex items-center gap-2 text-xs">
                        <Badge variant={p.isActive ? "default" : "secondary"}>
                          {p.isActive ? "Actif" : "Suspendu"}
                        </Badge>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => togglePointStatus(p.id, p.isActive)}
                          disabled={saving.has(p.id)}
                        >
                          {p.isActive ? "Suspendre" : "Réactiver"}
                        </Button>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-medium text-foreground">
                        {v.name}
                      </p>
                      <p className="text-xs text-muted-foreground">{v.email}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </section>

      {/* Modal de gestion des acces (promo ou paye) */}
      <Dialog open={promoModalOpen} onOpenChange={setPromoModalOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>
              {promoVendorName
                ? promoAction === "grant"
                  ? (accessType === "paid" ? `Activer abonnement paye - ${promoVendorName}` : `Accorder acces promo - ${promoVendorName}`)
                  : promoAction === "reactivate"
                    ? `Reactiver acces promo - ${promoVendorName}`
                    : `Prolonger acces promo - ${promoVendorName}`
                : "Gestion des acces"}
            </DialogTitle>
            <DialogDescription>
              {promoAction === "grant"
                ? (accessType === "paid"
                  ? `Activer manuellement l'abonnement paye pour ${promoVendorName}. Le vendeur verra le message d'abonnement paye actif.`
                  : `Accorder un nouvel acces promotionnel a ${promoVendorName}. Le vendeur verra le message d'acces promotionnel.`)
                : promoAction === "reactivate"
                  ? `Reactiver l'acces promotionnel pour ${promoVendorName}.`
                  : `Prolonger l'acces promotionnel actif pour ${promoVendorName}.`}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePromoAction}>
            <div className="grid gap-4 py-4">
              {promoAction === "grant" && (
                <div>
                  <Label htmlFor="accessType">Type d'acces *</Label>
                  <Select value={accessType} onValueChange={(value) => {
                    const next = (value === "paid" ? "paid" : "promo") as "promo" | "paid"
                    setAccessType(next)
                    setPromoReason(next === "paid" ? "Activation manuelle abonnement paye" : "Nouvel acces promotionnel")
                  }}>
                    <SelectTrigger id="accessType">
                      <SelectValue placeholder="Choisir le type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="promo">Acces promo (offert)</SelectItem>
                      <SelectItem value="paid">Abonnement paye (valide manuellement)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div>
                <Label htmlFor="promoDuration">Duree (jours) *</Label>
                <Input
                  id="promoDuration"
                  type="number"
                  min="1"
                  max="365"
                  value={promoDuration}
                  onChange={(e) => setPromoDuration(Number(e.target.value) || 30)}
                  required
                />
              </div>
              <div>
                <Label htmlFor="promoStartDate">Date de début (optionnel)</Label>
                <Input
                  id="promoStartDate"
                  type="datetime-local"
                  value={promoPeriodStart}
                  onChange={(e) => setPromoPeriodStart(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="promoReason">Motif (optionnel)</Label>
                <Textarea
                  id="promoReason"
                  value={promoReason}
                  onChange={(e) => setPromoReason(e.target.value)}
                  placeholder="Note interne pour l'administrateur..."
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPromoModalOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={promoLoading}>
                {promoLoading ? <Loader2 className="size-4 mr-2 animate-spin" /> : <ShieldCheck className="size-4 mr-2" />}
                {promoAction === "grant"
                  ? (accessType === "paid" ? "Activer l'abonnement paye" : "Accorder l'acces promo")
                  : promoAction === "reactivate"
                    ? "Reactiver l'acces promo"
                    : "Prolonger l'acces promo"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
