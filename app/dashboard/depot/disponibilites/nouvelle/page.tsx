import { VendorAvailabilityCreate } from "@/app/_components/vendor/vendor-availability-create"
import { VendorLoadError } from "@/app/_components/vendor/vendor-load-error"
import { requireVendor } from "@/lib/session"
import { getVendorDepots } from "@/lib/vendor-dashboard"
import { getCatalogBrands, getCatalogFormats } from "@/lib/catalog"

export const dynamic = "force-dynamic"

export default async function DisponibiliteNouvellePage() {
  const user = await requireVendor()

  let depots: Awaited<ReturnType<typeof getVendorDepots>>
  try {
    depots = await getVendorDepots(user.id)
  } catch (err) {
    console.error("[depot/disponibilites/nouvelle] Chargement impossible:", err)
    return (
      <VendorLoadError
        message="Impossible de charger vos dépôts."
        detail="Vos données sont intactes. Réessayez dans un instant."
      />
    )
  }

  const [catalogBrands, catalogFormats] = await Promise.all([
    getCatalogBrands(),
    getCatalogFormats(),
  ])

  return (
    <VendorAvailabilityCreate
      depots={depots}
      isCompact
      catalogBrands={catalogBrands}
      catalogFormats={catalogFormats}
    />
  )
}
