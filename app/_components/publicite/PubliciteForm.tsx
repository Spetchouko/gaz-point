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
import { ChevronDown } from "lucide-react";
import { PubliciteBannerCard, type PubliciteBannerData } from "@/app/_components/publicite-banner";
import { formatBytes } from "@/lib/publicite-config";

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

function validateImage(file: File): string | null {
  const acceptedTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!acceptedTypes.includes(file.type)) {
    return `Format non pris en charge. Formats acceptés : JPG, PNG, WebP.`;
  }
  if (file.size > 5 * 1024 * 1024) {
    return `L'image dépasse 5 Mo (${formatBytes(file.size)}).`;
  }
  return null;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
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
  const fileInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<PubliciteFormValues>({
    resolver: zodResolver(
      z.object({
        title: z.string().min(1).max(60),
        description: z.string().max(160).nullable().optional(),
        image: z.string().nullable().optional(),
        linkUrl: z.string().url().nullable().optional(),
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

  const handleFileSelect = useCallback(async (file: File) => {
    setUploadError(null);
    const error = validateImage(file);
    if (error) {
      setUploadError(error);
      return;
    }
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
    await onSubmit(values);
  }, [form]);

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
              {...form.register("title")}
              className="mt-1"
            />
            {form.formState.errors.title && (
              <p className="text-sm text-destructive mt-1">{form.formState.errors.title.message}</p>
            )}
          </div>

          <div>
            <Label htmlFor="description">Description</Label>
            <Input
              id="description"
              placeholder="Détails de l'offre..."
              {...form.register("description")}
              className="mt-1"
            />
            <p className="text-xs text-muted-foreground mt-1">Max 160 caractères</p>
          </div>

          <div>
            <Label htmlFor="image">Image *</Label>
            <div className="mt-2">
              <Button type="button" variant="outline" onClick={() => fileInputRef?.current?.click()}>
                <i className="-upload size-4 mr-2" /> Importer
              </Button>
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
                <div className="mt-2">
                  <img
                    src={imagePreview}
                    alt="Aperçu"
                    className="max-h-32 max-w-full rounded-lg shadow-sm"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <i className="-upload size-3 mr-1" /> Changer
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => {
                      setUploadedFile(null);
                      setImagePreview(null);
                      form.setValue("image", "", { shouldValidate: false });
                    }}
                  >
                    <i className="-trash2 size-3 mr-1" /> Supprimer
                  </Button>
                </div>
              )}
              {uploadError && (
                <p className="text-sm text-destructive mt-1">{uploadError}</p>
              )}
            </div>
          </div>

          <div>
            <Label htmlFor="linkUrl">URL de destination</Label>
            <Input
              id="linkUrl"
              placeholder="https://..."
              {...form.register("linkUrl")}
              className="mt-1"
            />
          </div>

          <div>
            <Label htmlFor="slot">Emplacement *</Label>
            <div className="relative mt-1">
              <select
                id="slot"
                value={form.watch("slot") ?? "home_hero"}
                onChange={(e) => form.setValue("slot", e.target.value)}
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
            <div className="relative mt-1">
              <select
                id="mode"
                value={form.watch("mode") ?? "composed"}
                onChange={(e) => {
                  const mode = e.target.value as "composed" | "full_banner";
                  form.setValue("mode", mode);
                  setMode(mode);
                }}
                className="h-12 w-full rounded-xl border border-input bg-background px-3 pr-10 text-sm text-foreground appearance-none pr-12 select-none outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="composed">Composée (image + texte)</option>
                <option value="full_banner">Bannière complète</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 bottom-3.5 size-4 text-muted-foreground" />
            </div>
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
            <p className="text-xs text-muted-foreground mt-1">Entre 5 et 30s (défaut: 8)</p>
          </div>

          <div>
            <Label htmlFor="startAt">Début de diffusion</Label>
            <Input
              id="startAt"
              type="datetime-local"
              {...form.register("startAt")}
              className="mt-1"
            />
            <p className="text-xs text-muted-foreground mt-1">Laisser vide pour diffusion immédiate</p>
          </div>

          <div>
            <Label htmlFor="endAt">Fin de diffusion</Label>
            <Input
              id="endAt"
              type="datetime-local"
              {...form.register("endAt")}
              className="mt-1"
            />
            <p className="text-xs text-muted-foreground mt-1">Laisser vide pour sans limite</p>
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