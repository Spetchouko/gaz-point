import { requireModule } from "@/lib/session"
import AccueilPage from "./accueil/page"

export const dynamic = "force-dynamic"

/**
 * Module Annonces & Publicités — page d'accueil.
 * La navigation est fournie par le layout (PubliciteNav) pour éviter tout doublon.
 */
export default async function PublicitePlatformPage() {
  await requireModule("publicite")
  return <AccueilPage />
}
