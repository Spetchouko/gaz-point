"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Search, Store, AlertCircle, ArrowLeft, CheckCircle2, Clock, ShieldCheck, ShieldAlert, Loader2, XCircle, MoreHorizontal, MessageSquare, CreditCard } from "lucide-react"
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
  status: "pending" | "approved" | "rejected" | "expired"
  submittedAt: string
  reviewedAt: string | null
  reviewedBy: string | null
  rejectionReason: string | null
  subscriptionId: string | null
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

export default function AdminManualSubscriptionsPage() {
  const [filterStatus, setFilterStatus] = useState<string>("all")
  const [searchQuery, setSearchQuery] = useState("")
  const debouncedSearch = useDebouncedValue(searchQuery, 300)
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState<TablePaginationData>({ page: 1, pageSize: 20, total: 0, totalPages: 1 })
  const [requests, setRequests] = useState<ManualSubscriptionRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState<Set<string>>(new Set())

  // Modal state for rejection
  const [rejectModalOpen, setRejectModalOpen] = useState(false)
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState("")

  // Modal state for viewing details
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [selectedRequest, setSelectedRequest] = useState<ManualSubscriptionRequest | null>(null)

  const [reloadTick, setReloadTick] = useState(0)
  const reloadRequests = () => setReloadTick((t) => t + 1)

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
    return () => { cancelled = true }
  }, [debouncedSearch, filterStatus, page, reloadTick])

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
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec du refus")
    } finally {
      setSaving((prev) => { const next = new Set(prev); next.delete(rejectTargetId!); return next })
    }
  }

  const formatDate = (dateString: string) => {
    return format(new Date(dateString), "dd/MM/yyyy HH:mm", { locale: fr })
  }

  const formatDateShort = (dateString: string) => {
    return format(new Date(dateString), "dd/MM/yyyy", { locale: fr })
  }

  const formatAmount = (amount: number, currency = "XAF") => {
    return `${amount.toLocaleString("fr-FR")} ${currency}`
  }

  const openDetail = (request: ManualSubscriptionRequest) => {
    setSelectedRequest(request)
    setDetailModalOpen(true)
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
                placeholder="Rechercher par vendeur, email, téléphone..."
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
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted-foreground border-b">
                  <th className="text-left py-3 px-4">Vendeur</th>
                  <th className="text-left py-3 px-4">Email / Téléphone</th>
                  <th className="text-left py-3 px-4">Montant</th>
                  <th className="text-left py-3 px-4">Opérateur</th>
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
                            <p className="font-medium text-foreground">{r.vendorName}</p>
                            <p className="text-xs text-muted-foreground">ID: {r.vendorId.slice(0, 8)}...</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">
                        <p>{r.vendorEmail}</p>
                        {r.vendorPhone && <p className="text-xs">{r.vendorPhone}</p>}
                      </td>
                      <td className="py-3 px-4 font-medium text-foreground">
                        {formatAmount(r.amount, r.currency)}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="outline" className={cn(operatorVariant(r.mobileMoneyOperator))}>
                          {operatorLabel(r.mobileMoneyOperator)}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-muted-foreground text-xs">
                        {formatDate(r.submittedAt)}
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
          <DialogContent className="sm:max-w-[700px]">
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
                  <Label className="text-xs text-muted-foreground">Montant</Label>
                  <p className="font-medium">{formatAmount(selectedRequest.amount, selectedRequest.currency)}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Durée</Label>
                  <p>{selectedRequest.durationDays} jours</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Opérateur Mobile Money</Label>
                  <Badge variant="outline" className={cn(operatorVariant(selectedRequest.mobileMoneyOperator))}>
                    {operatorLabel(selectedRequest.mobileMoneyOperator)}
                  </Badge>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Numéro destinataire</Label>
                  <p className="font-mono text-sm">{selectedRequest.mobileMoneyNumber}</p>
                </div>
                {selectedRequest.beneficiaryName && (
                  <div>
                    <Label className="text-xs text-muted-foreground">Bénéficiaire</Label>
                    <p>{selectedRequest.beneficiaryName}</p>
                  </div>
                )}
                <div>
                  <Label className="text-xs text-muted-foreground">WhatsApp</Label>
                  <p className="font-mono text-sm">{selectedRequest.whatsappNumber}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Soumis le</Label>
                  <p>{formatDate(selectedRequest.submittedAt)}</p>
                </div>
                {selectedRequest.reviewedAt && (
                  <div>
                    <Label className="text-xs text-muted-foreground">Traité le</Label>
                    <p>{formatDate(selectedRequest.reviewedAt)}</p>
                  </div>
                )}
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

              <DialogFooter>
                <Button variant="outline" onClick={() => setDetailModalOpen(false)}>
                  Fermer
                </Button>
                {selectedRequest.status === "pending" && (
                  <>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => { setDetailModalOpen(false); handleRejectOpen(selectedRequest.id) }}
                    >
                      <ShieldAlert className="size-3.5 mr-1" /> Refuser
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => { setDetailModalOpen(false); handleApprove(selectedRequest.id) }}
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
    </div>
  )
}