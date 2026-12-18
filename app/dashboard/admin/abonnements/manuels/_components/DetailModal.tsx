"use client"

import { useCallback } from "react"
import { X, Clock, Phone, FileText, ShieldUser, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { format } from "date-fns"
import { fr } from "date-fns/locale"

interface DetailModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  request: {
    id: string
    vendorId: string
    vendorName: string
    businessName: string | null
    vendorEmail: string
    vendorPhone: string | null
    amount: number
    currency: string
    mobileMoneyOperator: string
    transactionReference: string | null
    paymentDateTime: string | null
    submittedAt: string
    status: string
    reviewedAt: string | null
    rejectionReason: string | null
    adminConfirmedReceiptAt: string | null
    whatsappRedirectedAt: string | null
    whatsappSendDeclaredAt: string | null
  } | null
  events: Array<{
    id: string
    eventType: string
    actorName: string | null
    actorRole: string | null
    createdAt: string
  }>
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

export function DetailModal({
  open,
  onOpenChange,
  request,
  events,
}: DetailModalProps) {
  const handleClose = useCallback(() => {
    onOpenChange(false)
  }, [onOpenChange])

  if (!open || !request) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Détail de la demande</DialogTitle>
          <DialogDescription>
            Demande d&rsquo;abonnement #{request.id.slice(0, 8)}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-6">
          {/* Informations vendeur */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border p-4">
              <p className="text-xs font-medium text-muted-foreground uppercase">Vendeur</p>
              <p className="font-medium">{request.businessName || request.vendorName}</p>
              <p className="text-xs text-muted-foreground mt-1">ID: {request.vendorId.slice(0, 8)}…</p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-xs font-medium text-muted-foreground uppercase">Contact</p>
              <p className="font-medium">{request.vendorEmail}</p>
              {request.vendorPhone && (
                <p className="text-xs text-muted-foreground mt-1">{request.vendorPhone}</p>
              )}
            </div>
          </div>

          {/* Informations paiement */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border p-4">
              <p className="text-xs font-medium text-muted-foreground uppercase">Montant</p>
              <p className="font-bold">{formatAmount(request.amount, request.currency)}</p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-xs font-medium text-muted-foreground uppercase">Opérateur</p>
              <Badge variant="outline" className={cn(
                request.mobileMoneyOperator === "MTN"
                  ? "bg-yellow-100 text-yellow-800 border-yellow-200"
                  : "bg-orange-100 text-orange-800 border-orange-200",
                "text-xs"
              )}>
                {operatorLabel(request.mobileMoneyOperator)}
              </Badge>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-xs font-medium text-muted-foreground uppercase">Réf. transaction</p>
              <p className="font-mono text-xs">{request.transactionReference || "—"}</p>
            </div>
          </div>

          {/* Dates */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border p-4">
              <p className="text-xs font-medium text-muted-foreground uppercase">Soumis le</p>
              <p className="font-medium">{formatDateShort(request.submittedAt)}</p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-xs font-medium text-muted-foreground uppercase">Date paiement</p>
              <p className="font-medium">{formatDate(request.paymentDateTime)}</p>
            </div>
            <div className="rounded-lg border p-4">
              <p className="text-xs font-medium text-muted-foreground uppercase">Statut</p>
              <Badge variant={statusVariant(request.status)}>
                {statusLabel(request.status)}
              </Badge>
            </div>
          </div>

          {/* Événements WhatsApp */}
          {events.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-3">
                <Clock className="size-4 mr-1" /> Historique des événements
              </h3>
              <div className="space-y-2">
                {events.map((e) => (
                  <div key={e.id} className="flex items-start gap-3 text-sm">
                    <div className="flex-shrink-0 mt-1">
                      <ShieldUser className="size-4 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">
                        {e.eventType.replace(/_/g, " ")}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {e.actorName || "—"} ({e.actorRole || "—"}) ·
                        {formatDate(e.createdAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={handleClose}>
            Fermer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
