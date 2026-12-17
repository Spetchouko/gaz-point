import type { OnboardingPath } from "../onboarding-types";

export const CLIENT_ONBOARDING_PATH: OnboardingPath = {
  id: "client",
  name: "Guide de prise en main",
  description:
    "Découvrez votre espace client GazPoints : recherchez du gaz, réservez et suivez vos commandes.",
  steps: [
    {
      id: "dashboard",
      title: "Votre tableau de bord client",
      description:
        "Bienvenue dans votre espace client. Depuis cette page, accédez rapidement à la recherche de gaz, à vos réservations et à votre profil.",
      targetSelector: '[data-onboarding="client-dashboard"], main',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "search",
      title: "Rechercher une disponibilité de gaz",
      description:
        "Utilisez le formulaire de recherche pour trouver une bouteille de gaz disponible près de chez vous. Sélectionnez la marque, le format et votre localisation.",
      targetSelector: '[data-onboarding="client-search"], [data-onboarding="search-form"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "brand-format-location",
      title: "Filtrer par marque, format et localisation",
      description:
        "Lorsque ces options sont disponibles, affinez votre recherche par marque de gaz, format de bouteille (6 kg, 12,5 kg, 15 kg) et localisation pour trouver le dépôt le plus proche.",
      targetSelector: '[data-onboarding="brand-filter"], [data-onboarding="format-filter"], [data-onboarding="location-filter"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "depot-details",
      title: "Consulter les détails d'un dépôt",
      description:
        "Cliquez sur un point de vente pour voir son adresse, ses services (livraison, échange, consigne), ses horaires et ses disponibilités actuelles.",
      targetSelector: '[data-onboarding="depot-details"], [data-onboarding="depot-card"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "reserve",
      title: "Réserver une bouteille de gaz",
      description:
        "Sélectionnez la bouteille souhaitée et validez votre réservation. Vous recevrez un code de réservation à présenter au dépôt pour retirer votre gaz.",
      targetSelector: '[data-onboarding="reserve-button"], [data-onboarding="reservation-button"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "reservations-list",
      title: "Suivre vos réservations",
      description:
        "Accédez à la liste de vos réservations depuis le menu latéral. Vous y voyez le statut de chaque réservation, le code de réservation et le dépôt concerné.",
      targetSelector: '[data-onboarding="my-reservations"], [href*="reservations"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "account-info",
      title: "Votre compte et vos informations",
      description:
        "Consultez et modifiez vos informations personnelles depuis la page Mon profil. Vous y trouvez votre nom, votre email et votre historique d'activité.",
      targetSelector: '[data-onboarding="profil"], [href*="profil"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "profile",
      title: "Gérer votre profil",
      description:
        "Mettez à jour vos coordonnées, votre numéro de téléphone et vos préférences de notification depuis la page Paramètres.",
      targetSelector: '[data-onboarding="parametres"], [href*="parametres"]',
      position: "bottom",
      waitForElement: true,
    },
  ],
};
