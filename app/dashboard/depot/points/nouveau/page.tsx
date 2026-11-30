import { VendorDepotManager } from "@/app/_components/vendor/vendor-depot-manager"
import { requireVendor } from "@/lib/session"

export const dynamic = "force-dynamic"

export default async function NewDepotPage() {
  await requireVendor()

  return <VendorDepotManager mode="create" depot={null} />
}
