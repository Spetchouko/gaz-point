import { VendorAvailabilityCreate } from "@/app/_components/vendor/vendor-availability-create"
import { VendorLoadError } from "@/app/_components/vendor/vendor-load-error"
import { requireVendor } from "@/lib/session"
import { getVendorDepot } from "@/lib/vendor-dashboard"

export const dynamic = "force-dynamic"

export default async function DisponibiliteNouvellePage() {
  const user = await requireVendor()

  let depot: Awaited<ReturnType<typeof getVendorDepot>>
  try {
    depot = await getVendorDepot(user.id)
  } catch (err) {
    console.error("[depot/disponibilites/nouvelle] Chargement impossible:", err)
    return (
      <VendorLoadError
        message="Impossible de charger votre dépôt."
        detail="Vos données sont intactes. Réessayez dans un instant."
      />
    )
  }

  return <VendorAvailabilityCreate depot={depot} isCompact />
}