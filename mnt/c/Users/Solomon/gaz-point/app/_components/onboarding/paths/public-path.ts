import type { OnboardingPath } from "../onboarding-types";

export const PUBLIC_ONBOARDING_PATH: OnboardingPath = {
  id: "public",
  name: "Découvrir GazPoints",
  description:
    "Apprenez à trouver et réserver une bouteille de gaz au Cameroun en quelques étapes.",
  steps: [
    {
      id: "mission",
      title: "Bienvenue sur GazPoints",
      description:
        "GazPoints vous aide à trouver une bouteille de gaz disponible près de chez vous, au Cameroun, sans vous déplacer inutilement. Consultez les dépôts, comparez les marques et formats, et réservez en ligne.",
      position: "bottom",
      waitForElement: false,
    },
    {
      id: "navigation",
      title: "La barre de navigation",
      description:
        "Utilisez le menu en haut de page pour accéder à l'accueil, à la rubrique comment ça marche, à la FAQ, à la page À propos et au contact.",
      targetSelector: "nav[aria-label='Navigation principale']",
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "search",
      title: "Rechercher une disponibilité de gaz",
      description:
        "Le moteur de recherche vous permet de chercher une bouteille de gaz par marque, format et localisation. C'est le point de départ pour trouver du gaz près de chez vous.",
      targetSelector: '[aria-label="Recherche"], button[data-onboarding="search"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "brand-format",
      title: "Sélectionner une marque et un format",
      description:
        "Choisissez d'abord la marque de gaz (Butagaz, Total, etc.), puis le format de bouteille (6 kg, 12,5 kg, 15 kg) qui correspond à votre installation.",
      targetSelector: '[data-onboarding="brand-select"], [data-onboarding="format-select"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "depots",
      title: "Consulter les dépôts disponibles",
      description:
        "Les résultats affichent les points de vente qui ont votre bouteille en stock, avec leur adresse, leur quartier et le prix indiqué.",
      targetSelector: '[data-onboarding="depot-list"], [data-onboarding="availability-results"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "details",
      title: "Voir les détails d'une disponibilité",
      description:
        "Cliquez sur un dépôt pour voir ses services (livraison, échange, consigne), ses horaires et les marques et formats qu'il propose.",
      targetSelector: '[data-onboarding="depot-card"], [data-onboarding="availability-card"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "reservation",
      title: "Réserver une bouteille",
      description:
        "Une fois le dépôt et la bouteille choisis, vous pouvez réserver en ligne. Un code de réservation vous est remis pour le retrait au dépôt.",
      targetSelector: '[data-onboarding="reserve-button"], [data-onboarding="reservation-modal"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "account",
      title: "Créer un compte et se connecter",
      description:
        "Créez un compte client pour suivre vos réservations, ou connectez-vous si vous en avez déjà un. L'inscription est gratuite et rapide.",
      targetSelector: '[data-onboarding="sign-in"], [data-onboarding="sign-up"], [aria-label="Compte"]',
      position: "bottom",
      waitForElement: true,
    },
  ],
};
