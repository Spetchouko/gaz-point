import type { Metadata } from "next"
import { WebPageJsonLd } from "@/app/_components/json-ld"
import { BreadcrumbJsonLd } from "@/app/_components/json-ld"
import Link from "next/link"

const now = new Date().toISOString()

export const metadata: Metadata = {
  title: "Nos services",
  description:
    "Découvrez les services de GazPoints : recherche de points de vente de gaz, vérification des disponibilités, réservation de bouteilles et espace vendeur au Cameroun.",
  openGraph: {
    type: "website",
    locale: "fr_FR",
    url: "https://www.gazpoints.com/services",
    siteName: "GazPoints",
    title: "Nos services",
    description:
      "Découvrez les services de GazPoints : recherche de points de vente de gaz, vérification des disponibilités, réservation de bouteilles et espace vendeur au Cameroun.",
  },
  twitter: {
    card: "summary",
    title: "Nos services",
    description:
      "Découvrez les services de GazPoints : recherche de points de vente de gaz, vérification des disponibilités, réservation de bouteilles et espace vendeur au Cameroun.",
  },
  robots: {
    index: true,
    follow: true,
  },
  alternates: {
    canonical: "https://www.gazpoints.com/services",
  },
}

// Breadcrumb data for services page
const servicesBreadcrumb = [
  { name: "Accueil", url: "https://www.gazpoints.com" },
  { name: "Services", url: "https://www.gazpoints.com/services" },
]

const faqItems = [
  {
    question: "Comment s'inscrire sur GazPoints ?",
    answer:
      "L'inscription est gratuite et sans limite de durée. Créez un compte sur notre plateforme pour accéder à toutes les fonctionnalités.",
  },
  {
    question: "Comment modifier une annonce de disponibilité ?",
    answer:
      "Connectez-vous à votre espace vendeur et accédez à la section gestion des disponibilités pour modifier vos annonces.",
  },
  {
    question: "Comment contacter le support technique ?",
    answer:
      "Vous pouvez nous joindre via le formulaire de contact ou par email pour toute assistance technique.",
  },
  {
    question: "Comment réserver une bouteille de gaz ?",
    answer:
      "Sélectionnez un point de disponibilité, cliquez sur 'Réserver cette bouteille' et suivez les étapes de confirmation de votre réservation.",
  },
]

export default function Services() {
  return (
    <div className="py-12 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
      <WebPageJsonLd
        name="Nos services"
        description="Découvrez les services de GazPoints : recherche de points de vente de gaz, vérification des disponibilités, réservation de bouteilles et espace vendeur au Cameroun."
        url="https://www.gazpoints.com/services"
        datePublished={now}
        dateModified={now}
      />
      <BreadcrumbJsonLd items={servicesBreadcrumb} />
      <h1 className="mb-6 text-3xl font-bold tracking-tight text-primary-foreground">
        Nos services
      </h1>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Recherche de points de vente</h2>
        <p className="text-muted-foreground mb-4">
          GazPoints vous permet de rechercher des points de vente de bouteilles
          de gaz domestique au Cameroun. Choisissez la marque, le format (6 kg,
          12,5 kg, 15 kg) et votre quartier pour trouver un dépôt proche de chez
          vous.
        </p>
        <p className="text-muted-foreground">
          Vous pouvez consulter la disponibilité affichée par chaque vendeur
          avant de vous déplacer, afin d'éviter les trajets inutiles.
        </p>
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Vérification des disponibilités</h2>
        <p className="text-muted-foreground mb-4">
          Chaque point de vente référencé sur GazPoints peut publier ses
          disponibilités en temps réel. Vous voyez directement si le format de
          bouteille recherché est disponible, sans avoir à appeler plusieurs
          dépôts.
        </p>
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Réservation de bouteille</h2>
        <p className="text-muted-foreground mb-4">
          Selon les fonctionnalités configurées par le vendeur, vous pouvez
          réserver une bouteille de gaz directement depuis la plateforme.
          Consultez ensuite les détails de votre réservation dans votre espace
          client.
        </p>
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Espace vendeur</h2>
        <p className="text-muted-foreground mb-4">
          Les professionnels du gaz peuvent référencer leur point de vente sur
          GazPoints, publier leurs disponibilités, gérer leurs réservations et
          améliorer leur visibilité auprès des clients de Douala et du
          Cameroun.
        </p>
        <p className="text-muted-foreground">
          L'inscription vendeur est proposée à 5 000 FCFA/mois. Elle donne
          accès à un tableau de bord dédié pour gérer son activité.
        </p>
        <p className="mt-4">
          <Link
            href="/devenir-vendeur"
            className="text-primary font-medium hover:underline"
          >
            En savoir plus sur l'espace vendeur
          </Link>
        </p>
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">FAQ rapide</h2>
        <ul className="text-sm text-primary-foreground/80 space-y-4">
          {faqItems.map((item, index) => (
            <li key={index}>
              <p className="font-medium">{item.question}</p>
              <p className="text-muted-foreground">{item.answer}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12 pt-8 border-t border-border">
        <p className="text-sm text-muted-foreground">
          GazPoints est une plateforme d'information. Nous ne vendons pas de
          gaz directement et ne sommes pas un dépôt physique. Les informations
          de disponibilité sont publiées par les vendeurs eux-mêmes.
        </p>
      </section>
    </div>
  )
}
