"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  TrendingUp,
  MapPin,
  BarChart2,
  Folder,
  Sliders,
} from "lucide-react";

export interface NavItem {
  key: string;
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const navItems: NavItem[] = [
  {
    key: "accueil",
    href: "/dashboard/admin/publicite-platform",
    label: "Accueil",
    icon: LayoutDashboard,
  },
  {
    key: "campagnes",
    href: "/dashboard/admin/publicite-platform/campagnes",
    label: "Campagnes",
    icon: TrendingUp,
  },
  {
    key: "emplacements",
    href: "/dashboard/admin/publicite-platform/emplacements",
    label: "Emplacements",
    icon: MapPin,
  },
  {
    key: "medias",
    href: "/dashboard/admin/publicite-platform/medias",
    label: "Médias",
    icon: Folder,
  },
  {
    key: "statistiques",
    href: "/dashboard/admin/publicite-platform/statistiques",
    label: "Statistiques",
    icon: BarChart2,
  },
  {
    key: "parametres",
    href: "/dashboard/admin/publicite-platform/parametres",
    label: "Paramètres",
    icon: Sliders,
  },
];

function isActivePath(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/dashboard/admin/publicite-platform") {
    return (
      pathname === href ||
      pathname === `${href}/` ||
      pathname === "/dashboard/admin/publicite"
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function PubliciteNav() {
  const pathname = usePathname();

  return (
    <div className="bg-card border-b border-border px-6 py-3 shadow-sm sm:px-8">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <nav
          className="flex flex-wrap items-center gap-2"
          aria-label="Navigation publicité"
        >
          {navItems.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-foreground hover:bg-muted"
                )}
              >
                <Icon className="size-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="text-sm text-muted-foreground flex items-center">
          <Link
            href="/dashboard/admin"
            className="hover:underline mr-4"
          >
            Tableau de bord
          </Link>
          <span className="font-medium">Plateforme publicitaire</span>
        </div>
      </div>
    </div>
  );
}
