"use client";

import { useCallback, useState } from "react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Megaphone,
  MapPin,
  Image as ImageIcon,
  BarChart2,
  Settings,
  RefreshCw,
} from "lucide-react";

type TabKey =
  | "accueil"
  | "campagnes"
  | "emplacements"
  | "medias"
  | "statistiques"
  | "parametres";

const TABS: {
  key: TabKey;
  label: string;
  icon: typeof LayoutDashboard;
  description: string;
}[] = [
  {
    key: "accueil",
    label: "Accueil",
    icon: LayoutDashboard,
    description: "Vue d'ensemble des campagnes publicitaires",
  },
  {
    key: "campagnes",
    label: "Campagnes",
    icon: Megaphone,
    description: "Cr?er et g?rer les campagnes publicitaires",
  },
  {
    key: "emplacements",
    label: "Emplacements",
    icon: MapPin,
    description: "Registre central des emplacements m?dia",
  },
  {
    key: "medias",
    label: "M?dias",
    icon: ImageIcon,
    description: "Biblioth?que des visuels utilis?s",
  },
  {
    key: "statistiques",
    label: "Statistiques",
    icon: BarChart2,
    description: "Performances et ?volution des campagnes",
  },
  {
    key: "parametres",
    label: "Param?tres",
    icon: Settings,
    description: "Configuration des emplacements et export",
  },
];

/** Chargement paresseux d'un onglet : le module n'est importe que lorsqu'il est affiche. */
const TAB_LOADERS: Record<TabKey, () => Promise<React.ComponentType>> = {
  accueil: () => import("./accueil/page").then((mod) => mod.default ?? mod),
  campagnes: () => import("./campagnes/page").then((mod) => mod.default ?? mod),
  emplacements: () => import("./emplacements/page").then((mod) => mod.default ?? mod),
  medias: () => import("./medias/page").then((mod) => mod.default ?? mod),
  statistiques: () => import("./statistiques/page").then((mod) => mod.default ?? mod),
  parametres: () => import("./parametres/page").then((mod) => mod.default ?? mod),
};

async function loadTab(key: TabKey) {
  return TAB_LOADERS[key]();
}

export function PublicitePlatformTabs() {
  const [activeTab, setActiveTab] = useState<TabKey>("accueil");
  const [tabComponents, setTabComponents] = useState<
    Partial<Record<TabKey, React.ComponentType>>
  >({});
  const [tabNonce, setTabNonce] = useState<Record<TabKey, number>>({
    accueil: 0,
    campagnes: 0,
    emplacements: 0,
    medias: 0,
    statistiques: 0,
    parametres: 0,
  });

  const loadTabComponent = useCallback(
    async (key: TabKey) => {
      if (tabComponents[key]) return tabComponents[key]!;
      const Component = await loadTab(key);
      setTabComponents((prev) => ({ ...prev, [key]: Component }));

      return Component;
    },
    [tabComponents]
  );

  const handleTabChange = (key: TabKey) => {
    setActiveTab(key);
    void loadTabComponent(key);
  };

  return (
    <section className="p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BarChart2 className="size-5 text-primary" />
            <h1 className="text-2xl font-semibold tracking-tight">Annonces & Publicit?s</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Gestion des campagnes, emplacements, m?dias et statistiques publicitaires
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setTabNonce((prev) => ({ ...prev, [activeTab]: prev[activeTab] + 1 }));
            setTabComponents((prev) => {
              const next = { ...prev };
              delete next[activeTab];
              return next;
            });
            void loadTabComponent(activeTab);
          }}
          aria-label="Actualiser l'onglet actif"
        >
          <RefreshCw className="size-4" />
          <span className="ml-2 hidden sm:inline">Actualiser</span>
        </Button>
      </div>

      <div
        className="admin-scroll-thin flex items-center gap-1 overflow-x-auto border-b border-border pb-2"
        role="tablist"
        aria-label="Onglets publicitaires"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleTabChange(tab.key)}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors border-b-2",
                isActive
                  ? "border-primary bg-primary/50 text-primary"
                  : "border-transparent text-muted-foreground hover:border-border hover:bg-muted"
              )}
            >
              <Icon className="size-4" />
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          );
        })}
      </div>

      <Tabs
        value={activeTab}
        onValueChange={handleTabChange as (value: string) => void}
        className="w-full"
      >
        <TabsList className="hidden">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.key} value={tab.key}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {TABS.map((tab) => {
          const Component = tabComponents[tab.key];
          return (
            <TabsContent key={tab.key} value={tab.key} className="mt-0">
              {Component ? (
                <Component key={tab.key + "-" + tabNonce[tab.key]} />
              ) : (
                <TabPlaceholder />
              )}
            </TabsContent>
          );
        })}
      </Tabs>
    </section>
  );
}

function TabPlaceholder() {
  return (
    <div className="space-y-4 py-4" aria-busy="true" aria-label="Chargement de l'onglet">
      <div className="h-8 w-56 animate-pulse rounded-md bg-muted/60" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-24 animate-pulse rounded-xl bg-muted/50" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-xl bg-muted/40" />
    </div>
  );
}
