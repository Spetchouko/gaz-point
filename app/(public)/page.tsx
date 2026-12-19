import { Hero } from "@/app/hero"
import { Acces } from "@/app/_components/acces"
import { Benefices } from "@/app/_components/benefices"
import { CtaFinal } from "@/app/_components/cta-final"
import { Faq } from "@/app/_components/faq"
import { Fiabilite } from "@/app/_components/fiabilite"
import { Solution } from "@/app/_components/solution"
import { Storytelling } from "@/app/_components/storytelling"
import { Temoignages } from "@/app/_components/temoignages"
import { PubliciteCarousel, type PubliciteBannerData } from "@/app/_components/publicite-banner"
import { PubliciteStadeBanner } from "@/app/_components/publicite-stade-banner"
import { PubliciteWithBadge } from "@/app/_components/publicite-badge"
import { getCachedPublicitesForFourSlots } from "@/lib/publicite"
import { getApprovedAvis, type AvisPublic } from "@/lib/avis"
import { errorMessage } from "@/lib/errors"
import { WebPageJsonLd, LocalBusinessJsonLd } from "@/app/_components/json-ld"
import type { Metadata } from "next"
import { unstable_cache } from "next/cache"
import { PUBLICITE_CACHE_TAG } from "@/lib/publicite"

const now = new Date().toISOString()

// Les publicités et les avis proviennent de la base de données.
// On utilise unstable_cache avec un tag pour permettre la revalidation à la demande
// depuis l'admin (invalidatePubliciteCache appelle revalidateTag).
// Revalidation courte (60s) + tag pour invalidation immédiate.
const getCachedPublicitesForHome = unstable_cache(
  async () => getCachedPublicitesForFourSlots(),
  ["publicite-home-four-slots"],
  { revalidate: 60, tags: [PUBLICITE_CACHE_TAG] }
)

const getCachedAvisForHome = unstable_cache(
  async () => getApprovedAvis(),
  ["avis-home-approved"],
  { revalidate: 300, tags: ["avis:approved"] }
)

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
    title: "GazPoints – Trouvez votre bouteille de gaz au Cameroun",
    description: "GazPoints est la plateforme qui vous permet de rechercher et de vérifier la disponibilité des bouteilles de gaz auprès des points de vente au Cameroun.",
  },
  alternates: {
    canonical: "https://www.gazpoints.com/",
  },
}

export default async function Home() {
  // Les bannières sont décoratives : une panne du marketing ne doit jamais
  // bloquer la landing. En cas d'erreur, elles sont simplement masquées.
  // Quatre emplacements : home_hero, home_search, PUBLIC_ABOVE_BENEFITS, PUBLIC_ABOVE_SUBSCRIPTION_PLANS.
  const [publicitesResult, avisResult] = await Promise.allSettled([
    getCachedPublicitesForHome(),
    getCachedAvisForHome(),
  ])
  let heroPublicites: PubliciteBannerData[] = []
  let searchPublicites: PubliciteBannerData[] = []
  let benefitsPublicites: PubliciteBannerData[] = []
  let subscriptionPublicites: PubliciteBannerData[] = []
  let avis: AvisPublic[] = []
  if (publicitesResult.status === "fulfilled") {
    heroPublicites = publicitesResult.value.home_hero
    searchPublicites = publicitesResult.value.home_search
    benefitsPublicites = publicitesResult.value.PUBLIC_ABOVE_BENEFITS
    subscriptionPublicites = publicitesResult.value.PUBLIC_ABOVE_SUBSCRIPTION_PLANS
  } else {
    console.warn(
      "Impossible de charger les publicités (groupées):",
      errorMessage(publicitesResult.reason)
    )
  }
  if (avisResult.status === "fulfilled") {
    avis = avisResult.value
  } else {
    console.warn("Impossible de charger les avis :", errorMessage(avisResult.reason))
  }

  return (
    <>
      <WebPageJsonLd
        name="GazPoints – Trouvez votre bouteille de gaz au Cameroun"
        description="GazPoints est la plateforme qui vous permet de rechercher et de vérifier la disponibilité des bouteilles de gaz auprès des points de vente au Cameroun."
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
      {searchPublicites.length > 0 && (
        <PubliciteWithBadge className="py-6 md:py-8">
          <PubliciteCarousel publicites={searchPublicites} />
        </PubliciteWithBadge>
      )}
      {heroPublicites.length > 0 && (
        <PubliciteStadeBanner ads={heroPublicites} slot="home_hero" className="py-8 md:py-12" />
      )}
      <Storytelling />
      {benefitsPublicites.length > 0 && (
        <PubliciteWithBadge className="py-6 md:py-8">
          <PubliciteCarousel publicites={benefitsPublicites} />
        </PubliciteWithBadge>
      )}
      <Benefices />
      <Solution />
      <Fiabilite />
      <Faq />
      <Temoignages avis={avis} />
      {subscriptionPublicites.length > 0 && (
        <PubliciteWithBadge className="py-6 md:py-8">
          <PubliciteCarousel publicites={subscriptionPublicites} />
        </PubliciteWithBadge>
      )}
      <Acces />
      <CtaFinal />
    </>
  )
}
