import type { OnboardingPath } from "../onboarding-types";
import { LayoutDashboard, Search, Package, MapPin, User, CheckCircle, Globe } from "lucide-react";

export const PUBLIC_ONBOARDING_PATH: OnboardingPath = {
  id: "public",
  name: "Découvrir GazPoints",
  description:
    "Présentation du site public GazPoints et de ses principales fonctionnalités.",
  steps: [
    {
      id: "welcome",
      title: "Bienvenue sur GazPoints",
      description:
        "GazPoints vous aide à trouver une bouteille de gaz disponible près de chez vous, au Cameroun, sans vous déplacer inutilement. Consultez les dépôts, comparez les marques et formats, et réservez en ligne.",
      icon: Globe,
    },
    {
      id: "navigation",
      title: "La barre de navigation",
      description:
        "Le menu en haut de page vous donne accès à l'accueil, à la rubrique comment ça marche, à la FAQ, à la page À propos et au contact.",
      icon: LayoutDashboard,
    },
    {
      id: "search",
      title: "Rechercher une disponibilité de gaz",
      description:
        "Le moteur de recherche vous permet de chercher une bouteille de gaz par marque, format et localisation. C'est le point de départ pour trouver du gaz près de chez vous.",
      icon: Search,
    },
    {
      id: "brand-format",
      title: "Sélectionner une marque et un format",
      description:
        "Choisissez d'abord la marque de gaz (Tradex gaz, TotalEnergies gaz, etc.), puis le format de bouteille (6 kg, 12,5 kg, 15 kg) qui correspond à votre installation.",
      icon: Package,
    },
    {
      id: "depots",
      title: "Consulter les dépôts disponibles",
      description:
        "Les résultats affichent les points de vente qui ont votre bouteille en stock, avec leur adresse, leur quartier et le prix indiqué.",
      icon: MapPin,
    },
    {
      id: "compte",
      title: "Créer un compte et se connecter",
      description:
        "Créez un compte client gratuit pour suivre vos réservations, ou connectez-vous si vous en avez déjà un. L'inscription est gratuite et rapide.",
      icon: User,
    },
    {
      id: "fin",
      title: "Vous êtes prêt à utiliser GazPoints",
      description:
        "Vous connaissez maintenant les principales fonctionnalités du site. Vous pouvez commencer à naviguer librement.",
      icon: CheckCircle,
    },
  ],
};
