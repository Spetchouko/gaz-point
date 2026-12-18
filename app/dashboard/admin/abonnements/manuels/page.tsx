"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import dynamic from "next/dynamic"
import {
  Search,
  Store,
  AlertCircle,
  ArrowLeft,
  Loader2,
  MoreHorizontal,
  ShieldCheck,
  ShieldAlert,
  ShieldUser,
  Info,
  Download,
  Trash,
  Check,
} from "lucide-react"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import { useDebouncedValue } from "@/lib/use-debounced-value"
import { TablePagination, type TablePaginationData } from "@/app/_components/dashboard/admin/table-pagination"
import { format } from "date-fns"
import { fr } from "date-fns/locale"

const RejectModal = dynamic(
  () => import("./_components/RejectModal").then((mod) => mod.RejectModal),
  { loading: () => null, ssr: false }
)

const InfoModal = dynamic(
  () => import("./_components/InfoModal").then((mod) => mod.InfoModal),
  { loading: () => null, ssr: false }
)

const DetailModal = dynamic(
  () => import("./_components/DetailModal").then((mod) => mod.DetailModal),
  { loading: () => null, ssr: false }
)

const DeleteConfirmationModal = dynamic(
  () =>
    import("./_components/DeleteConfirmationModal").then(
      (mod) => mod.DeleteConfirmationModal
    ),
  { loading: () => null, ssr: false }
)

interface ManualSubscriptionRequest {
  id: string
  vendorId: string
  vendorName: string
  businessName: string | null
  vendorEmail: string
  vendorPhone: string | null
  amount: number
  currency: string
  durationDays: number
  mobileMoneyNumber: string
  mobileMoneyOperator: string
  beneficiaryName: string | null
  subscriptionType: string | null
  amountPaid: number | null
  paymentOperator: string | null
  senderPhone: string | null
  transactionReference: string | null
  paymentDateTime: string | null
  proofOfPaymentUrl: string | null
  whatsappRedirectedAt: string | null
  whatsappSendDeclaredAt: string | null
  whatsappSendDeclaredBy: string | null
  adminConfirmedReceiptAt: string | null
  adminConfirmedReceiptBy: string | null
  additionalInfoRequestedAt: string | null
  additionalInfoRequestedBy: string | null
  additionalInfoRequestedNote: string | null
  status: "pending" | "approved" | "rejected" | "expired"
  submittedAt: string
  reviewedAt: string | null
  reviewedBy: string | null
  rejectionReason: string | null
  subscriptionId: string | null
}

interface WhatsAppEvent {
  id: string
  eventType: string
  actorId: string | null
  actorName: string | null
  actorRole: string | null
  details: Record<string, unknown> | null
  createdAt: string
}

interface ManualSubscriptionPageStats {
  total: number
  pending: number
  approved: number
  rejected: number
  expired: number
}

const statusLabel = (status: string) => {
  switch (status) {
    case "pending": return "En attente"
    case "approved": return "Validé"
    case "rejected": return "Refusé"
    case "expired": return "Expiré"
    default: return status
  }
}

const statusVariant = (status: string) => {
  switch (status) {
    case "approved": return "default"
    case "pending": return "outline"
    case "rejected": return "destructive"
    case "expired": return "secondary"
    default: return "outline"
  }
}

const operatorLabel = (operator: string) => {
  return operator === "MTN" ? "MTN MoMo" : "Orange Money"
}

const operatorVariant = (operator: string) => {
  return operator === "MTN" ? "bg-yellow-100 text-yellow-800" : "bg-orange-100 text-orange-800"
}

const formatDate = (dateString: string | null) => {
  if (!dateString) return "—"
  return format(new Date(dateString), "dd/MM/yyyy HH:mm", { locale: fr })
}

const formatDateShort = (dateString: string | null) => {
  if (!dateString) return "—"
  return format(new Date(dateString), "dd/MM/yyyy", { locale: fr })
}

const formatAmount = (amount: number, currency = "XAF") => {
  return `${amount.toLocaleString("fr-FR")} ${currency}`
}

export default function AdminManualSubscriptionsPage() {
  const [filterStatus, setFilterStatus] = useState<string>("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [operatorFilter, setOperatorFilter] = useState<string>("all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const debouncedSearch = useDebouncedValue(searchQuery, 300)
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState<TablePaginationData>({ page: 1, pageSize: 20, total: 0, totalPages: 1 })
  const [requests, setRequests] = useState<ManualSubscriptionRequest[]>([])
  const [loadingStats, setLoadingStats] = useState(true)
  const [loadingRequests, setLoadingRequests] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState<Set<string>>(new Set())
  const [stats, setStats] = useState<ManualSubscriptionPageStats>({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    expired: 0,
  })

  // --- Selection state ---
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [globalSelected, setGlobalSelected] = useState(false)

  // --- Modales (chargées à la demande) ---
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState("")
  const [rejectModalOpen, setRejectModalOpen] = useState(false)

  const [infoTargetId, setInfoTargetId] = useState<string | null>(null)
  const [infoNote, setInfoNote] = useState("")
  const [infoModalOpen, setInfoModalOpen] = useState(false)

  // --- Suppression state ---
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)
  const [deleteTargetLabel, setDeleteTargetLabel] = useState("")
  const [deleteTargetStatus, setDeleteTargetStatus] = useState("")
  const [deleteTargetAmount, setDeleteTargetAmount] = useState("")
  const [deleteTargetVendor, setDeleteTargetVendor] = useState("")
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deleting, setDeleting] = useState<Set<string>>(new Set())

  const [selectedRequest, setSelectedRequest] = useState<ManualSubscriptionRequest | null>(null)
  const [events, setEvents] = useState<WhatsAppEvent[]>([])
  const [eventsLoading, setEventsLoading] = useState(false)
  const [detailModalOpen, setDetailModalOpen] = useState(false)

  // --- Export state ---
  const [isExporting, setIsExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const handleExport = async (format: "csv" | "excel", selectedOnly: boolean) => {
    setIsExporting(true)
    setExportError(null)

    // When exporting selected items, we need to find the actual request objects
    const requestsToExport = selectedOnly
      ? requests.filter((r) => selectedIds.has(r.id))
      : requests

    if (format === "csv") {
      const csvRows = []

      // Header
      csvRows.push([
        "ID",
        "Nom du vendeur",
        "Email",
        "Téléphone",
        "Montant",
        "Devise",
        "Opérateur de paiement",
        "Réf. transaction",
        "Date soumission",
        "Statut",
        "Date validation",
        "Date rejection",
      ])

      // Rows
      for (const r of requestsToExport) {
        const row = [
          r.id,
          r.businessName || r.vendorName || "",
          r.vendorEmail || "",
          r.vendorPhone || "",
          formatAmount(r.amount, r.currency),
          r.currency || "",
          r.paymentOperator || "",
          r.transactionReference || "",
          formatDateShort(r.submittedAt),
          statusLabel(r.status),
          r.reviewedAt ? formatDate(r.reviewedAt) : "",
          r.rejectionReason || "",
        ]
        csvRows.push(row)
      }

      const csvContent = csvRows
        .map((row) => row.map((cell) => `"${cell}"`.replace(/,/g, "")).join(","))
        .join("\n")

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `demandes_abonnement_${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      URL.revokeObjectURL(url)
    } else if (format === "excel") {
      // For Excel, generate CSV with .xlsx extension
      // In a full implementation, would use a library like xlsx
      const csvContent = await new Promise<string>((resolve) => {
        // Generate CSV content inline
        const csvRows = []
        csvRows.push([
          "ID",
          "Nom du vendeur",
          "Email",
          "Téléphone",
          "Montant",
          "Devise",
          "Opérateur de paiement",
          "Réf. transaction",
          "Date soumission",
          "Statut",
          "Date validation",
          "Date rejection",
        ])

        for (const r of requestsToExport) {
          const row = [
            r.id,
            r.businessName || r.vendorName || "",
            r.vendorEmail || "",
            r.vendorPhone || "",
            formatAmount(r.amount, r.currency),
            r.currency || "",
            r.paymentOperator || "",
            r.transactionReference || "",
            formatDateShort(r.submittedAt),
            statusLabel(r.status),
            r.reviewedAt ? formatDate(r.reviewedAt) : "",
            r.rejectionReason || "",
          ]
          csvRows.push(row)
        }

        resolve(
          csvRows
            .map((row) => row.map((cell) => `"${cell}"`.replace(/,/g, "")).join(","))
            .join("\n")
        )
      })

      const blob = new Blob([csvContent], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `demandes_abonnement_${new Date().toISOString().slice(0, 10)}.xlsx`
      a.click()
      URL.revokeObjectURL(url)
    }
  }

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const toggleGlobal = () => {
    setGlobalSelected((prev) => {
      const next = !prev
      if (next) {
        setSelectedIds(new Set(requests.map((r) => r.id)))
      } else {
        setSelectedIds(new Set())
      }
      return next
    })
  }

  const getSelectedCount = () => selectedIds.size

  const handleGlobalSelectChange = (checked: boolean) => {
    setGlobalSelected(checked)
    if (checked) {
      setSelectedIds(new Set(requests.map((r) => r.id)))
    } else {
      setSelectedIds(new Set())
    }
  }

  const loadStats = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/subscriptions/manual/stats", {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
      if (res.ok) {
        const data = await res.json()
        setStats(data)
      }
    } catch {
      // Ignore stats errors
    } finally {
      setLoadingStats(false)
    }
  }, [])

  const loadRequests = useCallback(async () => {
    try {
      setLoadingRequests(true)
      const params = new URLSearchParams()
      params.set("page", String(page))
      params.set("pageSize", "20")
      if (debouncedSearch) params.set("search", debouncedSearch)
      if (filterStatus !== "all") params.set("status", filterStatus)
      if (operatorFilter !== "all") params.set("operator", operatorFilter)
      if (dateFrom) params.set("dateFrom", dateFrom)
      if (dateTo) params.set("dateTo", dateTo)

      const res = await fetch(`/api/admin/subscriptions/manual?${params.toString()}`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
      if (!res.ok) throw new Error("Impossible de charger les demandes")
      const data = await res.json()

      setRequests(data.requests ?? [])
      setPagination(data.pagination ?? { page, pageSize: 20, total: 0, totalPages: 1 })
      setError(null)
    } catch {
      setError("Impossible de charger les demandes")
    } finally {
      setLoadingRequests(false)
    }
  }, [debouncedSearch, filterStatus, operatorFilter, dateFrom, dateTo, page])

  // Chargement initial parallélisé : stats + requêtes (une seule fois au montage)
  useEffect(() => {
    const loadData = async () => {
      await loadStats()
      await loadRequests()
    }
    void loadData()
  }, [loadStats, loadRequests])

  const handleApprove = async (id: string) => {
    setSaving((prev) => new Set([...prev, id]))
    try {
      const res = await fetch("/api/admin/subscriptions/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId: id, action: "approve" }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || "Échec de la validation")
      }
      setRequests((prev) =>
        prev.map((r) =>
          r.id === id ? { ...r, status: "approved", reviewedAt: new Date().toISOString() } : r
        )
      )
      setStats((prev) => ({
        ...prev,
        pending: Math.max(0, prev.pending - 1),
        approved: prev.approved + 1,
      }))
      await loadStats()
      toast.success("Demande validée avec succès")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la validation")
    } finally {
      setSaving((prev) => { const next = new Set(prev); next.delete(id); return next })
    }
  }

  const handleRejectOpen = (id: string) => {
    setRejectTargetId(id)
    setRejectReason("")
    setRejectModalOpen(true)
  }

  const handleRejectConfirm = async () => {
    if (!rejectTargetId || !rejectReason.trim()) {
      toast.error("Un motif de refus est obligatoire")
      return
    }
    setSaving((prev) => new Set([...prev, rejectTargetId!]))
    try {
      const res = await fetch("/api/admin/subscriptions/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId: rejectTargetId, action: "reject", reason: rejectReason.trim() }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || "Échec du refus")
      }
      setRequests((prev) =>
        prev.map((r) =>
          r.id === rejectTargetId ? { ...r, status: "rejected", reviewedAt: new Date().toISOString(), rejectionReason: rejectReason.trim() } : r
        )
      )
      setStats((prev) => ({
        ...prev,
        pending: Math.max(0, prev.pending - 1),
        rejected: prev.rejected + 1,
      }))
      await loadStats()
      toast.success("Demande refusée")
      setRejectModalOpen(false)
      setRejectTargetId(null)
      setRejectReason("")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec du refus")
    } finally {
      setSaving((prev) => { const next = new Set(prev); next.delete(rejectTargetId!); return next })
    }
  }

  const handleConfirmReceipt = async (id: string) => {
    setSaving((prev) => new Set([...prev, id]))
    try {
      const res = await fetch(`/api/admin/subscriptions/manual/${id}/confirm-receipt`, {
        method: "POST",
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || "Échec de la confirmation")
      }
      toast.success("Réception WhatsApp confirmée")
      await loadStats()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la confirmation")
    } finally {
      setSaving((prev) => { const next = new Set(prev); next.delete(id); return next })
    }
  }

  const handleRequestInfoOpen = (id: string) => {
    setInfoTargetId(id)
    setInfoNote("")
    setInfoModalOpen(true)
  }

  const handleRequestInfoConfirm = async () => {
    if (!infoTargetId || !infoNote.trim()) {
      toast.error("Un motif est obligatoire")
      return
    }
    setSaving((prev) => new Set([...prev, infoTargetId!]))
    try {
      const res = await fetch(`/api/admin/subscriptions/manual/${infoTargetId}/request-info`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: infoNote.trim() }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || "Échec de la demande d'informations")
      }
      toast.success("Demande d'informations envoyée")
      await loadStats()
      setInfoModalOpen(false)
      setInfoTargetId(null)
      setInfoNote("")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la demande d'informations")
    } finally {
      setSaving((prev) => { const next = new Set(prev); next.delete(infoTargetId!); return next })
    }
  }

  const handleBatchDelete = async () => {
    if (selectedIds.size === 0) return
    const count = selectedIds.size
    // Prendre le premier sélectionné pour la confirmation individuelle
    const firstId = selectedIds.values().next().value
    if (!firstId) return
    const firstRequest = requests.find((r) => r.id === firstId)
    if (!firstRequest) return

    setDeleteTargetId(firstId)
    setDeleteTargetLabel(firstId.slice(0, 8))
    setDeleteTargetStatus(firstRequest.status)
    setDeleteTargetAmount(formatAmount(firstRequest.amount, firstRequest.currency))
    setDeleteTargetVendor(firstRequest.businessName || firstRequest.vendorName)
    setDeleteModalOpen(true)
    setSelectedIds(new Set())
    setGlobalSelected(false)
  }

  const handleDelete = async (id: string) => {
    setDeleting((prev) => new Set([...prev, id]))
    try {
      const res = await fetch(`/api/admin/subscriptions/manual/${id}/delete`, {
        method: "DELETE",
        headers: { Accept: "application/json" },
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || "Échec de la suppression")
      }
      setRequests((prev) => prev.filter((r) => r.id !== id))
      await loadStats()
      toast.success("Demande supprimée avec succès")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la suppression")
    } finally {
      setDeleting((prev) => { const next = new Set(prev); next.delete(id); return next })
    }
  }

  const openDetail = async (request: ManualSubscriptionRequest) => {
    setSelectedRequest(request)
    setEvents([])
    setEventsLoading(true)
    try {
      const res = await fetch(`/api/admin/subscriptions/manual/${request.id}`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
      if (res.ok) {
        const data = await res.json()
        setEvents(data.events ?? [])
      }
    } catch {
      // Ignore event load errors
    } finally {
      setEventsLoading(false)
    }
    setDetailModalOpen(true)
  }

  if (loadingStats || loadingRequests) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Loader2 className="size-8 animate-spin text-primary" />
        <p className="mt-3 text-sm text-muted-foreground">Chargement des demandes…</p>
      </div>
    )
  }

  const selectedCount = selectedIds.size

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Demandes d&rsquo;abonnement manuel</h1>
          <p className="text-muted-foreground mt-1">
            Gérez les demandes de paiement par dépôt Mobile Money avec validation WhatsApp
          </p>
        </div>
        <Link href="/dashboard/admin">
          <Button variant="outline">
            <ArrowLeft className="size-4 mr-2" /> Retour
          </Button>
        </Link>
      </div>

      {/* Stats cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total demandes</CardTitle>
            <Badge variant="outline">{stats.total}</Badge>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{stats.total}</p>
            <p className="text-xs text-muted-foreground">Toutes les demandes reçues</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">En attente</CardTitle>
            <Badge variant="outline">{stats.pending}</Badge>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-amber-700">{stats.pending}</p>
            <p className="text-xs text-muted-foreground">À traiter par l&rsquo;admin</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Paiements validés</CardTitle>
            <Badge variant="default">{stats.approved}</Badge>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-emerald-700">{stats.approved}</p>
            <p className="text-xs text-muted-foreground">Abonnements activés</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Demandes rejetées</CardTitle>
            <Badge variant="destructive">{stats.rejected}</Badge>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-destructive">{stats.rejected}</p>
            <p className="text-xs text-muted-foreground">Refusés par l&rsquo;admin</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Expirées</CardTitle>
            <Badge variant="secondary">{stats.expired}</Badge>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-muted-foreground">{stats.expired}</p>
            <p className="text-xs text-muted-foreground">Demandes expirées</p>
          </CardContent>
        </Card>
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
          <CardTitle>Demandes reçues</CardTitle>
          <CardDescription>
            Liste des demandes d&rsquo;abonnement soumises par les vendeurs via paiement manuel
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                placeholder="Rechercher par vendeur, email, téléphone, ID..."
                value={searchQuery}
                onChange={(e) => { 
                  setSearchQuery(e.target.value)
                  setPage(1)
                  setSelectedIds(new Set())
                  setGlobalSelected(false)
                }}
                className="pl-10"
              />
            </div>
            <Select value={filterStatus} onValueChange={(value) => { 
              setFilterStatus(value ?? "all")
              setPage(1)
              setSelectedIds(new Set())
              setGlobalSelected(false)
            }}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Tous les statuts" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous</SelectItem>
                <SelectItem value="pending">En attente</SelectItem>
                <SelectItem value="approved">Validés</SelectItem>
                <SelectItem value="rejected">Refusés</SelectItem>
                <SelectItem value="expired">Expirés</SelectItem>
              </SelectContent>
            </Select>
            <Select value={operatorFilter} onValueChange={(value) => { 
              setOperatorFilter(value ?? "all")
              setPage(1)
              setSelectedIds(new Set())
              setGlobalSelected(false)
            }}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Tous opérateurs" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous opérateurs</SelectItem>
                <SelectItem value="MTN">MTN MoMo</SelectItem>
                <SelectItem value="ORANGE">Orange Money</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex gap-2">
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} placeholder="Du" className="w-32" />
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} placeholder="Au" className="w-32" />
            </div>
          </div>

          {/* Selection toolbar - shown when items are selected */}
          {selectedCount > 0 && (
            <div className="flex flex-col sm:flex-row gap-2 mt-3 sm:mt-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => toggleGlobal()}
                disabled={globalSelected}
                className="flex-1"
              >
                <Check className="size-3.5 mr-1" /> Déselectionner tout
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => handleBatchDelete()}
                disabled={selectedCount === 0}
                className="flex-1"
              >
                <Trash className="size-3.5 mr-1" /> Supprimer la sélection
                <span className="ml-2">{selectedCount} {selectedCount > 1 ? "demandes" : "demande"}</span>
              </Button>
            </div>
          )}

          {/* Export buttons */}
          <div className="flex gap-2 mt-3 sm:mt-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport("csv", false)}
              disabled={isExporting}
              className="flex-1"
            >
              <Download className="size-3.5 mr-1" /> CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport("excel", false)}
              disabled={isExporting}
              className="flex-1"
            >
              <Download className="size-3.5 mr-1" /> Excel
            </Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted-foreground border-b">
                  <th className="text-left py-3 px-4">
                    <div className="flex items-center">
                      <Input
                        type="checkbox"
                        checked={globalSelected}
                        onChange={(e) => { handleGlobalSelectChange(e.target.checked)}}
                        className="size-4 mr-2"
                        aria-label="Sélectionner toutes les demandes"
                      /> Sélectionner toutes
                    </div>
                  </th>
                  <th className="text-left py-3 px-4">Vendeur</th>
                  <th className="text-left py-3 px-4">Email / Téléphone</th>
                  <th className="text-left py-3 px-4">Montant / Opérateur</th>
                  <th className="text-left py-3 px-4">Réf. transaction</th>
                  <th className="text-left py-3 px-4">Soumis le</th>
                  <th className="text-left py-3 px-4">Échéance</th>
                  <th className="text-left py-3 px-4">Statut</th>
                  <th className="text-right py-3 px-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-muted-foreground">
                      Aucune demande trouvée
                    </td>
                  </tr>
                ) : (
                  requests.map((r) => {
                    const isSelected = selectedIds.has(r.id)
                    return (
                      <tr key={r.id} className="border-b hover:bg-muted/30">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground">
                              <Store className="size-4" />
                            </div>
                            <div>
                              <p className="font-medium text-foreground">{r.businessName || r.vendorName}</p>
                              <p className="text-xs text-muted-foreground">ID: {r.vendorId.slice(0, 8)}...</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1">
                            <p>{r.vendorEmail}</p>
                            {r.vendorPhone && <p className="text-xs">{r.vendorPhone}</p>}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div>
                            <p className="font-medium text-foreground">{formatAmount(r.amount, r.currency)}</p>
                            <Badge variant="outline" className={cn(operatorVariant(r.mobileMoneyOperator), "text-xs")}>
                              {operatorLabel(r.mobileMoneyOperator)}
                            </Badge>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-muted-foreground text-xs">
                          {r.transactionReference || "—"}
                        </td>
                        <td className="py-3 px-4 text-muted-foreground text-xs">
                          {formatDateShort(r.submittedAt)}
                        </td>
                        <td className="py-3 px-4 text-muted-foreground text-xs">
                          {r.status === "approved" && r.reviewedAt
                            ? formatDateShort(r.reviewedAt)
                            : "—"}
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant={statusVariant(r.status)}>
                            {statusLabel(r.status)}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center gap-2 justify-end">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openDetail(r)}
                              disabled={saving.has(r.id)}
                            >
                              <MoreHorizontal className="size-4" />
                            </Button>
                            {r.status === "pending" ? (
                              <>
                                <Button
                                  variant="default"
                                  size="sm"
                                  onClick={() => handleApprove(r.id)}
                                  disabled={saving.has(r.id)}
                                  className="gap-1"
                                >
                                  {saving.has(r.id) ? <Loader2 className="size-4" /> : <ShieldCheck className="size-4" />}
                                  Valider
                                </Button>
                                <Button
                                  variant="destructive"
                                  size="sm"
                                  onClick={() => handleRejectOpen(r.id)}
                                  disabled={saving.has(r.id)}
                                  className="gap-1"
                                >
                                  {saving.has(r.id) ? <Loader2 className="size-4" /> : <ShieldAlert className="size-4" />}
                                  Refuser
                                </Button>
                                {!r.adminConfirmedReceiptAt && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleConfirmReceipt(r.id)}
                                    disabled={saving.has(r.id)}
                                    className="gap-1"
                                  >
                                    <ShieldUser className="size-4" />
                                    Confirmer réception
                                  </Button>
                                )}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleRequestInfoOpen(r.id)}
                                  disabled={saving.has(r.id)}
                                  className="gap-1"
                                >
                                  <Info className="size-4" />
                                  Infos complémentaires
                                </Button>
                                <Button
                                  variant="destructive"
                                  size="sm"
                                  onClick={() => {
                                    setDeleteTargetId(r.id)
                                    setDeleteTargetLabel(r.id.slice(0, 8))
                                    setDeleteTargetStatus(r.status)
                                    setDeleteTargetAmount(
                                      formatAmount(r.amount, r.currency)
                                    )
                                    setDeleteTargetVendor(
                                      r.businessName || r.vendorName
                                    )
                                    setDeleteModalOpen(true)
                                  }}
                                  disabled={saving.has(r.id)}
                                  className="gap-1"
                                >
                                  <Trash className="size-4" />
                                  Supprimer
                                </Button>
                              </>
                            ) : (
                              <>
                                <Button variant="outline" size="sm" disabled>
                                  Déjà traité
                                </Button>
                                <Button
                                  variant="destructive"
                                  size="sm"
                                  onClick={() => {
                                    setDeleteTargetId(r.id)
                                    setDeleteTargetLabel(r.id.slice(0, 8))
                                    setDeleteTargetStatus(r.status)
                                    setDeleteTargetAmount(
                                      formatAmount(r.amount, r.currency)
                                    )
                                    setDeleteTargetVendor(
                                      r.businessName || r.vendorName
                                    )
                                    setDeleteModalOpen(true)
                                  }}
                                  disabled={saving.has(r.id)}
                                  className="gap-1"
                                >
                                  <Trash className="size-4" />
                                  Supprimer
                                </Button>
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

          {/* Pagination */}
          <TablePagination pagination={pagination} onPageChange={setPage} />

          {/* Selection count info */}
          {selectedCount > 0 && (
            <p className="text-xs text-muted-foreground mt-2">
              {selectedCount} demande{selectedCount > 1 ? "s" : ""} sélectionnée{selectedCount > 1 ? "" : "e"}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Suppression individuelle depuis le tableau */}
      <DeleteConfirmationModal
        open={deleteModalOpen}
        onOpenChange={setDeleteModalOpen}
        targetId={deleteTargetId}
        targetLabel={deleteTargetLabel}
        targetStatus={deleteTargetStatus}
        targetAmount={deleteTargetAmount}
        targetVendor={deleteTargetVendor}
        onConfirm={handleDelete}
        deleting={deleting.has(deleteTargetId ?? "")}
      />
    </div>
  )
}
