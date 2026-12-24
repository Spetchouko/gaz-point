import type { OnboardingPath } from "../onboarding-types";
import { LayoutDashboard, Store, Package, Calendar, Truck, CreditCard, Bell, CheckCircle, Menu } from "lucide-react";

export const VENDOR_ONBOARDING_PATH: OnboardingPath = {
  id: "vendor",
  name: "Bienvenue dans votre espace vendeur",
  description:
    "Présentation de votre espace professionnel GazPoints et de ses principales fonctionnalités.",
  steps: [
    {
      id: "welcome",
      title: "Bienvenue sur votre espace vendeur",
      description:
        "Bienvenue dans votre espace professionnel GazPoints. Cette vue d'ensemble présente vos statistiques, votre activité récente et vos points de vente.",
      icon: LayoutDashboard,
    },
    {
      id: "navigation",
      title: "Navigation latérale",
      description:
        "Le menu latéral vous donne accès à toutes les sections de votre espace professionnel : points de vente, disponibilités, réservations, services, abonnement et profil.",
      icon: Menu,
    },
    {
      id: "depots",
      title: "Gérer vos points de vente",
      description:
        "Un point de vente est votre dépôt physique où les clients viennent retirer leur gaz. Vous pouvez en créer, en modifier ou en supprimer selon vos besoins.",
      icon: Store,
      tourId: "vendor-depots",
    },
    {
      id: "disponibilites",
      title: "Publier vos disponibilités",
      description:
        "Une disponibilité indique qu'une bouteille d'une marque et d'un format donnés est en stock chez vous. Publiez-la pour qu'elle apparaisse dans les résultats de recherche des clients.",
      icon: Package,
      tourId: "vendor-availabilities",
    },
    {
      id: "reservations",
      title: "Gérer vos réservations",
      description:
        "Suivez les réservations passées par vos clients, consultez les codes de réservation et mettez à jour le statut une fois la bouteille retirée.",
      icon: Calendar,
      tourId: "vendor-reservations",
    },
    {
      id: "services",
      title: "Configurer vos services",
      description:
        "Proposez la livraison à domicile, l'échange de bouteille ou la vente de bouteille chargée, avec vos propres tarifs pour chaque marque et format.",
      icon: Truck,
      tourId: "vendor-services",
    },
    {
      id: "abonnement",
      title: "Votre abonnement",
      description:
        "Votre accès aux fonctionnalités vendeur dépend d'un abonnement actif ou d'un accès promotionnel. Consultez votre statut depuis la page Abonnement.",
      icon: CreditCard,
      tourId: "vendor-subscription",
    },
    {
      id: "notifications",
      title: "Notifications et profil",
      description:
        "Consultez vos notifications pour suivre l'activité de vos dépôts, et mettez à jour vos informations professionnelles depuis la page Mon profil.",
      icon: Bell,
      tourId: "vendor-notifications",
    },
    {
      id: "fin",
      title: "Vous êtes prêt à utiliser GazPoints",
      description:
        "Vous connaissez maintenant les principales fonctionnalités de votre espace vendeur. Vous pouvez commencer à utiliser GazPoints librement !",
      icon: CheckCircle,
    },
  ],
};
