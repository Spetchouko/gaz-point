import { requireModule } from "@/lib/session"
import { StatistiquesPage } from "@/app/_components/dashboard/statistiques/statistiques-page"

export const dynamic = "force-dynamic"

/**
 * Module Statistiques et Analytics.
 *
 * La garde d'accès est faite côté serveur avec la permission « statistiques ».
 * Les agrégations sont chargées progressivement par onglet via les routes
 * /api/admin/statistiques/*, elles-mêmes protégées.
 */
export default async function StatistiquesAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>
}) {
  await requireModule("statistiques")
  const params = await searchParams
  return <StatistiquesPage initialPeriod={params.period} />
}
