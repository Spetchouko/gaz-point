import { notFound } from "next/navigation"
import { DepotDetail } from "@/app/_components/vendor/depot-detail"
import { VendorLoadError } from "@/app/_components/vendor/vendor-load-error"
import { requireVendor } from "@/lib/session"
import { vendorOwnsDepot } from "@/lib/vendor-depot-access"
import { getDepotAvailabilityCount } from "@/lib/vendor-dashboard"
import { getDepotRowById } from "@/lib/vendor-depot-compat"

export const dynamic = "force-dynamic"

export default async function DepotDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ updated?: string | string[] }>
}) {
  const user = await requireVendor()
  const { id } = await params

  let depot
  try {
    const row = await getDepotRowById(id)
    depot = vendorOwnsDepot(row, user.id) ? row : null
  } catch (err) {
    console.error("[depot/points/[id]] Chargement du point de vente impossible:", err)
    return (
      <VendorLoadError
        message="Impossible de charger ce point de vente."
        detail="Vos données sont intactes. Réessayez dans un instant."
      />
    )
  }

  // Hors du try : notFound() doit rester un 404 et non être transformé en erreur de chargement.
  if (!depot) notFound()

  let availabilityCount: number
  try {
    availabilityCount = await getDepotAvailabilityCount(depot.id)
  } catch (err) {
    console.error("[depot/points/[id]] Comptage des disponibilités impossible:", err)
    return (
      <VendorLoadError
        message="Impossible de charger les disponibilités de ce point de vente."
        detail="Vos données sont intactes. Réessayez dans un instant."
      />
    )
  }

  const query = await searchParams
  return (
    <DepotDetail
      depot={depot}
      availabilityCount={availabilityCount}
      updated={query.updated === "1"}
    />
  )
}
