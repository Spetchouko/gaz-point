import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "node:crypto"
import { writeFile, mkdir } from "fs/promises"
import { join } from "path"
import { requireModuleApi } from "@/lib/session"
import {
  PUBLICITE_IMAGE_MAX_BYTES,
  PUBLICITE_VIDEO_MAX_BYTES,
  isImageMime,
  isVideoMime,
} from "@/lib/publicite-config"

/**
 * POST /api/admin/publicite/upload
 *
 * Importe un visuel publicitaire (image ou vidéo).
 * - Authentification admin / collaborateur autorisé (module publicite)
 * - Type MIME + extension + signature binaire (magic bytes) vérifiés serveur
 * - Taille maximale contrôlée
 * - Nom de fichier aléatoire, extension déduite du type réel
 * - Stockage dans public/uploads/publicite/ (aucune dépendance supplémentaire)
 *
 * Aucune contrainte de dimensions n'est imposée.
 */
const UPLOAD_DIR = join(process.cwd(), "public", "uploads", "publicite")

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/ogg": ".ogv",
}

function hasValidSignature(buffer: Buffer, mime: string): boolean {
  if (buffer.length < 12) return false
  switch (mime) {
    case "image/jpeg":
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
    case "image/png":
      return (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47
      )
    case "image/webp":
      return (
        buffer.toString("ascii", 0, 4) === "RIFF" &&
        buffer.toString("ascii", 8, 12) === "WEBP"
      )
    case "video/mp4":
      return buffer.toString("ascii", 4, 8) === "ftyp"
    case "video/webm":
      return (
        buffer[0] === 0x1a &&
        buffer[1] === 0x45 &&
        buffer[2] === 0xdf &&
        buffer[3] === 0xa3
      )
    case "video/ogg":
      return buffer.toString("ascii", 0, 4) === "OggS"
    default:
      return false
  }
}

export async function POST(req: NextRequest) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const formData = await req.formData().catch(() => null)
    if (!formData) {
      return NextResponse.json({ error: "Requête multipart invalide" }, { status: 400 })
    }
    const file = formData.get("file")
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "Aucun fichier fourni" }, { status: 400 })
    }

    const fileType = file.type
    const isImage = isImageMime(fileType)
    const isVideo = isVideoMime(fileType)
    if (!isImage && !isVideo) {
      return NextResponse.json(
        {
          error: "Format non pris en charge",
          details: "Images : JPEG, PNG, WebP. Vidéos : MP4, WebM, OGG.",
        },
        { status: 400 }
      )
    }

    if (file.size === 0) {
      return NextResponse.json({ error: "Fichier vide" }, { status: 400 })
    }
    if (isImage && file.size > PUBLICITE_IMAGE_MAX_BYTES) {
      return NextResponse.json(
        {
          error: "Image trop lourde",
          details: `Poids maximum : ${Math.round(PUBLICITE_IMAGE_MAX_BYTES / 1024 / 1024)} Mo.`,
        },
        { status: 400 }
      )
    }
    if (isVideo && file.size > PUBLICITE_VIDEO_MAX_BYTES) {
      return NextResponse.json(
        {
          error: "Vidéo trop lourde",
          details: `Poids maximum : ${Math.round(PUBLICITE_VIDEO_MAX_BYTES / 1024 / 1024)} Mo.`,
        },
        { status: 400 }
      )
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    if (!hasValidSignature(buffer, fileType)) {
      return NextResponse.json(
        { error: "Le contenu du fichier ne correspond pas au format annoncé" },
        { status: 400 }
      )
    }

    const extension = EXTENSION_BY_MIME[fileType]
    if (!extension) {
      return NextResponse.json({ error: "Type de fichier non supporté" }, { status: 400 })
    }

    await mkdir(UPLOAD_DIR, { recursive: true })
    const serverFileName = `pub_${Date.now()}_${randomUUID()}${extension}`
    const filePath = join(UPLOAD_DIR, serverFileName)
    await writeFile(filePath, buffer)

    const dimensions = isImage ? getImageDimensionsFromBuffer(buffer) : null

    return NextResponse.json({
      ok: true,
      url: `/uploads/publicite/${serverFileName}`,
      fileName: serverFileName,
      originalName: file.name.slice(0, 200),
      size: file.size,
      type: fileType,
      kind: isImage ? "image" : "video",
      dimensions,
    })
  } catch (err) {
    console.error("[admin/publicite/upload POST] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de l'importation du fichier" },
      { status: 500 }
    )
  }
}

/** Extrait les dimensions (largeur, hauteur) d'une image depuis un buffer. */
function getImageDimensionsFromBuffer(
  buffer: Buffer
): { width: number; height: number } | null {
  if (
    buffer.length >= 24 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    const width = buffer.readUInt32BE(16)
    const height = buffer.readUInt32BE(20)
    if (width > 0 && height > 0) return { width, height }
  }

  if (
    buffer.length >= 28 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    const width = buffer.readUInt16LE(26) & 0x3fff
    const height = buffer.readUInt16LE(28) & 0x3fff
    if (width > 0 && height > 0) return { width, height }
  }

  if (buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
    let i = 2
    while (i < buffer.length - 1) {
      if (buffer[i] === 0xff && buffer[i + 1] === 0xc0) {
        if (i + 9 <= buffer.length) {
          const height = buffer.readUInt16BE(i + 5)
          const width = buffer.readUInt16BE(i + 7)
          if (width > 0 && height > 0) return { width, height }
        }
        break
      }
      if (i + 4 <= buffer.length) {
        const segmentLength = buffer.readUInt16BE(i + 2)
        if (segmentLength < 2) break
        i += 2 + segmentLength
      } else {
        break
      }
    }
  }

  return null
}
