import {
  BookOpen,
  Calendar,
  CreditCard,
  History,
  Home,
  LayoutDashboard,
  MessageSquare,
  Package,
  Search,
  Settings,
  Store,
  Truck,
  User,
  Bell,
  Users,
  Shield,
  BarChart3,
  MapPin,
  Archive,
  Gift,
  CreditCard as CreditCardIcon,
  type LucideIcon,
} from "lucide-react"

export type DashboardShellRole = "client" | "vendor" | "admin" | "collaborateur"

export type DashboardNavItem = {
  href: string
  label: string
  icon: LucideIcon
  subscriptionRequired?: boolean
  tourId?: string
}

export type DashboardNavGroup = {
  groupLabel: string
  items: Array<{
    key: string
    href: string
    label: string
    icon: LucideIcon
    requiredPermission?: string | null
    tourId?: string
  }>
}

export const CLIENT_NAV_ITEMS: DashboardNavItem[] = [
  {
    href: "/dashboard/client",
    label: "Vue d'ensemble",
    icon: LayoutDashboard,
    tourId: "client-overview",
  },
  {
    href: "/dashboard/recherches",
    label: "Recherchez du Gaz",
    icon: Search,
    tourId: "client-search",
  },
  {
    href: "/dashboard/reservations",
    label: "Mes réservations",
    icon: Calendar,
    tourId: "client-reservations",
  },
  {
    href: "/dashboard/historique",
    label: "Historique",
    icon: History,
  },
  {
    href: "/dashboard/notifications",
    label: "Notifications",
    icon: Bell,
    tourId: "client-notifications",
  },
  {
    href: "/dashboard/avis",
    label: "Donner mon avis",
    icon: MessageSquare,
  },
  {
    href: "/dashboard/profil",
    label: "Mon profil",
    icon: User,
    tourId: "client-profil",
  },
  {
    href: "/dashboard/client/guide",
    label: "Guide du dashboard",
    icon: BookOpen,
    tourId: "client-guide",
  },
  {
    href: "/dashboard/parametres",
    label: "Paramètres",
    icon: Settings,
    tourId: "client-settings",
  },
  {
    href: "/",
    label: "Retour à l'accueil",
    icon: Home,
  },
]

export const VENDOR_NAV_ITEMS: DashboardNavItem[] = [
  {
    href: "/dashboard/vendeur",
    label: "Vue d'ensemble",
    icon: LayoutDashboard,
    tourId: "vendor-overview",
  },
  {
    href: "/dashboard/depot/points",
    label: "Mes points de vente",
    icon: Store,
    subscriptionRequired: true,
    tourId: "vendor-depots",
  },
  {
    href: "/dashboard/depot/disponibilites",
    label: "Mes disponibilités",
    icon: Package,
    subscriptionRequired: true,
    tourId: "vendor-availabilities",
  },
  {
    href: "/dashboard/vendeur/resultats-recherche",
    label: "Rechercher du gaz",
    icon: Search,
  },
  {
    href: "/dashboard/depot/reservations",
    label: "Mes réservations",
    icon: Calendar,
    subscriptionRequired: true,
    tourId: "vendor-reservations",
  },
  {
    href: "/dashboard/depot/services",
    label: "Mes services",
    icon: Truck,
    subscriptionRequired: true,
    tourId: "vendor-services",
  },
  {
    href: "/dashboard/vendeur/historique",
    label: "Historique",
    icon: History,
    subscriptionRequired: true,
  },
  {
    href: "/dashboard/vendeur/notifications",
    label: "Notifications",
    icon: Bell,
    tourId: "vendor-notifications",
  },
  {
    href: "/dashboard/vendeur/abonnement",
    label: "Abonnement",
    icon: CreditCard,
    tourId: "vendor-subscription",
  },
  {
    href: "/dashboard/avis",
    label: "Donner mon avis",
    icon: MessageSquare,
  },
  {
    href: "/dashboard/vendeur/profil",
    label: "Mon profil",
    icon: User,
    tourId: "vendor-profil",
  },
  {
    href: "/dashboard/vendeur/parametres",
    label: "Paramètres",
    icon: Settings,
    tourId: "vendor-settings",
  },
]

export const ADMIN_NAV_GROUPS: DashboardNavGroup[] = [
  {
    groupLabel: "TABLEAU DE BORD",
    items: [
      {
        key: "overview",
        href: "/dashboard/admin",
        label: "Vue d'ensemble",
        icon: LayoutDashboard,
        requiredPermission: null,
        tourId: "admin-overview",
      },
    ],
  },
  {
    groupLabel: "GESTION DES UTILISATEURS",
    items: [
      {
        key: "utilisateurs",
        href: "/dashboard/admin/utilisateurs",
        label: "Utilisateurs",
        icon: Users,
        requiredPermission: "utilisateurs",
        tourId: "admin-users",
      },
      {
        key: "vendeurs",
        href: "/dashboard/admin/vendeurs",
        label: "Vendeurs",
        icon: Store,
        requiredPermission: "vendeurs",
        tourId: "admin-vendors",
      },
      {
        key: "acces-promo",
        href: "/dashboard/admin/vendeurs/acces-promo",
        label: "Accès promotionnels",
        icon: Gift,
        requiredPermission: "vendeurs",
      },
      {
        key: "abonnements-manuels",
        href: "/dashboard/admin/abonnements/manuels",
        label: "Ab. manuels",
        icon: CreditCardIcon,
        requiredPermission: "vendeurs",
        tourId: "admin-subscriptions",
      },
      {
        key: "collaborateurs",
        href: "/dashboard/admin/collaborateurs",
        label: "Collaborateurs",
        icon: Shield,
        requiredPermission: "collaborateurs",
        tourId: "admin-collaborators",
      },
    ],
  },
  {
    groupLabel: "GESTION DES OPÉRATIONS",
    items: [
      {
        key: "points-de-vente",
        href: "/dashboard/admin/points-de-vente",
        label: "Points de vente",
        icon: MapPin,
        requiredPermission: "vendeurs",
        tourId: "admin-depots",
      },
      {
        key: "disponibilites",
        href: "/dashboard/admin/disponibilites",
        label: "Disponibilités",
        icon: Package,
        requiredPermission: "disponibilites",
        tourId: "admin-availabilities",
      },
      {
        key: "reservations",
        href: "/dashboard/admin/reservations",
        label: "Réservations",
        icon: Calendar,
        requiredPermission: "reservations",
        tourId: "admin-reservations",
      },
    ],
  },
  {
    groupLabel: "CONTENU & MARKETING",
    items: [
      {
        key: "publicite",
        href: "/dashboard/admin/publicite-platform",
        label: "Annonces & Publicités",
        icon: Truck,
        requiredPermission: "publicite",
      },
      {
        key: "statistiques",
        href: "/dashboard/admin/statistiques",
        label: "Statistiques et Analytics",
        icon: BarChart3,
        requiredPermission: "statistiques",
      },
    ],
  },
  {
    groupLabel: "AVIS & RÉPUTATION",
    items: [
      {
        key: "avis",
        href: "/dashboard/admin/avis",
        label: "Gestion des avis",
        icon: MessageSquare,
        requiredPermission: "avis",
      },
    ],
  },
]

export const COLLABORATEUR_NAV_GROUPS: DashboardNavGroup[] = [
  {
    groupLabel: "TABLEAU DE BORD",
    items: [
      {
        key: "overview",
        href: "/dashboard/collaborateur",
        label: "Vue d'ensemble",
        icon: LayoutDashboard,
        requiredPermission: null,
        tourId: "collab-overview",
      },
    ],
  },
  {
    groupLabel: "GESTION DES UTILISATEURS",
    items: [
      {
        key: "utilisateurs",
        href: "/dashboard/admin/utilisateurs",
        label: "Gestion des utilisateurs",
        icon: Users,
        requiredPermission: "utilisateurs",
        tourId: "collab-users",
      },
      {
        key: "clients",
        href: "/dashboard/admin/utilisateurs?role=client",
        label: "Clients",
        icon: Users,
        requiredPermission: "utilisateurs",
      },
      {
        key: "vendeurs",
        href: "/dashboard/admin/vendeurs",
        label: "Gestion des vendeurs",
        icon: Store,
        requiredPermission: "vendeurs",
        tourId: "collab-vendors",
      },
    ],
  },
  {
    groupLabel: "GESTION DES OPÉRATIONS",
    items: [
      {
        key: "disponibilites",
        href: "/dashboard/admin/disponibilites",
        label: "Disponibilités",
        icon: Package,
        requiredPermission: "disponibilites",
        tourId: "collab-availabilities",
      },
      {
        key: "reservations",
        href: "/dashboard/admin/reservations",
        label: "Gestion des réservations",
        icon: Calendar,
        requiredPermission: "reservations",
        tourId: "collab-reservations",
      },
    ],
  },
  {
    groupLabel: "CONTENU & MARKETING",
    items: [
      {
        key: "publicite",
        href: "/dashboard/admin/publicite-platform",
        label: "Annonces & publicités",
        icon: Truck,
        requiredPermission: "publicite",
      },
    ],
  },
  {
    groupLabel: "ADMINISTRATION",
    items: [
      {
        key: "collaborateurs",
        href: "/dashboard/admin/collaborateurs",
        label: "Gestion des collaborateurs",
        icon: Shield,
        requiredPermission: "collaborateurs",
      },
      {
        key: "statistiques",
        href: "/dashboard/admin/statistiques",
        label: "Statistiques et Analytics",
        icon: BarChart3,
        requiredPermission: "statistiques",
        tourId: "collab-stats",
      },
      {
        key: "avis",
        href: "/dashboard/admin/utilisateurs?type=avis",
        label: "Avis",
        icon: MessageSquare,
        requiredPermission: "avis",
        tourId: "collab-reviews",
      },
    ],
  },
]

export function getDashboardNavItems(role: DashboardShellRole): DashboardNavItem[] {
  switch (role) {
    case "vendor":
      return VENDOR_NAV_ITEMS
    case "admin":
    case "collaborateur":
      // Admin and collaborateur use grouped navigation, but we provide a flat fallback
      return []
    default:
      return CLIENT_NAV_ITEMS
  }
}

export function getDashboardNavGroups(role: DashboardShellRole): DashboardNavGroup[] | null {
  switch (role) {
    case "admin":
      return ADMIN_NAV_GROUPS
    case "collaborateur":
      return COLLABORATEUR_NAV_GROUPS
    default:
      return null
  }
}

export function getDashboardHomeHref(role: DashboardShellRole): string {
  switch (role) {
    case "vendor":
      return "/dashboard/vendeur"
    case "admin":
      return "/dashboard/admin"
    case "collaborateur":
      return "/dashboard/collaborateur"
    default:
      return "/dashboard/client"
  }
}

export function getDashboardProfileHref(role: DashboardShellRole): string {
  switch (role) {
    case "vendor":
      return "/dashboard/vendeur/profil"
    case "admin":
    case "collaborateur":
      return "/dashboard/admin/profil"
    default:
      return "/dashboard/profil"
  }
}

export function getDashboardNotificationsHref(role: DashboardShellRole): string {
  switch (role) {
    case "vendor":
      return "/dashboard/vendeur/notifications"
    case "admin":
    case "collaborateur":
      return "/dashboard/admin/notifications"
    default:
      return "/dashboard/notifications"
  }
}

export function getPrimaryAction(role: DashboardShellRole) {
  switch (role) {
    case "vendor":
      return {
        label: "Disponibilités",
        href: "/dashboard/depot/disponibilites",
        icon: Package,
        ariaLabel: "Voir mes disponibilités",
      }
    case "admin":
      return {
        label: "Tableau de bord",
        href: "/dashboard/admin",
        icon: LayoutDashboard,
        ariaLabel: "Tableau de bord",
      }
    case "collaborateur":
      return {
        label: "Tableau de bord",
        href: "/dashboard/collaborateur",
        icon: LayoutDashboard,
        ariaLabel: "Tableau de bord",
      }
    default:
      return {
        label: "Recherche",
        href: "/resultats-recherche",
        icon: Search,
        ariaLabel: "Nouvelle recherche",
      }
  }
}

export function getSecondaryAction(role: DashboardShellRole) {
  switch (role) {
    case "vendor":
      return {
        label: "Réservations",
        href: "/dashboard/depot/reservations",
        icon: Calendar,
        ariaLabel: "Voir mes réservations",
      }
    case "admin":
      return {
        label: "Rapports",
        href: "/dashboard/admin/statistiques",
        icon: BarChart3,
        ariaLabel: "Rapports et statistiques",
      }
    case "collaborateur":
      return null
    default:
      return {
        label: "Réservations",
        href: "/dashboard/reservations",
        icon: Calendar,
        ariaLabel: "Mes réservations",
      }
  }
}