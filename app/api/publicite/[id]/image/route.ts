import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { publicite } from "@/db/schema"
import { eq } from "drizzle-orm"

/**
 * Extrait le type MIME et les données base64 d'une data URL.
 * Retourne null si la chaîne n'est pas une data URL valide.
 */
function parseDataUrl(dataUrl: string): { mimeType: string; base64Data: string } | null {
  const match = dataUrl.match(/^data:([^;,]+)(?:;base64)?,(.*)$/)
  if (!match) return null
  return { mimeType: match[1], base64Data: match[2] }
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params
    if (!id) {
      return NextResponse.json({ error: "ID manquant" }, { status: 400 })
    }

    const [item] = await db
      .select({ id: publicite.id, image: publicite.image })
      .from(publicite)
      .where(eq(publicite.id, id))
      .limit(1)

    if (!item || !item.image) {
      return NextResponse.json({ error: "Image introuvable" }, { status: 404 })
    }

    const imageValue = item.image

    // Si c'est une URL distante, on renvoie un redirect vers l'URL originale
    // pour que le navigateur la charge directement avec ses propres headers.
    if (imageValue.startsWith("http://") || imageValue.startsWith("https://")) {
      return NextResponse.redirect(imageValue, 302)
    }

    // Si c'est une data URL, on décode le base64 et on sert les octets bruts
    // avec le bon Content-Type.
    if (imageValue.startsWith("data:")) {
      const parsed = parseDataUrl(imageValue)
      if (!parsed) {
        return NextResponse.json({ error: "Format d'image invalide" }, { status: 500 })
      }

      let imageBytes: Uint8Array
      try {
        imageBytes = Uint8Array.from(atob(parsed.base64Data), (c) => c.charCodeAt(0))
      } catch {
        return NextResponse.json({ error: "Image illisible" }, { status: 500 })
      }

      return new NextResponse(imageBytes as unknown as BodyInit, {
        headers: {
          "Content-Type": parsed.mimeType,
          "Cache-Control": "public, max-age=31536000, immutable",
          "ETag": `"publicite-image-${id}"`,
          "Accept-Ranges": "bytes",
        },
      })
    }

    // Valeur inconnue : on ne sait pas la servir.
    return NextResponse.json({ error: "Format d'image non pris en charge" }, { status: 500 })
  } catch (err) {
    console.error("[publicite/[id] image GET] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération de l'image" },
      { status: 500 }
    )
  }
}