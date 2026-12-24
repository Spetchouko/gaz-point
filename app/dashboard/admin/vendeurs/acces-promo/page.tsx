"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import { Search, Store, Clock, ShieldCheck, ShieldAlert, Loader2, Plus, XCircle, Calendar, UserCheck, UserX, AlertTriangle, Pencil, Minus, RefreshCw, Trash2 } from "lucide-react"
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
  status: "active" | "suspended" | "revoked" | "expired"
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
  daysRemaining: number | null
  effectiveStatus: string
}

interface VendorOption {
  id: string
  name: string
  email: string
}

const statusLabel = (status: string) => {
  switch (status) {
    case "active": return "Actif"
    case "suspended": return "Suspendu"
    case "revoked": return "Révoqué"
    case "expired": return "Expiré"
    default: return status
  }
}

const statusVariant = (status: string) => {
  switch (status) {
    case "active": return "default"
    case "suspended": return "secondary"
    case "revoked": return "destructive"
    case "expired": return "outline"
    default: return "outline"
  }
}

const getDaysRemaining = (periodEnd: string | null, status: string): number | null => {
  if (!periodEnd) return null
  const endDate = new Date(periodEnd)
  const now = new Date()
  const diffMs = endDate.getTime() - now.getTime()
  if (diffMs <= 0) return 0
  if (status === "active" || status === "suspended") {
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24))
  }
  return null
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
  const [vendors, setVendors] = useState<VendorOption[]>([])
  const [vendorsLoading, setVendorsLoading] = useState(false)
  const [grantLoading, setGrantLoading] = useState(false)

  // ===== Offre promotionnelle globale =====
  const [globalOffer, setGlobalOffer] = useState<{
    id: string
    title: string
    isActive: boolean
    startAt: string
    endAt: string
    durationDays: number
    isCurrentlyActive: boolean
    beneficiaries: number
  } | null>(null)
  const [globalOfferLoading, setGlobalOfferLoading] = useState(true)
  const [globalOfferSaving, setGlobalOfferSaving] = useState(false)
  const [globalOfferForm, setGlobalOfferForm] = useState({
    title: "",
    startAt: "",
    durationDays: 30,
    isActive: false,
  })
  const [beneficiaries, setBeneficiaries] = useState<Array<{
    id: string
    vendorId: string
    vendorName: string
    vendorEmail: string
    status: string
    periodStart: string
    periodEnd: string
    durationDays: number
    createdAt: string
  }>>([])
  const [beneficiariesLoading, setBeneficiariesLoading] = useState(false)

  // Modal de configuration de l&apos;offre globale
  const [globalOfferModalOpen, setGlobalOfferModalOpen] = useState(false)

  // Chargement de l&apos;offre globale et de ses bénéficiaires
  useEffect(() => {
    let cancelled = false
    async function loadGlobalOffer() {
      try {
        setGlobalOfferLoading(true)
        const res = await fetch("/api/admin/promo-offer?activeOnly=false", {
          headers: { Accept: "application/json" },
          cache: "no-store",
        })
        if (!res.ok) throw new Error("Impossible de charger l&apos;offre globale")
        const data = await res.json()
        if (!cancelled) {
          setGlobalOffer(data.currentOffer ?? null)
          if (data.currentOffer) {
            loadBeneficiaries(data.currentOffer.id)
          }
          setGlobalOfferForm({
            title: data.currentOffer?.title ?? "",
            startAt: data.currentOffer?.startAt ?? "",
            durationDays: data.currentOffer?.durationDays ?? 30,
            isActive: data.currentOffer?.isActive ?? false,
          })
        }
      } catch {
        if (!cancelled) setGlobalOffer(null)
      } finally {
        if (!cancelled) setGlobalOfferLoading(false)
      }
    }
    async function loadBeneficiaries(offerId: string) {
      try {
        setBeneficiariesLoading(true)
        const res = await fetch(
          `/api/admin/vendors/promo-access?page=1&pageSize=200`,
          {
            headers: { Accept: "application/json" },
            cache: "no-store",
          }
        )
        if (!res.ok) throw new Error("Impossible de charger les bénéficiaires")
        const data = await res.json()
        const list = (data.promoAccess ?? []).filter(
          (p: { source: string; offerId: string | null }) =>
            p.source === "global" && p.offerId === offerId
        )
        if (!cancelled) setBeneficiaries(list)
      } catch {
        if (!cancelled) setBeneficiaries([])
      } finally {
        if (!cancelled) setBeneficiariesLoading(false)
      }
    }
    loadGlobalOffer()
    return () => { cancelled = true }
  }, [])

  // Modal state for granting new access
  const [modalOpen, setModalOpen] = useState(false)
  const [editingVendorId, setEditingVendorId] = useState<string>("")
  const [editingDuration, setEditingDuration] = useState(30)
  const [editingPeriodStart, setEditingPeriodStart] = useState<string>("")
  const [editingReason, setEditingReason] = useState<string>("")

  // Modal state for editing existing access
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [selectedAccess, setSelectedAccess] = useState<PromoAccess | null>(null)
  const [editDuration, setEditDuration] = useState(30)
  const [editPeriodStart, setEditPeriodStart] = useState<string>("")
  const [editReason, setEditReason] = useState<string>("")

  // Confirmation dialog for revocation
  const [revokeConfirmOpen, setRevokeConfirmOpen] = useState(false)
  const [revokeTargetId, setRevokeTargetId] = useState<string | null>(null)

  // Confirmation dialog for deletion
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)
  const [deleteTargetName, setDeleteTargetName] = useState<string>("")

  // Reactivation modal state
  const [reactivateModalOpen, setReactivateModalOpen] = useState(false)
  const [reactivateAccessId, setReactivateAccessId] = useState<string>("")
  const [reactivateVendorName, setReactivateVendorName] = useState<string>("")
  const [reactivateDuration, setReactivateDuration] = useState(30)
  const [reactivatePeriodStart, setReactivatePeriodStart] = useState<string>("")
  const [reactivateReason, setReactivateReason] = useState<string>("")
  const [reactivateLoading, setReactivateLoading] = useState(false)

  // Load promo access
  const [reloadTick, setReloadTick] = useState(0)
  const reloadPromoAccess = () => setReloadTick((t) => t + 1)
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
  }, [debouncedSearch, filterStatus, page, reloadTick])

  // Load ALL vendors for the selector (not just pending approvals)
  useEffect(() => {
    let cancelled = false
    async function loadVendors() {
      try {
        setVendorsLoading(true)
        const res = await fetch("/api/admin/vendors/list?limit=200", {
          headers: { Accept: "application/json" },
          cache: "no-store",
        })
        if (!res.ok) {
          console.warn("[vendeurs/acces-promo] Impossible de charger les vendeurs:", res.status)
          if (!cancelled) setVendors([])
          return
        }
        const data = await res.json()
        if (!cancelled) {
          setVendors((data.vendors ?? []).map((v: { id: string; name: string; email: string }) => ({
            id: v.id,
            name: v.name,
            email: v.email,
          })))
        }
      } catch (err) {
        console.warn("[vendeurs/acces-promo] Erreur lors du chargement des vendeurs:", err)
        if (!cancelled) setVendors([])
      } finally {
        if (!cancelled) setVendorsLoading(false)
      }
    }
    loadVendors()
    return () => { cancelled = true }
  }, [])

  const handleRevoke = async (id: string) => {
    setRevokeTargetId(id)
    setRevokeConfirmOpen(true)
  }

  const executeRevoke = async (id: string) => {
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
      reloadPromoAccess()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la révocation")
    } finally {
      setRevokeConfirmOpen(false)
      setRevokeTargetId(null)
      setSaving((prev) => { const next = new Set(prev); next.delete(id); return next })
    }
  }

  const handleDelete = async (id: string) => {
    setSaving((prev) => new Set([...prev, id]))
    try {
      const res = await fetch(`/api/admin/vendors/promo-access/${id}`, {
        method: "DELETE",
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || "Échec de la suppression")
      }
      setPromoAccess((prev) => prev.filter((p) => p.id !== id))
      toast.success("Accès promotionnel supprimé définitivement")
      reloadPromoAccess()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la suppression")
    } finally {
      setDeleteConfirmOpen(false)
      setDeleteTargetId(null)
      setDeleteTargetName("")
      setSaving((prev) => { const next = new Set(prev); next.delete(id); return next })
    }
  }

  const handleOpenReactivate = useCallback((accessId: string, vendorName: string) => {
    setReactivateAccessId(accessId)
    setReactivateVendorName(vendorName)
    setReactivateDuration(30)
    setReactivatePeriodStart("")
    setReactivateReason("Réactivation de l&apos;accès promotionnel")
    setReactivateModalOpen(true)
  }, [])

  const handleReactivate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!reactivateAccessId) {
      toast.error("Accès non sélectionné")
      return
    }
    setReactivateLoading(true)
    try {
      const res = await fetch(`/api/admin/vendors/promo-access/${reactivateAccessId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reactivate",
          durationDays: reactivateDuration,
          periodStart: reactivatePeriodStart || undefined,
          reason: reactivateReason || undefined,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || "Échec de la réactivation")
      }
      toast.success("Accès promotionnel réactivé")
      setReactivateModalOpen(false)
      setReactivateAccessId("")
      setReactivateVendorName("")
      setReactivateDuration(30)
      setReactivatePeriodStart("")
      setReactivateReason("")
      reloadPromoAccess()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la réactivation")
    } finally {
      setReactivateLoading(false)
    }
  }

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingVendorId) {
      toast.error("Veuillez sélectionner un vendeur")
      return
    }
    setGrantLoading(true)
    try {
      const res = await fetch("/api/admin/vendors/promo-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorId: editingVendorId,
          durationDays: editingDuration,
          periodStart: editingPeriodStart || undefined,
          reason: editingReason || undefined,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || "Impossible d&apos;accorder l&apos;accès")
      }
      toast.success("Accès promotionnel accordé")
      setModalOpen(false)
      setEditingVendorId("")
      setEditingDuration(30)
      setEditingPeriodStart("")
      setEditingReason("")
      reloadPromoAccess()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l&apos;opération")
    } finally {
      setGrantLoading(false)
    }
  }

  // ===== Handlers offre globale =====
  const handleSaveGlobalOffer = async (e: React.FormEvent) => {
    e.preventDefault()
    setGlobalOfferSaving(true)
    try {
      const body: {
        title: string
        isActive: boolean
        startAt: string
        durationDays: number
        id?: string
      } = {
        title: globalOfferForm.title.trim(),
        isActive: globalOfferForm.isActive,
        startAt: globalOfferForm.startAt,
        durationDays: globalOfferForm.durationDays,
      }
      if (globalOffer) body.id = globalOffer.id

      const res = await fetch("/api/admin/promo-offer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || "Impossible d&apos;enregistrer l&apos;offre globale")
      }
      const data = await res.json()
      toast.success(
        data.created
          ? "Offre promotionnelle globale créée"
          : "Offre promotionnelle globale mise à jour"
      )
      setGlobalOfferForm((prev) => ({
        ...prev,
        startAt: data.offer.startAt,
        durationDays: data.offer.durationDays,
        isActive: data.offer.isActive,
      }))
      // Recharger l&apos;état global
      const res2 = await fetch("/api/admin/promo-offer?activeOnly=false", {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
      if (res2.ok) {
        const d2 = await res2.json()
        setGlobalOffer({
          ...d2.currentOffer,
          beneficiaries: d2.currentOffer ? beneficiaries.length : 0,
        })
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l&apos;opération")
    } finally {
      setGlobalOfferSaving(false)
    }
  }

  const handleToggleGlobalOffer = async () => {
    if (!globalOffer) return
    setGlobalOfferSaving(true)
    try {
      const res = await fetch("/api/admin/promo-offer", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          offerId: globalOffer.id,
          isActive: !globalOffer.isActive,
        }),
      })
      if (!res.ok) throw new Error("Impossible de modifier l&apos;offre globale")
      setGlobalOffer((prev) =>
        prev ? { ...prev!, isActive: !prev.isActive } : null
      )
      setGlobalOfferForm((prev) => ({ ...prev, isActive: !prev.isActive }))
      toast.success(
        !globalOffer.isActive ? "Offre activée" : "Offre désactivée"
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l&apos;opération")
    } finally {
      setGlobalOfferSaving(false)
    }
  }

  const formatDate = (dateString: string) => {
    return format(new Date(dateString), "dd/MM/yyyy HH:mm", { locale: fr })
  }

  const formatDateShort = (dateString: string) => {
    return format(new Date(dateString), "dd/MM/yyyy", { locale: fr })
  }

  const filteredPromoAccess = filterStatus === "all"
    ? promoAccess
    : filterStatus === "active"
      ? promoAccess.filter((p) => p.effectiveStatus === "active")
      : filterStatus === "revoked"
        ? promoAccess.filter((p) => p.status === "revoked")
        : filterStatus === "expired"
          ? promoAccess.filter((p) => p.effectiveStatus === "expired")
          : promoAccess.filter((p) => p.status === "suspended")

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedAccess) return
    setSaving((prev) => new Set([...prev, selectedAccess.id]))
    try {
      const res = await fetch(`/api/admin/vendors/promo-access/${selectedAccess.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          durationDays: editDuration,
          periodStart: editPeriodStart || undefined,
          reason: editReason || undefined,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || "Échec de la modification")
      }
      toast.success("Modifications sauvegardées")
      setEditModalOpen(false)
      setSelectedAccess(null)
      setEditDuration(30)
      setEditPeriodStart("")
      setEditReason("")
      reloadPromoAccess()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la modification")
    } finally {
      setSaving((prev) => { const next = new Set(prev); next.delete(selectedAccess!.id); return next })
    }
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
        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogTrigger>
            <Button variant="default">
              <Plus className="size-4 mr-2" />
              Nouvel accès
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Accorder un accès promotionnel</DialogTitle>
              <DialogDescription>
                Le vendeur bénéficiera d&apos;un accès gratuit au dashboard pendant la durée définie.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleGrant}>
              <div className="grid gap-4 py-4">
                <div>
                  <Label htmlFor="vendor">Vendeur *</Label>
                  <Select value={editingVendorId} onValueChange={(value) => setEditingVendorId(value ?? "")} required>
                    <SelectTrigger>
                      <SelectValue placeholder="Sélectionner un vendeur" />
                    </SelectTrigger>
                    <SelectContent>
                      {vendorsLoading ? (
                        <SelectItem value="" disabled>Chargement...</SelectItem>
                      ) : (
                        vendors.length === 0 ? (
                          <SelectItem value="" disabled>Aucun vendeur trouvé</SelectItem>
                        ) : (
                          vendors.map((v) => (
                            <SelectItem key={v.id} value={v.id}>
                              <span>{v.name}</span>
                              <span className="text-xs text-muted-foreground">{v.email}</span>
                            </SelectItem>
                          ))
                        )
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
                      value={editingDuration}
                      onChange={(e) => setEditingDuration(Number(e.target.value) || 30)}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="startDate">Date de début (optionnel)</Label>
                    <Input
                      id="startDate"
                      type="datetime-local"
                      value={editingPeriodStart}
                      onChange={(e) => setEditingPeriodStart(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor="reason">Motif (optionnel)</Label>
                  <Textarea
                    id="reason"
                    value={editingReason}
                    onChange={(e) => setEditingReason(e.target.value)}
                    placeholder="Note interne pour l&apos;administrateur..."
                    rows={3}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Annuler
                </Button>
                <Button type="submit" disabled={grantLoading}>
                  {grantLoading ? <Loader2 className="size-4 mr-2 animate-spin" /> : <ShieldCheck className="size-4 mr-2" />}
                  Accorder l&apos;accès
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* ===== Offre promotionnelle globale ===== */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle>Offre promotionnelle globale</CardTitle>
          <CardDescription>
            Appliquée automatiquement à chaque nouveau vendeur quand elle est active.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {globalOfferLoading ? (
            <div className="flex items-center gap-2 py-4">
              <Loader2 className="size-4 animate-spin" />
              <span className="text-sm">Chargement de l&apos;offre globale...</span>
            </div>
          ) : globalOffer ? (
            <>
              <div className="grid gap-4 sm:grid-cols-4">
                <div>
                  <p className="text-xs text-muted-foreground">État</p>
                  <Badge variant={globalOffer.isCurrentlyActive ? "default" : "secondary"}>
                    {globalOffer.isCurrentlyActive ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Bénéficiaires</p>
                  <p className="font-medium">{globalOffer.beneficiaries}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Durée</p>
                  <p className="font-medium">{globalOffer.durationDays} jour(s)</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Période</p>
                  <p className="font-medium text-xs">
                    {formatDateShort(globalOffer.startAt)} →{" "}
                    {formatDateShort(globalOffer.endAt)}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <Button
                    onClick={handleToggleGlobalOffer}
                    disabled={globalOfferSaving}
                    variant={globalOffer.isActive ? "destructive" : "default"}
                  >
                    {globalOfferSaving ? (
                      <Loader2 className="size-3 mr-2 animate-spin" />
                    ) : null}
                    {globalOffer.isActive ? "Désactiver l&apos;offre" : "Activer l&apos;offre"}
                  </Button>
                </div>
                <div>
                  <Button onClick={() => setGlobalOfferModalOpen(true)} variant="outline">
                    Modifier la configuration
                  </Button>
                </div>
              </div>

              <div className="border-t pt-4">
                <p className="text-xs text-muted-foreground font-semibold mb-2">
                  Bénéficiaires de l&apos;offre globale
                </p>
                {beneficiariesLoading ? (
                  <div className="py-4 text-center text-muted-foreground">Chargement...</div>
                ) : beneficiaries.length === 0 ? (
                  <p className="text-center text-muted-foreground py-4">
                    Aucun vendeur n&apos;a encore reçu cet accès via l&apos;offre globale.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-muted-foreground border-b">
                          <th className="text-left py-2 px-3">Vendeur</th>
                          <th className="text-left py-2 px-3">Statut</th>
                          <th className="text-left py-2 px-3">Période</th>
                          <th className="text-right py-2 px-3">Créé le</th>
                        </tr>
                      </thead>
                      <tbody>
                        {beneficiaries.map((b) => (
                          <tr key={b.id} className="border-b">
                            <td className="py-2 px-3">
                              <p className="font-medium">{b.vendorName}</p>
                              <p className="text-xs text-muted-foreground">
                                {b.vendorEmail}
                              </p>
                            </td>
                            <td className="py-2 px-3">
                              <Badge variant={b.status === "active" ? "default" : "outline"}>
                                {b.status}
                              </Badge>
                            </td>
                            <td className="py-2 px-3 text-muted-foreground text-xs">
                              {formatDateShort(b.periodStart)} →{" "}
                              {formatDateShort(b.periodEnd)}
                            </td>
                            <td className="py-2 px-3 text-muted-foreground text-xs">
                              {formatDateShort(b.createdAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="bg-muted rounded-lg p-6 text-center">
              <p className="text-sm text-muted-foreground">
                Aucune offre promotionnelle globale configurée.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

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
                <SelectItem value="suspended">Suspendus</SelectItem>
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
        {filteredPromoAccess.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-muted-foreground">
                    Aucun accès promotionnel trouvé
                  </td>
                </tr>
              ) : (
                filteredPromoAccess.map((p) => {
                  const currentStatus = p.effectiveStatus
                  const daysRemaining = getDaysRemaining(p.periodEnd, p.status)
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
                        {(currentStatus === "active" || currentStatus === "suspended") ? (
                          <span className="font-medium text-primary">{daysRemaining ?? 0} j</span>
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
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditDuration(p.durationDays)
                              setEditPeriodStart(p.periodStart)
                              setEditReason(p.reason ?? "")
                              setSelectedAccess(p)
                              setEditModalOpen(true)
                            }}
                            disabled={saving.has(p.id)}
                          >
                            {selectedAccess?.id === p.id ? "Gérer" : "Actions"}
                          </Button>
                          {p.status === "active" && !p.isExpired ? (
                            <>
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={() => handleRevoke(p.id)}
                                className="ml-2"
                                disabled={saving.has(p.id) || revokeTargetId !== null}
                              >
                                Révoquer
                              </Button>
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={() => {
                                  setDeleteTargetId(p.id)
                                  setDeleteTargetName(p.vendorName)
                                  setDeleteConfirmOpen(true)
                                }}
                                className="ml-2"
                                disabled={saving.has(p.id) || deleteTargetId !== null}
                              >
                                Supprimer
                              </Button>
                            </>
                          ) : (
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => {
                                setDeleteTargetId(p.id)
                                setDeleteTargetName(p.vendorName)
                                setDeleteConfirmOpen(true)
                              }}
                              className="ml-2"
                              disabled={saving.has(p.id) || deleteTargetId !== null}
                            >
                              Supprimer
                            </Button>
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

      {/* Modal de gestion des accès (édition) */}
      {selectedAccess && (
        <Dialog open={editModalOpen} onOpenChange={(open) => { if (!open) setSelectedAccess(null); setEditModalOpen(open) }}>
          <DialogContent className="sm:max-w-[600px]">
            <DialogHeader>
              <DialogTitle>
                {selectedAccess.status === "active" && !selectedAccess.isExpired
                  ? "Gérer l&apos;accès promotionnel"
                  : "Visualiser l&apos;accès"
                }
              </DialogTitle>
              <DialogDescription>
                Gestion de l&apos;accès pour {selectedAccess.vendorName}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleEditSave}>
              <div className="grid gap-4 py-4">
                <div>
                  <Label htmlFor="vendor">Vendeur *</Label>
                  <Select value={selectedAccess.vendorId} disabled>
                    <SelectTrigger>
                      <SelectValue placeholder={selectedAccess.vendorName} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem key={selectedAccess.vendorId} value={selectedAccess.vendorId}>
                        <div className="flex items-center gap-2">
                          <span>{selectedAccess.vendorName}</span>
                          <span className="text-xs text-muted-foreground">{selectedAccess.vendorEmail}</span>
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="editDuration">Durée (jours) *</Label>
                    <Input
                      id="editDuration"
                      type="number"
                      min="1"
                      max="365"
                      value={editDuration}
                      onChange={(e) => setEditDuration(Number(e.target.value) || 30)}
                      required
                      disabled={selectedAccess.status === "revoked" || selectedAccess.status === "expired"}
                    />
                  </div>
                  <div>
                    <Label htmlFor="editStartDate">Date de début *</Label>
                    <Input
                      id="editStartDate"
                      type="datetime-local"
                      value={editPeriodStart}
                      onChange={(e) => setEditPeriodStart(e.target.value)}
                      required
                      disabled={selectedAccess.status === "revoked" || selectedAccess.status === "expired"}
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor="editReason">Motif (optionnel)</Label>
                  <Textarea
                    id="editReason"
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="Note interne pour l&apos;administrateur..."
                    rows={3}
                  />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setEditModalOpen(false)}>
                    Annuler
                  </Button>
                  <Button type="submit" disabled={saving.has(selectedAccess.id) || selectedAccess.status === "revoked" || selectedAccess.status === "expired"}>
                    {saving.has(selectedAccess.id) ? <Loader2 className="size-4 mr-2 animate-spin" /> : <ShieldCheck className="size-4 mr-2" />}
                    Enregistrer
                  </Button>
                </DialogFooter>
              </div>
            </form>
            <DialogFooter>
              <p className="text-xs text-muted-foreground mt-2">Actions rapides :</p>
              <div className="grid gap-2">
                {selectedAccess.status === "active" && !selectedAccess.isExpired ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditDuration(editDuration + 30)}
                      disabled={saving.has(selectedAccess.id)}
                      className="text-xs w-full">
                      <Plus className="size-3 mr-1" /> Prolonger de 30j
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const newDuration = prompt("Nouvelle durée en jours :")
                        if (newDuration && !isNaN(Number(newDuration)) && Number(newDuration) > 0) {
                          setEditDuration(Number(newDuration))
                        }
                      }}
                      disabled={saving.has(selectedAccess.id)}
                      className="text-xs w-full">
                      <Pencil className="size-3 mr-1" /> Modifier la durée
                    </Button>
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => {
                        setEditDuration(0)
                        setEditPeriodStart("")
                        setEditReason("Suspension temporaire")
                        // Soumettre avec action suspend
                        const res = fetch(`/api/admin/vendors/promo-access/${selectedAccess.id}`, {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "suspend" }),
                        }).then(async (r) => {
                          if (!r.ok) throw new Error("Échec de la suspension")
                          toast.success("Accès suspendu")
                          setEditModalOpen(false)
                          setSelectedAccess(null)
                          reloadPromoAccess()
                        }).catch((err) => toast.error(err instanceof Error ? err.message : "Échec de la suspension"))
                      }}
                      disabled={saving.has(selectedAccess.id)}
                      className="text-xs w-full">
                      <Minus className="size-3 mr-1" /> Suspendre l&apos;accès
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => handleRevoke(selectedAccess.id)}
                      disabled={saving.has(selectedAccess.id)}
                      className="text-xs w-full">
                      <Trash2 className="size-3 mr-1" /> Révoquer
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => handleOpenReactivate(selectedAccess.id, selectedAccess.vendorName)}
                    disabled={saving.has(selectedAccess.id) || reactivateLoading}
                    className="text-xs w-full">
                    {reactivateLoading && reactivateAccessId === selectedAccess.id ? <Loader2 className="size-3 mr-1 animate-spin" /> : <RefreshCw className="size-3 mr-1" />}
                    Réactiver l&apos;accès
                  </Button>
                )}
              </div>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Dialog de confirmation de révocation */}
      <Dialog open={revokeConfirmOpen} onOpenChange={setRevokeConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmer la révocation</DialogTitle>
            <DialogDescription>
              Êtes-vous sûr de vouloir révoquer cet accès promotionnel ? Le vendeur perdra immédiatement l&apos;accès aux fonctionnalités du dashboard s&apos;il ne dispose pas d&apos;un abonnement payé actif.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRevokeConfirmOpen(false)}>
              Annuler
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (revokeTargetId) {
                  executeRevoke(revokeTargetId)
                }
              }}
              disabled={saving.has(revokeTargetId!)}
            >
              Confirmer la révocation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog de confirmation de suppression */}
      <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmer la suppression</DialogTitle>
            <DialogDescription>
              Êtes-vous sûr de vouloir supprimer définitivement l&apos;accès promotionnel
              de <strong>{deleteTargetName}</strong> ? Cette action est irréversible.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteConfirmOpen(false)}>
              Annuler
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (deleteTargetId) {
                  handleDelete(deleteTargetId)
                }
              }}
              disabled={saving.has(deleteTargetId!)}
            >
              Confirmer la suppression
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de réactivation d&apos;accès promotionnel */}
      <Dialog open={reactivateModalOpen} onOpenChange={setReactivateModalOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>
              {reactivateVendorName ? `Réactiver l&apos;accès promo - ${reactivateVendorName}` : "Réactiver l&apos;accès promotionnel"}
            </DialogTitle>
            <DialogDescription>
              Définir la durée du nouvel accès promotionnel.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReactivate}>
            <div className="grid gap-4 py-4">
              <div>
                <Label htmlFor="reactivateDuration">Durée (jours) *</Label>
                <Input
                  id="reactivateDuration"
                  type="number"
                  min="1"
                  max="365"
                  value={reactivateDuration}
                  onChange={(e) => setReactivateDuration(Number(e.target.value) || 30)}
                  required
                />
              </div>
              <div>
                <Label htmlFor="reactivateStartDate">Date de début (optionnel)</Label>
                <Input
                  id="reactivateStartDate"
                  type="datetime-local"
                  value={reactivatePeriodStart}
                  onChange={(e) => setReactivatePeriodStart(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="reactivateReason">Motif (optionnel)</Label>
                <Textarea
                  id="reactivateReason"
                  value={reactivateReason}
                  onChange={(e) => setReactivateReason(e.target.value)}
                  placeholder="Note interne pour l&apos;administrateur..."
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReactivateModalOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={reactivateLoading}>
                {reactivateLoading ? <Loader2 className="size-4 mr-2 animate-spin" /> : <ShieldCheck className="size-4 mr-2" />}
                Réactiver l&apos;accès
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {/* Modal de configuration de l&apos;offre promotionnelle globale */}
      <Dialog open={globalOfferModalOpen} onOpenChange={setGlobalOfferModalOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>
              {globalOffer ? "Modifier l&apos;offre globale" : "Créer l&apos;offre globale"}
            </DialogTitle>
            <DialogDescription>
              Configurez l&apos;offre promotionnelle appliquée automatiquement aux nouveaux vendeurs.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveGlobalOffer}>
            <div className="grid gap-4 py-4">
              <div>
                <Label htmlFor="globalOfferTitle">Libellé de l&apos;offre *</Label>
                <Input
                  id="globalOfferTitle"
                  value={globalOfferForm.title}
                  onChange={(e) => setGlobalOfferForm((p) => ({ ...p, title: e.target.value }))}
                  required
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <Label htmlFor="globalOfferStart">Date et heure de début *</Label>
                  <Input
                    id="globalOfferStart"
                    type="datetime-local"
                    value={globalOfferForm.startAt}
                    onChange={(e) =>
                      setGlobalOfferForm((p) => ({ ...p, startAt: e.target.value }))
                    }
                    required
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Heure en UTC (affichage Cameroun côté dashboard)
                  </p>
                </div>
                <div>
                  <Label htmlFor="globalOfferDuration">Durée (jours) *</Label>
                  <Input
                    id="globalOfferDuration"
                    type="number"
                    min="1"
                    max="365"
                    value={globalOfferForm.durationDays}
                    onChange={(e) =>
                      setGlobalOfferForm((p) => ({
                        ...p,
                        durationDays: Number(e.target.value) || 30,
                      }))
                    }
                    required
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="globalOfferActive"
                  type="checkbox"
                  checked={globalOfferForm.isActive}
                  onChange={(e) =>
                    setGlobalOfferForm((p) => ({ ...p, isActive: e.target.checked }))
                  }
                  className="rounded h-4 w-4 border-border bg-transparent text-primary"
                />
                <Label htmlFor="globalOfferActive">
                  Offre active (appliquée aux nouvelles inscriptions)
                </Label>
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setGlobalOfferModalOpen(false)}
              >
                Annuler
              </Button>
              <Button type="submit" disabled={globalOfferSaving}>
                {globalOfferSaving ? (
                  <Loader2 className="size-4 mr-2 animate-spin" />
                ) : (
                  <ShieldCheck className="size-4 mr-2" />
                )}
                {globalOffer ? "Enregistrer" : "Créer l&apos;offre"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
