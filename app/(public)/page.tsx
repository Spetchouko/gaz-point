import { Hero } from "@/app/hero"
import { Acces } from "@/app/_components/acces"
import { Benefices } from "@/app/_components/benefices"
import { CtaFinal } from "@/app/_components/cta-final"
import { Faq } from "@/app/_components/faq"
import { Fiabilite } from "@/app/_components/fiabilite"
import { Solution } from "@/app/_components/solution"
import { Storytelling } from "@/app/_components/storytelling"
import { Temoignages } from "@/app/_components/temoignages"
import { AdSlotPublic } from "@/app/_components/publicite/AdSlotPublic"
import { getCachedAdCampaignsForFourSlots, type AdSlotBannerData } from "@/lib/publicite"
import { getApprovedAvis, type AvisPublic } from "@/lib/avis"
import { errorMessage } from "@/lib/errors"
import { WebPageJsonLd, LocalBusinessJsonLd } from "@/app/_components/json-ld"
import type { Metadata } from "next"

const now = new Date().toISOString()

// Les publicités sont récupérées une seule fois (cache 60s via unstable_cache)
// et réparties sur les 4 emplacements de la page publique. Une panne du
// marketing ne doit jamais bloquer la landing : en cas d'erreur, les
// emplacements sont simplement masqués.
// Revalidation alignée sur le TTL publicitaire (60 s) pour que le début / la fin
// programmés d'une campagne soient pris en compte sans attendre une heure.
export const revalidate = 60

export const metadata: Metadata = {
  title: "GazPoints – Trouvez votre bouteille de gaz au Cameroun",
  description: "GazPoints est la plateforme qui vous permet de rechercher et de vérifier la disponibilité des bouteilles de gaz auprès des points de vente au Cameroun. Trouvez le gaz près de chez vous sans vous déplacer inutilement.",
  keywords: [
    "gaz bouteille disponibilité Cameroun",
    "trouver gaz Douala",
    "point de vente gaz Cameroun",
    "bouteille gaz 6 kg 12,5 kg",
    "gaz domestique Cameroun",
    "GazPoints",
  ],
  openGraph: {
    type: "website",
    locale: "fr_FR",
    url: "https://www.gazpoints.com/",
    siteName: "GazPoints",
    description: "GazPoints est la plateforme qui vous permet de rechercher et de vérifier la disponibilité des bouteilles de gaz domestique auprès des points de vente au Cameroun.",
  },
  alternates: {
    canonical: "https://www.gazpoints.com/",
  },
}

export default async function Home() {
  // Récupération unique des campagnes pour tous les emplacements (cache 60s).
  // Quatre emplacements de la page publique : GP-PUBLIC-01 à GP-PUBLIC-04.
  // Les slots GP-CLIENT-01 et GP-VENDOR-01 sont réservés aux dashboards
  // client/vendeur et n'apparaissent pas sur la page publique.
  const [publicitesResult, avisResult] = await Promise.allSettled([
    getCachedAdCampaignsForFourSlots(),
    getApprovedAvis(),
  ])

  let avis: AvisPublic[] = []
  if (avisResult.status === "fulfilled") {
    avis = avisResult.value
  } else {
    console.warn("Impossible de charger les avis :", errorMessage(avisResult.reason))
  }

  // Répartition des campagnes par slot (chacun reçoit uniquement les siennes)
  const campaignsBySlot: Record<string, AdSlotBannerData[]> | undefined =
    publicitesResult.status === "fulfilled"
      ? (publicitesResult.value as Record<string, AdSlotBannerData[]>)
      : undefined

  return (
    <>
      <WebPageJsonLd
        name="GazPoints – Trouvez votre bouteille de gaz au Cameroun"
        description="GazPoints est la plateforme qui vous permet de rechercher et de vérifier la disponibilité des bouteilles de gaz domestique auprès des points de vente au Cameroun."
        url="https://www.gazpoints.com/"
        datePublished={now}
        dateModified={now}
      />
      <LocalBusinessJsonLd
        name="GazPoints"
        description="Plateforme de recherche et de réservation de bouteilles de gaz domestique au Cameroun. Trouvez les points de vente et vérifiez la disponibilité près de chez vous."
        address="ISTAMA Sable, Bonamoussadi, Douala, Cameroun"
        phone="+237672072550"
        areaServed="Bonamoussadi/Douala"
        url="https://www.gazpoints.com/"
      />
      <Hero />

      {/* GP-PUBLIC-01 : après la zone principale de recherche — Carousel publicitaire */}
      <div className="mx-auto max-w-[800px] w-full px-4 py-4">
        <AdSlotPublic
          slotId="GP-PUBLIC-01"
          ads={campaignsBySlot?.["GP-PUBLIC-01"]}
          priority
        />
      </div>

      <Storytelling />
      <Benefices />

      {/* GP-PUBLIC-03 : entre les sections informatives — Carousel publicitaire */}
      <div className="mx-auto max-w-[800px] w-full px-4 py-4">
        <AdSlotPublic
          slotId="GP-PUBLIC-03"
          ads={campaignsBySlot?.["GP-PUBLIC-03"]}
        />
      </div>

      <Solution />
      <Fiabilite />

      <Faq />
      <Temoignages avis={avis} />
      <Acces />
      <CtaFinal />

      {/* GP-PUBLIC-04 : avant le pied de page — Carousel publicitaire */}
      <div className="mx-auto max-w-[800px] w-full px-4 py-4">
        <AdSlotPublic
          slotId="GP-PUBLIC-04"
          ads={campaignsBySlot?.["GP-PUBLIC-04"]}
        />
      </div>
    </>
  )
}
