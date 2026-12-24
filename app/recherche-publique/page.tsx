import { Suspense } from "react"
import type { Metadata } from "next"
import { ResultatsRecherchePublique } from "@/app/_components/resultats-recherche-publique"
import { AdSlotPublic } from "@/app/_components/publicite/AdSlotPublic"
import { getCachedAdCampaignsForSlot } from "@/lib/publicite"

export const metadata: Metadata = {
  title: "Résultats de votre recherche | GazPoints",
  description:
    "Consultez les points de vente correspondant à votre recherche de bouteille de gaz et leur disponibilité en direct.",
  alternates: {
    canonical: "https://www.gazpoints.com/recherche-publique",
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
    <div className="container mx-auto max-w-7xl px-4 pb-10 sm:px-6 lg:px-8">
      {/* GP-PUBLIC-02 : après les résultats de recherche — Format carte */}
      <AdSlotPublic slotId="GP-PUBLIC-02" format="card" ads={ads} />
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
