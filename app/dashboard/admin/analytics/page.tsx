import { redirect } from "next/navigation"

/**
 * Ancienne route « analytics » : le module a été renommé en
 * « Statistiques et Analytics ». On redirige les liens existants pour ne
 * casser aucun favori ni lien externe.
 */
export default function LegacyAnalyticsPage() {
  redirect("/dashboard/admin/statistiques")
}
