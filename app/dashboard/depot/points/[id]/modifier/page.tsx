import { notFound } from "next/navigation"
import { VendorDepotManager } from "@/app/_components/vendor/vendor-depot-manager"
import { VendorLoadError } from "@/app/_components/vendor/vendor-load-error"
import { requireVendor } from "@/lib/session"
import { vendorOwnsDepot } from "@/lib/vendor-depot-access"
import { getDepotRowById } from "@/lib/vendor-depot-compat"

export const dynamic = "force-dynamic"

export default async function EditDepotPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const user = await requireVendor()
  const { id } = await params

  let depot
  try {
    const row = await getDepotRowById(id)
    depot = vendorOwnsDepot(row, user.id) ? row : null
  } catch (err) {
    console.error("[depot/points/[id]/modifier] Chargement du point de vente impossible:", err)
    return (
      <VendorLoadError
        message="Impossible de charger ce point de vente."
        detail="Vos données sont intactes. Réessayez dans un instant."
      />
    )
  }

  // Seul le point sélectionné est transmis au formulaire, et uniquement s'il
  // appartient au vendeur connecté.
  if (!depot) notFound()

  return <VendorDepotManager mode="edit" depot={depot} />
}
