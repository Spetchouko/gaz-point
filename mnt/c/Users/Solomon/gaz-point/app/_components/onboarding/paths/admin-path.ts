import type { OnboardingPath } from "../onboarding-types";

export const ADMIN_ONBOARDING_PATH: OnboardingPath = {
  id: "admin",
  name: "Guide administrateur",
  description:
    "Découvrez l'espace d'administration GazPoints : gérez les utilisateurs, les vendeurs, les points de vente et les abonnements.",
  steps: [
    {
      id: "overview",
      title: "Vue d'ensemble et statistiques",
      description:
        "Le tableau de bord administrateur présente les indicateurs clés de la plateforme : nombre d'utilisateurs, de vendeurs, de points de vente et de réservations.",
      targetSelector: '[data-onboarding="admin-dashboard"], main',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "users",
      title: "Gestion des utilisateurs",
      description:
        "Consultez la liste des comptes clients, activez ou désactivez des utilisateurs, et gérez leurs informations de compte.",
      targetSelector: '[data-onboarding="admin-users"], [href*="utilisateurs"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "vendors",
      title: "Gestion des vendeurs",
      description:
        "Approuvez ou rejetez les demandes d'inscription vendeur, consultez leur statut d'abonnement et gérez leur accès à la plateforme.",
      targetSelector: '[data-onboarding="admin-vendors"], [href*="vendeurs"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "collaborateurs",
      title: "Gestion des collaborateurs",
      description:
        "Ajoutez des collaborateurs administratifs, attribuez-leur des permissions sur des modules précis et suivez leur activité.",
      targetSelector: '[data-onboarding="admin-collaborateurs"], [href*="collaborateurs"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "points-de-vente",
      title: "Gestion des points de vente",
      description:
        "Supervisez tous les dépôts enregistrés sur la plateforme, vérifiez leurs informations et contrôlez leur activité.",
      targetSelector: '[data-onboarding="admin-points-de-vente"], [href*="points-de-vente"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "disponibilites",
      title: "Gestion des disponibilités",
      description:
        "Consultez toutes les disponibilités de gaz publiées par les vendeurs, vérifiez leur statut et intervenez en cas d'anomalie.",
      targetSelector: '[data-onboarding="admin-disponibilites"], [href*="disponibilites"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "reservations",
      title: "Gestion des réservations",
      description:
        "Suivez l'ensemble des réservations passées sur la plateforme, consultez les codes de réservation et le statut de chaque commande.",
      targetSelector: '[data-onboarding="admin-reservations"], [href*="reservations"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "abonnements",
      title: "Gestion des abonnements",
      description:
        "Suivez les abonnements vendeurs actifs, les demandes d'abonnement manuel et les accès promotionnels accordés aux vendeurs.",
      targetSelector: '[data-onboarding="admin-abonnements"], [href*="abonnements"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "acces-promo",
      title: "Gestion des accès promotionnels",
      description:
        "Accordez un accès promotionnel temporaire à un vendeur pour lui permettre d'utiliser la plateforme sans abonnement payant, ou créez une offre promotionnelle globale.",
      targetSelector: '[data-onboarding="admin-acces-promo"], [href*="acces-promo"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "publicite",
      title: "Gestion des espaces publicitaires",
      description:
        "Créez, programmez et modifiez les bannières publicitaires affichées sur le site public. Suivez leurs performances (impressions, clics).",
      targetSelector: '[data-onboarding="admin-publicite"], [href*="publicite"]',
      position: "bottom",
      waitForElement: true,
    },
    {
      id: "avis",
      title: "Gestion des avis et autres modules",
      description:
        "Modérez les avis déposés par les clients, consultez l'historique des actions administratives et accédez aux autres modules disponibles selon vos permissions.",
      targetSelector: '[data-onboarding="admin-avis"], [href*="avis"]',
      position: "bottom",
      waitForElement: true,
    },
  ],
};
