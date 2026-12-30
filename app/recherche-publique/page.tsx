import { Suspense } from "react"
import type { Metadata } from "next"
import { ResultatsRecherchePublique } from "@/app/_components/resultats-recherche-publique"
import { AdSlotPublic } from "@/app/_components/publicite/AdSlotPublic"
import { getCachedAdCampaignsForSlot } from "@/lib/publicite"

export const metadata: Metadata = {
  title: "Recherche de disponibilité de gaz",
  description:
    "Recherchez une bouteille de gaz disponible près de chez vous : choisissez la marque, le format et le quartier. Consultez les points de vente et leur disponibilité en direct à Douala et au Cameroun.",
  alternates: {
    canonical: "https://www.gazpoints.com/recherche-publique",
  },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    url: "https://www.gazpoints.com/recherche-publique",
    siteName: "GazPoints",
    title: "Recherche de disponibilité de gaz",
    description:
      "Recherchez une bouteille de gaz disponible près de chez vous : choisissez la marque, le format et le quartier.",
  },
  twitter: {
    card: "summary",
    title: "Recherche de disponibilité de gaz",
    description:
      "Recherchez une bouteille de gaz disponible près de chez vous : choisissez la marque, le format et le quartier.",
  },
}

export const dynamic = "force-dynamic"

/**
 * Emplacement GP-PUBLIC-02 chargé dans son propre Suspense : la récupération
 * publicitaire (même cachée 60 s) ne retarde jamais l'affichage des résultats
 * de recherche.
 */
async function RecherchePubliqueAd() {
  let ads: Awaited<ReturnType<typeof getCachedAdCampaignsForSlot>> = []
  try {
    ads = await getCachedAdCampaignsForSlot("GP-PUBLIC-02")
  } catch {
    // Une panne publicitaire ne doit jamais affecter la recherche.
    return null
  }
  if (ads.length === 0) return null
  return (
    <div className="mx-auto max-w-[800px] w-full px-4 py-4">
      {/* GP-PUBLIC-02 : après les résultats de recherche — Carousel publicitaire */}
      <AdSlotPublic slotId="GP-PUBLIC-02" ads={ads} />
    </div>
  )
}

export default function RecherchePubliquePage() {
  return (
    <>
      <Suspense
        fallback={
          <div className="rounded-2xl border border-border bg-card px-4 py-12 text-center text-sm text-muted-foreground shadow-sm">
            Chargement des résultats…
          </div>
        }
      >
        <ResultatsRecherchePublique />
      </Suspense>

      <Suspense fallback={null}>
        <RecherchePubliqueAd />
      </Suspense>
    </>
  )
}
