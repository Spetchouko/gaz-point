import { NextResponse } from "next/server"
import { db } from "@/db"
import { adCampaign } from "@/db/schema"
import { and, isNotNull, ne } from "drizzle-orm"
import { requireModuleApi } from "@/lib/session"

export const dynamic = "force-dynamic"

type MediaUsage = {
  url: string
  kind: "image" | "video"
  campaigns: number
  slots: string[]
}

/** GET /api/admin/publicite/media — bibliothèque des médias utilisés. */
export async function GET() {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const campaigns = await db
      .select({
        id: adCampaign.id,
        image: adCampaign.image,
        mediaType: adCampaign.mediaType,
        slotIds: adCampaign.slotIds,
      })
      .from(adCampaign)
      .where(and(isNotNull(adCampaign.image), ne(adCampaign.image, "")))

    const map = new Map<string, MediaUsage>()
    for (const campaign of campaigns) {
      if (!campaign.image) continue
      const entry =
        map.get(campaign.image) ?? {
          url: campaign.image,
          kind: campaign.mediaType === "video" ? "video" : "image",
          campaigns: 0,
          slots: [] as string[],
        }
      entry.campaigns += 1
      for (const slotId of campaign.slotIds ?? []) {
        if (!entry.slots.includes(slotId)) entry.slots.push(slotId)
      }
      map.set(campaign.image, entry)
    }

    const media = Array.from(map.values()).sort(
      (a, b) => b.campaigns - a.campaigns
    )

    return NextResponse.json({ media })
  } catch (err) {
    console.error("[admin/publicite/media] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des médias" },
      { status: 500 }
    )
  }
}
