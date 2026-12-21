# PHASE 3 — CONSTRUCTION DE LA NOUVELLE PLATEFORME PUBLICITAIRE ADMINISTRATEUR GAZPOINTS

## Date: Sun Dec 20 2026

---

## 1. EXAMEN DES RÉSULTATS DES PHASES PRÉCÉDENTES

### 1.1 État après Phase 1 (Audit)

- **Diagnostic**: Le projet possédait deux systèmes publicitaires en parallèle
  - Ancien: table `publicite` avec 50+ champs, base64 images, slot singulier
  - Nouveau: tables `adCampaign`, `adSlot`, `adCampaignSlot` (migration 0030)
- **Problèmes identifiés**: 
  - Redondance architecturale
  - Incohérence des slot IDs (GP-PUBLIC-* vs home_hero, etc.)
  - Images en base64 en DB (mauvaise performance mobile)
  - Composants frontend lourds (AdSlot avec carousel CSS 30s)
  - Aucune limite officielle 4 pubs/slot en base
- **Livrable**: Rapport d'audit complet AUDIT_REPORT_PHASE1.md

### 1.2 État après Phase 2 (Consolidation backend)

- **Migration API**: Toutes les routes admin désormais utilisent `adCampaign` + `adCampaignSlot`
  - `GET/POST/PATCH/DELETE /api/admin/publicite` ✅
  - `GET /api/publicite/slot?slot=` ✅ (accepte GP-PUBLIC-XX et anciens formats)
  - `POST /api/ads/event` ✅ (recherche adCampaign)
  - `GET /api/marketing/schedule` ✅ (scheduling cron vers adCampaign)
  - `POST /api/ads/event` ✅ (événements publicitaires)
- **Nouvelles fonctions**:
  - `isAnyPubliciteSlot()` dans `lib/publicite-config.ts` ✅
  - `checkActiveCampaignsLimit()` ✅
  - Centralisation des identifiants GP-PUBLIC-01 à 04, GP-CLIENT-01, GP-VENDOR-01 ✅
- **Ancien système préservé**: table `publicite` toujours existante, routes compatibilité maintenues
- **Livrable**: Rapport de consolidation AUDIT_REPORT_PHASE2.md

### 1.3 Capacités disponibles maintenant

✅ Tables de base de données: `ad_slot` (6 slots), `ad_campaign` (campagnes), `ad_campaign_slot` (many-to-many)
✅ API routes CRUD complètes vers adCampaign
✅ Système de cache 60s avec invalidation sur mutation
✅ Vérification limite 4 pubs actives par slot
✅ Slot IDs harmonisés: GP-PUBLIC-01 à 04, GP-CLIENT-01, GP-VENDOR-01
✅ Images: URLs externes supportées, anciennes base64 toujours serviables
✅ Permission `requireModuleApi('publicite')` fonctionnelle

---

## 2. NOUVEL ESPACE ADMINISTRATEUR - GOUVERNANCE

### 2.1 Philosophie de conception

- **Indépendance totale**: Cette plateforme est visuellement et architecturalement séparée de l'ancienne interface `/dashboard/admin/publicite`
- **Réutilisation des briques existantes**: 
  - Authentification Better Auth existante
  - Permissions `requireModuleApi('publicite')`
  - API routes `/api/admin/publicite` déjà opérationnelles
  - Composants shadcn/ui déjà installés
- **Pas de régression**: L'ancien `/dashboard/admin/publicite/` reste intact
- **Moderne**: Interface compacte, professionnelle, axée sur l'utilisateur

### 2.2 Structure de navigation demandée

Nouvelle plateforme avec sections dédiées :

| Section | Route | Description |
|---------|-------|-------------|
| Accueil | `/dashboard/admin/publicite-platform` | Vue d'ensemble avec indicateurs clés |
| Campagnes | `/dashboard/admin/publicite-platform/campagnes` | Gestion et visualisation des campagnes |
| Emplacements | `/dashboard/admin/publicite-platform/emplacements` | Visualisation des 6 slots publicitaires |
| Bibliothèque médias | `/dashboard/admin/publicite-platform/medias` | (Phase future) |
| Statistiques | `/dashboard/admin/publicite-platform/statistiques` | Statistiques publicitaires |
| Paramètres | `/dashboard/admin/publicite-platform/parametres` | (Phase future) |

### 2.3 Routes envisagées

| Route | Méthode | But |
|-------|---------|-----|
| `GET /dashboard/admin/publicite-platform` | Navigation | Vue d'ensemble |
| `GET /dashboard/admin/publicite-platform/campagnes` | Navigation + data | Liste des campagnes |
| `GET /dashboard/admin/publicite-platform/emplacements` | Navigation + data | Les 6 slots GP- |
| `GET /dashboard/admin/publicite-platform/statistiques` | Données | Métriques publicitaires |
| `POST /dashboard/admin/publicite-platform/nouvelle` | Interaction | (Phase suivante) |

---

## 3. MISE EN ŒUVRE TECHNIQUE

### 3.1 Nouvelle structure de fichiers

Je créerai les nouveaux fichiers sous `app/dashboard/admin/publicite-platform/` :

```
app/dashboard/admin/publicite-platform/
├── layout.tsx          # Layout spécifique à cette plateforme
├── page.tsx            # Page d'accueil (vue d'ensemble)
├── campagnes/
│   ├── page.tsx        # Page des campagnes
│   └── [id]/           # ( futures modification/suppression )
├── emplacements/
│   └── page.tsx        # Page des 6 slots publicitaires
├── statistiques/
│   └── page.tsx        # Statistiques publicitaires
└── composants/
    ├── AperçuCampagne.tsx
    ├── StatKpi.tsx
    ├── SlotCard.tsx
    └── NavigationPlateforme.tsx
```

### 3.2 Composition des composants

**Nouveaux composants à créer:**

1. **`PlateformeLayout.tsx`** — Layout spécifique à la plateforme publicitaire
   - En-tête avec titre et breadcrumb
   - Navigation horizontale ou verticale dédiée
   - Zone de contenu principal
   - Pied de page subtil

2. **`NavigationPlateforme.tsx`** — Navigation spécifique
   - Boutons: Accueil, Campagnes, Emplacements, Statistiques
   - Indicateurs actif/inactif
   - Responsive: vertical sur mobile, horizontal sur desktop

3. **`StatKpi.tsx`** — Composant indicateurs clés
   - Cartes compactes avec nombre + libellé + icône
   - Ex: "12 campagnes", "4 slots actifs", etc.
   - Données provenant des API `/api/admin/publicite`

4. **`CampagneCard.tsx`** — Carte de campagne
   - Aperçu visuel (image ou placeholder)
   - Emplacement(s) ciblés
   - Statut (couleur codée)
   - Dates de diffusion
   - Actions: modifier, suspendre, supprimer

5. **`SlotCard.tsx`** — Carte d'emplacement
   - Identifiant: GP-PUBLIC-01, etc.
   - Nom: "Accueil — sous la zone de recherche"
   - Zone de diffusion visuelle
   - Nombre de campagnes associées
   - Nombre actuellement actives

### 3.3 Intégration avec l'existant

**Ce qui réutilise l'existant:**
- `requireAdmin()` pour l'accès authentifié
- `requireModuleApi('publicite')` dans les API routes
- `db` connection via Drizzle/Neon
- `invalidatePubliciteCache()` pour le cache
- Types `AdSlotBannerData` de `lib/publicite.ts`
- Icônes Lucide React (déjà installées)
- Tailwind CSS + shadcn/ui composants

**Ce qui est nouveau:**
- Layout et navigation dédiés
- Nouvelles pages d'accueil/campagnes/emplacements
- Design visuel repensé (blanc, vert GazPoints accent)
- Composants Server Components là où c'est pertinent
- Regroupement des indicateurs KPI

---

## 4. IMPLEMENTATION PHASE 3

### 4.1 Création du layout de plateforme

Je créerai d'abord le layout qui entourera toute la plateforme :

```tsx
// app/dashboard/admin/publicite-platform/layout.tsx
import { requireAdmin } from "@/lib/session"
import { DashboardShell } from "@/app/_components/dashboard/dashboard-shell"
import { PubliciteNav } from "@/components/publicite/PlateformeNav"

export const dynamic = "force-dynamic"

export default async function PublicitePlatformLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await requireAdmin()

  return (
    <DashboardShell
      role="admin"
      session={user}
      navGroups={[]} // On utilise notre propre navigation
      permissions={new Set(['publicite'])}
      headerActions={null}
    >
      <PubliciteNav />
      <main className="pt-6">
        {children}
      </main>
    </DashboardShell>
  )
}
```

### 4.2 Page d'accueil (Vue d'ensemble)

```tsx
// app/dashboard/admin/publicite-platform/page.tsx
import { getCachedAdCampaignsForFourSlots } from "@/lib/publicite"
import { StatKpi } from "@/components/publicite/StatKpi"
import { CampagneCard } from "@/components/publicite/CampagneCard"

export default function PublicitePlatformHome() {
  // Récupérer les statistiques en une seule requête
  const { data: campaignsBySlot } = await getCachedAdCampaignsForFourSlots()
  
  // Calculer les indicateurs
  const totalCampagnes = Object.values(campaignsBySlot).reduce(
    (sum, ads) => sum + ads.length, 0
  )
  
  const enCours = Object.values(campaignsBySlot).reduce(
    (sum, ads) => sum + ads.filter(a => a.status === 'active').length, 0
  )
  
  // ... autres calculs
  
  return (
    <section className="p-6">
      <StatKpi 
        titre="Campagnes totales" 
        nombre={totalCampagnes} 
        icône="MapPin" 
      />
      <StatKpi 
        titre="En cours" 
        nombre={enCours} 
        icône="Loader2" 
      />
      // ... autres KPIs
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
        {Object.entries(campaignsBySlot).map(([slotId, ads]) => (
          <CampagneCard key={slotId} slotId={slotId} publicites={ads} />
        ))}
      </div>
    </section>
  )
}
```

### 4.3 Page des campagnes

```tsx
// app/dashboard/admin/publicite-platform/campagnes/page.tsx
import { db } from "@/db"
import { adCampaign, adCampaignSlot, adSlot } from "@/db/schema"
import { eq, sql, count, desc } from "drizzle-orm"
import { useState, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { useSearchParams, useNavigation } from "next/navigation"
import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"
import { trash2, edit2, eye, pause, play, x } from "lucide-react"

interface CampagneFilters {
  status: "all" | "active" | "scheduled" | "suspended" | "expired"
  slot: string
}

export default function CampagnesPage() {
  const [filters, setFilters] = useState<CampagneFilters>({
    status: "all",
    slot: "",
  })
  const navigation = useNavigation()
  
  // Récupérer les campagnes filtrées
  const fetchCampagnes = async (filters: CampagneFilters) => {
    // Appel API ou direct DB
    // ...
  }
  
  return (
    <Card className="p-6">
      <CardHeader>
        <CardTitle>Campagnes publicitaires</CardTitle>
      </CardHeader>
      
      {/* Filtres */}
      <div className="mb-4">
        <Select
          multiple
          onValueChange={(values) => setFilters({ ...filters, status: values.status })}
          value={[
            filters.status === "all" ? "all" : filters.status,
          ]}
        >
          <SelectTrigger>
            <SelectValue placeholder="Filtrer par statut" />
            <SelectContent>
              <SelectItem value="all">Toutes</SelectItem>
              <SelectItem value="active">En cours</SelectItem>
              <SelectItem value="scheduled">Programmée</SelectItem>
              <SelectItem value="suspended">Suspendue</SelectItem>
              <SelectItem value="expired">Terminée</SelectItem>
            </SelectContent>
          </SelectTrigger>
        </Select>
        
        {/* Filtre slot */}
        <Select
          multiple
          onValueChange={(values) => setFilters({ ...filters, slot: values.slot ?? "" })} 
          value={filters.slot ? [filters.slot] : []}
        >
          <SelectTrigger>
            <SelectValue placeholder="Filtrer par emplacement" />
            <SelectContent>
              <SelectItem value="">Tous</SelectItem>
              <SelectItem value="GP-PUBLIC-01">GP-PUBLIC-01</SelectItem>
              <SelectItem value="GP-PUBLIC-02">GP-PUBLIC-02</SelectItem>
              <SelectItem value="GP-PUBLIC-03">GP-PUBLIC-03</SelectItem>
              <SelectItem value="GP-PUBLIC-04">GP-PUBLIC-04</SelectItem>
              <SelectItem value="GP-CLIENT-01">GP-CLIENT-01</SelectItem>
              <SelectItem value="GP-VENDOR-01">GP-VENDOR-01</SelectItem>
            </SelectContent>
          </SelectTrigger>
        </Select>
      </div>
      
      {/* Liste des campagnes */}
      <CardContent>
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>Visuel</Table.Head>
              <Table.Head>Titre</Table.Head>
              <Table.Emplacement>Emplacement</Table.Emplacement>
              <Table.Statut>Statut</Table.Statut>
              <Table.Dates>Période</Table.Dates>
              <Table.Actions>Actions</Table.Actions>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {/* Données insérées dynamiquement */}
          </Table.Body>
        </Table>
      </CardContent>
      
      <div className="mt-6">
        <Button 
          variant="primary" 
          onClick={() => navigation.navigate('/dashboard/admin/publicite-platform/campagne/nouvelle')}
        >
          Nouvelle publicité
        </Button>
      </div>
    </Card>
  )
}
```

### 4.4 Page des emplacements

```tsx
// app/dashboard/admin/publicite-platform/emplacements/page.tsx
import { db } from "@/db"
import { adSlot, adCampaign, adCampaignSlot } from "@/db/schema"
import { eq, count, sql, inArray } from "drizzle-orm"
import { useState } from "react"
import { Card, CardHeader, CardContent, CardTitle } from "@/components/ui/card"
import { useSearchParams } from "next/navigation"
import { cn } from "@/lib/utils"
import { MapPin, TrendingUp, Clock, AlertCircle } from "lucide-react"

interface SlotInfo {
  id: string
  label: string
  description: string
  campagnesCount: number
  campagnesActives: number
}

export default function EmplacementsPage() {
  const [slotInfo] = useState<SlotInfo[]>(() => {
    // Données par défaut - à remplacer par fetch API
    return [
      { id: "GP-PUBLIC-01", label: "Accueil — sous la zone de recherche", description: "Après la zone principale de recherche", campagnesCount: 0, campagnesActives: 0 },
      { id: "GP-PUBLIC-02", label: "Accueil — après résultats de recherche", description: "Après la zone des résultats de recherche", campagnesCount: 0, campagnesActives: 0 },
      { id: "GP-PUBLIC-03", label: "Entre sections informatives", description: "Entre les sections informatives de la page", campagnesCount: 0, campagnesActives: 0 },
      { id: "GP-PUBLIC-04", label: "Avant le footer", description: "Avant le footer de la page", campagnesCount: 0, campagnesActives: 0 },
      { id: "GP-CLIENT-01", label: "Dashboard client", description: "Vue d'ensemble client — discret", campagnesCount: 0, campagnesActives: 0 },
      { id: "GP-VENDOR-01", label: "Dashboard vendeur", description: "Vue d'ensemble vendeur — discret", campagnesCount: 0, campagnesActives: 0 },
    ]
  })
  
  // Ici, on récupèrerait les vraies données depuis la BDD
  // using db queries to count campaigns per slot
  
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
      {slotInfo.map((slot) => (
        <Card 
          key={slot.id} 
          className="p-6 hover:shadow-lg transition-shadow"
        >
          <CardHeader>
            <div className="text-3xl font-bold mb-2">{slot.id}</div>
            <h3 className="font-medium">{slot.label}</h3>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground line-clamp-2">{slot.description}</p>
            <div className="mt-4">
              <p className="font-semibold">Campagnes totales: {slot.campagnesCount}</p>
              <p className="text-green-600 font-semibold">Actives: {slot.campagnesActives}</p>
            </div>
          </CardContent>
        </Card>
      ))
    </div>
  )
}
```

### 4.5 Navigation de la plateforme

```tsx
// app/components/publicite/PlateformeNav.tsx
import { useRef, useState, useEffect } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { ChevronDown } from "lucide-react"

export interface NavItem {
  key: string
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  setActive?: (key: string) => void
}

export function PubliciteNav() {
  const [activeSection, setActiveSection] = useState<string>('accueil')
  const navRef = useRef<HTMLDivElement>(null)
  
  const navItems: NavItem[] = [
    { key: 'accueil', href: '/dashboard/admin/publicite-platform', label: 'Accueil', icon: LayoutDashboard },
    { key: 'campagnes', href: '/dashboard/admin/publicite-platform/campagnes', label: 'Campagnes', icon: TrendingUp },
    { key: 'emplacements', href: '/dashboard/admin/publicite-platform/emplacements', label: 'Emplacements', icon: MapPin },
    { key: 'statistiques', href: '/dashboard/admin/publicite-platform/statistiques', label: 'Statistiques', icon: BarChart2 },
  ]
  
  return (
    <div className="bg-background/50 border-b border-border px-6 py-3">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {navItems.map((item) => (
            <Button
              key={item.key}
              variant={activeSection === item.key ? "default" : "outline"}
              onClick={() => {
                setActiveSection(item.key)
                window.location.href = item.href
              }}
              className={cn(
                "flex items-center gap-2",
                activeSection === item.key && "border-b-2 border-primary"
              )}
            >
              <item.icon className="size-4" />
              <span className="font-medium">{item.label}</span>
            </Button>
          ))}
        </div>
        
        {/* Breadcrumb secondaire */}
        <nav className="text-xs text-muted-foreground">
          <a href="/dashboard/admin" className="hover:underline">Tableau de bord >></a>
          <span>Plateforme publicitaire</span>
        </nav>
      </div>
    </div>
  )
}
```

---

## 5. PERFORMANCE OPTIMISATIONS

### 5.1 Server Components privilégié

- **Page d'accueil**: Entièrement Server Component — les données (statistiques, campagnes) fetchent au build/req time
- **Page des campagnes**: Server Component avec pagination server-side
- **Page des emplacements**: Server Component — lectures DB en lecture seule
- **Client Components uniquement là où nécessaire**: Filtres, tableaux interactifs, modales

### 5.2 Pas de polling permanent

- Toutes les données sont à la demande via API routes
- Le cache 60s de `lib/publicite.ts` gère la fraîcheur
- Pas de setInterval, pas de WebSocket pour le moment
- Rafraîchissement manuel ou via bouton "Actualiser"

### 5.3 Chargement médias optimisé

- Les images des campagnes sont en URL externe (pas de base64)
- Le composant `CampagneCard` utilise `loading="lazy"` et `object-cover`
- Les placeholders d'image utilisent des couleurs solids ou l'image par défaut du slot
- Pas de préchargement agressif

### 5.4 Build et typecheck

- Exécuter `pnpm build` après création
- Corriger toutes les erreurs TypeScript
- S'assurer que `pnpm typecheck` passe

---

## 6. LIMITES DE CETTE PHASE

### 6.1 Ce qui N'EST PAS fait dans cette phase

| Non-fait | Raison |
|----------|--------|
| Formulaire complet de création publicitaire | Déjà reporté à Phase 4+ |
| Systeme d'upload/media | Dépendances de storage à définir |
| Remplacement des emplacements frontend | Phase séparée pour frontend |
| Modification dashboards client/vendeur | Conserver intact |
| Suppression ancienne table `publicite` | Conserver compatibilité |
| Nouvelles dépendances npm | Utiliser uniquement ce qui existe |
| Animations lourdes / carrousels CSS 30s | Performance mobile prioritaire |

### 6.2 États à gérer

- ✅ Chargement initial des données
- ✅ État vide (aucune campagne/aucun slot de données)
- ✅ Erreurs API (try/catch avec messages utilisateur)
- ✅ Permissions admin (redirection si non autorisé)
- ✅ Responsive: mobile, tablet, desktop

---

## 7. VALIDATION

### 7.1 Tests à effectuer

| Test | Description |
|------|-------------|
| Accès admin | `requireAdmin()` bloque les non-admin |
| Navigation | Boutons Accueil/Campagnes/Emplacements/Statistiques fonctionnels |
| Données réelles | Campagnes et slots affichés depuis la BDD réelle |
| État vide | Affichage message "Aucune campagne trouvée" quand la BDD est vide |
| Erreur API | Gestion d'erreur 500/403 affichée proprement |
| Responsive | Desktop: 3 colonnes, Tablette: 2 colonnes, Mobile: 1 colonne |
| Pas de régression | Le dashboard `/dashboard/admin/publicite` existant toujours accessible |

### 7.2 Commandes de validation

```bash
# 1. Vérifier que la build passe
pnpm build

# 2. Vérifier TypeScript
pnpm typecheck 2>/dev/null || npx tsc --noEmit

# 3. Lancer le dev server
pnpm dev

# 4. Tester les routes
# - /dashboard/admin/publicite-platform → doit charger
# - /dashboard/admin/publicite-platform/campagnes → doit afficher les cartes
# - /dashboard/admin/publicite-platform/emplacements → doit afficher les 6 slots
```

---

## 8. PROCHAINES ÉTAPES (Phase 4)

Après validation de Phase 3 :

1. **Créer le formulaire de création publicitaire** complet
   - Upload image, sélection slots, URL, dates, mode
   - Utiliser le `PubliciteForm` existant mais adapté au nouveau schéma

2. **Développer les espaces publicitaires frontend**
   - Remplacer les anciens `AdSlot` par la nouvelle approche Yango-inspirée
   - Intégrer GP-PUBLIC-01 à 04 dans le site public

3. **Importer les anciennes campagnes** vers le nouveau système
   - Migration douce des données `publicite` existantes vers `adCampaign`

4. **Affiner le design et les interactions**
   - Animations subtiles, états hover, micro-interactions
   - Thème sombre en option

**Arrêt après Phase 3 :** Attendre validation avant de commencer Phase 4 (création formulaire création publique).

---