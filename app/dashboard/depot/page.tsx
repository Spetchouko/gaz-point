import { redirect } from "next/navigation"
import { requireVendor } from "@/lib/session"

export const dynamic = "force-dynamic"

/**
 * Ancienne entrée query-driven conservée pour les liens historiques.
 * Le parcours explicite vit maintenant sous /dashboard/depot/points/*.
 */
export default async function LegacyDepotPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  await requireVendor()

  const params = await searchParams
  const rawId = typeof params.id === "string" ? params.id.trim() : ""
  const forceCreation = params.new === "1"

  if (forceCreation) redirect("/dashboard/depot/points/nouveau")
  if (rawId) redirect(`/dashboard/depot/points/${encodeURIComponent(rawId)}`)
  redirect("/dashboard/depot/points")
}
