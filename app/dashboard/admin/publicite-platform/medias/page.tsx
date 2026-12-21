import Link from "next/link"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { getAdminCampaigns } from "@/lib/publicite-admin"
import { getSlotInfo } from "@/lib/publicite-config"
import { Film, Image as ImageIcon, Plus } from "lucide-react"

export const dynamic = "force-dynamic"

type MediaUsage = {
  url: string
  kind: "image" | "video"
  campaigns: number
  slots: Set<string>
}

function shortName(url: string): string {
  try {
    const clean = url.split("?")[0]
    const last = clean.split("/").filter(Boolean).pop()
    if (!last) return url.slice(0, 40)
    return decodeURIComponent(last)
  } catch {
    return url.slice(0, 40)
  }
}

export default async function MediasPage() {
  let usages: MediaUsage[] = []
  let loadError: string | null = null

  try {
    const campaigns = await getAdminCampaigns()
    const map = new Map<string, MediaUsage>()
    for (const campaign of campaigns) {
      if (!campaign.image) continue
      const entry =
        map.get(campaign.image) ??
        ({
          url: campaign.image,
          kind: campaign.mediaType === "video" ? "video" : "image",
          campaigns: 0,
          slots: new Set<string>(),
        } satisfies MediaUsage)
      entry.campaigns += 1
      for (const slotId of campaign.slotIds) entry.slots.add(slotId)
      map.set(campaign.image, entry)
    }
    usages = Array.from(map.values()).sort((a, b) => b.campaigns - a.campaigns)
  } catch (err) {
    console.error("[publicite-platform/medias] Erreur chargement:", err)
    loadError = "Impossible de charger les médias publicitaires pour le moment."
  }

  return (
    <section className="p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">Bibliothèque des médias</h1>
          <p className="text-sm text-muted-foreground">
            Visuels (images et vidéos) utilisés par les campagnes publicitaires.
            L&apos;import se fait depuis la création ou l&apos;édition d&apos;une
            campagne.
          </p>
        </div>
        <Link
          href="/dashboard/admin/publicite-platform/campagnes/nouvelle"
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <Plus className="size-4" aria-hidden />
          Nouvelle campagne
        </Link>
      </div>

      {loadError ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {loadError}
        </div>
      ) : null}

      {!loadError && usages.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <ImageIcon className="size-6" aria-hidden />
            </div>
            <div>
              <p className="font-medium text-foreground">
                Aucun visuel pour le moment
              </p>
              <p className="text-sm text-muted-foreground">
                Créez une campagne pour importer une image ou une vidéo.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {usages.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {usages.map((media) => (
            <Card key={media.url} className="overflow-hidden">
              <div className="relative aspect-video w-full bg-muted/40">
                {media.kind === "video" ? (
                  <video
                    src={media.url}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-contain bg-black"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={media.url}
                    alt="Aperçu du visuel publicitaire"
                    className="h-full w-full object-contain"
                  />
                )}
              </div>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  {media.kind === "video" ? (
                    <Film className="size-4 shrink-0 text-primary" aria-hidden />
                  ) : (
                    <ImageIcon
                      className="size-4 shrink-0 text-primary"
                      aria-hidden
                    />
                  )}
                  <span className="truncate" title={shortName(media.url)}>
                    {shortName(media.url)}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-0 text-xs text-muted-foreground">
                <p>
                  {media.kind === "video" ? "Vidéo" : "Image"} ·{" "}
                  {media.campaigns} campagne{media.campaigns > 1 ? "s" : ""}
                </p>
                <div className="flex flex-wrap gap-1">
                  {Array.from(media.slots).map((slotId) => (
                    <span
                      key={slotId}
                      title={getSlotInfo(slotId).label}
                      className="rounded border border-border bg-background px-1.5 py-0.5 text-[11px] text-foreground"
                    >
                      {slotId}
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}
    </section>
  )
}
