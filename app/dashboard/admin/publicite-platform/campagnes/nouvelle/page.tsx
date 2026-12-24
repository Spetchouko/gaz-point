import { requireModule } from "@/lib/session"
import { CreationWizard } from "@/components/publicite/creation/CreationWizard"
import { AD_SLOTS } from "@/lib/publicite-config"

export const dynamic = "force-dynamic"

export default async function NouvelleCampagnePage() {
  await requireModule("publicite")

  const slots = AD_SLOTS.map((slot) => ({
    id: slot.id,
    label: slot.label,
    description: slot.description,
  }))

  return (
    <div className="p-6 md:p-8">
      <CreationWizard slots={slots} />
    </div>
  )
}
