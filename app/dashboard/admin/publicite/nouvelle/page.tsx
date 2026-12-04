"use client";

import { useRef, useState, useCallback } from "react";
import Link from "next/link";
import { FileText, ArrowLeft, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { AdminPageHeader } from "@/app/_components/dashboard/admin";
import { AdBannerCard } from "@/app/_components/ad-banner-card";
import { formatBytes } from "@/lib/publicite-config";

type AdType = {
  id: string;
  title: string;
  description: string | null;
  image: string | null;
  price: number | null;
  priceLabel: string | null;
  location: string | null;
  phone: string | null;
  linkUrl: string | null;
  slot: string;
  startAt: string | null;
  endAt: string | null;
  duration: number | null;
  priority: number;
  displayOrder: number;
  mode: "composed" | "full_banner";
  textAlign?: string | null;
  textColor?: string | null;
  backgroundOverlay?: string | null;
  imageFit?: string | null;
  titlePosition?: string | null;
  descriptionPosition?: string | null;
};

const SLOT_OPTIONS = [
  { value: "home_hero", label: "Accueil — sous la bannière", hint: "Juste sous la section d'accueil" },
  { value: "home_search", label: "Accueil — au-dessus de « Trouver mon Gaz »", hint: "Avant la recherche de PV" },
  { value: "PUBLIC_ABOVE_CURRENT_SITUATION", label: "Au-dessus de « Situation courante »", hint: "Avant Situation courante" },
  { value: "PUBLIC_ABOVE_BENEFITS", label: "Au-dessus de « Ce que cela vous apporte »", hint: "Avant Ce que cela vous apporte" },
  { value: "PUBLIC_ABOVE_RELIABILITY", label: "Au-dessus de « Fiabilité des informations »", hint: "Avant Fiabilité des informations" },
  { value: "PUBLIC_ABOVE_SUBSCRIPTION_PLANS", label: "Au-dessus de « Nos profils d'abonnement »", hint: "Avant Nos profils d'abonnement" },
];

const DURATION_OPTIONS = [
  { value: 5, label: "5 secondes" },
  { value: 10, label: "10 secondes" },
  { value: 15, label: "15 secondes" },
  { value: 20, label: "20 secondes" },
  { value: 30, label: "30 secondes" },
];

const TIMEZONE = "Africa/Douala";

// --- Définition des 5 étapes du parcours ---
type StepId = "general" | "content" | "placement" | "schedule" | "review";

const STEPS = [
  {
    id: "general" as StepId,
    label: "Informations générales",
    title: "Nouvelle annonce",
    description: "Renseignez le titre, la description et le type de publicité",
  },
  {
    id: "content" as StepId,
    label: "Création de contenu",
    title: "Contenu de la publicité",
    description: "Importation de la bannière, image, titre et URL de destination",
  },
  {
    id: "placement" as StepId,
    label: "Emplacement et mode",
    title: "Emplacement et diffusion",
    description: "Choix de l'emplacement, du mode et paramètres de ciblage",
  },
  {
    id: "schedule" as StepId,
    label: "Programmation",
    title: "Programmation de diffusion",
    description: "Dates de début et de fin, durée d'affichage",
  },
  {
    id: "review" as StepId,
    label: "Vérification & Publication",
    title: "Récapitulatif et publication",
    description: "Vérification des informations avant mise en ligne",
  },
];

interface StepContext {
  id: StepId;
  label: string;
  title: string;
  description: string;
}

interface FormValues {
  title: string;
  description: string | null;
  image: string | null;
  linkUrl: string | null;
  slot: string;
  startAt: string | null;
  endAt: string | null;
  duration: number | null;
  mode: "composed" | "full_banner";
  step: StepId;
  priority?: number;
}

// État global du formulaire (persiste à travers les étapes)
interface FormState {
  values: FormValues;
  dirty: boolean;
}

function getStepContext(step: StepId): StepContext {
  return STEPS.find((s) => s.id === step) ?? STEPS[0];
}

function isStepDirty(state: FormState, step: StepId): boolean {
  const { values } = state;
  switch (step) {
    case "general":
      return values.title.trim() !== "" || (values.description != null && values.description.trim() !== "");
    case "content":
      return values.image !== null || (values.linkUrl != null && values.linkUrl.trim() !== "");
    case "placement":
      return values.slot != null && values.slot !== "home_hero";
    case "schedule":
      return (
        (values.startAt != null && values.startAt.trim() !== "") ||
        (values.endAt != null && values.endAt.trim() !== "") ||
        (values.duration != null && values.duration > 0)
      );
    case "review":
      return true;
    default:
      return false;
  }
}

// --- Gestionnaires d'actions ---

const handleSaveDraft = async (values: FormValues) => {
  try {
    const res = await fetch("/api/admin/publicite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ ...values, status: "draft" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Échec de l'enregistrement");

    toast.success("Brouillon enregistré", {
      description: "Votre publicité est sauvegardée en tant que brouillon et n'est pas encore visible sur le site.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur inattendue";
    toast.error("Échec de l'enregistrement", { description: message });
  }
};

const handlePublishNow = async (values: FormValues) => {
  try {
    const res = await fetch("/api/admin/publicite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ ...values, status: "active" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Échec de la publication");

    toast.success("Publication réussie", {
      description: "Votre publicité est désormais active et visible sur le site.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur inattendue";
    toast.error("Échec de la publication", { description: message });
  }
};

const handleSchedule = async (values: FormValues) => {
  const startDate = new Date(values.startAt!);
  const endDate = new Date(values.endAt!);
  const now = new Date();
  const tz = TIMEZONE;

  const startInDouala = new Date(startDate.toLocaleString("en-US", { timeZone: tz }));
  const endInDouala = new Date(endDate.toLocaleString("en-US", { timeZone: tz }));

  if (startInDouala <= now) {
    toast.error("La date de début doit être dans le futur");
    return;
  }
  if (endInDouala <= startInDouala) {
    toast.error("La date de fin doit être postérieure à la date de début");
    return;
  }

  try {
    const res = await fetch("/api/admin/publicite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ ...values, status: "scheduled", startAt: values.startAt, endAt: values.endAt }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Échec de la programmation");

    toast.success("Publicité programmée", {
      description: `Votre publicité sera diffusée du ${values.startAt} au ${values.endAt}.`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur inattendue";
    toast.error("Échec de la programmation", { description: message });
  }
};

// --- Aperçu en temps réel ---

const getPreviewAd = (formValues: FormValues): AdType => ({
  id: "preview",
  title: formValues.title || "Nouvelle publicité",
  description: formValues.description ?? null,
  image: formValues.image ?? null,
  price: null,
  priceLabel: null,
  location: null,
  phone: null,
  linkUrl: formValues.linkUrl ?? null,
  slot: formValues.slot,
  startAt: formValues.startAt ?? null,
  endAt: formValues.endAt ?? null,
  duration: formValues.duration ?? 8000,
  priority: 0,
  displayOrder: 0,
  mode: formValues.mode,
  textAlign: "left",
  textColor: "#FFFFFF",
  backgroundOverlay: "rgba(0,0,0,0.3)",
  imageFit: "cover",
  titlePosition: "top-left",
  descriptionPosition: "bottom-left",
});

// --- Composant d'étape ---

const renderStepContent = (
  step: StepId,
  formValues: FormValues,
  formSetValues: React.Dispatch<React.SetStateAction<FormState>>,
  formRef: React.RefObject<HTMLInputElement | null>
) => {
  switch (step) {
    case "general": {
      return (
        <div className="space-y-4">
          <div>
            <Label htmlFor="title">Titre *</Label>
            <Input
              id="title"
              placeholder="Ex: Promo gaz 12,5 kg"
              value={formValues.title}
              onChange={(e) =>
                formSetValues({
                  values: { ...formValues, title: e.target.value },
                  dirty: true,
                })
              }
              onBlur={(e) =>
                formSetValues({
                  values: { ...formValues, title: e.target.value.trim() },
                  dirty: true,
                })
              }
              className="mt-1"
            />
            <p className="text-xs text-muted-foreground mt-1 text-right">
              {formValues.title.length} / 60 caractères
            </p>
          </div>

          <div>
            <Label htmlFor="description">Description</Label>
            <textarea
              id="description"
              placeholder="Détails de l'offre..."
              value={formValues.description ?? ""}
              onChange={(e) =>
                formSetValues({
                  values: { ...formValues, description: e.target.value },
                  dirty: true,
                })
              }
              onBlur={(e) =>
                formSetValues({
                  values: { ...formValues, description: e.target.value.trim() },
                  dirty: true,
                })
              }
              className="mt-1 w-full min-h-[100px] resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent"
              maxLength={160}
              rows={4}
            />
            <p className="text-xs text-muted-foreground mt-1 text-right">
              {(formValues.description ?? "").length} / 160 caractères
            </p>
          </div>
        </div>
      );
    }

    case "content": {
      return (
        <div className="space-y-4">
          <div>
            <Label htmlFor="image">Image *</Label>
            <div className="mt-2">
              <Button type="button" variant="outline" onClick={() => formRef.current?.click()}>
                Importer
              </Button>
              <Input
                id="fileInput"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                ref={formRef}
                style={{ display: "none" }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const reader = new FileReader();
                    reader.onload = (r) => {
                      formSetValues({
                        values: { ...formValues, image: r.target?.result as string },
                        dirty: true,
                      });
                    };
                    reader.readAsDataURL(file);
                  }
                }}
              />
              {formValues.image ? (
                <div className="mt-2">
                  <img
                    src={formValues.image}
                    alt="Aperçu"
                    className="max-h-32 max-w-full rounded-lg shadow-sm"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => (formRef.current as HTMLInputElement | null)?.click()}
                  >
                    Changer
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => {
                      formSetValues({
                        values: { ...formValues, image: null },
                        dirty: true,
                      });
                    }}
                  >
                    Supprimer
                  </Button>
                </div>
              ) : null}
            </div>
          </div>

          <div>
            <Label htmlFor="linkUrl">URL de destination</Label>
            <Input
              id="linkUrl"
              placeholder="https://..."
              value={formValues.linkUrl ?? ""}
              onChange={(e) =>
                formSetValues({
                  values: { ...formValues, linkUrl: e.target.value },
                  dirty: true,
                })
              }
              onBlur={(e) =>
                formSetValues({
                  values: { ...formValues, linkUrl: e.target.value.trim() },
                  dirty: true,
                })
              }
              type="url"
              className="mt-1"
            />
            <p className="text-xs text-muted-foreground mt-1">L'URL doit être valide (https://...). Les protocoles dangereux sont rejetés.</p>
          </div>
        </div>
      );
    }

    case "placement": {
      return (
        <div className="space-y-4">
          <div>
            <Label htmlFor="slot">Emplacement *</Label>
            <div className="relative mt-1.5">
              <select
                id="slot"
                value={formValues.slot}
                onChange={(e) =>
                  formSetValues({
                    values: { ...formValues, slot: e.target.value },
                    dirty: true,
                  })
                }
                onBlur={(e) =>
                  formSetValues({
                    values: { ...formValues, slot: e.target.value },
                    dirty: true,
                  })
                }
                className="h-12 w-full rounded-xl border border-input bg-background px-3 pr-10 text-sm text-foreground appearance-none pr-12 select-none outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="home_hero">Accueil — sous la bannière</option>
                <option value="home_search">Accueil — au-dessus de « Trouver mon Gaz »</option>
                <option value="PUBLIC_ABOVE_CURRENT_SITUATION">Au-dessus de « Situation courante »</option>
                <option value="PUBLIC_ABOVE_BENEFITS">Au-dessus de « Ce que cela vous apporte »</option>
                <option value="PUBLIC_ABOVE_RELIABILITY">Au-dessus de « Fiabilité des informations »</option>
                <option value="PUBLIC_ABOVE_SUBSCRIPTION_PLANS">Au-dessus de « Nos profils d'abonnement »</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 bottom-3.5 size-4 text-muted-foreground" />
            </div>
          </div>

          <div>
            <Label htmlFor="mode">Mode *</Label>
            <div className="relative mt-1.5">
              <select
                id="mode"
                value={formValues.mode}
                onChange={(e) =>
                  formSetValues({
                    values: { ...formValues, mode: e.target.value as "composed" | "full_banner" },
                    dirty: true,
                  })
                }
                onBlur={(e) =>
                  formSetValues({
                    values: { ...formValues, mode: e.target.value as "composed" | "full_banner" },
                    dirty: true,
                  })
                }
                className="h-12 w-full rounded-xl border border-input bg-background px-3 pr-10 text-sm text-foreground appearance-none pr-12 select-none outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="composed">Rotation automatique (image + texte)</option>
                <option value="full_banner">Affichage statique (bannière complète)</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 bottom-3.5 size-4 text-muted-foreground" />
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              <strong>Rotation automatique :</strong> plusieurs publicités se succèdent avec transition douce.{" "}
              <strong>Affichage statique :</strong> une publicité reste affichée sans animation.{" "}
              <strong>Défilement continu :</strong> utilisez le mode bannière complète avec l'option carrousel sur la page d'accueil.
            </p>
          </div>
        </div>
      );
    }

    case "schedule": {
      return (
        <div className="space-y-4">
          <div>
            <Label htmlFor="startAt">Date de début</Label>
            <Input
              id="startAt"
              type="date"
              value={formValues.startAt ?? ""}
              onChange={(e) =>
                formSetValues({
                  values: { ...formValues, startAt: e.target.value },
                  dirty: true,
                })
              }
              className="mt-1"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Laisser vide pour diffusion immédiate. La publicité ne sera visible qu'à partir de cette date.
            </p>
          </div>

          <div>
            <Label htmlFor="endAt">Date de fin</Label>
            <Input
              id="endAt"
              type="date"
              value={formValues.endAt ?? ""}
              onChange={(e) =>
                formSetValues({
                  values: { ...formValues, endAt: e.target.value },
                  dirty: true,
                })
              }
              className="mt-1"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Laisser vide pour sans limite. La publicité ne sera plus visible automatiquement après cette date.
            </p>
          </div>

          <div>
            <Label htmlFor="duration">Durée d'affichage (secondes)</Label>
            <Input
              id="duration"
              type="number"
              min={5}
              max={30}
              step={1}
              value={formValues.duration ?? 8}
              onChange={(e) =>
                formSetValues({
                  values: { ...formValues, duration: Number(e.target.value) },
                  dirty: true,
                })
              }
              className="mt-1"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Entre 5 et 30s (défaut: 8). Durée pendant laquelle chaque publicité reste visible dans la rotation.
            </p>
          </div>

          <div>
            <Label htmlFor="priority">Priorité</Label>
            <Input
              id="priority"
              type="number"
              min={0}
              max={100}
              step={1}
              value={formValues.priority ?? 0}
              onChange={(e) =>
                formSetValues({
                  values: { ...formValues, priority: Number(e.target.value) },
                  dirty: true,
                })
              }
              className="mt-1"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Plus la priorité est haute, plus la pub est diffusée souvent (0–100)
            </p>
          </div>
        </div>
      );
    }

    case "review": {
      return (
        <div className="prose max-w-2xl">
          <h3 className="mb-4">Récapitulatif de l'annonce</h3>

          <div className="grid grid-cols-2 gap-4 mb-6">
            <div>
              <p className="text-sm text-muted-foreground">Bannière</p>
              {formValues.image ? (
                <img
                  src={formValues.image}
                  alt={formValues.title || "Aperçu"}
                  className="rounded-lg w-full h-32 object-cover"
                />
              ) : null}
              {!formValues.image && <p className="text-sm text-muted-foreground">Aucune image</p>}
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Titre</p>
              <p className="font-medium">{formValues.title || "Non défini"}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Emplacement</p>
              <p className="font-medium">{getSlotLabel(formValues.slot)}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Mode</p>
              <p className="font-medium">
                {formValues.mode === "composed" ? "Publication composée" : "Bannière complète"}
              </p>
            </div>
          </div>

          {/* Schedule details when dates are set */}
          {(formValues.startAt || formValues.endAt) && (
            <div className="mt-4 p-3 bg-blue-50 rounded border border-blue-200">
              <p className="text-sm text-blue-800 mb-2">
                <strong>Programmation :</strong> diffusion du{" "}
                {formValues.startAt ? new Date(formValues.startAt).toLocaleDateString("fr-FR") : "immédiate"}
                au{" "}
                {formValues.endAt ? new Date(formValues.endAt).toLocaleDateString("fr-FR") : "sans limite"}
              </p>
              <p className="text-sm text-blue-700">
                Durée d'affichage : {formValues.duration ?? 8} seconde(s)
              </p>
              <p className="text-sm text-blue-700">
                La publicité ne sera plus visible automatiquement après la date de fin.
              </p>
            </div>
          )}
        </div>
      );
    }
  }
};

// Helper : label slot
const getSlotLabel = (slot: string) => {
  const slotConfig = SLOT_OPTIONS.find((s) => s.value === slot);
  return slotConfig ? slotConfig.label : slot;
};

// --- Composant ProgressStepper (YouTube Studio style) ---

const ProgressStepper = ({ steps, activeStep }: { steps: StepContext[]; activeStep: number }) => {
  return (
    <div className="border-b pb-4 mb-6">
      <div className="flex items-baseline justify-between text-sm text-muted-foreground">
        <span>Étape {activeStep} sur {steps.length}</span>
        <span>Terminée</span>
      </div>

      <div className="w-full bg-muted rounded-full h-2">
        <div
          className="bg-primary rounded-full h-2 transition-width"
          style={{ width: `${((activeStep - 1) / (steps.length - 1)) * 100}%` }}
        />
      </div>
    </div>
  );
};

// --- En-tête de page ---

const StepHeader = ({
  step,
  formValues,
  formSetValues,
  formRef,
}: {
  step: StepId;
  formValues: FormValues;
  formSetValues: React.Dispatch<React.SetStateAction<FormState>>;
  formRef: React.RefObject<HTMLInputElement | null>;
}) => {
  const stepCtx = getStepContext(step);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{stepCtx.title}</CardTitle>
        <CardDescription>{stepCtx.description}</CardDescription>
      </CardHeader>
      <CardContent>
        {renderStepContent(step, formValues, formSetValues, formRef)}
      </CardContent>
    </Card>
  );
};

// --- Composant Aperçu (colonne droite desktop) ---

const PreviewPanel = ({ formValues }: { formValues: FormValues }) => {
  const previewAd = getPreviewAd(formValues);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Aperçu publicitaire</CardTitle>
        </CardHeader>
        <CardContent>
          {formValues.image ? (
            <AdBannerCard ad={previewAd as any} slot={formValues.slot} className="h-48 w-full rounded-2xl overflow-hidden border bg-white shadow-sm" />
          ) : (
            <div
              className="h-48 w-full rounded-2xl overflow-hidden border bg-muted/50 flex items-center justify-center text-muted-foreground"
            >
              <FileText className="size-6" />
              <p className="mt-2">Aucune bannière</p>
            </div>
          )}
        </CardContent>
      </Card>

      {formValues.mode === "composed" && (
        <Card>
          <CardHeader>
            <CardTitle>Mode rotation automatique</CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            <p className="text-xs text-muted-foreground">
              Aperçu : image à gauche, texte et bouton à droite. Rotation entre plusieurs publicités.
            </p>
          </CardContent>
        </Card>
      )}

      {formValues.mode === "full_banner" && (
        <Card>
          <CardHeader>
            <CardTitle>Mode affichage statique</CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            <p className="text-xs text-muted-foreground">
              Aperçu : bannière horizontale complète. Image fixe sans animation.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default function AdminPubliciteNouvellePage() {
  // État global persistant à travers les étapes
  const [formValues, formSetValues] = useState<FormState>({
    values: {
      step: "general" as StepId,
      title: "",
      description: null,
      image: null,
      linkUrl: null,
      slot: "home_hero",
      startAt: "",
      endAt: "",
      duration: 8,
      mode: "composed",
    },
    dirty: false,
  });

  // Référence pour l'input fichier
  const formRef = useRef<HTMLInputElement>(null);

  // --- Helper : convertir un step ID en index numérique (1-based) ---
  const stepIndex = (step: StepId): number => {
    return STEPS.findIndex((s) => s.id === step) + 1;
  };

  // --- Gestionnaire : passage à l'étape suivante ---
  const handleNextStep = () => {
    // Validation légère par étape
    if (formValues.values.step === "general" && !formValues.values.title?.trim()) {
      toast.error("Le titre est requis");
      return;
    }
    if (formValues.values.step === "content" && !formValues.values.image) {
      toast.error("Veuillez importer une bannière");
      return;
    }
    if (formValues.values.step === "schedule" && !formValues.values.startAt) {
      toast.error("Veuillez indiquer une date de début");
      return;
    }
    const currentIndex = stepIndex(formValues.values.step);
    const nextStep = STEPS[currentIndex]!.id;
    formSetValues({ values: { ...formValues.values, step: nextStep }, dirty: formValues.dirty });
  };

  // --- Gestionnaire : retour à l'étape précédente ---
  const handleBackStep = () => {
    const currentIndex = stepIndex(formValues.values.step);
    if (currentIndex > 1) {
      const prevStep = STEPS[currentIndex - 2]!.id;
      formSetValues({ values: { ...formValues.values, step: prevStep }, dirty: formValues.dirty });
    }
  };

  // --- Helper : vérifier si on peut aller à l'étape suivante ---
  const canGoNext = (): boolean => {
    const currentIndex = stepIndex(formValues.values.step);
    if (currentIndex >= STEPS.length) return false;
    const current = formValues.values.step as StepId;
    if (current === "general" && !formValues.values.title?.trim()) return false;
    if (current === "content" && !formValues.values.image) return false;
    if (current === "schedule" && !formValues.values.startAt) return false;
    return true;
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Nouvelle annonce publicitaire"
        subtitle="Renseignez les informations et programmez la diffusion"
        icon={<span className="size-5">📢</span>}
        actions={
          <Link href="/dashboard/admin/publicite">
            <Button variant="outline" size="sm">
              <ArrowLeft className="size-4 mr-2" /> Retour aux publicités
            </Button>
          </Link>
        }
      />

      {/* Barre de progression + étapes */}
      <div className="lg:grid lg:grid-cols-2 gap-6">
        {/* Colonne gauche : Formulaire */}
        <div>
          {/* ProgressStepper : affiche le numéro d'étape */}
          <ProgressStepper
            steps={STEPS}
            activeStep={stepIndex(formValues.values.step)}
          />

          <StepHeader
            step={formValues.values.step}
            formValues={formValues.values}
            formSetValues={formSetValues}
            formRef={formRef}
          />

          <div className="flex gap-3">
            {formValues.values.step !== "general" && (
              <Button variant="outline" size="sm" onClick={handleBackStep}>
                Précédent
              </Button>
            )}

            {formValues.values.step !== "review" && (
              <Button variant="outline" size="sm" onClick={handleNextStep} disabled={!canGoNext()}>
                Suivant
              </Button>
            )}
          </div>

          {/* Actions de publication sur la dernière étape */}
          {formValues.values.step === "review" && (
            <div className="mt-4 flex flex-col gap-3">
              <Button
                variant="outline"
                size="lg"
                onClick={() => handleSaveDraft(formValues.values)}
              >
                Enregistrer comme brouillon
              </Button>

              <Button
                variant="outline"
                size="lg"
                onClick={() => handlePublishNow(formValues.values)}
              >
                Publier maintenant
              </Button>

              {formValues.values.startAt && formValues.values.endAt && (
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => handleSchedule(formValues.values)}
                >
                  Programmer la publicité
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Colonne droite : Aperçu (desktop uniquement) */}
        <div className="lg:col-span-1">
          <PreviewPanel formValues={formValues.values} />
        </div>
      </div>
    </div>
  );
}