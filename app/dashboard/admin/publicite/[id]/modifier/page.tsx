import { redirect } from "next/navigation"

export default async function LegacyAdminPubliciteModifierPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  redirect(
    `/dashboard/admin/publicite-platform/campagnes/${encodeURIComponent(id)}/modifier`
  )
}
