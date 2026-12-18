import { NextRequest, NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import {
  PUBLICITE_ACCEPTED_MIME,
  PUBLICITE_IMAGE_HEIGHT,
  PUBLICITE_IMAGE_MAX_BYTES,
  PUBLICITE_IMAGE_RATIO,
  PUBLICITE_IMAGE_WIDTH,
} from "@/lib/publicite-config"

/**
 * POST /api/admin/publicite/upload
 *
 * Téléverse une image publicitaire avec validation serveur réelle :
 * - Authentification admin requise (module "publicite")
 * - Validation du type MIME (JPEG, PNG, WebP)
 * - Validation du poids maximal (5 Mo)
 * - Génération du nom de fichier côté serveur
 * - Retourne une data URL utilisable directement dans le formulaire
 *
 * L'image est convertie en data URL base64 et retournée au client,
 * qui la stockera ensuite dans Neon via l'API de création/modification.
 * Le stockage durable est Neon (base de données du projet).
 */
export async function POST(req: NextRequest) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const formData = await req.formData()
    const file = formData.get("file")

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Aucun fichier fourni" },
        { status: 400 }
      )
    }

    // 1. Validation du type MIME côté serveur (le client peut être contourné)
    const fileType = file.type
    if (!PUBLICITE_ACCEPTED_MIME.includes(fileType)) {
      return NextResponse.json(
        {
          error: "Format non pris en charge",
          details: "Formats acceptés : JPEG, PNG, WebP.",
        },
        { status: 400 }
      )
    }

    // 2. Validation de la taille côté serveur (500 Ko max)
    if (file.size > PUBLICITE_IMAGE_MAX_BYTES) {
      return NextResponse.json(
        {
          error: "Image trop lourde",
          details: `Poids maximum : 500 Ko (reçu : ${Math.round(file.size / 1024)} Ko).`,
        },
        { status: 400 }
      )
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: "Fichier vide" },
        { status: 400 }
      )
    }

    // 3. Lecture du fichier en buffer pour valider les dimensions côté serveur
    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    const dimensions = getImageDimensionsFromBuffer(buffer)
    if (!dimensions) {
      return NextResponse.json(
        {
          error: "Impossible de lire les dimensions de l'image",
          details: "Le fichier image est invalide ou corrompu.",
        },
        { status: 400 }
      )
    }

    if (
      dimensions.width !== PUBLICITE_IMAGE_WIDTH ||
      dimensions.height !== PUBLICITE_IMAGE_HEIGHT
    ) {
      return NextResponse.json(
        {
          error: "Dimensions invalides",
          details: `Dimensions obligatoires : ${PUBLICITE_IMAGE_WIDTH} × ${PUBLICITE_IMAGE_HEIGHT} px (ratio ${PUBLICITE_IMAGE_RATIO}). Reçu : ${dimensions.width} × ${dimensions.height} px.`,
        },
        { status: 400 }
      )
    }

    // 4. Conversion en data URL base64
    const base64 = buffer.toString("base64")
    const dataUrl = `data:${fileType};base64,${base64}`

    // 4. Nom de fichier généré côté serveur (pour traçabilité, non stocké ici)
    const serverFileName = `publicite_${Date.now()}_${staff.user.id}${getFileExtension(file.name)}`

    return NextResponse.json({
      ok: true,
      dataUrl,
      fileName: serverFileName,
      size: file.size,
      type: fileType,
    })
  } catch (err) {
    console.error("[admin/publicite/upload POST] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de l'importation de l'image" },
      { status: 500 }
    )
  }
}

/**
 * Extrait l'extension d'un nom de fichier (avec le point).
 * Retourne une chaîne vide si aucune extension n'est trouvée.
 */
function getFileExtension(fileName: string): string {
  const lastDot = fileName.lastIndexOf(".")
  if (lastDot === -1 || lastDot === fileName.length - 1) {
    return ""
  }
  return fileName.slice(lastDot)
}

/**
 * Extrait les dimensions (largeur, hauteur) d'une image depuis un buffer.
 * Supporte PNG, JPEG (basique) et WebP.
 * Retourne null si le format n'est pas reconnu ou les dimensions illisibles.
 */
function getImageDimensionsFromBuffer(buffer: Buffer): { width: number; height: number } | null {
  // PNG : signature 8 octets, puis chunk IHDR (longueur + type "IHDR" + width(4 BE) + height(4 BE))
  // Offset 16 = largeur, 20 = hauteur
  if (
    buffer.length >= 24 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    const width = buffer.readUInt32BE(16)
    const height = buffer.readUInt32BE(20)
    if (width > 0 && height > 0) {
      return { width, height }
    }
  }

  // WebP : signature "RIFF....WEBP" puis champ selon le codec
  // Pour VP8 (lossy) : largeur à l'offset 24 (2 octets LE, 14 bits), hauteur à 26 (2 octets LE, 14 bits)
  if (
    buffer.length >= 28 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    // WebP simple (VP8) : largeur à l'offset 24-25, hauteur à 26-27 (14 bits chacun, LE)
    const width = buffer.readUInt16LE(24) & 0x3fff
    const height = buffer.readUInt16LE(26) & 0x3fff
    if (width > 0 && height > 0) {
      return { width, height }
    }
  }

  // JPEG : scanner les marqueurs SOF0 (0xFFC0). Après le marqueur : longueur(2), précision(1), hauteur(2 BE), largeur(2 BE)
  if (
    buffer.length >= 4 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8
  ) {
    let i = 2
    while (i < buffer.length - 1) {
      if (buffer[i] === 0xff && buffer[i + 1] === 0xc0) {
        // SOF0 trouvé : i+4 = précision, i+5 = hauteur (BE), i+7 = largeur (BE)
        if (i + 9 <= buffer.length) {
          const height = buffer.readUInt16BE(i + 5)
          const width = buffer.readUInt16BE(i + 7)
          if (width > 0 && height > 0) {
            return { width, height }
          }
        }
        break
      }
      // Passer au marqueur suivant
      if (i + 2 <= buffer.length) {
        const segmentLength = buffer.readUInt16BE(i + 2)
        i += 2 + segmentLength
      } else {
        break
      }
    }
  }

  return null
}
