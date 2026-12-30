import type { Metadata } from "next"
import { Fragment } from "react"
import { SoftSeparator } from "@/app/_components/soft-separator"
import { AproposCta } from "@/app/_components/apropos-cta"
import { AproposHero } from "@/app/_components/apropos-hero"
import { Equipe } from "@/app/_components/equipe"
import { NotreDemarche } from "@/app/_components/notre-demarche"
import { NotreMethode } from "@/app/_components/notre-methode"
import { NotrePromesse } from "@/app/_components/notre-promesse"
import { FaqAccordion } from "@/app/_components/faq-accordion"
import {
  WebPageJsonLd,
  FAQPageJsonLd,
  BreadcrumbJsonLd,
} from "@/app/_components/json-ld"

const now = new Date().toISOString()

export const metadata: Metadata = {
  title: "À propos de GazPoints",
  description:
    "GazPoints est une plateforme qui facilite la recherche de points de vente de gaz domestique au Cameroun. Découvrez notre projet, comment il fonctionne pour les clients et les vendeurs, et nos engagements.",
  openGraph: {
    type: "website",
    locale: "fr_FR",
    url: "https://www.gazpoints.com/a-propos",
    siteName: "GazPoints",
    title: "À propos de GazPoints",
    description:
      "GazPoints est une plateforme qui facilite la recherche de points de vente de gaz domestique au Cameroun. Découvrez qui nous sommes et comment le service fonctionne.",
  },
  twitter: {
    card: "summary_large_image",
    title: "À propos de GazPoints",
    description:
      "GazPoints est une plateforme qui facilite la recherche de points de vente de gaz domestique au Cameroun.",
  },
  robots: {
    index: true,
    follow: true,
  },
  alternates: {
    canonical: "https://www.gazpoints.com/a-propos",
  },
}

const faqItems = [
  {
    question: "Qu'est-ce que GazPoints ?",
    answer:
      "GazPoints est une plateforme numérique qui facilite la recherche de points de vente de gaz domestique au Cameroun. Elle aide les ménages à trouver des bouteilles de gaz disponibles auprès des points de vente référencés, sans avoir à multiplier les déplacements inutiles.",
  },
  {
    question: "Comment trouver une bouteille de gaz disponible ?",
    answer:
      "Accédez à GazPoints, choisissez la marque de bouteille recherchée, sélectionnez le grammage souhaité, puis lancez la recherche. Vous consultez ensuite les points de vente et les disponibilités affichées, avec le téléphone du vendeur pour confirmer le stock avant de vous déplacer.",
  },
  {
    question: "GazPoints vend-il directement les bouteilles de gaz ?",
    answer:
      "Non. GazPoints est une plateforme d'information, pas un dépôt de gaz. Nous ne vendons pas, ne stockons pas et ne livrons pas de bouteilles de gaz. Nous mettons en relation les usagers et les points de vente. La transaction se fait directement entre vous et le vendeur, sur place.",
  },
  {
    question: "Comment un vendeur peut-il référencer son dépôt ?",
    answer:
      "Le vendeur crée son compte sur GazPoints, renseigne les informations de son activité, crée son point de vente, configure les marques et formats proposés, et renseigne ses disponibilités. L'inscription vendeur est proposée à 5 000 FCFA/mois et donne accès à un tableau de bord dédié.",
  },
  {
    question: "Peut-on réserver une bouteille de gaz ?",
    answer:
      "Selon les fonctionnalités configurées par le vendeur, il est possible de réserver une bouteille de gaz directement depuis la plateforme. Les détails de la réservation sont ensuite consultables dans votre espace client.",
  },
  {
    question: "Quels formats de bouteilles peut-on rechercher ?",
    answer:
      "Vous pouvez rechercher les formats couramment proposés par les points de vente, notamment les bouteilles de 6 kg, 12,5 kg et 15 kg, selon ce que chaque vendeur a configuré dans son annonce.",
  },
  {
    question: "GazPoints est-il disponible dans tout le Cameroun ?",
    answer:
      "GazPoints est une plateforme développée pour faciliter l'accès au gaz domestique au Cameroun, avec Douala comme zone de lancement et de développement prioritaire. Nous ne prétendons pas couvrir tous les quartiers et toutes les villes dès le départ. La couverture s'étend avec les points de vente qui nous rejoignent.",
  },
]

const breadcrumbItems = [
  { name: "Accueil", url: "https://www.gazpoints.com" },
  { name: "À propos", url: "https://www.gazpoints.com/a-propos" },
]

export default function APropos() {
  return (
    <div className="min-h-screen bg-[var(--section-green)] overflow-x-hidden">
      <Fragment>
        <WebPageJsonLd
          name="À propos de GazPoints"
          description="GazPoints est une plateforme qui facilite la recherche de points de vente de gaz domestique au Cameroun. Découvrez notre projet, comment il fonctionne pour les clients et les vendeurs, et nos engagements."
          url="https://www.gazpoints.com/a-propos"
          datePublished={now}
          dateModified={now}
        />
        <BreadcrumbJsonLd items={breadcrumbItems} />
        <FAQPageJsonLd
          name="FAQ GazPoints"
          description="Questions fréquentes sur GazPoints : présentation, fonctionnement, réservation, formats, zone géographique."
          questions={faqItems}
        />
        <AproposHero />

        {/* Section : Comment fonctionne GazPoints pour les clients */}
        <section className="py-8 md:py-12 border-t border-border bg-muted/50">
          <div className="container mx-auto px-4">
            <div className="mx-auto max-w-3xl text-center mb-12">
              <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl md:text-5xl mb-6">
                Comment fonctionne GazPoints pour les clients ?
              </h2>
              <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                Suivez le parcours, étape par étape, de la recherche à la
                réservation.
              </p>
            </div>

            <ol className="mx-auto max-w-4xl space-y-6 text-sm text-muted-foreground">
              <li className="flex gap-4">
                <span className="flex shrink-0 size-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  1
                </span>
                <div>
                  <p className="font-medium text-foreground">Accédez à GazPoints.</p>
                  <p className="text-sm">
                    Rendez-vous sur la plateforme pour rechercher une bouteille
                    de gaz. La recherche est gratuite et sans inscription.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="flex shrink-0 size-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  2
                </span>
                <div>
                  <p className="font-medium text-foreground">Choisissez votre bouteille.</p>
                  <p className="text-sm">
                    Sélectionnez la marque et le grammage souhaités (6 kg, 12,5
                    kg, 15 kg selon ce que les vendeurs proposent).
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="flex shrink-0 size-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  3
                </span>
                <div>
                  <p className="font-medium text-foreground">Lancez la recherche.</p>
                  <p className="text-sm">
                    Consultez les points de vente qui correspondent à vos
                    critères, près de votre quartier.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="flex shrink-0 size-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  4
                </span>
                <div>
                  <p className="font-medium text-foreground">Consultez les disponibilités.</p>
                  <p className="text-sm">
                    Découvrez les informations de chaque point de vente et les
                    bouteilles disponibles affichées.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="flex shrink-0 size-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  5
                </span>
                <div>
                  <p className="font-medium text-foreground">Choisissez un point de vente.</p>
                  <p className="text-sm">
                    Consultez les informations utiles, l'itinéraire et les
                    services proposés avant de vous déplacer.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="flex shrink-0 size-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  6
                </span>
                <div>
                  <p className="font-medium text-foreground">Réservez votre bouteille.</p>
                  <p className="text-sm">
                    Si cette fonctionnalité est disponible pour le point de
                    vente concerné, vous pouvez réserver votre bouteille et
                    suivre sa réservation depuis votre espace client.
                  </p>
                </div>
              </li>
            </ol>
          </div>
        </section>

        {/* Section : Comment fonctionne GazPoints pour les vendeurs */}
        <section className="py-8 md:py-12 border-t border-border bg-linear-to-b from-muted/30 via-muted/60 to-muted/30">
          <div className="container mx-auto px-4">
            <div className="mx-auto max-w-3xl text-center mb-12">
              <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl md:text-5xl mb-6">
                Comment fonctionne GazPoints pour les vendeurs ?
              </h2>
              <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                Referencer votre point de vente pour gagner en visibilité
                auprès des clients de votre quartier.
              </p>
            </div>

            <ol className="mx-auto max-w-4xl space-y-6 text-sm text-muted-foreground">
              <li className="flex gap-4">
                <span className="flex shrink-0 size-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  1
                </span>
                <div>
                  <p className="font-medium text-foreground">Créez votre compte vendeur.</p>
                  <p className="text-sm">
                    Inscrivez-vous sur GazPoints en quelques minutes.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="flex shrink-0 size-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  2
                </span>
                <div>
                  <p className="font-medium text-foreground">Renseignez votre activité.</p>
                  <p className="text-sm">
                    Complétez les informations nécessaires à la présentation de
                    votre activité (dépôt, adresse, téléphone, description).
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="flex shrink-0 size-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  3
                </span>
                <div>
                  <p className="font-medium text-foreground">Créez votre point de vente.</p>
                  <p className="text-sm">
                    Enregistrez votre dépôt et renseignez les informations
                    correspondantes.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="flex shrink-0 size-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  4
                </span>
                <div>
                  <p className="font-medium text-foreground">Configurez vos offres et services.</p>
                  <p className="text-sm">
                    Indiquez les marques, les formats de bouteilles et les
                    services proposés.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="flex shrink-0 size-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  5
                </span>
                <div>
                  <p className="font-medium text-foreground">Publiez vos disponibilités.</p>
                  <p className="text-sm">
                    Renseignez les bouteilles disponibles afin qu'elles puissent
                    être consultées par les utilisateurs.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="flex shrink-0 size-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  6
                </span>
                <div>
                  <p className="font-medium text-foreground">Gérez votre activité.</p>
                  <p className="text-sm">
                    Consultez et gérez vos réservations et les informations de
                    votre point de vente depuis votre tableau de bord vendeur.
                  </p>
                </div>
              </li>
            </ol>

            <div className="mx-auto mt-12 max-w-4xl bg-card border border-border rounded-lg p-6 sm:p-8">
              <h3 className="text-xl font-semibold mb-4 text-foreground">
                Pourquoi référencer votre point de vente sur GazPoints ?
              </h3>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li className="flex gap-3">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-[10px]">
                    +
                  </span>
                  <p className="text-sm">Améliorez votre visibilité auprès des clients de votre quartier.</p>
                </li>
                <li className="flex gap-3">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-[10px]">
                    +
                  </span>
                  <p className="text-sm">Réduisez les appels pour demander si le gaz est disponible.</p>
                </li>
                <li className="flex gap-3">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-[10px]">
                    +
                  </span>
                  <p className="text-sm">Recevez des réservations directement depuis la plateforme.</p>
                </li>
                <li className="flex gap-3">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-[10px]">
                    +
                  </span>
                  <p className="text-sm">Gérez votre stock et vos disponibilités en quelques clics.</p>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Section : Les espaces de GazPoints */}
        <section className="py-8 md:py-12 border-t border-border bg-muted/50">
          <div className="container mx-auto px-4">
            <div className="mx-auto max-w-3xl text-center mb-12">
              <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl md:text-5xl mb-6">
                Les espaces de GazPoints
              </h2>
              <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                La plateforme comporte trois espaces, chacun avec ses propres
                fonctionnalités.
              </p>
            </div>

            <div className="mx-auto max-w-4xl grid gap-8 sm:grid-cols-3">
              <div className="border border-border rounded-lg p-6 bg-card">
                <h3 className="text-xl font-semibold mb-4 text-foreground">Espace client</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Recherche de points de vente, informations de disponibilité et
                  suivi des réservations.
                </p>
                <ul className="space-y-2 text-xs text-muted-foreground">
                  <li>• Rechercher une bouteille de gaz</li>
                  <li>• Vérifier la disponibilité avant de se déplacer</li>
                  <li>• Consulter les informations du point de vente</li>
                  <li>• Suivre ses réservations</li>
                </ul>
                <p className="mt-4 text-xs text-destructive/70 font-medium">
                  Espace privé — accessible après connexion.
                </p>
              </div>

              <div className="border border-border rounded-lg p-6 bg-card">
                <h3 className="text-xl font-semibold mb-4 text-foreground">Espace vendeur</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Gestion du point de vente, des disponibilités, des services et
                  des réservations.
                </p>
                <ul className="space-y-2 text-xs text-muted-foreground">
                  <li>• Créer et gérer son point de vente</li>
                  <li>• Publier les marques et formats proposés</li>
                  <li>• Mettre à jour les disponibilités</li>
                  <li>• Recevoir et gérer les réservations</li>
                </ul>
                <p className="mt-4 text-xs text-destructive/70 font-medium">
                  Espace privé — accessible après connexion et abonnement
                  vendeur (5 000 FCFA/mois).
                </p>
              </div>

              <div className="border border-border rounded-lg p-6 bg-card">
                <h3 className="text-xl font-semibold mb-4 text-foreground">Espace administrateur</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Gestion et supervision de la plateforme.
                </p>
                <ul className="space-y-2 text-xs text-muted-foreground">
                  <li>• Superviser les points de vente référencés</li>
                  <li>• Modérer les avis et signalements</li>
                  <li>• Gérer les utilisateurs et abonnements</li>
                </ul>
                <p className="mt-4 text-xs text-destructive/70 font-medium">
                  Espace privé — réservé à l'équipe administrative.
                </p>
              </div>
            </div>

          </div>
        </section>

        {/* Section : Les avantages de GazPoints */}
        <section className="py-8 md:py-12 border-t border-border bg-linear-to-b from-muted/30 via-muted/60 to-muted/30">
          <div className="container mx-auto px-4">
            <div className="mx-auto max-w-3xl text-center mb-12">
              <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl md:text-5xl mb-6">
                Les avantages de GazPoints
              </h2>
              <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                Ce que la plateforme apporte concrètement aux ménages et aux
                professionnels.
              </p>
            </div>

            <div className="mx-auto max-w-4xl grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[{
                title: "Gagner du temps",
                description: "Trouvez un point de vente sans multiplier les appels et les déplacements.",
              }, {
                title: "Réduire les déplacements inutiles",
                description: "Vérifiez la disponibilité avant de partir de chez vous.",
              }, {
                title: "Trouver un point de vente plus facilement",
                description: "Consultez la liste des dépôts référencés près de votre quartier.",
              }, {
                title: "Rechercher un format précis",
                description: "Filtrez par grammage (6 kg, 12,5 kg, 15 kg) et par marque.",
              }, {
                title: "Découvrir les services proposés",
                description: "Livraison, échange, achat de bouteille complète selon le vendeur.",
              }, {
                title: "Visibilité pour les vendeurs",
                description: "Les points de vente apparaissent dans les recherches des usagers.",
              }].map((avantage, index) => (
                <div key={index} className="border border-border rounded-lg p-6 bg-card hover:border-primary/30 transition-colors">
                  <h4 className="font-semibold text-foreground">{avantage.title}</h4>
                  <p className="mt-2 text-sm text-muted-foreground">{avantage.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section : Zone géographique */}
        <section className="py-8 md:py-12 border-t border-border bg-muted/50">
          <div className="container mx-auto px-4">
            <div className="mx-auto max-w-3xl text-center mb-12">
              <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl md:text-5xl mb-6">
                Zone géographique
              </h2>
              <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                GazPoints est une plateforme développée pour faciliter l'accès
                au gaz domestique au Cameroun.
              </p>
            </div>

            <div className="mx-auto max-w-2xl bg-card border border-border rounded-lg p-6 sm:p-8">
              <p className="text-sm text-muted-foreground mb-4">
                Nous concentrons d'abord nos efforts sur Douala, en tant que
                zone de lancement et de développement prioritaire. La plateforme
                s'étend progressivement avec les points de vente qui nous
                rejoignent.
              </p>
              <p className="text-sm text-muted-foreground">
                Nous ne prétendons pas couvrir tous les quartiers et toutes les
                villes du Cameroun dès le départ. La liste des zones desservies
                dépend des vendeurs référencés sur GazPoints.
              </p>
            </div>
          </div>
        </section>

        {/* Section : FAQ */}
        <section className="py-8 md:py-12 border-t border-border bg-linear-to-b from-muted/30 via-muted/60 to-muted/30" id="faq">
          <div className="container mx-auto px-4">
            <div className="mx-auto max-w-3xl text-center mb-12">
              <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl md:text-5xl mb-6">
                Questions fréquentes
              </h2>
              <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                Tout ce qu'il faut savoir sur GazPoints.
              </p>
            </div>

            <FaqAccordion items={faqItems} />
          </div>
        </section>

        <AproposCta />
      </Fragment>
    </div>
  )
}
