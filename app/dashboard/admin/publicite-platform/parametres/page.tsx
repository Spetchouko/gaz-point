"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
import {
  AD_SLOTS,
  PUBLICITE_IMAGE_MAX_BYTES,
  PUBLICITE_IMAGE_MIME_TYPES,
  PUBLICITE_VIDEO_MAX_BYTES,
  PUBLICITE_VIDEO_MIME_TYPES,
  formatBytes,
} from "@/lib/publicite-config";
import { PUBLICITE_CACHE_TAG, PUBLICITE_CACHE_TTL } from "@/lib/publicite";
import {
  MapPin,
  Save,
  RefreshCw,
  AlertCircle,
  Loader2,
  Download,
  FileText,
  ShieldCheck,
  Clock,
  Database,
  BarChart2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

interface AdSlot {
  id: string;
  label: string;
  description: string | null;
  formatConfig: {
    presentation?: string;
    ratio?: string;
    columns?: number;
  } | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface SlotsResponse {
  slots: AdSlot[];
}

type FetchState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
};

function emptyState<T>(): FetchState<T> {
  return { data: null, loading: true, error: null };
}

const SURFACE_LABELS: Record<string, string> = {
  public: "Site public",
  client: "Dashboard client",
  vendor: "Dashboard vendeur",
};

const FORMAT_LABELS: Record<string, string> = {
  banner: "Bannière",
  card: "Carte promo",
  grid: "Grille asymétrique",
  carousel: "Carrousel",
};

function acceptedFormatsForSlot(): string {
  // Contraintes réelles du système d'upload (lib/publicite-config.ts + route upload)
  const images = "JPG, PNG, WebP";
  const videos = "MP4, WebM, OGG";
  return `Images : ${images}. Vidéos : ${videos}.`;
}

function visualTypeForSlot(format: string): string {
  if (format === "banner") return "Bannière horizontale (image ou vidéo courte)";
  if (format === "card") return "Visuel carte promo (image ou vidéo courte)";
  if (format === "grid") return "Visuel grille (image ou vidéo courte)";
  if (format === "carousel") return "Visuel carrousel (image ou vidéo courte)";
  return "Image ou vidéo";
}

export default function ParametresPage() {
  const [slotsState, setSlotsState] = useState<FetchState<AdSlot[]>>(emptyState());
  const [refreshKey, setRefreshKey] = useState(0);
  const cache = useRef(new Map<string, unknown>());

  // État de modification d'un slot
  const [editingSlot, setEditingSlot] = useState<AdSlot | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savingSlotId, setSavingSlotId] = useState<string | null>(null);

  // Formulaire de modification
  const [formLabel, setFormLabel] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formIsActive, setFormIsActive] = useState(true);

  const fetchSlots = useCallback(() => {
    const cacheKey = "/api/admin/publicite/slots";
    const cached = cache.current.get(cacheKey);
    if (cached && refreshKey === 0) {
      const data = cached as SlotsResponse;
      setSlotsState({ data: data.slots, loading: false, error: null });
      return;
    }

    const controller = new AbortController();
    setSlotsState((current) => ({
      data: current.data,
      loading: true,
      error: null,
    }));

    fetch("/api/admin/publicite/slots", {
      signal: controller.signal,
      headers: { accept: "application/json" },
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          throw new Error(payload?.error ?? `Erreur ${response.status} lors du chargement`);
        }
        const payload = (await response.json()) as SlotsResponse;
        cache.current.set(cacheKey, payload);
        setSlotsState({ data: payload.slots, loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setSlotsState((current) => ({
          data: current.data,
          loading: false,
          error: error instanceof Error ? error.message : "Impossible de charger les emplacements",
        }));
      });

    return () => controller.abort();
  }, [refreshKey]);

  useEffect(() => {
    return fetchSlots();
  }, [fetchSlots]);

  const refresh = useCallback(() => {
    cache.current.clear();
    setRefreshKey((value) => value + 1);
  }, []);

  const openEdit = (slot: AdSlot) => {
    setEditingSlot(slot);
    setFormLabel(slot.label);
    setFormDescription(slot.description ?? "");
    setFormIsActive(slot.isActive);
    setSaveError(null);
  };

  const closeEdit = () => {
    setEditingSlot(null);
    setSaveError(null);
  };

  const handleSave = async () => {
    if (!editingSlot) return;
    setSavingSlotId(editingSlot.id);
    setSaveError(null);

    try {
      const res = await fetch(
        `/api/admin/publicite/slots/${encodeURIComponent(editingSlot.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            label: formLabel.trim() || editingSlot.label,
            description: formDescription.trim() || null,
            isActive: formIsActive,
          }),
        }
      );

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Échec de la modification");
      }

      closeEdit();
      refresh();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Erreur inconnue lors de l'enregistrement");
    } finally {
      setSavingSlotId(null);
    }
  };

  if (slotsState.loading && !slotsState.data) {
    return (
      <Card className="flex h-96 flex-col items-center justify-center">
        <CardContent className="flex flex-col items-center justify-center gap-3">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Chargement…</p>
        </CardContent>
      </Card>
    );
  }

  if (slotsState.error && !slotsState.data) {
    return (
      <Card className="border-destructive/20 bg-destructive/5">
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <AlertCircle className="size-4 text-destructive" aria-hidden />
          <p className="text-sm text-destructive">{slotsState.error}</p>
          <Button variant="outline" size="sm" onClick={refresh}>
            Réessayer
          </Button>
        </CardContent>
      </Card>
    );
  }

  const slots = slotsState.data!;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">Paramètres publicitaires</h1>
          <p className="text-sm text-muted-foreground">
            Configuration active du moteur publicitaire GazPoints. Les modifications sont enregistrées en base de données et persistantes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={slotsState.loading}
            aria-label="Actualiser"
          >
            <RefreshCw className={cn("size-4", slotsState.loading && "animate-spin")} />
            <span className="ml-2 hidden sm:inline">Actualiser</span>
          </Button>
        </div>
      </div>

      {/* Registre des emplacements — modifiable */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Registre des emplacements</CardTitle>
          <CardDescription>
            Six emplacements stables. Le nom, la description et le statut (actif/inactif) sont modifiables.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Identifiant</TableHead>
                  <TableHead>Nom</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {slots.map((slot) => (
                  <TableRow key={slot.id}>
                    <TableCell className="font-mono text-xs">{slot.id}</TableCell>
                    <TableCell>
                      <span className="font-medium">{slot.label}</span>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs text-muted-foreground">{slot.description ?? "—"}</span>
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          "inline-flex items-center rounded px-2 py-1 text-xs font-medium",
                          slot.isActive ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"
                        )}
                      >
                        {slot.isActive ? "Actif" : "Inactif"}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEdit(slot)}
                        disabled={savingSlotId === slot.id}
                        aria-label={`Modifier ${slot.id}`}
                      >
                        {savingSlotId === slot.id ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : (
                          <Save className="size-3" aria-hidden />
                        )}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Dimensions recommandées */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dimensions recommandées des visuels publicitaires</CardTitle>
          <CardDescription>
            Respectez les dimensions recommandées pour garantir un affichage optimal de vos annonces sur GazPoints. Préparez vos visuels aux dimensions indiquées avant de les importer.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Les visuels sont affichés en <span className="font-medium text-foreground">object-contain</span> (entiers, sans recadrage ni déformation). Les dimensions ci-dessous sont des recommandations d&apos;export pour un rendu net ; le système n&apos;impose pas de dimension fixe à l&apos;import.
          </p>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[180px]">Emplacement</TableHead>
                  <TableHead>Catégorie</TableHead>
                  <TableHead className="text-right">Largeur (px)</TableHead>
                  <TableHead className="text-right">Hauteur (px)</TableHead>
                  <TableHead>Ratio L/H</TableHead>
                  <TableHead className="min-w-[180px]">Type de visuel adapté</TableHead>
                  <TableHead className="min-w-[180px]">Formats acceptés</TableHead>
                  <TableHead className="min-w-[140px]">Aperçu ratio</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {AD_SLOTS.map((slot) => (
                  <TableRow key={slot.id}>
                    <TableCell>
                      <div className="font-medium text-foreground">{slot.label}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">{slot.id}</div>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm">{SURFACE_LABELS[slot.surface] ?? slot.surface}</span>
                      <div className="text-[11px] text-muted-foreground">{FORMAT_LABELS[slot.format] ?? slot.format}</div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{slot.recommended.width}</TableCell>
                    <TableCell className="text-right tabular-nums">{slot.recommended.height}</TableCell>
                    <TableCell>
                      <span className="font-medium">{slot.recommended.ratio}</span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{visualTypeForSlot(slot.format)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {acceptedFormatsForSlot()}
                      <div className="mt-1 text-[11px]">Max image {formatBytes(PUBLICITE_IMAGE_MAX_BYTES)} · vidéo {formatBytes(PUBLICITE_VIDEO_MAX_BYTES)}</div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div
                          className="rounded border border-primary/30 bg-primary/10"
                          style={{ width: 56, aspectRatio: slot.recommended.ratioCss }}
                          aria-hidden
                        />
                        <span className="text-[11px] text-muted-foreground">{slot.recommended.ratioCss.replace("/", ":")}</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">Notes par emplacement</p>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              {AD_SLOTS.map((slot) => (
                <li key={slot.id}>
                  <span className="font-mono">{slot.id}</span> — {slot.recommended.note}
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>

      {/* Exportation des données */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Exportation des données</CardTitle>
          <CardDescription>
            Extraire les données publicitaires au format CSV. L&apos;export est généré côté serveur et ne contient aucune donnée sensible.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(["campaigns", "slots", "stats", "media"] as const).map((type) => {
              const labels: Record<string, { title: string; desc: string; icon: React.ElementType }> = {
                campaigns: { title: "Campagnes", desc: "Toutes les campagnes", icon: BarChart2 as React.ElementType },
                slots: { title: "Emplacements", desc: "Registre des emplacements", icon: MapPin as React.ElementType },
                stats: { title: "Statistiques", desc: "Impressions et clics", icon: FileText as React.ElementType },
                media: { title: "Médias", desc: "Visuels et vidéos", icon: Database as React.ElementType },
              };
              const info = labels[type];
              return (
                <Card key={type} className="rounded-xl border border-border p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <div className="flex size-8 items-center justify-center rounded bg-muted">
                      <info.icon className="size-4 text-primary" aria-hidden />
                    </div>
                    <h3 className="font-semibold text-foreground">{info.title}</h3>
                  </div>
                  <p className="mb-4 text-xs text-muted-foreground">{info.desc}</p>
                  <a
                    href={`/api/admin/publicite/export?type=${type}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Download className="size-3.5" aria-hidden />
                    Exporter CSV
                  </a>
                </Card>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Règles de diffusion */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Règles de diffusion</CardTitle>
          <CardDescription>Règles appliquées automatiquement côté serveur et affichage.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
            Une campagne n&apos;est diffusée que si elle est publiée (active ou programmée), non suspendue, dans sa fenêtre de dates et munie d&apos;un visuel valide.
          </p>
          <p className="flex items-start gap-2">
            <MapPin className="mt-0.5 size-3.5 shrink-0 text-info" aria-hidden />
            Chaque emplacement est indépendant : une campagne multi-emplacements apparaît sur chacun des emplacements ciblés.
          </p>
          <p className="flex items-start gap-2">
            <Clock className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
            Les redirections n&apos;acceptent que les URL publiques http/https.
          </p>
        </CardContent>
      </Card>

      {/* Cache et performances */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cache et performances</CardTitle>
          <CardDescription>Paramètres de cache et comportement de chargement.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium text-foreground">TTL du cache</p>
            <p className="text-sm text-muted-foreground">{PUBLICITE_CACHE_TTL} secondes</p>
          </div>
          <div>
            <p className="text-xs font-medium text-foreground">Tag de cache</p>
            <p className="text-sm text-muted-foreground">
              <code className="text-xs">{PUBLICITE_CACHE_TAG}</code>
            </p>
          </div>
          <p className="col-span-full text-sm text-muted-foreground">
            Les campagnes sont mises en cache et invalidées immédiatement à chaque création, modification, suspension, réactivation ou suppression. Une seule requête serveur alimente tous les emplacements de la page publique.
          </p>
        </CardContent>
      </Card>

      {/* Limites d'import */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Limites d&apos;import</CardTitle>
          <CardDescription>
            Aucune dimension n&apos;est imposée aux visuels ; seuls le format et le poids sont contrôlés.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="font-medium text-foreground">Images</p>
            <p className="text-muted-foreground">
              {PUBLICITE_IMAGE_MIME_TYPES.join(", ")} — max {formatBytes(PUBLICITE_IMAGE_MAX_BYTES)}
            </p>
          </div>
          <div>
            <p className="font-medium text-foreground">Vidéos</p>
            <p className="text-muted-foreground">
              {PUBLICITE_VIDEO_MIME_TYPES.join(", ")} — max {formatBytes(PUBLICITE_VIDEO_MAX_BYTES)}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Dialog de modification d'emplacement */}
      <Dialog open={Boolean(editingSlot)} onOpenChange={(open) => { if (!open) closeEdit(); }}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Modifier l&apos;emplacement</DialogTitle>
            <DialogDescription>
              Modifiez le nom, la description et le statut de <span className="font-mono">{editingSlot?.id}</span>.
            </DialogDescription>
          </DialogHeader>
          <Separator className="my-4" />
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void handleSave(); }}>
            <div className="space-y-2">
              <Label htmlFor="slot-label">Nom de l&apos;emplacement</Label>
              <Input
                id="slot-label"
                value={formLabel}
                onChange={(e) => setFormLabel(e.target.value)}
                disabled={savingSlotId === editingSlot?.id}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="slot-description">Description</Label>
              <Input
                id="slot-description"
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                disabled={savingSlotId === editingSlot?.id}
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Switch
                  id="slot-is-active"
                  checked={formIsActive}
                  onCheckedChange={setFormIsActive}
                  disabled={savingSlotId === editingSlot?.id}
                />
                <Label htmlFor="slot-is-active">Emplacement actif</Label>
              </div>
            </div>
            {saveError ? (
              <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
                {saveError}
              </div>
            ) : null}
          </form>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeEdit} disabled={savingSlotId === editingSlot?.id}>
              Annuler
            </Button>
            <Button type="button" onClick={() => void handleSave()} disabled={savingSlotId === editingSlot?.id}>
              {savingSlotId === editingSlot?.id ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
