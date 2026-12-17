import type { OnboardingPath } from "../onboarding-types";

export const VENDOR_ONBOARDING_PATH: OnboardingPath = {
  id: "vendor",
  name: "Guide vendeur",
  description:
    "Découvrez votre espace professionnel GazPoints : gérez vos points de vente, vos disponibilités et vos réservations.",
  steps: [
    {
      id: "dashboard",
      title: "Votre tableau de bord vendeur",
      description:
        "Bienvenue dans votre espace professionnel. Cette vue d'ensemble présente vos statistiques, votre activité récente et vos points de vente.",
      targetSelector: '[data-onboarding="vendor-dashboard"], main',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "create-depot",
      title: "Créer votre premier point de vente",
      description:
        "Un point de vente est votre dépôt physique où les clients viennent retirer leur gaz. Cliquez sur « Mes points de vente » pour en ajouter un.",
      targetSelector: '[data-onboarding="create-depot"], [href*="points"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "edit-delete-depot",
      title: "Modifier ou supprimer un point de vente",
      description:
        "Vous pouvez modifier le nom, l'adresse, le quartier ou le téléphone d'un point de vente existant, ou le supprimer s'il n'est plus actif.",
      targetSelector: '[data-onboarding="edit-depot"], [data-onboarding="delete-depot"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "create-availability",
      title: "Créer une disponibilité de gaz",
      description:
        "Une disponibilité indique qu'une bouteille d'une marque et d'un format donnés est en stock chez vous. Cliquez sur « Mes disponibilités » pour en publier une.",
      targetSelector: '[data-onboarding="create-availability"], [href*="disponibilites"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "associate-availability",
      title: "Associer une disponibilité à un point de vente",
      description:
        "Chaque disponibilité doit être liée à l'un de vos points de vente. Sélectionnez le dépôt concerné lors de la création.",
      position: "bottom",
      waitForElement: false,
    },
    {
      id: "brands-formats",
      title: "Gérer les marques et formats proposés",
      description:
        "Déclarez quelles marques de gaz et quels formats de bouteilles vous proposez (6 kg, 12,5 kg, 15 kg). Ces informations apparaissent dans les résultats de recherche des clients.",
      targetSelector: '[data-onboarding="brands-formats"], [data-onboarding="service-catalog"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "services-tarifs",
      title: "Configurer les services complémentaires",
      description:
        "Proposez la livraison à domicile, l'échange de bouteille ou la vente de bouteille chargée, avec vos propres tarifs pour chaque marque et format.",
      targetSelector: '[data-onboarding="services"], [href*="services"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "reservations",
      title: "Gérer vos réservations",
      description:
        "Suivez les réservations passées par vos clients, consultez les codes de réservation et mettez à jour le statut une fois la bouteille retirée.",
      targetSelector: '[data-onboarding="vendor-reservations"], [href*="reservations"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "verify-code",
      title: "Vérifier un code de réservation",
      description:
        "Lorsqu'un client se présente au dépôt, saisissez son code de réservation pour confirmer le retrait et valider la transaction.",
      targetSelector: '[data-onboarding="verify-code"], [data-onboarding="reservation-verification"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "subscription",
      title: "Consulter votre abonnement",
      description:
        "Votre accès aux fonctionnalités vendeur dépend d'un abonnement actif ou d'un accès promotionnel. Consultez votre statut depuis la page Abonnement.",
      targetSelector: '[data-onboarding="abonnement"], [href*="abonnement"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "account",
      title: "Gérer vos informations de compte",
      description:
        "Mettez à jour vos coordonnées professionnelles, votre téléphone et votre mot de passe depuis la page Mon profil et Paramètres.",
      targetSelector: '[data-onboarding="vendor-profil"], [href*="profil"]',
      position: "bottom",
      waitForElement: true,
    },
  ],
};
