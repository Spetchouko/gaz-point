import { notFound } from "next/navigation"
import Link from "next/link"
import { requireModule } from "@/lib/session"
import { getAdminCampaignById, type AdminCampaignEditorData } from "@/lib/publicite-admin"
import { CreationWizard } from "@/components/publicite/creation/CreationWizard"
import { AD_SLOTS } from "@/lib/publicite-config"

export const dynamic = "force-dynamic"

export default async function ModifierCampagnePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requireModule("publicite")
  const { id } = await params

  let campaign: AdminCampaignEditorData | null = null
  let loadError: string | null = null
  try {
    campaign = await getAdminCampaignById(id)
  } catch (err) {
    console.error("[publicite-platform] Erreur chargement campagne:", err)
    loadError =
      "Impossible de charger cette campagne pour le moment. Vérifiez la connexion à la base de données."
  }

  if (loadError) {
    return (
      <div className="p-6 md:p-8 space-y-4">
        <Link
          href="/dashboard/admin/publicite-platform/campagnes"
          className="inline-block text-sm font-medium text-primary hover:underline"
        >
          ← Retour aux campagnes
        </Link>
        <div
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {loadError}
        </div>
      </div>
    )
  }

  if (!campaign) notFound()

  const slots = AD_SLOTS.map((slot) => ({
    id: slot.id,
    label: slot.label,
    description: slot.description,
  }))

  return (
    <div className="p-6 md:p-8 space-y-4">
      <Link
        href="/dashboard/admin/publicite-platform/campagnes"
        className="inline-block text-sm font-medium text-primary hover:underline"
      >
        ← Retour aux campagnes
      </Link>
      <CreationWizard
        slots={slots}
        campaignId={campaign.id}
        initialCampaign={{
          id: campaign.id,
          image: campaign.image,
          mediaType: campaign.mediaType,
          slotIds: campaign.slotIds,
          linkUrl: campaign.linkUrl,
          startAt: campaign.startAt,
          endAt: campaign.endAt,
        }}
      />
    </div>
  )
}
