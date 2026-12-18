import type { Metadata } from "next"
import { WebPageJsonLd, LocalBusinessJsonLd, BreadcrumbJsonLd } from "@/app/_components/json-ld"
import Link from "next/link"

export const metadata: Metadata = {
  title: "Points de vente de gaz à Douala – Bonamoussadi | GazPoints",
  description:
    "Trouvez les points de vente de bouteilles de gaz à Bonamoussadi (Douala) et vérifiez leur disponibilité en temps réel sur GazPoints.",
  alternates: {
    canonical: "https://www.gazpoints.com/points-de-vente/bonamoussadi",
  },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    url: "https://www.gazpoints.com/points-de-vente/bonamoussadi",
    siteName: "GazPoints",
    title: "Points de vente de gaz à Douala – Bonamoussadi | GazPoints",
    description:
      "Trouvez les points de vente de bouteilles de gaz à Bonamoussadi (Douala) et vérifiez leur disponibilité en temps réel sur GazPoints.",
  },
  twitter: {
    card: "summary",
    title: "Points de vente de gaz à Douala – Bonamoussadi | GazPoints",
    description:
      "Trouvez les points de vente de bouteilles de gaz à Bonamoussadi (Douala) et vérifiez leur disponibilité en temps réel sur GazPoints.",
  },
}

const breadcrumbItems = [
  { name: "Accueil", url: "https://www.gazpoints.com" },
  { name: "Points de vente", url: "https://www.gazpoints.com/points-de-vente" },
  { name: "Bonamoussadi", url: "https://www.gazpoints.com/points-de-vente/bonamoussadi" },
]

export default function QuartierBonamoussadiPage() {
  return (
    <div className="min-h-screen bg-[var(--section-green)] overflow-x-hidden">
      <WebPageJsonLd
        name="Points de vente de gaz à Douala – Bonamoussadi | GazPoints"
        description="Trouvez les points de vente de bouteilles de gaz à Bonamoussadi (Douala) et vérifiez leur disponibilité en temps réel sur GazPoints."
        url="https://www.gazpoints.com/points-de-vente/bonamoussadi"
        datePublished={new Date().toISOString()}
        dateModified={new Date().toISOString()}
      />
      <LocalBusinessJsonLd
        name="GazPoints"
        description="Plateforme de recherche et de réservation de bouteilles de gaz domestique au Cameroun."
        address="ISTAMA Sable, Bonamoussadi, Douala, Cameroun"
        phone="+237672072550"
        areaServed="Bonamoussadi/Douala"
        url="https://www.gazpoints.com/points-de-vente/bonamoussadi"
      />
      <BreadcrumbJsonLd items={breadcrumbItems} />
      <div className="container mx-auto px-4 py-12 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold tracking-tight mb-6">
          Points de vente de gaz à Douala – Bonamoussadi
        </h1>
        <p className="text-lg text-muted-foreground mb-8 max-w-2xl">
          Trouvez les dépôts et points de vente de bouteilles de gaz dans le
          quartier Bonamoussadi à Douala. Vérifiez la disponibilité en temps
          réel avant de vous déplacer.
        </p>
        <div className="bg-card border border-border rounded-lg p-6 mb-8">
          <h2 className="text-xl font-semibold mb-4">Comment trouver du gaz à Bonamoussadi ?</h2>
          <ul className="space-y-3 text-sm text-muted-foreground">
            <li>
              Utilisez notre moteur de recherche pour localiser les points de
              vente proches de chez vous.
            </li>
            <li>
              Vérifiez la disponibilité des bouteilles (6 kg, 12,5 kg, 15 kg)
              avant votre déplacement.
            </li>
            <li>
              Notez le téléphone du dépositaire pour confirmer le stock.
            </li>
          </ul>
        </div>
        <div className="flex flex-col sm:flex-row gap-4">
          <Link
            href="/recherche-publique?zone=bonamoussadi"
            className="flex items-center justify-center px-6 py-3 bg-primary text-white rounded-lg font-medium hover:bg-primary/90 transition-colors"
          >
            Voir les points de vente à Bonamoussadi
          </Link>
        </div>
      </div>
    </div>
  )
}
