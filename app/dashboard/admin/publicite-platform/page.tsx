import { requireModule } from "@/lib/session"
import { PublicitePlatformTabs } from "./publicite-platform-tabs"

export const dynamic = "force-dynamic"

/**
 * Module Annonces & Publicités — architecture à onglets indépendants.
 *
 * La garde d'accès est faite côté serveur avec la permission « publicite ».
 * Chaque onglet récupère ses propres données via l'API, avec gestion
 * autonome des états de chargement, erreur et réessai. Un échec dans un
 * onglet ne bloque pas les autres.
 */
export default async function PublicitePlatformPage() {
  await requireModule("publicite")
  return <PublicitePlatformTabs />
}
