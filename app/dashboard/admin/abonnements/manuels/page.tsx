"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import { Search, Store, AlertCircle, ArrowLeft, CheckCircle2, Clock, ShieldCheck, ShieldAlert, Loader2, XCircle, MoreHorizontal, MessageSquare, CreditCard, FileText, RefreshCw, Eye, Phone, ShieldUser, Info } from "lucide-react"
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import { useDebouncedValue } from "@/lib/use-debounced-value"
import { TablePagination, type TablePaginationData } from "@/app/_components/dashboard/admin/table-pagination"
import { format } from "date-fns"
import { fr } from "date-fns/locale"

interface ManualSubscriptionRequest {
  id: string
  vendorId: string
  vendorName: string
  vendorEmail: string
  vendorPhone: string | null
  amount: number
  currency: string
  durationDays: number
  mobileMoneyNumber: string
  mobileMoneyOperator: string
  beneficiaryName: string | null
  whatsappNumber: string
  businessName: string | null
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
  details: any
  createdAt: string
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
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState<Set<string>>(new Set())
  const [stats, setStats] = useState<{ total: number; pending: number; approved: number; rejected: number; expired: number }>({ total: 0, pending: 0, approved: 0, rejected: 0, expired: 0 })

  // Modal state for rejection
  const [rejectModalOpen, setRejectModalOpen] = useState(false)
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState("")

  // Modal state for viewing details
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [selectedRequest, setSelectedRequest] = useState<ManualSubscriptionRequest | null>(null)
  const [events, setEvents] = useState<WhatsAppEvent[]>([])
  const [eventsLoading, setEventsLoading] = useState(false)

  // Modal state for requesting additional info
  const [infoModalOpen, setInfoModalOpen] = useState(false)
  const [infoTargetId, setInfoTargetId] = useState<string | null>(null)
  const [infoNote, setInfoNote] = useState("")

  const [reloadTick, setReloadTick] = useState(0)
  const reloadRequests = () => setReloadTick((t) => t + 1)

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
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadRequests() {
      try {
        setLoading(true)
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
        if (!cancelled) {
          setRequests(data.requests ?? [])
          setPagination(data.pagination ?? { page, pageSize: 20, total: 0, totalPages: 1 })
          setError(null)
        }
      } catch {
        if (!cancelled) setError("Impossible de charger les demandes")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadRequests()
    void loadStats()
    return () => { cancelled = true }
  }, [debouncedSearch, filterStatus, operatorFilter, dateFrom, dateTo, page, reloadTick])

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
      toast.success("Demande validée avec succès")
      reloadRequests()
      void loadStats()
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
      toast.success("Demande refusée")
      setRejectModalOpen(false)
      setRejectTargetId(null)
      setRejectReason("")
      reloadRequests()
      void loadStats()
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
      reloadRequests()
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
      setInfoModalOpen(false)
      setInfoTargetId(null)
      setInfoNote("")
      reloadRequests()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la demande d'informations")
    } finally {
      setSaving((prev) => { const next = new Set(prev); next.delete(infoTargetId!); return next })
    }
  }

  const openDetail = async (request: ManualSubscriptionRequest) => {
    setSelectedRequest(request)
    setEvents([])
    setEventsLoading(true)
    setDetailModalOpen(true)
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
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Loader2 className="size-8 animate-spin text-primary" />
        <p className="mt-3 text-sm text-muted-foreground">Chargement des demandes…</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Demandes d'abonnement manuel</h1>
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
            <p className="text-xs text-muted-foreground">À traiter par l'admin</p>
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
            <p className="text-xs text-muted-foreground">Refusés par l'admin</p>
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
            Liste des demandes d'abonnement soumises par les vendeurs via paiement manuel
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                placeholder="Rechercher par vendeur, email, téléphone, ID..."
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
                <SelectItem value="approved">Validés</SelectItem>
                <SelectItem value="rejected">Refusés</SelectItem>
                <SelectItem value="expired">Expirés</SelectItem>
              </SelectContent>
            </Select>
            <Select value={operatorFilter} onValueChange={(value) => { setOperatorFilter(value ?? "all"); setPage(1) }}>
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

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted-foreground border-b">
                  <th className="text-left py-3 px-4">Vendeur</th>
                  <th className="text-left py-3 px-4">Email / Téléphone</th>
                  <th className="text-left py-3 px-4">Montant / Opérateur</th>
                  <th className="text-left py-3 px-4">Réf. transaction</th>
                  <th className="text-left py-3 px-4">Soumis le</th>
                  <th className="text-left py-3 px-4">Statut</th>
                  <th className="text-right py-3 px-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-muted-foreground">
                      Aucune demande trouvée
                    </td>
                  </tr>
                ) : (
                  requests.map((r) => (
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
                      <td className="py-3 px-4 text-muted-foreground">
                        <p>{r.vendorEmail}</p>
                        {r.vendorPhone && <p className="text-xs">{r.vendorPhone}</p>}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-foreground">{formatAmount(r.amount, r.currency)}</p>
                        <Badge variant="outline" className={cn(operatorVariant(r.mobileMoneyOperator), "text-xs")}>
                          {operatorLabel(r.mobileMoneyOperator)}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-muted-foreground text-xs">
                        {r.transactionReference || "—"}
                      </td>
                      <td className="py-3 px-4 text-muted-foreground text-xs">
                        {formatDateShort(r.submittedAt)}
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
                            </>
                          ) : (
                            <Button variant="outline" size="sm" disabled>
                              Déjà traité
                            </Button>
                          )}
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

      {/* Detail Modal */}
      {selectedRequest && (
        <Dialog open={detailModalOpen} onOpenChange={(open) => { if (!open) setSelectedRequest(null); setDetailModalOpen(open) }}>
          <DialogContent className="sm:max-w-[800px]">
            <DialogHeader>
              <DialogTitle>Détails de la demande</DialogTitle>
              <DialogDescription>
                Demande d'abonnement manuel pour {selectedRequest.vendorName}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label className="text-xs text-muted-foreground">Vendeur</Label>
                  <p className="font-medium">{selectedRequest.vendorName}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Nom commercial</Label>
                  <p>{selectedRequest.businessName || "—"}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Email</Label>
                  <p>{selectedRequest.vendorEmail}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Téléphone</Label>
                  <p>{selectedRequest.vendorPhone || "—"}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">ID Vendeur</Label>
                  <p className="font-mono text-xs">{selectedRequest.vendorId}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Type d'abonnement</Label>
                  <p>{selectedRequest.subscriptionType || "—"}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Montant demandé</Label>
                  <p className="font-medium">{formatAmount(selectedRequest.amount, selectedRequest.currency)}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Montant payé</Label>
                  <p>{selectedRequest.amountPaid ? formatAmount(selectedRequest.amountPaid) : "—"}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Opérateur bénéficiaire</Label>
                  <Badge variant="outline" className={cn(operatorVariant(selectedRequest.mobileMoneyOperator))}>
                    {operatorLabel(selectedRequest.mobileMoneyOperator)}
                  </Badge>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Opérateur de paiement</Label>
                  <p>{selectedRequest.paymentOperator || "—"}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Numéro expéditeur</Label>
                  <p className="font-mono text-sm">{selectedRequest.senderPhone || "—"}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Référence de transaction</Label>
                  <p className="font-mono text-sm">{selectedRequest.transactionReference || "—"}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Date et heure du paiement</Label>
                  <p>{formatDate(selectedRequest.paymentDateTime)}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Justificatif de paiement</Label>
                  {selectedRequest.proofOfPaymentUrl ? (
                    <Button variant="outline" size="sm" onClick={() => window.open(selectedRequest.proofOfPaymentUrl, "_blank")}>
                      <FileText className="size-3.5 mr-1" /> Voir le justificatif
                    </Button>
                  ) : (
                    <p className="text-xs text-muted-foreground">Aucun justificatif</p>
                  )}
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Numéro WhatsApp vendeur</Label>
                  <p className="font-mono text-sm">{selectedRequest.whatsappNumber}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Soumis le</Label>
                  <p>{formatDate(selectedRequest.submittedAt)}</p>
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-xs text-muted-foreground">Redirection WhatsApp</Label>
                  <p>{selectedRequest.whatsappRedirectedAt ? formatDate(selectedRequest.whatsappRedirectedAt) : "—"}</p>
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-xs text-muted-foreground">Envoi WhatsApp déclaré</Label>
                  <p>{selectedRequest.whatsappSendDeclaredAt ? formatDate(selectedRequest.whatsappSendDeclaredAt) : "—"}</p>
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-xs text-muted-foreground">Réception confirmée par admin</Label>
                  <p>{selectedRequest.adminConfirmedReceiptAt ? formatDate(selectedRequest.adminConfirmedReceiptAt) : "—"}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Statut</Label>
                  <Badge variant={statusVariant(selectedRequest.status)}>
                    {statusLabel(selectedRequest.status)}
                  </Badge>
                </div>
              </div>

              {selectedRequest.rejectionReason && (
                <div className="rounded-lg bg-destructive/5 border border-destructive/20 p-4">
                  <Label className="text-xs text-muted-foreground">Motif de refus</Label>
                  <p className="text-sm text-destructive mt-1">{selectedRequest.rejectionReason}</p>
                </div>
              )}

              {selectedRequest.additionalInfoRequestedNote && (
                <div className="rounded-lg bg-amber/5 border border-amber/20 p-4">
                  <Label className="text-xs text-muted-foreground">Demande d'informations complémentaires</Label>
                  <p className="text-sm text-amber-800 mt-1">{selectedRequest.additionalInfoRequestedNote}</p>
                </div>
              )}

              {/* Historique des événements WhatsApp et décisions admin */}
              <div className="sm:col-span-2 border-t pt-4">
                <Label className="text-xs text-muted-foreground mb-2 block">Historique des événements</Label>
                {eventsLoading ? (
                  <div className="flex items-center justify-center py-4"><Loader2 className="size-4 animate-spin" /></div>
                ) : events.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-4">Aucun événement enregistré</p>
                ) : (
                  <div className="space-y-2">
                    {events.map((e) => (
                      <div key={e.id} className="flex items-start gap-3 p-3 rounded-lg bg-muted/30 border border-border/50 text-sm">
                        <div className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary shrink-0">
                          {e.eventType === "whatsapp_redirect" && <Phone className="size-3.5" />}
                          {e.eventType === "whatsapp_send_declared" && <MessageSquare className="size-3.5" />}
                          {e.eventType === "admin_confirm_receipt" && <ShieldUser className="size-3.5" />}
                          {e.eventType === "admin_approve" && <ShieldCheck className="size-3.5" />}
                          {e.eventType === "admin_reject" && <ShieldAlert className="size-3.5" />}
                          {e.eventType === "admin_request_info" && <Info className="size-3.5" />}
                        </div>
                        <div className="flex-1">
                          <p className="font-medium text-foreground">{e.actorName || "Inconnu"}</p>
                          <p className="text-xs text-muted-foreground">{e.actorRole?.toUpperCase() || ""} • {formatDate(e.createdAt)}</p>
                          {e.details?.reason && <p className="text-xs text-muted-foreground mt-1">{e.details.reason}</p>}
                          {e.details?.note && <p className="text-xs text-muted-foreground mt-1">{e.details.note}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setDetailModalOpen(false)}>
                  Fermer
                </Button>
                {selectedRequest.status === "pending" && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleConfirmReceipt(selectedRequest.id)}
                      disabled={saving.has(selectedRequest.id) || !!selectedRequest.adminConfirmedReceiptAt}
                    >
                      {saving.has(selectedRequest.id) ? <Loader2 className="size-3.5 animate-spin mr-1" /> : <ShieldUser className="size-3.5 mr-1" />}
                      Confirmer réception WhatsApp
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => { setDetailModalOpen(false); handleRejectOpen(selectedRequest.id) }}
                      disabled={saving.has(selectedRequest.id)}
                    >
                      <ShieldAlert className="size-3.5 mr-1" /> Refuser
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => { setDetailModalOpen(false); handleApprove(selectedRequest.id) }}
                      disabled={saving.has(selectedRequest.id)}
                    >
                      <ShieldCheck className="size-3.5 mr-1" /> Valider
                    </Button>
                  </>
                )}
              </DialogFooter>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Reject Confirmation Modal */}
      <Dialog open={rejectModalOpen} onOpenChange={setRejectModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmer le refus</DialogTitle>
            <DialogDescription>
              Indiquez le motif de refus qui sera communiqué au vendeur.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); handleRejectConfirm() }}>
            <div className="grid gap-4 py-4">
              <div>
                <Label htmlFor="rejectReason">Motif du refus *</Label>
                <Textarea
                  id="rejectReason"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Ex: Reçu illisible, montant incorrect, numéro non conforme..."
                  rows={4}
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRejectModalOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" variant="destructive" disabled={saving.has(rejectTargetId!) || !rejectReason.trim()}>
                {saving.has(rejectTargetId!) ? <Loader2 className="size-4 mr-2 animate-spin" /> : <ShieldAlert className="size-3.5 mr-1" />}
                Confirmer le refus
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Request Additional Info Modal */}
      <Dialog open={infoModalOpen} onOpenChange={setInfoModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Demander des informations complémentaires</DialogTitle>
            <DialogDescription>
              Précisez les informations manquantes ou à clarifier pour le vendeur.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); handleRequestInfoConfirm() }}>
            <div className="grid gap-4 py-4">
              <div>
                <Label htmlFor="infoNote">Note pour le vendeur *</Label>
                <Textarea
                  id="infoNote"
                  value={infoNote}
                  onChange={(e) => setInfoNote(e.target.value)}
                  placeholder="Ex: Justificatif illisible, veuillez renvoyer une photo claire du reçu..."
                  rows={4}
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setInfoModalOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" variant="outline" disabled={saving.has(infoTargetId!) || !infoNote.trim()}>
                {saving.has(infoTargetId!) ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Info className="size-3.5 mr-1" />}
                Envoyer la demande
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
