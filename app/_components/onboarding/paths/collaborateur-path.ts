import type { OnboardingPath } from "../onboarding-types";
import { LayoutDashboard, Users, Store, Package, Calendar, Truck, BarChart3, MessageSquare, CheckCircle } from "lucide-react";

export const COLLABORATEUR_ONBOARDING_PATH: OnboardingPath = {
  id: "collaborateur",
  name: "Bienvenue dans votre espace collaborateur",
  description:
    "Présentation de votre espace collaborateur GazPoints et des modules auxquels vous avez accès.",
  steps: [
    {
      id: "welcome",
      title: "Bienvenue sur votre espace collaborateur",
      description:
        "Bienvenue dans votre espace collaborateur GazPoints. Cette page d'accueil vous présente les raccourcis vers les modules auxquels vous avez accès.",
      icon: LayoutDashboard,
    },
    {
      id: "utilisateurs",
      title: "Gestion des utilisateurs",
      description:
        "Consultez la liste des comptes clients et vendeurs, et gérez leurs informations de compte.",
      icon: Users,
      tourId: "collab-users",
    },
    {
      id: "vendeurs",
      title: "Gestion des vendeurs",
      description:
        "Consultez les demandes d'inscription vendeur et gérez leur accès à la plateforme.",
      icon: Store,
      tourId: "collab-vendors",
    },
    {
      id: "disponibilites",
      title: "Gestion des disponibilités",
      description:
        "Consultez les disponibilités de gaz publiées par les vendeurs et vérifiez leur statut.",
      icon: Package,
      tourId: "collab-availabilities",
    },
    {
      id: "reservations",
      title: "Gestion des réservations",
      description:
        "Suivez l'ensemble des réservations passées sur la plateforme et leur statut.",
      icon: Calendar,
      tourId: "collab-reservations",
    },
    {
      id: "publicite",
      title: "Annonces et publicités",
      description:
        "Consultez les espaces publicitaires affichés sur le site public et leurs performances.",
      icon: Truck,
      tourId: "collab-ads",
    },
    {
      id: "statistiques",
      title: "Statistiques et analytics",
      description:
        "Consultez les indicateurs et rapports d'activité de la plateforme.",
      icon: BarChart3,
      tourId: "collab-stats",
    },
    {
      id: "avis",
      title: "Gestion des avis",
      description:
        "Modérez les avis déposés par les clients et consultez l'historique des actions administratives.",
      icon: MessageSquare,
      tourId: "collab-reviews",
    },
    {
      id: "fin",
      title: "Vous êtes prêt à utiliser GazPoints",
      description:
        "Vous connaissez maintenant les principales fonctionnalités de votre espace collaborateur. Vous pouvez commencer à utiliser GazPoints librement !",
      icon: CheckCircle,
    },
  ],
};
