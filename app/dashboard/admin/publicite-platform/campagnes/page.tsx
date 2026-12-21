"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
} from "@/components/ui/card";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
  TableHead,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import {
  Pencil,
  Trash2,
  Pause,
  Play,
  BarChart2,
  Eye,
  EyeOff,
  RefreshCw,
  Plus,
  AlertCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { AD_SLOTS, getSlotInfo, sanitizeCampaignUrl } from "@/lib/publicite-config";
import { toast } from "sonner";

type CampaignStatus =
  | "draft"
  | "scheduled"
  | "active"
  | "suspended"
  | "expired";

interface Campagne {
  id: string;
  image: string | null;
  mediaType: "image" | "video";
  linkUrl: string | null;
  slotIds: string[];
  status: CampaignStatus;
  mode?: string;
  priority?: number;
  displayOrder?: number;
  startAt: string | Date | null;
  endAt: string | Date | null;
  createdAt: string | Date;
  impressions?: number;
  clicks?: number;
}

interface Pagination {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface ApiResponse {
  publicites: Campagne[];
  pagination: Pagination;
}

const statusLabels: Record<string, string> = {
  draft: "Brouillon",
  scheduled: "Programmée",
  active: "En cours",
  suspended: "Suspendue",
  expired: "Terminée",
};

const statutCouleur: Record<string, string> = {
  active: "bg-success/15 text-success",
  scheduled: "bg-info/15 text-info",
  suspended: "bg-warning/15 text-warning",
  expired: "bg-destructive/15 text-destructive",
  draft: "bg-muted text-muted-foreground",
};

const PAGE_SIZE = 20;

function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ctr(campaign: Campagne): string {
  const impressions = campaign.impressions ?? 0;
  const clicks = campaign.clicks ?? 0;
  if (impressions <= 0) return "0 %";
  return `${((clicks / impressions) * 100).toFixed(2)} %`;
}

export default function CampagnesPage() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [slotFilter, setSlotFilter] = useState<string>("all");
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput, 350);
  const [page, setPage] = useState(1);
  const [campagnes, setCampagnes] = useState<Campagne[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    total: 0,
    page: 1,
    pageSize: PAGE_SIZE,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (slotFilter !== "all") params.set("slot", slotFilter);
    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
    params.set("page", String(page));
    params.set("pageSize", String(PAGE_SIZE));
    return params.toString();
  }, [statusFilter, slotFilter, debouncedSearch, page]);

  useEffect(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    fetch(`/api/admin/publicite?${query}`, {
      headers: { Accept: "application/json" },
      credentials: "include",
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(
            body.error ||
              `Erreur ${res.status} : impossible de charger les campagnes`
          );
        }
        const data: ApiResponse = await res.json();
        if (controller.signal.aborted) return;
        setCampagnes(data.publicites ?? []);
        setPagination(
          data.pagination ?? {
            total: 0,
            page: 1,
            pageSize: PAGE_SIZE,
            totalPages: 1,
          }
        );
        setError(null);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Erreur de chargement"
        );
      })
      .finally(() => {
        if (abortRef.current === controller) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [query, refreshKey]);

  const refresh = useCallback(() => {
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }, []);

  const runAction = useCallback(
    async (id: string, action: "suspend" | "reactivate" | "delete") => {
      setActionId(id);
      try {
        if (action === "delete") {
          const confirmed = window.confirm(
            "Supprimer définitivement cette campagne publicitaire ?"
          );
          if (!confirmed) return;
          const res = await fetch(`/api/admin/publicite/${id}`, {
            method: "DELETE",
            credentials: "include",
          });
          const body = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(body.error || "Échec de la suppression");
          toast.success("Campagne supprimée");
        } else {
          const res = await fetch(`/api/admin/publicite/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ action }),
          });
          const body = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(body.error || "Échec de l'opération");
          toast.success(
            action === "suspend"
              ? "Campagne suspendue"
              : "Campagne réactivée"
          );
        }
        refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur inattendue");
      } finally {
        setActionId(null);
      }
    },
    [refresh]
  );

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Campagnes publicitaires</h1>
          <p className="text-sm text-muted-foreground">
            Visuels, emplacements, programmation, performances et actions
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={loading}
            aria-label="Rafraîchir la liste"
          >
            <RefreshCw className={cn("size-4", loading && "animate-spin")} />
            Rafraîchir
          </Button>
          <Button
            render={
              <Link href="/dashboard/admin/publicite-platform/campagnes/nouvelle" />
            }
            nativeButton={false}
          >
            <Plus className="size-4" aria-hidden />
            Nouvelle campagne
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Filtres</CardTitle>
          <CardDescription>
            {pagination.total} campagne{pagination.total > 1 ? "s" : ""} trouvée
            {pagination.total > 1 ? "s" : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="filtre-statut"
              className="text-xs font-medium text-muted-foreground"
            >
              Statut
            </label>
            <select
              id="filtre-statut"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="all">Tous les statuts</option>
              <option value="active">En cours</option>
              <option value="scheduled">Programmée</option>
              <option value="suspended">Suspendue</option>
              <option value="expired">Terminée</option>
              <option value="draft">Brouillon</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="filtre-emplacement"
              className="text-xs font-medium text-muted-foreground"
            >
              Emplacement
            </label>
            <select
              id="filtre-emplacement"
              value={slotFilter}
              onChange={(e) => {
                setSlotFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="all">Tous les emplacements</option>
              {AD_SLOTS.map((slot) => (
                <option key={slot.id} value={slot.id}>
                  {slot.id} — {slot.short}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="filtre-recherche"
              className="text-xs font-medium text-muted-foreground"
            >
              Recherche
            </label>
            <Input
              id="filtre-recherche"
              placeholder="URL, identifiant…"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </CardContent>
      </Card>

      {error ? (
        <Card className="border-destructive/20 bg-destructive/5">
          <CardContent className="flex flex-wrap items-center gap-3 p-4">
            <AlertCircle className="size-4 text-destructive" aria-hidden />
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" size="sm" onClick={refresh}>
              Réessayer
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="pt-4">
          {loading && campagnes.length === 0 ? (
            <div className="h-64 animate-pulse rounded-lg bg-muted" />
          ) : campagnes.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Aucune campagne trouvée avec ces filtres.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Aperçu</TableHead>
                      <TableHead>Emplacements</TableHead>
                      <TableHead>Statut</TableHead>
                      <TableHead>Période</TableHead>
                      <TableHead className="text-right">Impressions</TableHead>
                      <TableHead className="text-right">Clics</TableHead>
                      <TableHead className="text-right">CTR</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {campagnes.map((camp) => {
                      const slots = camp.slotIds ?? [];
                      const href = sanitizeCampaignUrl(camp.linkUrl);
                      const busy = actionId === camp.id;
                      const canSuspend =
                        camp.status === "active" || camp.status === "scheduled";
                      const canReactivate = camp.status === "suspended";
                      return (
                        <TableRow key={camp.id}>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="relative size-14 overflow-hidden rounded-md border border-border bg-muted">
                                {camp.image ? (
                                  camp.mediaType === "video" ? (
                                    <video
                                      src={camp.image}
                                      muted
                                      playsInline
                                      preload="metadata"
                                      className="h-full w-full object-contain bg-black"
                                      aria-label="Aperçu vidéo"
                                    />
                                  ) : (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={camp.image}
                                      alt="Aperçu de la campagne"
                                      className="h-full w-full object-contain"
                                      loading="lazy"
                                    />
                                  )
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-[10px] text-muted-foreground">
                                    Aucun
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                  {camp.mediaType === "video" ? (
                                    <>
                                      <Eye className="size-3" aria-hidden />
                                      Vidéo
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="size-3" aria-hidden />
                                      Image
                                    </>
                                  )}
                                </span>
                                <p className="mt-1 max-w-[180px] truncate text-[11px] text-muted-foreground">
                                  {href ? (
                                    <a
                                      href={href}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-primary hover:underline"
                                    >
                                      {href}
                                    </a>
                                  ) : (
                                    "Sans lien"
                                  )}
                                </p>
                              </div>
                            </div>
                          </TableCell>

                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {slots.length > 0 ? (
                                slots.map((slotId) => (
                                  <span
                                    key={slotId}
                                    title={getSlotInfo(slotId).label}
                                    className="inline-flex items-center rounded border border-border px-1.5 py-0.5 text-[11px] font-medium"
                                  >
                                    {slotId}
                                  </span>
                                ))
                              ) : (
                                <span className="text-xs text-muted-foreground">
                                  —
                                </span>
                              )}
                            </div>
                          </TableCell>

                          <TableCell>
                            <span
                              className={cn(
                                "inline-flex items-center rounded px-2 py-1 text-xs font-medium",
                                statutCouleur[camp.status] ?? ""
                              )}
                            >
                              {statusLabels[camp.status] ?? camp.status}
                            </span>
                          </TableCell>

                          <TableCell>
                            <div className="text-xs text-muted-foreground">
                              <div>Début : {formatDate(camp.startAt)}</div>
                              <div>Fin : {formatDate(camp.endAt)}</div>
                            </div>
                          </TableCell>

                          <TableCell className="text-right tabular-nums">
                            {camp.impressions ?? 0}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {camp.clicks ?? 0}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {ctr(camp)}
                          </TableCell>

                          <TableCell>
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Voir les statistiques"
                                title="Voir les statistiques"
                                render={
                                  <Link
                                    href={`/dashboard/admin/publicite-platform/statistiques?campagne=${encodeURIComponent(camp.id)}`}
                                  />
                                }
                                nativeButton={false}
                              >
                                <BarChart2 className="size-4" aria-hidden />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Modifier la campagne"
                                title="Modifier"
                                render={
                                  <Link
                                    href={`/dashboard/admin/publicite-platform/campagnes/${encodeURIComponent(camp.id)}/modifier`}
                                  />
                                }
                                nativeButton={false}
                              >
                                <Pencil className="size-4" aria-hidden />
                              </Button>
                              {canSuspend ? (
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label="Suspendre la campagne"
                                  title="Suspendre"
                                  disabled={busy}
                                  onClick={() => void runAction(camp.id, "suspend")}
                                >
                                  <Pause className="size-4" aria-hidden />
                                </Button>
                              ) : null}
                              {canReactivate ? (
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label="Réactiver la campagne"
                                  title="Réactiver"
                                  disabled={busy}
                                  onClick={() =>
                                    void runAction(camp.id, "reactivate")
                                  }
                                >
                                  <Play className="size-4" aria-hidden />
                                </Button>
                              ) : null}
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Supprimer la campagne"
                                title="Supprimer"
                                disabled={busy}
                                onClick={() => void runAction(camp.id, "delete")}
                                className="text-destructive hover:text-destructive"
                              >
                                <Trash2 className="size-4" aria-hidden />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {pagination.totalPages > 1 ? (
                <div className="mt-4 flex items-center justify-between text-sm">
                  <p className="text-muted-foreground">
                    Page {pagination.page} sur {pagination.totalPages}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pagination.page <= 1 || loading}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Précédent
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={
                        pagination.page >= pagination.totalPages || loading
                      }
                      onClick={() =>
                        setPage((p) => Math.min(pagination.totalPages, p + 1))
                      }
                    >
                      Suivant
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
