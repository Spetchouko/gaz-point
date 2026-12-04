"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectValue, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { PubliciteBannerCard, type PubliciteBannerData } from "@/app/_components/publicite-banner";
import { formatBytes, PUBLICITE_IMAGE_MAX_BYTES, PUBLICITE_ACCEPTED_MIME } from "@/lib/publicite-config";
import { ExternalLink, Image, AlertCircle, Info } from "lucide-react";

export type PubliciteFormValues = {
  title: string;
  description?: string | null | undefined;
  image?: string | null | undefined;
  linkUrl?: string | null | undefined;
  slot?: string;
  startAt?: string | null | undefined;
  endAt?: string | null | undefined;
  duration?: number | null | undefined;
  mode: "composed" | "full_banner";
};

interface PubliciteFormProps {
  initialData?: Partial<PubliciteFormValues> | null;
  onSubmit: (values: PubliciteFormValues) => Promise<void>;
  onCancel: () => void;
  isSubmitting?: boolean;
}

// Protocoles dangereux à rejeter
const DANGEROUS_PROTOCOLS = ["javascript:", "data:", "vbscript:", "file:"];

function validateImage(file: File): string | null {
  const acceptedTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!acceptedTypes.includes(file.type)) {
    return `Format non pris en charge. Formats acceptés : JPG, PNG, WebP.`;
  }
  if (file.size > PUBLICITE_IMAGE_MAX_BYTES) {
    return `L'image dépasse 5 Mo (${formatBytes(file.size)}). Poids maximum : 5 Mo.`;
  }
  return null;
}

function validateImageDimensions(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(null);
      return;
    }
    const img = new window.Image();
    img.onload = () => {
      const { width, height } = img;
      // Recommandations selon le mode (sera affiché dynamiquement)
      resolve(null); // On ne bloque pas, on avertit seulement
    };
    img.onerror = () => resolve("Impossible de lire les dimensions de l'image");
    img.src = URL.createObjectURL(file);
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function validateUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (DANGEROUS_PROTOCOLS.some((p) => parsed.protocol.startsWith(p.replace(":", "")))) {
      return "Protocole non autorisé (javascript:, data:, etc.)";
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "Seuls les protocoles http: et https: sont acceptés";
    }
    return null;
  } catch {
    return "URL invalide";
  }
}

export function PubliciteForm({
  initialData,
  onSubmit,
  onCancel,
  isSubmitting,
}: PubliciteFormProps) {
  const [mode, setMode] = useState<"composed" | "full_banner">(
    initialData?.mode ?? "composed"
  );
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [imageWarning, setImageWarning] = useState<string | null>(null);

  const form = useForm<PubliciteFormValues>({
    resolver: zodResolver(
      z.object({
        title: z.string().min(1).max(60),
        description: z.string().max(160).nullable().optional(),
        image: z.string().nullable().optional(),
        linkUrl: z.string().nullable().optional().refine((val) => !val || validateUrl(val) === null, {
          message: "URL invalide ou protocole non autorisé",
        }),
        slot: z.string().default("home_hero"),
        startAt: z.string().nullable().optional(),
        endAt: z.string().nullable().optional(),
        duration: z.number().int().min(5).max(30).optional().nullable(),
        mode: z.enum(["composed", "full_banner"]),
      })
    ),
    defaultValues: {
      title: initialData?.title ?? "",
      description: initialData?.description ?? null,
      image: initialData?.image ?? null,
      linkUrl: initialData?.linkUrl ?? null,
      slot: initialData?.slot ?? "home_hero",
      startAt: initialData?.startAt ?? "",
      endAt: initialData?.endAt ?? "",
      duration: initialData?.duration ?? 8,
      mode: initialData?.mode ?? "composed",
    },
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const watchedMode = useWatch({ control: form.control, name: "mode" });
  const watchedLinkUrl = useWatch({ control: form.control, name: "linkUrl" });
  const watchedTitle = useWatch({ control: form.control, name: "title" });
  const watchedDescription = useWatch({ control: form.control, name: "description" });

  // Mettre à jour le mode local quand le formulaire change
  useEffect(() => {
    if (watchedMode) setMode(watchedMode);
  }, [watchedMode]);

  const handleFileSelect = useCallback(async (file: File) => {
    setUploadError(null);
    setImageWarning(null);
    const error = validateImage(file);
    if (error) {
      setUploadError(error);
      return;
    }
    // Vérifier les dimensions (warning seulement)
    const dimWarning = await validateImageDimensions(file);
    if (dimWarning) setImageWarning(dimWarning);

    setUploadedFile(file);
    try {
      const dataUrl = await fileToDataUrl(file);
      setImagePreview(dataUrl);
      form.setValue("image", dataUrl, { shouldValidate: false });
    } catch {
      setUploadError("Erreur lors de la lecture du fichier");
      setImagePreview(null);
      form.setValue("image", "", { shouldValidate: false });
    }
  }, [form]);

  const handleSubmit = useCallback(async (e: React.SubmitEvent) => {
    e.preventDefault();
    const values = form.getValues();
    if (!values.title.trim()) {
      form.setValue("title", "Nouvelle publicité", { shouldValidate: false });
    }
    // Valider l'URL à la soumission
    if (values.linkUrl) {
      const urlError = validateUrl(values.linkUrl);
      if (urlError) {
        form.setError("linkUrl", { type: "manual", message: urlError });
        return;
      }
    }
    await onSubmit(values);
  }, [form]);

  // Recommandations d'image selon le mode
  const getImageRecommendations = () => {
    if (mode === "full_banner") {
      return {
        dimensions: "1200 × 300 px",
        ratio: "4:1",
        description: "Bannière horizontale pleine largeur (hauteur fixe 200px sur desktop)",
      };
    }
    return {
      dimensions: "600 × 600 px",
      ratio: "1:1",
      description: "Image carrée pour composition texte + image (50% largeur, 200px hauteur)",
    };
  };

  const recommendations = getImageRecommendations();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Nouvelle annonce</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="title">Titre *</Label>
            <Input
              id="title"
              placeholder="Ex: Promo gaz 12,5 kg"
              {...form.register("title", {
                onChange: (e) => e.target.value,
                onBlur: (e) => e.target.value.trim(),
              })}
              className="mt-1"
            />
            {form.formState.errors.title && (
              <p className="text-sm text-destructive mt-1">{form.formState.errors.title.message}</p>
            )}
            <p className="text-xs text-muted-foreground mt-1 text-right">
              {watchedTitle?.length ?? 0} / 60 caractères
            </p>
          </div>

          <div>
            <Label htmlFor="description">Description</Label>
            <textarea
              id="description"
              placeholder="Détails de l'offre..."
              {...form.register("description")}
              className="mt-1 w-full min-h-[100px] resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent"
              maxLength={160}
              rows={4}
            />
            <p className="text-xs text-muted-foreground mt-1 text-right">
              {(watchedDescription ?? "").length} / 160 caractères
            </p>
          </div>

          <div>
            <Label htmlFor="image">Image *</Label>
            <div className="mt-2 space-y-2">
              <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
                <Image className="size-4 mr-2" /> Importer
              </Button>

              {/* Indications d'importation */}
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs space-y-1">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <Info className="size-3.5 shrink-0" />
                  <span>Image recommandée : <strong>{recommendations.dimensions}</strong> (ratio {recommendations.ratio})</span>
                </div>
                <div className="flex items-center gap-1.5 text-muted-foreground pl-5">
                  <span>{recommendations.description}</span>
                </div>
                <div className="flex items-center gap-1.5 text-muted-foreground pl-5">
                  <span>Formats acceptés : <strong>WebP, PNG, JPG</strong></span>
                </div>
                <div className="flex items-center gap-1.5 text-muted-foreground pl-5">
                  <span>Poids maximal : <strong>5 Mo</strong></span>
                </div>
                <div className="flex items-center gap-1.5 text-muted-foreground pl-5">
                  <span>Conseil : image nette, texte lisible, évitez les bords blancs</span>
                </div>
              </div>

              <Input
                id="fileInput"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                ref={fileInputRef}
                style={{ display: "none" }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileSelect(file);
                }}
              />
              {uploadedFile && imagePreview && (
                <div className="space-y-2">
                  <img
                    src={imagePreview}
                    alt="Aperçu"
                    className="max-h-32 max-w-full rounded-lg shadow-sm border border-border"
                  />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Image className="size-3 mr-1" /> Changer
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        setUploadedFile(null);
                        setImagePreview(null);
                        setImageWarning(null);
                        form.setValue("image", "", { shouldValidate: false });
                      }}
                    >
                      <span className="size-3 mr-1">🗑</span> Supprimer
                    </Button>
                  </div>
                </div>
              )}
              {uploadError && (
                <div className="flex items-center gap-1.5 text-sm text-destructive">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}
              {imageWarning && (
                <div className="flex items-center gap-1.5 text-sm text-amber-600 dark:text-amber-400">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{imageWarning}</span>
                </div>
              )}
            </div>
          </div>

          <div>
            <Label htmlFor="linkUrl">URL de destination</Label>
            <Input
              id="linkUrl"
              placeholder="https://..."
              {...form.register("linkUrl", {
                onBlur: (e) => e.target.value.trim(),
              })}
              className="mt-1"
            />
            {form.formState.errors.linkUrl && (
              <p className="text-sm text-destructive mt-1">{form.formState.errors.linkUrl.message}</p>
            )}
            <p className="text-xs text-muted-foreground mt-1">
              Lien cliquable sur l'image (mode bannière) ou sur le bouton "En savoir plus" (mode composé).
              Protocoles <code className="text-destructive">javascript:</code>, <code className="text-destructive">data:</code> refusés.
            </p>
            {watchedLinkUrl && (
              <p className="text-xs text-green-600 dark:text-green-400 mt-1 flex items-center gap-1">
                <ExternalLink className="size-3" /> Lien configuré : <code>{watchedLinkUrl}</code>
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="slot">Emplacement *</Label>
            <Select
              onValueChange={(value) => form.setValue("slot", String(value ?? "home_hero"), { shouldDirty: true })}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Sélectionner un emplacement" />
                <SelectContent>
                  <SelectItem value="home_hero">Accueil — sous la bannière</SelectItem>
                  <SelectItem value="home_search">Accueil — au-dessus de « Trouver mon Gaz »</SelectItem>
                  <SelectItem value="PUBLIC_ABOVE_CURRENT_SITUATION">Au-dessus de « Situation courante »</SelectItem>
                  <SelectItem value="PUBLIC_ABOVE_BENEFITS">Au-dessus de « Ce que cela vous apporte »</SelectItem>
                  <SelectItem value="PUBLIC_ABOVE_RELIABILITY">Au-dessus de « Fiabilité des informations »</SelectItem>
                  <SelectItem value="PUBLIC_ABOVE_SUBSCRIPTION_PLANS">Au-dessus de « Nos profils d'abonnement »</SelectItem>
                </SelectContent>
              </SelectTrigger>
            </Select>
          </div>

          <div>
            <Label htmlFor="mode">Mode *</Label>
            <Select
              onValueChange={(value) => {
                setMode((value ?? "composed") as "composed" | "full_banner");
                form.setValue("mode", (value ?? "composed") as "composed" | "full_banner", { shouldDirty: true });
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Sélectionner un mode" />
                <SelectContent>
                  <SelectItem value="composed">Rotation automatique (image + texte superposés)</SelectItem>
                  <SelectItem value="full_banner">Affichage statique (bannière complète prête à l'emploi)</SelectItem>
                </SelectContent>
              </SelectTrigger>
            </Select>
            <p className="text-xs text-muted-foreground mt-1 space-y-1">
              <strong>Rotation automatique :</strong> plusieurs publicités se succèdent avec transition douce (mode carrousel).
              <br />
              <strong>Affichage statique :</strong> une seule publicité, image fixe sans animation.
              <br />
              <strong>Défilement continu :</strong> activez le carrousel sur la page d'accueil pour un bandeau défilant.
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
              {...form.register("duration", { valueAsNumber: true })}
              className="mt-1"
            />
            <p className="text-xs text-muted-foreground mt-1">Entre 5 et 30s (défaut: 8). Temps d'affichage par publicité dans la rotation.</p>
          </div>

          <div>
            <Label htmlFor="startAt">Début de diffusion</Label>
            <Input
              id="startAt"
              type="datetime-local"
              {...form.register("startAt")}
              className="mt-1"
            />
            <p className="text-xs text-muted-foreground mt-1">Laisser vide pour diffusion immédiate. La publicité ne sera visible qu'à partir de cette date.</p>
          </div>

          <div>
            <Label htmlFor="endAt">Fin de diffusion</Label>
            <Input
              id="endAt"
              type="datetime-local"
              {...form.register("endAt")}
              className="mt-1"
            />
            <p className="text-xs text-muted-foreground mt-1">Laisser vide pour sans limite. La publicité ne sera plus visible automatiquement après cette date.</p>
          </div>

          <div className="flex gap-3">
            <Button type="button" variant="outline" onClick={onCancel}>
              Annuler
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}