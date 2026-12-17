"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Loader2, Package, Pencil, Plus, Power, Trash2 } from "lucide-react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { TablePagination } from "@/app/_components/dashboard/admin/table-pagination"
import {
  VendorEmptyState,
  VendorErrorState,
  VendorNotice,
  VendorPageHeader,
  VendorSectionCard,
  VendorStatusBadge,
} from "@/app/_components/vendor/vendor-ui"
import { requestJson } from "@/lib/client-request"
import { formatDateTime, formatPrice } from "@/lib/gaz"
import { cn } from "@/lib/utils"
import type {
  VendorAvailabilityDto,
  VendorAvailabilityPagination,
  VendorDepotDto,
} from "@/lib/vendor-dashboard"

type ActionError = {
  message: string
  retry: () => void
}

type DeleteResponse = {
  ok: boolean
  deletedCount: number
  deletedIds?: string[]
  skippedCount?: number
}

type DeleteTarget = {
  ids: string[]
  label: string
  bulk: boolean
}

const CREATE_HREF = "/dashboard/depot/disponibilites"

function toDateTimeLocal(value: string | null): string {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return date.toISOString().slice(0, 16)
}

function plural(count: number, singular: string, pluralForm: string): string {
  return count > 1 ? pluralForm : singular
}

export function VendorAvailabilityRegistered({
  depot,
  availabilities,
  pagination: initialPagination,
}: {
  depot: VendorDepotDto | null
  availabilities: VendorAvailabilityDto[]
  pagination: VendorAvailabilityPagination
}) {
  const router = useRouter()
  const pathname = usePathname()
  const editFormRef = useRef<HTMLFormElement | null>(null)
  const [items, setItems] = useState(availabilities)
  const [pagination, setPagination] = useState(initialPagination)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set())
  const [bulkDeleting, setBulkDeleting] = useState(false)
  const [editing, setEditing] = useState<VendorAvailabilityDto | null>(null)
  const [editQuantity, setEditQuantity] = useState("")
  const [editPrice, setEditPrice] = useState("")
  const [editNote, setEditNote] = useState("")
  const [editPhone, setEditPhone] = useState("")
  const [editExpiresAt, setEditExpiresAt] = useState("")
  const [editStatus, setEditStatus] = useState<"disponible" | "indisponible">("disponible")
  const [editBrand, setEditBrand] = useState("")
  const [editFormat, setEditFormat] = useState("")
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const [error, setError] = useState<ActionError | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [syncedProps, setSyncedProps] = useState({
    items: availabilities,
    pagination: initialPagination,
  })
  if (syncedProps.items !== availabilities || syncedProps.pagination !== initialPagination) {
    setSyncedProps({ items: availabilities, pagination: initialPagination })
    setItems(availabilities)
    setPagination(initialPagination)
    setSelectedIds(new Set())
  }

  const allPageSelected = items.length > 0 && items.every((item) => selectedIds.has(item.id))
  const somePageSelected = items.some((item) => selectedIds.has(item.id))

  function buildPageHref(page: number) {
    return `${pathname}?page=${page}`
  }

  function toggleSelect(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleSelectAll() {
    if (items.length === 0) return
    setSelectedIds(allPageSelected ? new Set() : new Set(items.map((item) => item.id)))
  }

  function handlePageChange(page: number) {
    setSelectedIds(new Set())
    setError(null)
    setNotice(null)
    router.push(buildPageHref(page), { scroll: false })
  }

  function applyDeleted(ids: string[], deletedCount: number) {
    const deletedSet = new Set(ids)
    const nextTotal = Math.max(0, pagination.total - deletedCount)
    const nextTotalPages = nextTotal === 0 ? 0 : Math.ceil(nextTotal / pagination.pageSize)
    const nextPage = Math.min(pagination.page, Math.max(1, nextTotalPages))

    if (nextPage !== pagination.page && nextTotalPages > 0) {
      setItems([])
      setSelectedIds(new Set())
      router.replace(buildPageHref(nextPage), { scroll: false })
      return
    }

    setItems((current) => current.filter((item) => !deletedSet.has(item.id)))
    setSelectedIds((current) => {
      const next = new Set(current)
      for (const id of ids) next.delete(id)
      return next
    })
    setPagination({ ...pagination, total: nextTotal, totalPages: nextTotalPages })
  }

  async function performDelete(target: DeleteTarget, bulk: boolean) {
    setDeleteTarget(null)
    setError(null)
    setNotice(null)

    if (bulk) setBulkDeleting(true)
    else setBusyIds((current) => new Set(current).add(target.ids[0]))

    try {
      const response = bulk
        ? await requestJson<DeleteResponse>("/api/disponibilite/mine/bulk-delete", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ids: target.ids }),
            credentials: "include",
          })
        : await requestJson<DeleteResponse>(`/api/disponibilite/${target.ids[0]}`, {
            method: "DELETE",
            credentials: "include",
          })

      applyDeleted(response.deletedIds ?? target.ids, response.deletedCount)
      const message = `${response.deletedCount} ${plural(
        response.deletedCount,
        "disponibilité supprimée",
        "disponibilités supprimées"
      )}.${response.skippedCount ? ` ${response.skippedCount} non supprimée(s).` : ""}`
      setNotice(message)
      toast.success(message)
    } catch (deleteError) {
      const message =
        deleteError instanceof Error
          ? deleteError.message
          : "Impossible de supprimer la disponibilité. Réessayez."
      setError({ message, retry: () => setDeleteTarget(target) })
    } finally {
      if (bulk) setBulkDeleting(false)
      else {
        setBusyIds((current) => {
          const next = new Set(current)
          next.delete(target.ids[0])
          return next
        })
      }
    }
  }

  function openEditor(item: VendorAvailabilityDto) {
    setEditing(item)
    setEditQuantity(item.quantity != null ? String(item.quantity) : "")
    setEditPrice(item.price != null ? String(item.price) : "")
    setEditNote(item.note ?? "")
    setEditPhone(item.phone ?? "")
    setEditExpiresAt(toDateTimeLocal(item.expiresAt))
    setEditStatus(item.status === "disponible" ? "disponible" : "indisponible")
    setEditBrand(item.brand ?? "")
    setEditFormat(item.format ?? "")
    setError(null)
  }

  async function handleEdit(event: React.FormEvent) {
    event.preventDefault()
    if (!editing) return

    const parsedQuantity = editQuantity ? Number(editQuantity) : null
    const parsedPrice = editPrice ? Number(editPrice) : null
    const expiresAt = editExpiresAt ? new Date(editExpiresAt) : null
    const invalidDate = expiresAt != null && Number.isNaN(expiresAt.getTime())

    if (
      (editQuantity && (!Number.isInteger(parsedQuantity) || (parsedQuantity ?? -1) < 0)) ||
      (editPrice && (!Number.isInteger(parsedPrice) || (parsedPrice ?? -1) < 0)) ||
      invalidDate
    ) {
      setError({
        message:
          "La quantité et le prix doivent être des nombres entiers positifs. Vérifiez aussi la date d'expiration.",
        retry: () => editFormRef.current?.requestSubmit(),
      })
      return
    }

    setError(null)
    setNotice(null)
    try {
      await requestJson(`/api/disponibilite/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: editStatus,
          quantity: parsedQuantity,
          price: parsedPrice,
          note: editNote.trim() || null,
          phone: editPhone.trim() || null,
          expiresAt: expiresAt ? expiresAt.toISOString() : null,
          brand: editBrand || null,
          format: editFormat || null,
        }),
      })

      const expired = expiresAt != null && expiresAt.getTime() < Date.now()
      const nextExpiresAt = expiresAt ? expiresAt.toISOString() : null
      setItems((current) =>
        current.map((item) =>
          item.id === editing.id
            ? {
                ...item,
                brand: editBrand || item.brand,
                format: editFormat || item.format,
                status: editStatus,
                effectiveStatus: expired ? "indisponible" : editStatus,
                quantity: parsedQuantity ?? item.quantity,
                price: parsedPrice ?? item.price,
                note: editNote.trim() || null,
                phone: editPhone.trim() || null,
                expiresAt: nextExpiresAt,
                availableQuantity:
                  parsedQuantity != null
                    ? Math.max(0, parsedQuantity - item.reservedQuantity)
                    : item.availableQuantity,
                updatedAt: new Date().toISOString(),
              }
            : item
        )
      )
      setEditing(null)
      setNotice("Disponibilité mise à jour.")
      toast.success("Disponibilité mise à jour")
    } catch (editError) {
      setError({
        message:
          editError instanceof Error
            ? editError.message
            : "Impossible de mettre à jour la disponibilité. Réessayez.",
        retry: () => editFormRef.current?.requestSubmit(),
      })
    }
  }

  async function toggleStatus(item: VendorAvailabilityDto) {
    const nextStatus = item.effectiveStatus === "disponible" ? "indisponible" : "disponible"
    setBusyIds((current) => new Set(current).add(item.id))
    setError(null)
    try {
      await requestJson(`/api/disponibilite/${item.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      })
      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id
            ? { ...entry, status: nextStatus, effectiveStatus: nextStatus }
            : entry
        )
      )
      setNotice(
        nextStatus === "disponible"
          ? "Disponibilité publiée."
          : "Disponibilité masquée."
      )
      toast.success(nextStatus === "disponible" ? "Disponibilité publiée" : "Disponibilité masquée")
    } catch (statusError) {
      setError({
        message:
          statusError instanceof Error
            ? statusError.message
            : "Impossible de changer le statut. Réessayez.",
        retry: () => void toggleStatus(item),
      })
    } finally {
      setBusyIds((current) => {
        const next = new Set(current)
        next.delete(item.id)
        return next
      })
    }
  }

  const itemCount = pagination.total

  return (
    <div className="space-y-4">
      <VendorPageHeader
        title="Disponibilités enregistrées"
        description={
          depot
            ? `${itemCount} ${plural(itemCount, "référence", "références")} pour ${depot.name}`
            : "Aucun dépôt associé pour le moment."
        }
        actions={
          <>
            <Button
              size="sm"
              render={<Link prefetch={false} href={CREATE_HREF}><Plus className="size-4" aria-hidden /> Ajouter une disponibilité</Link>}
            />
            <Button
              variant="ghost"
              size="sm"
              render={<Link prefetch={false} href={depot ? `/dashboard/depot/points/${depot.id}` : "/dashboard/depot/points/nouveau"}>Gérer mon point de vente</Link>}
            />
          </>
        }
      />

      {error && <VendorErrorState message={error.message} onRetry={error.retry} />}
      {notice && (
        <div role="status" aria-live="polite">
          <VendorNotice tone="success">{notice}</VendorNotice>
        </div>
      )}

      <VendorSectionCard
        title="Vos références"
        description="Sélectionnez les disponibilités à supprimer, puis confirmez l'action."
        contentClassName="p-0"
      >
        <div className="flex flex-col gap-3 border-b border-border/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-foreground">
            <input
              ref={(node) => {
                if (node) node.indeterminate = somePageSelected && !allPageSelected
              }}
              type="checkbox"
              className="size-5 accent-primary"
              checked={allPageSelected}
              onChange={toggleSelectAll}
              disabled={items.length === 0 || bulkDeleting}
              aria-label="Tout sélectionner les disponibilités de cette page"
            />
            Tout sélectionner
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground" aria-live="polite">
              {selectedIds.size} {plural(selectedIds.size, "sélectionnée", "sélectionnées")}
            </span>
            {selectedIds.size > 0 && (
              <>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={bulkDeleting}
                  onClick={() =>
                    setDeleteTarget({
                      ids: [...selectedIds],
                      label: `${selectedIds.size} ${plural(selectedIds.size, "disponibilité", "disponibilités")}`,
                      bulk: true,
                    })
                  }
                >
                  {bulkDeleting ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <Trash2 className="size-4" aria-hidden />
                  )}
                  Supprimer la sélection
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={bulkDeleting}
                  onClick={() => setSelectedIds(new Set())}
                >
                  Effacer
                </Button>
              </>
            )}
          </div>
        </div>

        {items.length === 0 ? (
          <VendorEmptyState
            icon={Package}
            title={itemCount === 0 ? "Aucune disponibilité enregistrée" : "Aucune donnée sur cette page"}
            description={
              itemCount === 0
                ? "Ajoutez votre première référence pour la rendre visible aux clients."
                : "Cette page ne contient plus de disponibilité. Revenez à la première page."
            }
            actions={
              itemCount === 0 ? (
                <Button
                  size="sm"
                  render={<Link prefetch={false} href={CREATE_HREF}>Ajouter une disponibilité</Link>}
                />
              ) : (
                <Button size="sm" variant="outline" onClick={() => handlePageChange(1)}>
                  Revenir à la première page
                </Button>
              )
            }
          />
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((item) => {
              const selected = selectedIds.has(item.id)
              const busy = busyIds.has(item.id)
              const published = item.effectiveStatus === "disponible"
              const statusLabel =
                published
                  ? "Disponible"
                  : item.status !== "disponible" && item.status !== "indisponible"
                    ? "À confirmer"
                    : "Indisponible"

              return (
                <Card
                  key={item.id}
                  className={cn(
                    "border-border shadow-sm",
                    selected && "border-primary/40 bg-primary/5"
                  )}
                >
                  <CardContent className="flex h-full flex-col gap-3 p-4">
                    <div className="flex items-start gap-3">
                      <label className="flex min-h-11 min-w-11 items-center justify-center">
                        <input
                          type="checkbox"
                          className="size-5 accent-primary"
                          checked={selected}
                          onChange={() => toggleSelect(item.id)}
                          disabled={busy || bulkDeleting}
                          aria-label={`Sélectionner ${item.brand ?? "la marque inconnue"} ${item.format ?? "sans grammage"}`}
                        />
                      </label>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-foreground">
                          {item.brand ?? "Marque inconnue"} · {item.format ?? "Format inconnu"}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {item.pointName ?? depot?.name ?? "Dépôt inconnu"}
                        </p>
                      </div>
                      <VendorStatusBadge status={item.effectiveStatus} label={statusLabel} />
                    </div>

                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                      <div>
                        <dt className="text-muted-foreground">Stock disponible</dt>
                        <dd className="font-medium tabular-nums text-foreground">
                          {item.availableQuantity ?? "—"}
                          {item.availableQuantity != null && (
                            <span className="text-muted-foreground"> / {item.quantity ?? "—"}</span>
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Réservé</dt>
                        <dd className="font-medium tabular-nums text-foreground">
                          {item.reservedQuantity}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Prix</dt>
                        <dd className="font-medium tabular-nums text-foreground">
                          {item.price != null ? formatPrice(item.price) : "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Mise à jour</dt>
                        <dd className="font-medium text-foreground">
                          {formatDateTime(item.updatedAt)}
                        </dd>
                      </div>
                    </dl>

                    {item.note && (
                      <p className="line-clamp-2 text-xs text-muted-foreground">
                        Note : {item.note}
                      </p>
                    )}

                    <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditor(item)}
                        disabled={busy || bulkDeleting}
                      >
                        <Pencil className="size-4" aria-hidden />
                        Modifier
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy || bulkDeleting}
                        onClick={() => void toggleStatus(item)}
                      >
                        <Power className="size-4" aria-hidden />
                        {published ? "Masquer" : "Publier"}
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        className="ml-auto"
                        disabled={busy || bulkDeleting}
                        onClick={() =>
                          setDeleteTarget({
                            ids: [item.id],
                            label: `${item.brand ?? "Marque inconnue"} ${item.format ?? "sans grammage"}`,
                            bulk: false,
                          })
                        }
                      >
                        {busy ? (
                          <Loader2 className="size-4 animate-spin" aria-hidden />
                        ) : (
                          <Trash2 className="size-4" aria-hidden />
                        )}
                        Supprimer
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}

        <TablePagination
          pagination={pagination}
          onPageChange={handlePageChange}
          disabled={bulkDeleting}
        />
      </VendorSectionCard>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Modifier la disponibilité</DialogTitle>
          </DialogHeader>
          <form ref={editFormRef} onSubmit={(event) => void handleEdit(event)} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="edit-dispo-brand">Marque</Label>
                <Select value={editBrand} onValueChange={(value) => setEditBrand(value ?? "")}>
                  <SelectTrigger id="edit-dispo-brand" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {depot?.brands.map((item) => (
                      <SelectItem key={item} value={item}>
                        {item}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-dispo-format">Grammage</Label>
                <Select value={editFormat} onValueChange={(value) => setEditFormat(value ?? "")}>
                  <SelectTrigger id="edit-dispo-format" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {depot?.formats.map((item) => (
                      <SelectItem key={item} value={item}>
                        {item}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-dispo-quantity">Quantité</Label>
                <Input
                  id="edit-dispo-quantity"
                  type="number"
                  min={0}
                  step={1}
                  value={editQuantity}
                  onChange={(event) => setEditQuantity(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-dispo-price">Prix (FCFA)</Label>
                <Input
                  id="edit-dispo-price"
                  type="number"
                  min={0}
                  step={1}
                  value={editPrice}
                  onChange={(event) => setEditPrice(event.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="edit-dispo-phone">Téléphone</Label>
                <Input
                  id="edit-dispo-phone"
                  type="tel"
                  value={editPhone}
                  onChange={(event) => setEditPhone(event.target.value)}
                  maxLength={30}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-dispo-expires">Expiration</Label>
                <Input
                  id="edit-dispo-expires"
                  type="datetime-local"
                  value={editExpiresAt}
                  onChange={(event) => setEditExpiresAt(event.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-dispo-note">Note</Label>
              <Textarea
                id="edit-dispo-note"
                rows={2}
                maxLength={500}
                value={editNote}
                onChange={(event) => setEditNote(event.target.value)}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <Label htmlFor="edit-dispo-status" className="text-xs">Disponible</Label>
              <Switch
                id="edit-dispo-status"
                checked={editStatus === "disponible"}
                onCheckedChange={(checked) =>
                  setEditStatus(checked ? "disponible" : "indisponible")
                }
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                Annuler
              </Button>
              <Button type="submit">Enregistrer les modifications</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !bulkDeleting) setDeleteTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer {deleteTarget?.label ?? "la disponibilité"} ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est définitive. Les réservations actives et leur historique restent protégés.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkDeleting}>Annuler</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={bulkDeleting}
              onClick={() => {
                if (deleteTarget) void performDelete(deleteTarget, deleteTarget.bulk)
              }}
            >
              {bulkDeleting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Trash2 className="size-4" aria-hidden />
              )}
              Confirmer la suppression
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
