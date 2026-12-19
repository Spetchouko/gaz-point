"use client";

/* eslint-disable react/no-unescaped-entities */

import { useCallback, useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Upload, Image as ImageIcon, AlertCircle, CheckCircle, X, ChevronRight } from "lucide-react";
import Image from "next/image";
import {
  PUBLICITE_IMAGE_MAX_BYTES,
  PUBLICITE_IMAGE_RECOMMENDED_MIN_BYTES,
  PUBLICITE_IMAGE_RECOMMENDED_MAX_BYTES,
  PUBLICITE_ACCEPT_ATTRIBUTE,
  PUBLICITE_SLOTS,
  PubliciteSlot,
  formatBytes,
  validatePubliciteImageFile,
  validatePubliciteImageDimensionsStrict,
} from "@/lib/publicite-config";

type Status = "draft" | "active" | "suspended";

interface PubliciteSimpleFormProps {
  onPublish: (values: {
    title: string;
    linkUrl: string | null;
    slot: string;
    status: Status;
    displayOrder: number;
    imageDataUrl: string;
  }) => Promise<void>;
  onCancel: () => void;
  isSubmitting?: boolean;
}

/**
 * Parcours de création de publicité simplifié.
 * Une seule page : import d'image valide, puis champs minimaux.
 * La publication est bloquée tant que l'image n'est pas valide.
 */
export function PubliciteSimpleForm({
  onPublish,
  onCancel,
  isSubmitting,
}: PubliciteSimpleFormProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [status, setStatus] = useState<Status>("draft");
  const [slot, setSlot] = useState<PubliciteSlot>("home_hero");
  const [displayOrder, setDisplayOrder] = useState(1);
  const [publishError, setPublishError] = useState<string | null>(null);

  const processFile = useCallback(async (f: File) => {
    setFileError(null);
    setPublishError(null);

    // 1. Type MIME
    const mimeError = validatePubliciteImageFile(f);
    if (mimeError) {
      setFileError(mimeError);
      setFile(null);
      setPreview(null);
      return;
    }

    // 2. Poids maximal (1 Mo)
    if (f.size > PUBLICITE_IMAGE_MAX_BYTES) {
      setFileError(
        "Image trop lourde : " + formatBytes(f.size) + ". Poids maximum autorise : 1 Mo."
      );
      setFile(null);
      setPreview(null);
      return;
    }

    // 3. Dimensions strictes (1200 x 150 px) a partir de l'image decodee
    const dims = await validatePubliciteImageDimensionsStrict(f);
    if (!dims.ok) {
      setFileError(dims.error ?? "Dimensions invalides.");
      setFile(null);
      setPreview(null);
      return;
    }

    // Tout est valide : preparation de l'apercu
    setFile(f);
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error("Impossible de lire l'image"));
      reader.readAsDataURL(f);
    });
    setPreview(dataUrl);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const files = e.dataTransfer.files;
      if (files.length > 0) processFile(files[0]);
    },
    [processFile]
  );

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  }, []);

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0];
      if (f) processFile(f);
    },
    [processFile]
  );

  const handleRemoveImage = useCallback(() => {
    setFile(null);
    setPreview(null);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  const isImageValid = Boolean(file && preview && !fileError);

  const canPublish = isImageValid && title.trim().length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishError(null);
    if (!canPublish || !file || !preview) return;

    try {
      await onPublish({
        title: title.trim(),
        linkUrl: linkUrl.trim() || null,
        slot: slot,
        status,
        displayOrder,
        imageDataUrl: preview,
      });
    } catch (err) {
      setPublishError(
        err instanceof Error ? err.message : "Erreur lors de la publication."
      );
    }
  };

  const isPoidsRecommande =
    file &&
    file.size >= PUBLICITE_IMAGE_RECOMMENDED_MIN_BYTES &&
    file.size <= PUBLICITE_IMAGE_RECOMMENDED_MAX_BYTES;

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl mx-auto">
      {/* 1. Exigences affichées avant l'import */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ImageIcon className="size-5" /> Format de l'image publicitaire
          </CardTitle>
          <CardDescription>
            L'image doit respecter exactement le format ci-dessous. Aucun
            recadrage ni redimensionnement automatique n'est applique.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            <div className="flex flex-col items-center gap-1 p-2 rounded-lg bg-muted/50">
              <span className="font-semibold">1200 x 150 px</span>
              <span className="text-xs text-muted-foreground">Largeur x Hauteur</span>
            </div>
            <div className="flex flex-col items-center gap-1 p-2 rounded-lg bg-muted/50">
              <span className="font-semibold">8 : 1</span>
              <span className="text-xs text-muted-foreground">Ratio</span>
            </div>
            <div className="flex flex-col items-center gap-1 p-2 rounded-lg bg-muted/50">
              <span className="font-semibold">JPG, PNG, WebP</span>
              <span className="text-xs text-muted-foreground">Formats</span>
            </div>
            <div className="flex flex-col items-center gap-1 p-2 rounded-lg bg-muted/50">
              <span className="font-semibold">1 Mo max</span>
              <span className="text-xs text-muted-foreground">Poids</span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Poids recommande :{" "}
            <span className={isPoidsRecommande ? "font-medium text-green-700" : "font-medium text-muted-foreground"}>
              {isPoidsRecommande ? "100-500 Ko (ideal)" : formatBytes(file?.size ?? 0)}
            </span>
          </p>
        </CardContent>
      </Card>

      {/* 2. Zone d'import */}
      <Card>
        <CardHeader>
          <CardTitle>Importer l'image publicitaire</CardTitle>
          <CardDescription>
            Glissez-deposez un fichier ou cliquez pour en selectionner un.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            className={cn(
              "border-2 border-dashed rounded-xl p-8 text-center transition-colors",
              fileError
                ? "border-transparent bg-muted/50"
                : "border-border hover:border-primary hover:bg-primary/5"
            )}
          >
            <p className="text-sm text-muted-foreground mb-2">
              Glissez-deposez votre image ici
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={isSubmitting}
              className="w-auto"
            >
              <Upload className="size-4 mr-2" />
              Selectionner une image
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept={PUBLICITE_ACCEPT_ATTRIBUTE}
              style={{ display: "none" }}
              onChange={handleFileSelect}
              disabled={isSubmitting}
            />
            <p className="text-xs text-muted-foreground mt-2">
              Formats accepts : JPG, PNG, WebP. Poids maximum : 1 Mo.
            </p>
          </div>

          {fileError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertTitle>Image refusee</AlertTitle>
              <AlertDescription>{fileError}</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* 3. Apercu immediat + infos fichier */}
      {file && preview && (
        <Card>
          <CardHeader>
            <CardTitle>Apercu de l'image</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-4">
              <Image
                src={preview}
                alt="Apercu"
                fill
                sizes="256px"
                className="rounded-lg border border-border shadow-sm object-contain bg-white"
                style={{ width: "256px", height: "32px", maxHeight: "128px" }}
              />
              <div className="flex flex-col">
                <div className="flex items-baseline gap-1">
                  <span className="font-semibold">{file.name}</span>
                  <span className="text-muted-foreground text-sm">· {formatBytes(file.size)}</span>
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  1200 x 150 px (ratio 8:1)
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImageIcon className="size-3 mr-1" /> Changer l'image
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={handleRemoveImage}
                >
                  <X className="size-3 mr-1" /> Supprimer
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 4. Champs minimaux */}
      <Card>
        <CardHeader>
          <CardTitle>Details de la publicite</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Nom de l'annonceur *</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: TotalEnergies"
                maxLength={60}
                disabled={isSubmitting}
              />
              <p className="text-xs text-muted-foreground">
                Nom affiche sur la banniere (60 caracteres max).
              </p>
            </div>
            <div className="space-y-2">
              <Label>Lien de destination (optionnel)</Label>
              <Input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://exemple.com"
                disabled={isSubmitting}
              />
              <p className="text-xs text-muted-foreground">
                L'URL est cliquable sur la banniere. Protocoles http/https uniquement.
              </p>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Statut</Label>
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as Status)}
                disabled={isSubmitting}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selectionner" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Brouillon (non diffuse)</SelectItem>
                  <SelectItem value="active">Publie (diffuse immediatement)</SelectItem>
                  <SelectItem value="suspended">En pause (masquee)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Ordre de diffusion</Label>
              <Input
                type="number"
                value={displayOrder}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  if (!isNaN(v) && v >= 1) setDisplayOrder(v);
                }}
                disabled={isSubmitting}
              />
              <p className="text-xs text-muted-foreground">
                Ordre d'affichage dans la zone (1 = premier).
              </p>
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label>Emplacement publicitaire</Label>
              <Select
                value={slot}
                onValueChange={(v) => setSlot(v as PubliciteSlot)}
                disabled={isSubmitting}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selectionner un emplacement" />
                </SelectTrigger>
                <SelectContent>
                  {PUBLICITE_SLOTS.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                L'emplacement ou la publicite sera diffusee sur le site public.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {publishError && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>Echec de la publication</AlertTitle>
          <AlertDescription>{publishError}</AlertDescription>
        </Alert>
      )}

      <CardFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
          Annuler
        </Button>
        <Button
          type="submit"
          disabled={!canPublish || isSubmitting}
          className="ml-auto"
        >
          {isSubmitting ? (
            <>
              <ChevronRight className="size-4 animate-spin mr-2" />
              Publication en cours...
            </>
          ) : (
            <>
              <CheckCircle className="size-4 mr-2" />
              Publier la publicite
            </>
          )}
        </Button>
        {!canPublish && (
          <p className="text-xs text-muted-foreground mt-2">
            Importez une image valide et saisissez le nom de l'annonceur pour
            activer la publication.
          </p>
        )}
      </CardFooter>
    </form>
  );
}

function cn(...classes: (string | boolean | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}
