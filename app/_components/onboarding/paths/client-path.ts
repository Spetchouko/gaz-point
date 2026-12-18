import type { OnboardingPath } from "../onboarding-types";
import { LayoutDashboard, Search, Calendar, Bell, User, Settings, CheckCircle, Menu, MapPin } from "lucide-react";

export const CLIENT_ONBOARDING_PATH: OnboardingPath = {
  id: "client",
  name: "Bienvenue dans votre espace client",
  description:
    "Présentation de votre tableau de bord client et de ses principales fonctionnalités.",
  steps: [
    {
      id: "welcome",
      title: "Bienvenue sur votre espace client",
      description:
        "Bienvenue dans votre espace client GazPoints. Depuis cette page, accédez rapidement à la recherche de gaz, à vos réservations et à votre profil.",
      icon: LayoutDashboard,
    },
    {
      id: "navigation",
      title: "Navigation latérale",
      description:
        "Le menu latéral vous donne accès à toutes les sections de votre espace : recherche, réservations, notifications, profil et paramètres.",
      icon: Menu,
    },
    {
      id: "search",
      title: "Rechercher une disponibilité de gaz",
      description:
        "Utilisez le formulaire de recherche pour trouver une bouteille de gaz disponible près de chez vous. Sélectionnez la marque, le format et votre localisation.",
      icon: Search,
      tourId: "client-search",
    },
    {
      id: "depots",
      title: "Consulter les points de vente",
      description:
        "Les résultats affichent les dépôts qui ont votre bouteille en stock, avec leur adresse, leur quartier et le prix indiqué.",
      icon: MapPin,
      // Il n'existe pas de menu "Points de vente" dédié dans la sidebar client :
      // cette fonctionnalité est accessible depuis la recherche. Aucun tourId
      // n'est donc associé pour éviter de cibler un élément inexistant.
    },
    {
      id: "reservations",
      title: "Suivre vos réservations",
      description:
        "Accédez à la liste de vos réservations depuis le menu latéral. Vous y voyez le statut de chaque réservation, le code de réservation et le dépôt concerné.",
      icon: Calendar,
      tourId: "client-reservations",
    },
    {
      id: "notifications",
      title: "Notifications",
      description:
        "Consultez vos notifications pour être informé de l'état de vos réservations et des actualités de la plateforme.",
      icon: Bell,
      tourId: "client-notifications",
    },
    {
      id: "profil",
      title: "Votre profil et vos paramètres",
      description:
        "Consultez et modifiez vos informations personnelles depuis la page Mon profil, et gérez vos préférences depuis la page Paramètres.",
      icon: User,
      tourId: "client-profil",
    },
    {
      id: "parametres",
      title: "Gérer vos préférences",
      description:
        "Mettez à jour vos coordonnées, votre numéro de téléphone et vos préférences de notification depuis la page Paramètres.",
      icon: Settings,
      tourId: "client-settings",
    },
    {
      id: "fin",
      title: "Vous êtes prêt à utiliser GazPoints",
      description:
        "Vous connaissez maintenant les principales fonctionnalités de votre espace client. Vous pouvez commencer à utiliser GazPoints librement !",
      icon: CheckCircle,
    },
  ],
};
