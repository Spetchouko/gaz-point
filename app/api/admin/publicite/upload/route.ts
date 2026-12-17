import { NextRequest, NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import {
  PUBLICITE_ACCEPTED_MIME,
  PUBLICITE_IMAGE_MAX_BYTES,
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

    // 2. Validation de la taille côté serveur
    if (file.size > PUBLICITE_IMAGE_MAX_BYTES) {
      return NextResponse.json(
        {
          error: "Image trop lourde",
          details: `Poids maximum : 5 Mo (reçu : ${Math.round(file.size / 1024 / 1024)} Mo).`,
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

    // 3. Lecture du fichier et conversion en data URL base64
    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)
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
