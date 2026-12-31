"use client"

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { ScanLine, Loader2, AlertCircle, Eye, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  VendorEmptyState,
  VendorErrorState,
  VendorPageHeader,
  VendorSectionCard,
  VendorStatusBadge,
} from "@/app/_components/vendor/vendor-ui"
import { requestJson } from "@/lib/client-request"
import { formatDateTime, formatPrice } from "@/lib/gaz"
import { isValidReservationCodeLength } from "@/lib/reservation-code"
import { cn } from "@/lib/utils"
import { VendorPagination } from "./vendor-pagination"

type ActionError = { message: string; retry: () => void }

type ReservationListItem = {
  id: string
  reservationCode: string
  status: string
  isVerified: boolean
  reservedAt: string
}

type ReservationDetail = {
  id: string
  reservationCode: string
  clientName: string
  clientPhone: string | null
  brand: string
  format: string
  quantity: number
  amount: number
  amountType: string
  status: string
  isVerified: boolean
  verifiedAt: string | null
  verifiedBy: string | null
  reservedAt: string
  collectedAt: string | null
  cancelledAt: string | null
  expiresAt: string | null
  depotAmount: number | null
  reservationFee: number | null
  deliveryFee: number | null
  gasPrice: number | null
  exchangeFee: number | null
  gasSaleFee: number | null
  deliveryMode: string | null
  pointName: string | null
  pointDistrict: string | null
  pointAddress: string | null
}

type SectionState = {
  items: ReservationListItem[]
  loading: boolean
  error: ActionError | null
  page: number
  pageSize: number
  total: number
  totalPages: number
  lastUpdated: Date | null
}

const STATUS_LABELS: Record<string, string> = {
  pending: "En attente",
  en_attente: "En attente",
  confirmed: "Confirmée",
  collected: "Récupérée",
  terminee: "Terminée",
  cancelled: "Annulée",
  expired: "Expirée",
}

/** État de la modale de détail d'une réservation vérifiée */
type DetailModalState = {
  open: boolean
  reservation: ReservationDetail | null
  loading: boolean
  error: string | null
}

/** État du dialog de vérification par code */
type VerifyDialogState = {
  open: boolean
  step: "input" | "loading" | "result"
  code: string
  loading: boolean
  error: string | null
  result: ReservationDetail | null
}

export function VendorReservationsDashboard({
  depotName,
  initialReservationId,
}: {
  depotName: string | null
  initialReservationId?: string | null
}) {

  // ── États des deux sections (indépendants) ──────────────────────────

  const unverifiedRef = useRef<SectionState>({
    items: [],
    loading: true,
    error: null,
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 0,
    lastUpdated: null,
  })

  const verifiedRef = useRef<SectionState>({
    items: [],
    loading: true,
    error: null,
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 0,
    lastUpdated: null,
  })

  const [unverified, setUnverified] = useState<SectionState>(unverifiedRef.current)
  const [verified, setVerified] = useState<SectionState>(verifiedRef.current)

  // ── AbortController par section (protection contre les requêtes obsolètes) ──

  const unverifiedAbortRef = useRef<AbortController | null>(null)
  const verifiedAbortRef = useRef<AbortController | null>(null)

  // Cache client-side par section (clé = "section:page:pageSize").
  // Évite les requêtes redondantes quand l'utilisateur revient sur une page déjà chargée.
  const cacheRef = useRef(new Map<string, { data: SectionState; timestamp: number }>())
  const CACHE_TTL_MS = 60_000 // 1 minute

  // Refs pour tracker page/pageSize sans dépendre des objets d'état
  // (évite que loadSection ne soit recréé à chaque changement d'état)
  const unverifiedPageRef = useRef(1)
  const unverifiedPageSizeRef = useRef(10)
  const verifiedPageRef = useRef(1)
  const verifiedPageSizeRef = useRef(10)

  // ── Modale de détail (bouton « Voir ») ──────────────────────────────

  const [detailModal, setDetailModal] = useState<DetailModalState>({
    open: false,
    reservation: null,
    loading: false,
    error: null,
  })

  // ── Dialog de vérification par code (système existant) ──────────────

  const [verifyDialog, setVerifyDialog] = useState<VerifyDialogState>({
    open: false,
    step: "input",
    code: "",
    loading: false,
    error: null,
    result: null,
  })

  // ── Chargement des réservations d'une section ───────────────────────

  const fetchSection = useCallback(
    async (
      section: "unverified" | "verified",
      page: number,
      pageSize: number,
      abortRef: React.MutableRefObject<AbortController | null>
    ) => {
      const controller = new AbortController()
      abortRef.current = controller

      const params = new URLSearchParams()
      params.set("section", section)
      params.set("page", String(page))
      params.set("pageSize", String(pageSize))

      const data = await requestJson<{
        reservations: ReservationListItem[]
        pagination: {
          total: number
          page: number
          pageSize: number
          totalPages: number
        }
      }>(`/api/reservation/vendor-paginated?${params.toString()}`, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      })

      if (controller.signal.aborted) return null
      return data
    },
    []
  )

  const loadSection = useCallback(
    async (section: "unverified" | "verified") => {
      const abortRef =
        section === "unverified" ? unverifiedAbortRef : verifiedAbortRef

      // Annuler toute requête précédente de cette section
      if (abortRef.current) {
        abortRef.current.abort()
      }

      const controller = new AbortController()
      abortRef.current = controller

      // Lire page/pageSize depuis les refs (stable, pas depuis l'état)
      const pageRef =
        section === "unverified" ? unverifiedPageRef : verifiedPageRef
      const pageSizeRef =
        section === "unverified" ? unverifiedPageSizeRef : verifiedPageSizeRef

      const cacheKey = `${section}:${pageRef.current}:${pageSizeRef.current}`
      const now = Date.now()

      // Vérifier le cache client-side (TTL 1 minute) — évite les requêtes redondantes
      const cached = cacheRef.current.get(cacheKey)
      if (cached && now - cached.timestamp < CACHE_TTL_MS) {
        const setLoadingState =
          section === "unverified" ? setUnverified : setVerified
        setLoadingState(cached.data)
        return
      }

      // Mise à jour fonctionnelle : ne dépend pas de l'objet d'état courant
      const setLoadingState =
        section === "unverified" ? setUnverified : setVerified
      setLoadingState((prev) => ({ ...prev, loading: true, error: null }))

      try {
        const data = await fetchSection(
          section,
          pageRef.current,
          pageSizeRef.current,
          abortRef
        )
        if (data === null) return

        const updated: SectionState = {
          items: data.reservations,
          loading: false,
          error: null,
          page: data.pagination.page,
          pageSize: data.pagination.pageSize,
          total: data.pagination.total,
          totalPages: data.pagination.totalPages,
          lastUpdated: new Date(),
        }

        // Synchroniser les refs avec la réponse API
        pageRef.current = data.pagination.page
        pageSizeRef.current = data.pagination.pageSize

        // Stocker dans le cache client-side
        cacheRef.current.set(cacheKey, { data: updated, timestamp: now })

        if (section === "unverified") setUnverified(updated)
        else setVerified(updated)
      } catch (err) {
        if (abortRef.current?.signal.aborted) return

        const error: ActionError = {
          message:
            err instanceof Error
              ? err.message
              : "Erreur lors du chargement des réservations",
          retry: () => void loadSection(section),
        }

        // Mise à jour fonctionnelle pour l'état d'erreur
        setLoadingState((prev) => ({ ...prev, loading: false, error }))
      }
    },
    [fetchSection] // Ne dépend plus de unverified/verified → plus de boucle infinie
  )

  // Chargement initial des deux sections en parallèle
  useEffect(() => {
    void loadSection("unverified")
    void loadSection("verified")
  }, [loadSection])

  // ── Rechargement après une action (vérification, etc.) ──────────────

  const refreshAll = useCallback(() => {
    cacheRef.current.clear()
    void loadSection("unverified")
    void loadSection("verified")
  }, [loadSection])

  // ── Action de vérification manuelle d'un ticket ─────────────────────

  const confirmReservation = useCallback(
    async (reservationCode: string) => {
      try {
        await requestJson("/api/reservation/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: reservationCode }),
        })
        toast.success("Réservation vérifiée avec succès")
        void refreshAll()
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Impossible de vérifier la réservation."
        )
      }
    },
    [refreshAll]
  )

  // ── Suppression d'un ticket ─────────────────────────────────────────

  const deleteReservation = useCallback(
    async (reservationId: string) => {
      try {
        await requestJson(`/api/reservation/${reservationId}`, {
          method: "DELETE",
        })
        toast.success("Réservation supprimée")
        void refreshAll()
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Impossible de supprimer la réservation."
        )
      }
    },
    [refreshAll]
  )

  // ── Terminer une réservation (collecte) ─────────────────────────────

  const completeReservation = useCallback(
    async (reservationCode: string) => {
      try {
        await requestJson("/api/reservation/collect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: reservationCode }),
        })
        toast.success("Réservation terminée")
        void refreshAll()
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Impossible de terminer la réservation."
        )
      }
    },
    [refreshAll]
  )

  // ── Modale de détail : chargement à la demande ──────────────────────

  const openDetail = useCallback(async (reservationId: string) => {
    setDetailModal((prev) => ({ ...prev, open: true, loading: true, error: null, reservation: null }))

    try {
      const data = await requestJson<{ reservation: ReservationDetail }>(
        `/api/reservation/${reservationId}`,
        {
          method: "GET",
          headers: { Accept: "application/json" },
        }
      )
      setDetailModal((prev) => ({
        ...prev,
        loading: false,
        reservation: data.reservation,
      }))
    } catch (err) {
      setDetailModal((prev) => ({
        ...prev,
        loading: false,
        error:
          err instanceof Error
            ? err.message
            : "Impossible de charger les détails de la réservation.",
      }))
    }
  }, [])

  // Ouvrir automatiquement le détail de la réservation ciblée par le lien
  // (ex: depuis un email de notification).
  useEffect(() => {
    if (!initialReservationId) return
    void openDetail(initialReservationId)
  }, [initialReservationId, openDetail])

  const closeDetail = useCallback(() => {
    setDetailModal({
      open: false,
      reservation: null,
      loading: false,
      error: null,
    })
  }, [])

  // ── Dialog de vérification par code (système existant) ──────────────

  const resetVerifyDialog = useCallback(() => {
    setVerifyDialog({
      open: false,
      step: "input",
      code: "",
      loading: false,
      error: null,
      result: null,
    })
  }, [])

  const handleVerifyCode = useCallback(
    async (event: FormEvent) => {
      event.preventDefault()
      const normalized = verifyDialog.code.trim().toUpperCase()
      if (!isValidReservationCodeLength(normalized)) {
        setVerifyDialog((prev) => ({
          ...prev,
          error: "Le code doit contenir 10 ou 12 caractères valides.",
        }))
        return
      }

      setVerifyDialog((prev) => ({
        ...prev,
        step: "loading",
        loading: true,
        error: null,
      }))

      try {
        const payload = await requestJson<{ reservation?: ReservationDetail; verified?: boolean }>(
          "/api/reservation/verify",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: normalized }),
          }
        )
        if (!payload?.reservation) {
          throw new Error("Réservation introuvable")
        }
        if (payload.verified) {
          // Vérification réussie : rafraîchir les deux sections et fermer le dialog
          setVerifyDialog((prev) => ({
            ...prev,
            step: "result",
            loading: false,
            result: payload.reservation ?? null,
          }))
          void refreshAll()
        } else {
          setVerifyDialog((prev) => ({
            ...prev,
            step: "result",
            loading: false,
            result: payload.reservation ?? null,
          }))
        }
      } catch (verifyError) {
        setVerifyDialog((prev) => ({
          ...prev,
          step: "input",
          loading: false,
          error:
            verifyError instanceof Error
              ? verifyError.message
              : "Impossible de vérifier ce code.",
        }))
      }
    },
    [verifyDialog.code]
  )

  const confirmFromDialog = useCallback(async () => {
    if (!verifyDialog.result) return
    await confirmReservation(verifyDialog.result.reservationCode)
    resetVerifyDialog()
  }, [verifyDialog.result, confirmReservation, resetVerifyDialog])

  // ── Rendu ───────────────────────────────────────────────────────────

  const unverifiedReservations = unverified.items.filter(
    (r) => r.isVerified === false
  )
  const verifiedReservations = verified.items.filter(
    (r) => r.isVerified === true
  )

  return (
    <div className="space-y-4">
      <VendorPageHeader
        title="Mes réservations"
        description={
          depotName
            ? `Réservations reçues sur ${depotName}`
            : "Consultez et traitez les réservations de votre dépôt."
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              render={<Link prefetch={false} href="/dashboard/vendeur">Retour</Link>}
            />
            <Button
              size="sm"
              onClick={refreshAll}
              disabled={unverified.loading || verified.loading}
            >
              <RefreshCw className={cn("size-4", unverified.loading || verified.loading ? "animate-spin" : "")} />
              <span className="ml-2 hidden sm:inline">Actualiser</span>
            </Button>
            <Button size="sm" onClick={() => setVerifyDialog((prev) => ({ ...prev, open: true }))} disabled={verifyDialog.loading}>
              <ScanLine className="size-4" aria-hidden />
              Vérifier un code
            </Button>
          </>
        }
      />

      {/* ================================================================ */}
      {/* SECTION 1 : RÉSERVATIONS REÇUES (non vérifiées)                  */}
      {/* ================================================================ */}
      <VendorSectionCard
        title="Réservations reçues"
        description={
          <>
            {unverifiedReservations.length} en attente de vérification
            {unverified.lastUpdated && (
              <span className="ml-2 text-[10px] text-muted-foreground">
                · Actualisé à {unverified.lastUpdated.toLocaleTimeString("fr-FR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            )}
          </>
        }
        contentClassName="p-0"
      >
        {/* Erreur de la section */}
        {unverified.error && (
          <VendorErrorState
            message={unverified.error.message}
            onRetry={unverified.error.retry}
          />
        )}

        {/* Chargement de la section */}
        {unverified.loading && unverified.items.length === 0 && !unverified.error && (
          <div className="flex flex-col items-center justify-center py-12">
            <Loader2 className="size-8 text-muted-foreground animate-spin" />
            <p className="mt-2 text-sm text-muted-foreground">
              Chargement des réservations reçues…
            </p>
          </div>
        )}

        {/* Vide */}
        {!unverified.loading && unverifiedReservations.length === 0 && unverified.total === 0 && !unverified.error && (
          <VendorEmptyState
            icon={Loader2}
            title="Aucune réservation en attente"
            description="Les nouvelles réservations de vos clients apparaîtront ici. Elles restent confidentielles jusqu'à vérification."
          />
        )}

        {/* Liste */}
        {!unverified.loading && unverifiedReservations.length > 0 && (
          <div className="divide-y divide-border/50">
            {unverifiedReservations.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between px-4 py-3 hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground shrink-0">
                    <Eye className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-foreground truncate">
                      Ticket : {item.reservationCode}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Reçue le {formatDateTime(item.reservedAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="bg-amber-500/10 text-amber-700 border-amber-500/20">
                    Non vérifié
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void confirmReservation(item.reservationCode)}
                    disabled={unverified.loading}
                  >
                    Vérifier
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void openDetail(item.id)}
                    disabled={unverified.loading}
                  >
                    Voir
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => void deleteReservation(item.id)}
                    disabled={unverified.loading}
                  >
                    Supprimer
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination de la section */}
        {!unverified.loading && unverified.totalPages > 1 && !unverified.error && (
          <VendorPagination
            currentPage={unverified.page}
            totalPages={unverified.totalPages}
            totalItems={unverified.total}
            pageSize={unverified.pageSize}
            onPageChange={(page) => {
              unverifiedPageRef.current = page
              setUnverified((prev) => ({ ...prev, page }))
              void loadSection("unverified")
            }}
            onPageSizeChange={(size) => {
              unverifiedPageSizeRef.current = size
              unverifiedPageRef.current = 1
              setUnverified((prev) => ({ ...prev, pageSize: size, page: 1 }))
              void loadSection("unverified")
            }}
            sectionName="Réservations reçues"
          />
        )}
      </VendorSectionCard>

      {/* ================================================================ */}
      {/* SECTION 2 : RÉSERVATIONS VÉRIFIÉES                               */}
      {/* ================================================================ */}
      <VendorSectionCard
        title="Réservations vérifiées"
        description={
          <>
            {verifiedReservations.length} résultat{verifiedReservations.length > 1 ? "s" : ""}
            {verified.lastUpdated && (
              <span className="ml-2 text-[10px] text-muted-foreground">
                · Actualisé à {verified.lastUpdated.toLocaleTimeString("fr-FR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            )}
          </>
        }
        contentClassName="p-0"
      >
        {/* Erreur de la section */}
        {verified.error && (
          <VendorErrorState
            message={verified.error.message}
            onRetry={verified.error.retry}
          />
        )}

        {/* Chargement de la section */}
        {verified.loading && verified.items.length === 0 && !verified.error && (
          <div className="flex flex-col items-center justify-center py-12">
            <Loader2 className="size-8 text-muted-foreground animate-spin" />
            <p className="mt-2 text-sm text-muted-foreground">
              Chargement des réservations vérifiées…
            </p>
          </div>
        )}

        {/* Vide */}
        {!verified.loading && verifiedReservations.length === 0 && verified.total === 0 && !verified.error && (
          <VendorEmptyState
            icon={Eye}
            title="Aucune réservation vérifiée"
            description="Les réservations vérifiées apparaîtront ici avec leur statut et un bouton « Voir »."
          />
        )}

        {/* Liste */}
        {!verified.loading && verifiedReservations.length > 0 && (
          <div className="divide-y divide-border/50">
            {verifiedReservations.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between px-4 py-3 hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-success/10 text-success shrink-0">
                    <Eye className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-foreground truncate">
                      Ticket : {item.reservationCode}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Vérifiée le {formatDateTime(item.reservedAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="bg-success/10 text-success border-success/20">
                    Vérifié
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void openDetail(item.id)}
                    aria-label={`Voir les détails de ${item.reservationCode}`}
                  >
                    Voir
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void completeReservation(item.reservationCode)}
                    disabled={verified.loading}
                  >
                    Terminer
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => void deleteReservation(item.id)}
                    disabled={verified.loading}
                  >
                    Supprimer
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination de la section */}
        {!verified.loading && verified.totalPages > 1 && !verified.error && (
          <VendorPagination
            currentPage={verified.page}
            totalPages={verified.totalPages}
            totalItems={verified.total}
            pageSize={verified.pageSize}
            onPageChange={(page) => {
              verifiedPageRef.current = page
              setVerified((prev) => ({ ...prev, page }))
              void loadSection("verified")
            }}
            onPageSizeChange={(size) => {
              verifiedPageSizeRef.current = size
              verifiedPageRef.current = 1
              setVerified((prev) => ({ ...prev, pageSize: size, page: 1 }))
              void loadSection("verified")
            }}
            sectionName="Réservations vérifiées"
          />
        )}
      </VendorSectionCard>

      {/* ================================================================ */}
      {/* MODALE : Détails d'une réservation vérifiée                      */}
      {/* ================================================================ */}
      <Dialog open={detailModal.open} onOpenChange={(open) => {
        if (!open) closeDetail()
      }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Eye className="size-5 text-primary" />
              Détails de la réservation
            </DialogTitle>
            <DialogDescription>
              Toutes les informations enregistrées pour ce ticket.
            </DialogDescription>
          </DialogHeader>

          {detailModal.loading && (
            <div className="flex flex-col items-center justify-center py-12">
              <Loader2 className="size-8 text-primary animate-spin" />
              <p className="mt-2 text-sm text-muted-foreground">
                Chargement des détails…
              </p>
            </div>
          )}

          {detailModal.error && (
            <div role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 p-4 text-sm text-destructive">
              <AlertCircle className="mr-2 size-4" />
              {detailModal.error}
            </div>
          )}

          {!detailModal.loading && !detailModal.error && detailModal.reservation && (
            <div className="space-y-4">
              <div className="rounded-lg border p-4 flex items-start justify-between gap-4 bg-muted/30">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="font-mono text-xl font-bold tracking-wider text-foreground">
                    {detailModal.reservation.reservationCode}
                  </span>
                  <VendorStatusBadge
                    status={detailModal.reservation.status}
                    label={
                      STATUS_LABELS[detailModal.reservation.status] ??
                      detailModal.reservation.status
                    }
                  />
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    navigator.clipboard.writeText(detailModal.reservation!.reservationCode)
                  }
                  className="h-8 w-8 shrink-0"
                  aria-label="Copier le numéro de ticket"
                >
                  <Eye className="size-4" />
                </Button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded-lg border p-3 bg-muted/50">
                  <p className="text-xs text-muted-foreground">Numéro du ticket</p>
                  <p className="font-mono font-semibold text-foreground">
                    {detailModal.reservation.reservationCode}
                  </p>
                </div>
                <div className="rounded-lg border p-3 bg-muted/50">
                  <p className="text-xs text-muted-foreground">Client</p>
                  <p className="font-medium text-foreground">
                    {detailModal.reservation.clientName ?? "Non renseigné"}
                  </p>
                </div>
                <div className="rounded-lg border p-3 bg-muted/50">
                  <p className="text-xs text-muted-foreground">Téléphone</p>
                  <p className="text-foreground">
                    {detailModal.reservation.clientPhone ?? "Non renseigné"}
                  </p>
                </div>
                <div className="rounded-lg border p-3 bg-muted/50">
                  <p className="text-xs text-muted-foreground">Point de vente</p>
                  <p className="font-medium text-foreground">
                    {detailModal.reservation.pointName ?? "Non renseigné"}
                  </p>
                  {detailModal.reservation.pointDistrict && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {detailModal.reservation.pointDistrict}
                    </p>
                  )}
                </div>
                <div className="rounded-lg border p-3 bg-muted/50">
                  <p className="text-xs text-muted-foreground">Marque du gaz</p>
                  <p className="font-medium text-foreground">
                    {detailModal.reservation.brand}
                  </p>
                </div>
                <div className="rounded-lg border p-3 bg-muted/50">
                  <p className="text-xs text-muted-foreground">Grammage</p>
                  <p className="font-medium text-foreground">
                    {detailModal.reservation.format}
                  </p>
                </div>
                <div className="rounded-lg border p-3 bg-muted/50">
                  <p className="text-xs text-muted-foreground">Quantité</p>
                  <p className="font-medium text-foreground">
                    {detailModal.reservation.quantity} bouteille{
                    detailModal.reservation.quantity > 1 ? "s" : ""
                  }
                  </p>
                </div>
                <div className="rounded-lg border p-3 bg-muted/50">
                  <p className="text-xs text-muted-foreground">Prix du gaz</p>
                  <p className="font-medium text-foreground">
                    {detailModal.reservation.gasPrice != null
                      ? formatPrice(detailModal.reservation.gasPrice)
                      : "Non renseigné"}
                  </p>
                </div>
                <div className="rounded-lg border p-3 bg-muted/50">
                  <p className="text-xs text-muted-foreground">Frais de réservation</p>
                  <p className="font-medium text-foreground">
                    {detailModal.reservation.reservationFee != null
                      ? formatPrice(detailModal.reservation.reservationFee)
                      : "Non renseigné"}
                  </p>
                </div>
                <div className="rounded-lg border p-3 bg-muted/50">
                  <p className="text-xs text-muted-foreground">Montant total</p>
                  <p className="font-bold text-lg text-primary">
                    {detailModal.reservation.depotAmount != null
                      ? formatPrice(detailModal.reservation.depotAmount)
                      : formatPrice(detailModal.reservation.amount)}
                  </p>
                </div>
                <div className="rounded-lg border p-3 bg-muted/50">
                  <p className="text-xs text-muted-foreground">Date de réservation</p>
                  <p className="font-medium text-foreground">
                    {formatDateTime(detailModal.reservation.reservedAt)}
                  </p>
                </div>
                <div className="rounded-lg border p-3 bg-muted/50">
                  <p className="text-xs text-muted-foreground">Statut</p>
                  <p className="font-medium text-foreground">
                    {STATUS_LABELS[detailModal.reservation.status] ??
                      detailModal.reservation.status}
                  </p>
                </div>
                {detailModal.reservation.deliveryMode && (
                  <div className="rounded-lg border p-3 bg-muted/50">
                    <p className="text-xs text-muted-foreground">Mode de livraison</p>
                    <p className="font-medium text-foreground">
                      {detailModal.reservation.deliveryMode === "delivery"
                        ? "Livraison à domicile"
                        : "Retrait sur place"}
                    </p>
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={closeDetail}>
                  Fermer
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ================================================================ */}
      {/* DIALOG : Vérification par code (système existant)                */}
      {/* ================================================================ */}
      <Dialog
        open={verifyDialog.open}
        onOpenChange={(open) => {
          setVerifyDialog((prev) => ({ ...prev, open }))
          if (!open) resetVerifyDialog()
        }}
      >
        <DialogContent className="max-w-md max-h-[90vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ScanLine className="size-5 text-primary" />
              Vérifier une réservation
            </DialogTitle>
            <DialogDescription>
              Saisissez le code de réservation présenté par le client.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleVerifyCode} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="verify-code-dialog" className="text-sm font-medium">
                Code de réservation
              </Label>
              <Input
                id="verify-code-dialog"
                type="text"
                placeholder="GPxxxxxxxxxx"
                value={verifyDialog.code}
                onChange={(e) => {
                  const cleaned = e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, "")
                    .slice(0, 12)
                  setVerifyDialog((prev) => ({ ...prev, code: cleaned, error: null }))
                }}
                maxLength={12}
                autoComplete="off"
                spellCheck={false}
                disabled={verifyDialog.loading || verifyDialog.step !== "input"}
                className="min-h-11 sm:min-h-9 text-center font-mono text-base tracking-wider uppercase focus:ring-2 focus:ring-primary/50 focus:border-primary"
              />
            </div>

            {verifyDialog.error && verifyDialog.step === "input" && (
              <div role="alert" className="flex items-center gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                <AlertCircle className="size-4 shrink-0" />
                {verifyDialog.error}
              </div>
            )}

            {verifyDialog.step === "input" && (
              <Button type="submit" size="lg" className="w-full gap-2" disabled={verifyDialog.loading || verifyDialog.code.length < 12}>
                {verifyDialog.loading ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Vérification en cours…
                  </>
                ) : (
                  <>
                    <ScanLine className="size-4" />
                    Vérifier la réservation
                  </>
                )}
              </Button>
            )}

            {verifyDialog.step === "result" && verifyDialog.result && (
              <div className="rounded-lg border bg-muted/30 p-4 space-y-4">
                <div className="flex items-center gap-3">
                  <span className="font-mono font-semibold text-foreground">
                    {verifyDialog.result.reservationCode}
                  </span>
                  <VendorStatusBadge
                    status={verifyDialog.result.status}
                    label={
                      STATUS_LABELS[verifyDialog.result.status] ??
                      verifyDialog.result.status
                    }
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  Client : {verifyDialog.result.clientName ?? "Non renseigné"}
                </p>
                <p className="text-sm text-muted-foreground">
                  Point de vente : {verifyDialog.result.pointName ?? "Non renseigné"}
                </p>
                <p className="text-sm text-muted-foreground">
                  Montant :{" "}
                  {verifyDialog.result.depotAmount != null
                    ? formatPrice(verifyDialog.result.depotAmount)
                    : formatPrice(verifyDialog.result.amount)}
                </p>
                <Button
                  size="sm"
                  onClick={confirmFromDialog}
                  disabled={verifyDialog.loading}
                  className="w-full"
                >
                  Confirmer la vérification
                </Button>
              </div>
            )}
          </form>
          <DialogFooter>
            <Button variant="ghost" onClick={resetVerifyDialog}>
              Fermer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
