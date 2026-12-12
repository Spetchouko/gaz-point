import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { publicite } from "@/db/schema"
import { eq } from "drizzle-orm"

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

    // L'image peut être une data URL (base64) ou une URL distante.
    // On la transmet telle quelle avec des headers de cache longue durée.
    // Si c'est une data URL, le navigateur la décode et l'affichera.
    // Si c'est une URL http/https, le navigateur la rechargera avec les headers.
    return new NextResponse(item.image, {
      headers: {
        "Content-Type": "image/*",
        "Cache-Control": "public, max-age=31536000, immutable",
        "ETag": `"publicite-image-${item.id}"`,
        "Accept-Ranges": "bytes",
      },
    })
  } catch (err) {
    console.error("[publicite/[id] image GET] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération de l'image" },
      { status: 500 }
    )
  }
}