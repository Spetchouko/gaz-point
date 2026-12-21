"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Play,
  Image as ImageIcon,
  Video as VideoIcon,
  Clock,
  ShieldCheck,
  AlertCircle,
  Trash2,
  Link as LinkIcon,
  MapPin,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { FileUploadZone, type UploadedMedia } from "./FileUploadZone";
import {
  AD_SLOTS,
  computeCampaignStatus,
  getSlotInfo,
  validatePubliciteUrl,
} from "@/lib/publicite-config";

const STEPS = [
  { key: "visual", label: "1. Visuel", icon: ImageIcon },
  { key: "slots", label: "2. Emplacements", icon: MapPin },
  { key: "scheduling", label: "3. Lien & dates", icon: Clock },
  { key: "review", label: "4. Vérification", icon: ShieldCheck },
] as const;

type StepKey = (typeof STEPS)[number]["key"];

export interface CampaignSlot {
  id: string;
  label: string;
  description?: string | null;
}

export interface InitialCampaign {
  id?: string;
  image: string | null;
  mediaType?: "image" | "video" | null;
  slotIds: string[] | null;
  linkUrl: string | null;
  startAt: string | Date | null;
  endAt: string | Date | null;
}

type FormMedia = {
  url: string;
  kind: "image" | "video";
  originalName: string;
  size: number | null;
  type: string;
  dimensions: { width: number; height: number } | null;
};

interface CreationForm {
  media: FormMedia | null;
  slotIds: string[];
  linkUrl: string;
  startAt: string;
  endAt: string;
}

interface CreationWizardProps {
  slots?: CampaignSlot[];
  /** ID de campagne pour le mode édition (PATCH). */
  campaignId?: string;
  initialCampaign?: InitialCampaign;
  onSuccess?: (campaignId: string) => void;
}

function toDateInputValue(value: string | Date | null | undefined): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDateInputValue(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toISOString();
}

function formatCongoDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return date.toLocaleString("fr-FR", { timeZone: "Africa/Douala" });
}

export function CreationWizard({
  slots = AD_SLOTS.map((slot) => ({
    id: slot.id,
    label: slot.label,
    description: slot.description,
  })),
  campaignId,
  initialCampaign,
  onSuccess,
}: CreationWizardProps) {
  const router = useRouter();
  const isEditing = Boolean(campaignId);
  const [step, setStep] = useState<StepKey>("visual");
  const [form, setForm] = useState<CreationForm>(() => ({
    media: initialCampaign?.image
      ? {
          url: initialCampaign.image,
          kind: initialCampaign.mediaType === "video" ? "video" : "image",
          originalName: initialCampaign.image.split("/").pop() ?? "Visuel",
          size: null,
          type:
            initialCampaign.mediaType === "video" ? "video" : "image",
          dimensions: null,
        }
      : null,
    slotIds: Array.isArray(initialCampaign?.slotIds)
      ? initialCampaign!.slotIds.filter((id) =>
          (AD_SLOTS as readonly { id: string }[]).some((s) => s.id === id)
        )
      : [],
    linkUrl: initialCampaign?.linkUrl ?? "",
    startAt: toDateInputValue(initialCampaign?.startAt),
    endAt: toDateInputValue(initialCampaign?.endAt),
  }));
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const currentStepIndex = STEPS.findIndex((s) => s.key === step);
  const isFirstStep = currentStepIndex === 0;
  const isLastStep = currentStepIndex === STEPS.length - 1;

  const linkError = validatePubliciteUrl(form.linkUrl);
  const startIso = fromDateInputValue(form.startAt);
  const endIso = fromDateInputValue(form.endAt);
  const datesError =
    startIso && endIso && new Date(endIso).getTime() <= new Date(startIso).getTime()
      ? "La date de fin doit être postérieure à la date de début."
      : null;

  const canProceed = () => {
    switch (step) {
      case "visual":
        return form.media !== null;
      case "slots":
        return form.slotIds.length > 0;
      case "scheduling":
        return linkError === null && datesError === null;
      default:
        return true;
    }
  };

  const updateForm = (updates: Partial<CreationForm>) => {
    setForm((prev) => ({ ...prev, ...updates }));
  };

  const goNext = () => {
    if (!canProceed()) return;
    const next = STEPS[currentStepIndex + 1];
    if (next) {
      setSubmitError(null);
      setStep(next.key);
    }
  };

  const goPrev = () => {
    const prev = STEPS[currentStepIndex - 1];
    if (prev) {
      setSubmitError(null);
      setStep(prev.key);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.media) {
      setSubmitError("Un visuel est requis");
      return;
    }
    if (form.slotIds.length === 0) {
      setSubmitError("Sélectionnez au moins un emplacement");
      return;
    }
    if (linkError) {
      setSubmitError(linkError);
      return;
    }
    if (datesError) {
      setSubmitError(datesError);
      return;
    }

    setSubmitError(null);
    setSubmitting(true);

    try {
      const payload = {
        image: form.media?.url ?? "",
        mediaType: form.media?.kind ?? "image",
        slotIds: form.slotIds ?? [],
        linkUrl: (form.linkUrl ?? "").trim() || null,
        startAt: startIso ?? "",
        endAt: endIso ?? "",
      };

      const res = await fetch(
        isEditing
          ? `/api/admin/publicite/${encodeURIComponent(campaignId!)}`
          : "/api/admin/publicite",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(payload),
        }
      );

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const fieldDetails =
          data?.details && typeof data.details === "object"
            ? Object.values(data.details).flat().join(" — ")
            : "";
        throw new Error(
          [data.error || "Erreur lors de l'enregistrement", fieldDetails]
            .filter(Boolean)
            .join(" : ")
        );
      }

      setSubmitting(false);
      toast.success(
        isEditing ? "Campagne mise à jour" : "Campagne créée avec succès"
      );
      const savedId: string =
        data.publicite?.id ?? data.id ?? campaignId ?? "";
      onSuccess?.(savedId);
      router.push("/dashboard/admin/publicite-platform/campagnes");
      router.refresh();
    } catch (err) {
      setSubmitting(false);
      const message = err instanceof Error ? err.message : "Erreur inconnue";
      setSubmitError(message);
      toast.error(message);
    }
  };

  const progress = ((currentStepIndex + 1) / STEPS.length) * 100;
  const computedStatus = computeCampaignStatus(startIso, endIso);

  return (
    <Card className="max-w-3xl mx-auto">
      <CardHeader className="pb-4 border-b">
        <div className="flex items-center justify-between gap-4">
          <div>
            <CardTitle className="text-lg font-semibold">
              {isEditing
                ? "Modifier la campagne publicitaire"
                : "Nouvelle campagne publicitaire"}
            </CardTitle>
            <CardDescription className="mt-1">
              Visuel, emplacements, URL de redirection et dates de diffusion
            </CardDescription>
          </div>
          <div className="shrink-0 text-xs font-medium text-muted-foreground">
            Étape {currentStepIndex + 1} sur {STEPS.length}
          </div>
        </div>

        <div className="mt-4 h-1.5 w-full rounded-full bg-muted overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <div
          className="grid grid-cols-2 gap-1 border-b border-border p-3 sm:grid-cols-4"
          role="tablist"
          aria-label="Étapes de création"
        >
          {STEPS.map((s, idx) => {
            const isDone = idx < currentStepIndex;
            const isActive = s.key === step;
            const Icon = s.icon;
            return (
              <button
                key={s.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  if (idx <= currentStepIndex) {
                    setSubmitError(null);
                    setStep(s.key);
                  }
                }}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors",
                  isActive
                    ? "bg-primary/10 text-primary"
                    : isDone
                      ? "bg-muted/60 text-muted-foreground"
                      : "text-muted-foreground",
                  idx > currentStepIndex && "cursor-default opacity-70"
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{s.label}</span>
                {isDone ? (
                  <Check className="ml-auto size-3.5 shrink-0" aria-hidden />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="p-6" role="tabpanel">
          {step === "visual" ? (
            <VisualStep form={form} updateForm={updateForm} />
          ) : null}
          {step === "slots" ? (
            <SlotsStep slots={slots} form={form} updateForm={updateForm} />
          ) : null}
          {step === "scheduling" ? (
            <SchedulingStep
              form={form}
              updateForm={updateForm}
              linkError={linkError}
              datesError={datesError}
            />
          ) : null}
          {step === "review" ? (
            <ReviewStep
              form={form}
              computedStatus={computedStatus}
              startIso={startIso}
              endIso={endIso}
            />
          ) : null}
        </div>
      </CardContent>

      <CardFooter className="flex items-center justify-between gap-3 p-6 flex-wrap">
        <div className="min-w-0">
          {submitError ? (
            <div
              role="alert"
              className="flex items-center gap-1.5 text-sm text-destructive"
            >
              <AlertCircle className="size-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-3">
          {!isFirstStep ? (
            <Button
              type="button"
              variant="outline"
              onClick={goPrev}
              disabled={submitting}
            >
              <ChevronLeft className="size-4 mr-1" aria-hidden />
              Retour
            </Button>
          ) : null}

          {isLastStep ? (
            <Button
              type="button"
              variant="default"
              onClick={handleSubmit}
              disabled={submitting}
              className="px-6"
            >
              {submitting ? (
                <>
                  <Play className="size-4 animate-spin mr-1.5" aria-hidden />
                  Enregistrement…
                </>
              ) : (
                <>
                  <Play className="size-4 mr-1.5" aria-hidden />
                  {isEditing ? "Enregistrer" : "Publier la campagne"}
                </>
              )}
            </Button>
          ) : (
            <Button
              type="button"
              variant="default"
              onClick={goNext}
              disabled={!canProceed() || submitting}
            >
              Continuer
              <ChevronRight className="size-4 ml-1" aria-hidden />
            </Button>
          )}
        </div>
      </CardFooter>
    </Card>
  );
}

function VisualStep({
  form,
  updateForm,
}: {
  form: CreationForm;
  updateForm: (updates: Partial<CreationForm>) => void;
}) {
  const media = form.media;

  const handleMediaChange = (uploaded: UploadedMedia | null) => {
    if (!uploaded) {
      updateForm({ media: null });
      return;
    }
    updateForm({
      media: {
        url: uploaded.url,
        kind: uploaded.kind,
        originalName: uploaded.originalName,
        size: uploaded.size,
        type: uploaded.type,
        dimensions: uploaded.dimensions,
      },
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-sm font-semibold text-foreground uppercase tracking-wider">
          Visuel de la campagne
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Importez l&apos;image ou la vidéo diffusée. Aucun titre, texte ou slogan
          n&apos;est requis ni affiché : le visuel porte le message.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <FileUploadZone onMediaChange={handleMediaChange} />
        </div>

        <div>
          {media ? (
            <Card className="p-4">
              <CardHeader className="p-0 pb-3">
                <CardTitle className="text-sm font-medium">
                  Aperçu du visuel
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 space-y-3">
                <div className="overflow-hidden rounded-lg border border-border bg-muted/40">
                  {media.kind === "video" ? (
                    <video
                      src={media.url}
                      controls
                      muted
                      playsInline
                      preload="metadata"
                      className="max-h-64 w-full object-contain bg-black"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={media.url}
                      alt="Aperçu du visuel publicitaire"
                      className="max-h-64 w-full object-contain"
                    />
                  )}
                </div>
                <dl className="text-xs text-muted-foreground space-y-1">
                  <div className="flex justify-between gap-3">
                    <dt>Type</dt>
                    <dd className="font-medium text-foreground">
                      {media.kind === "image" ? "Image" : "Vidéo"}
                    </dd>
                  </div>
                  {media.originalName ? (
                    <div className="flex justify-between gap-3">
                      <dt>Fichier</dt>
                      <dd className="truncate font-medium text-foreground">
                        {media.originalName}
                      </dd>
                    </div>
                  ) : null}
                  {media.size ? (
                    <div className="flex justify-between gap-3">
                      <dt>Taille</dt>
                      <dd className="font-medium text-foreground">
                        {Math.round(media.size / 1024)} Ko
                      </dd>
                    </div>
                  ) : null}
                  {media.dimensions ? (
                    <div className="flex justify-between gap-3">
                      <dt>Dimensions</dt>
                      <dd className="font-medium text-foreground">
                        {media.dimensions.width} × {media.dimensions.height} px
                      </dd>
                    </div>
                  ) : null}
                </dl>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => updateForm({ media: null })}
                >
                  <Trash2 className="size-4 mr-1" aria-hidden />
                  Retirer le visuel
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="flex h-full min-h-40 items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center">
              <div className="space-y-2 text-muted-foreground">
                {form.media?.kind === "video" ? (
                  <VideoIcon className="mx-auto size-8" aria-hidden />
                ) : (
                  <ImageIcon className="mx-auto size-8" aria-hidden />
                )}
                <p className="text-xs">
                  Aucun visuel sélectionné. Importez une image ou une vidéo pour
                  continuer.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SlotsStep({
  slots,
  form,
  updateForm,
}: {
  slots: CampaignSlot[];
  form: CreationForm;
  updateForm: (updates: Partial<CreationForm>) => void;
}) {
  const toggleSlot = (slotId: string) => {
    updateForm({
      slotIds: form.slotIds.includes(slotId)
        ? form.slotIds.filter((id) => id !== slotId)
        : [...form.slotIds, slotId],
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-sm font-semibold text-foreground uppercase tracking-wider">
          Emplacements de diffusion
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Sélectionnez un ou plusieurs emplacements. La campagne sera diffusée
          indépendamment sur chaque emplacement ciblé.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {slots.map((slot) => {
          const selected = form.slotIds.includes(slot.id);
          const info = getSlotInfo(slot.id);
          return (
            <button
              key={slot.id}
              type="button"
              aria-pressed={selected}
              onClick={() => toggleSlot(slot.id)}
              className={cn(
                "flex items-start gap-3 rounded-lg border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                selected
                  ? "border-primary bg-primary/10"
                  : "border-border bg-card hover:bg-muted/50"
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border",
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-muted-foreground/40"
                )}
              >
                {selected ? <Check className="size-3" aria-hidden /> : null}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-primary">
                  {slot.id}
                </span>
                <span className="block text-sm font-medium text-foreground">
                  {slot.label || info.label}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {slot.description || info.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {form.slotIds.length > 0 ? (
        <p className="rounded-lg bg-success/10 px-3 py-2 text-sm text-foreground">
          {form.slotIds.length} emplacement
          {form.slotIds.length > 1 ? "s" : ""} sélectionné
          {form.slotIds.length > 1 ? "s" : ""}.
        </p>
      ) : null}
    </div>
  );
}

function SchedulingStep({
  form,
  updateForm,
  linkError,
  datesError,
}: {
  form: CreationForm;
  updateForm: (updates: Partial<CreationForm>) => void;
  linkError: string | null;
  datesError: string | null;
}) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-sm font-semibold text-foreground uppercase tracking-wider">
          Lien de redirection et période de diffusion
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Laissez les dates vides pour diffuser immédiatement sans date de fin.
          Le statut est calculé automatiquement selon les dates.
        </p>
      </div>

      <div className="space-y-2">
        <label
          htmlFor="campagne-link-url"
          className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
        >
          <LinkIcon className="size-3.5" aria-hidden />
          URL de redirection (optionnelle, http/https uniquement)
        </label>
        <input
          id="campagne-link-url"
          type="url"
          inputMode="url"
          placeholder="https://www.gazpoints.com/..."
          value={form.linkUrl}
          onChange={(e) => updateForm({ linkUrl: e.target.value })}
          aria-invalid={Boolean(linkError)}
          className="w-full h-10 rounded-lg border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
        />
        {linkError ? (
          <p className="text-xs text-destructive" role="alert">
            {linkError}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label
            htmlFor="campagne-start-at"
            className="text-xs font-medium text-muted-foreground"
          >
            Date et heure de début
          </label>
          <input
            id="campagne-start-at"
            type="datetime-local"
            value={form.startAt}
            onChange={(e) => updateForm({ startAt: e.target.value })}
            className="w-full h-10 rounded-lg border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <p className="text-xs text-muted-foreground">
            Vide = dès maintenant
          </p>
        </div>
        <div className="space-y-2">
          <label
            htmlFor="campagne-end-at"
            className="text-xs font-medium text-muted-foreground"
          >
            Date et heure de fin
          </label>
          <input
            id="campagne-end-at"
            type="datetime-local"
            value={form.endAt}
            onChange={(e) => updateForm({ endAt: e.target.value })}
            aria-invalid={Boolean(datesError)}
            className="w-full h-10 rounded-lg border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <p className="text-xs text-muted-foreground">
            Vide = sans date de fin
          </p>
        </div>
      </div>

      {datesError ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {datesError}
        </p>
      ) : null}
    </div>
  );
}

function ReviewStep({
  form,
  computedStatus,
  startIso,
  endIso,
}: {
  form: CreationForm;
  computedStatus: "scheduled" | "active" | "expired";
  startIso: string | null;
  endIso: string | null;
}) {
  const statusLabel: Record<string, string> = {
    active: "En cours (diffusion immédiate)",
    scheduled: "Programmée (début futur)",
    expired: "Expirée (date de fin dépassée)",
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-sm font-semibold text-foreground uppercase tracking-wider">
          Récapitulatif avant enregistrement
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Vérifiez le visuel, les emplacements, le lien et les dates.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-4">
          <CardHeader className="p-0 pb-3">
            <CardTitle className="text-sm font-medium">Visuel</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="flex min-h-32 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40">
              {form.media ? (
                form.media.kind === "video" ? (
                  <video
                    src={form.media.url}
                    controls
                    muted
                    playsInline
                    preload="metadata"
                    className="max-h-48 w-full object-contain bg-black"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={form.media.url}
                    alt="Aperçu du visuel publicitaire"
                    className="max-h-48 w-full object-contain"
                  />
                )
              ) : (
                <span className="text-xs text-muted-foreground">
                  Aucun visuel
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="p-4">
          <CardHeader className="p-0 pb-3">
            <CardTitle className="text-sm font-medium">
              Diffusion
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Emplacements</dt>
                <dd className="text-right font-medium">
                  {form.slotIds.length > 0
                    ? form.slotIds.map((s) => getSlotInfo(s).short).join(", ")
                    : "Aucun"}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Lien</dt>
                <dd className="max-w-[60%] truncate text-right font-medium text-primary">
                  {form.linkUrl.trim() || "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Début</dt>
                <dd className="text-right font-medium">
                  {formatCongoDate(startIso)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Fin</dt>
                <dd className="text-right font-medium">
                  {formatCongoDate(endIso)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Statut calculé</dt>
                <dd className="text-right font-medium">
                  {statusLabel[computedStatus]}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>

      <p className="rounded-lg bg-info/10 px-3 py-2 text-sm text-muted-foreground">
        La campagne apparaîtra uniquement lorsqu&apos;elle est publiée, non
        suspendue, dans sa période de diffusion et avec un média disponible.
      </p>
    </div>
  );
}
