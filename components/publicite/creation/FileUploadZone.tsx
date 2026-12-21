"use client";

import { useCallback, useRef, useState } from "react";
import { Upload, RefreshCw, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  AD_UPLOAD_ACCEPT,
  PUBLICITE_IMAGE_MAX_BYTES,
  PUBLICITE_VIDEO_MAX_BYTES,
  formatBytes,
  validateMediaFile,
} from "@/lib/publicite-config";

export type UploadedMedia = {
  url: string;
  fileName: string;
  originalName: string;
  size: number;
  type: string;
  kind: "image" | "video";
  dimensions: { width: number; height: number } | null;
};

interface FileUploadZoneProps {
  onMediaChange: (media: UploadedMedia | null) => void;
  accept?: string;
  /** Taille maximale indicative (utilisée si fournie). */
  maxSize?: number;
}

/**
 * Zone d'import d'un visuel publicitaire (image ou vidéo).
 *
 * - Validation client (type, taille, fichier vide) AVANT envoi.
 * - Validation serveur renforcée (MIME + extension + signature binaire).
 * - Un seul fichier à la fois ; remplacement possible.
 * - Affiche l'état d'import et les erreurs de façon accessible.
 */
export function FileUploadZone({
  onMediaChange,
  accept = AD_UPLOAD_ACCEPT,
  maxSize,
}: FileUploadZoneProps) {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(
    async (file: File) => {
      setError(null);

      const clientError = validateMediaFile(file);
      if (clientError) {
        setError(clientError);
        return;
      }
      if (maxSize && file.size > maxSize) {
        setError(`Fichier trop lourd (max ${formatBytes(maxSize)}).`);
        return;
      }

      setUploading(true);
      try {
        const formData = new FormData();
        formData.append("file", file);

        const res = await fetch("/api/admin/publicite/upload", {
          method: "POST",
          credentials: "include",
          body: formData,
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(data.error || "Erreur lors de l'importation");
        }
        if (!data.ok || !data.url) {
          throw new Error(data.error || "Réponse invalide du serveur");
        }
        if (data.kind !== "image" && data.kind !== "video") {
          throw new Error("Type de média non reconnu");
        }

        onMediaChange({
          url: data.url,
          fileName: data.fileName ?? "",
          originalName: data.originalName ?? file.name,
          size: data.size ?? file.size,
          type: data.type ?? file.type,
          kind: data.kind,
          dimensions: data.dimensions ?? null,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erreur inconnue");
      } finally {
        setUploading(false);
      }
    },
    [maxSize, onMediaChange]
  );

  const onDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) await handleFile(file);
    },
    [handleFile]
  );

  const onSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await handleFile(file);
    e.target.value = "";
  };

  const maxLimit = maxSize ?? PUBLICITE_VIDEO_MAX_BYTES;

  return (
    <Card
      className={cn(
        "border-dashed transition-all",
        dragging ? "bg-primary/5 border-primary" : ""
      )}
    >
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">
          {dragging ? "Déposez votre fichier ici" : "Importer le visuel"}
        </CardTitle>
        <CardDescription>
          Images (JPG, PNG, WebP, max {formatBytes(PUBLICITE_IMAGE_MAX_BYTES)}) et
          vidéos (MP4, WebM, OGG, max {formatBytes(maxLimit)})
        </CardDescription>
      </CardHeader>

      <CardContent className="py-6">
        {error ? (
          <div
            role="alert"
            className="mb-4 p-3 rounded-lg bg-destructive/10 border border-destructive/20"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="size-4 text-destructive shrink-0 mt-0.5" />
              <p className="text-sm text-destructive">{error}</p>
            </div>
          </div>
        ) : null}

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setDragging(false);
          }}
          onDrop={onDrop}
          className={cn(
            "flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-6 text-center transition-all",
            dragging
              ? "bg-primary/10 border-primary/60"
              : "border-border hover:border-primary/40"
          )}
        >
          <input
            ref={inputRef}
            type="file"
            id="publicite-file-input"
            className="sr-only"
            accept={accept}
            onChange={onSelect}
            disabled={uploading}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? (
              <>
                <RefreshCw className="size-3.5 animate-spin" aria-hidden />
                Importation en cours…
              </>
            ) : (
              <>
                <Upload className="size-3.5" aria-hidden />
                Choisir un fichier
              </>
            )}
          </Button>
          <p className="text-xs text-muted-foreground">
            Glisser-déposer ou sélectionner — max {formatBytes(maxLimit)}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
