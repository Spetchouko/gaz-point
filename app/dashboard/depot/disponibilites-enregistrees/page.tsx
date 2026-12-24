import { VendorAvailabilityRegistered } from "@/app/_components/vendor/vendor-availability-registered"
import { VendorLoadError } from "@/app/_components/vendor/vendor-load-error"
import { requireVendor } from "@/lib/session"
import {
  getVendorAvailabilitiesPage,
  getVendorDepot,
} from "@/lib/vendor-dashboard"

export const dynamic = "force-dynamic"

function readPage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value
  const parsed = Number.parseInt(raw ?? "1", 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1
}

export default async function DisponibilitesEnregistreesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const user = await requireVendor()
  const params = await searchParams
  const page = readPage(params.page)

  let data: Awaited<ReturnType<typeof loadData>>
  try {
    data = await loadData(user.id, page)
  } catch (err) {
    console.error("[depot/disponibilites-enregistrees] Chargement impossible:", err)
    return (
      <VendorLoadError
        message="Impossible de charger vos disponibilités enregistrées."
        detail="Vos données sont intactes. Réessayez dans un instant."
      />
    )
  }

  return (
    <VendorAvailabilityRegistered
      depot={data.depot}
      availabilities={data.availabilityPage.items}
      pagination={data.availabilityPage.pagination}
    />
  )
}

async function loadData(userId: string, page: number) {
  const [depot, availabilityPage] = await Promise.all([
    getVendorDepot(userId),
    getVendorAvailabilitiesPage(userId, page, 12),
  ])
  return { depot, availabilityPage }
}
