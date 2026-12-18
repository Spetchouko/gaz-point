import type { OnboardingPath } from "../onboarding-types";
import { LayoutDashboard, Users, Store, Shield, MapPin, Package, Calendar, MessageSquare, CreditCard, CheckCircle } from "lucide-react";

export const ADMIN_ONBOARDING_PATH: OnboardingPath = {
  id: "admin",
  name: "Bienvenue dans l'administration",
  description:
    "Présentation de l'espace d'administration GazPoints et de ses principales fonctionnalités.",
  steps: [
    {
      id: "welcome",
      title: "Bienvenue dans l'administration GazPoints",
      description:
        "Le tableau de bord administrateur présente les indicateurs clés de la plateforme : nombre d'utilisateurs, de vendeurs, de points de vente et de réservations.",
      icon: LayoutDashboard,
    },
    {
      id: "users",
      title: "Gestion des utilisateurs",
      description:
        "Consultez la liste des comptes clients, activez ou désactivez des utilisateurs, et gérez leurs informations de compte.",
      icon: Users,
      tourId: "admin-users",
    },
    {
      id: "vendors",
      title: "Gestion des vendeurs",
      description:
        "Approuvez ou rejetez les demandes d'inscription vendeur, consultez leur statut d'abonnement et gérez leur accès à la plateforme.",
      icon: Store,
      tourId: "admin-vendors",
    },
    {
      id: "collaborateurs",
      title: "Gestion des collaborateurs",
      description:
        "Ajoutez des collaborateurs administratifs, attribuez-leur des permissions sur des modules précis et suivez leur activité.",
      icon: Shield,
      tourId: "admin-collaborators",
    },
    {
      id: "points-de-vente",
      title: "Gestion des points de vente",
      description:
        "Supervisez tous les dépôts enregistrés sur la plateforme, vérifiez leurs informations et contrôlez leur activité.",
      icon: MapPin,
      tourId: "admin-depots",
    },
    {
      id: "disponibilites",
      title: "Gestion des disponibilités",
      description:
        "Consultez toutes les disponibilités de gaz publiées par les vendeurs, vérifiez leur statut et intervenez en cas d'anomalie.",
      icon: Package,
      tourId: "admin-availabilities",
    },
    {
      id: "reservations",
      title: "Gestion des réservations",
      description:
        "Suivez l'ensemble des réservations passées sur la plateforme, consultez les codes de réservation et le statut de chaque commande.",
      icon: Calendar,
      tourId: "admin-reservations",
    },
    {
      id: "abonnements",
      title: "Gestion des abonnements",
      description:
        "Suivez les abonnements vendeurs actifs, les demandes d'abonnement manuel et les accès promotionnels accordés aux vendeurs.",
      icon: CreditCard,
      tourId: "admin-subscriptions",
    },
    {
      id: "notifications",
      title: "Notifications",
      description:
        "Consultez les notifications administratives et les alertes de la plateforme.",
      icon: MessageSquare,
      // Il n'existe pas de menu "Notifications" dédié dans la sidebar admin.
      // Aucun tourId n'est associé pour éviter de cibler un élément inexistant.
    },
    {
      id: "parametres",
      title: "Paramètres et outils administratifs",
      description:
        "Accédez aux paramètres généraux et aux autres outils d'administration selon vos permissions.",
      icon: CheckCircle,
      // Il n'existe pas de menu "Paramètres" dédié dans la sidebar admin.
      // Aucun tourId n'est associé pour éviter de cibler un élément inexistant.
    },
  ],
};
