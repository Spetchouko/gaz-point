# Audit du module « Annonces et publicités » — GazPoints

**Date** : 2026-12-04  
**Auteur** : Assistant IA  
**Objectif** : Identifier tous les dysfonctionnements et proposer un plan de correction complet

---

## 1. Constat global

Le module présente **6 catégories de problèmes majeurs** qui empêchent une utilisation fiable en production :

| # | Problème | Gravité | Impact |
|---|----------|---------|--------|
| 1 | **Désynchronisation slots** : 6 slots dans la config, 2 seulement rendus sur le frontend | 🔴 Critique | Publicités invisibles sur 4 emplacements |
| 2 | **Aperçu cassé** : `AdBannerCard` utilisé au lieu de `PubliciteBannerCard` → animations parasites, clignotement | 🔴 Critique | Aperçu non représentatif du rendu final |
| 3 | **Formulaire édition incomplet** : `PubliciteForm` ne gère pas le mode aperçu temps réel, ni tous les champs `composed` | 🟠 Majeur | Impossible de modifier correctement une pub existante |
| 4 | **Validation URL insuffisante** : Côté client partiel, côté serveur basique, protocoles dangereux non bloqués partout | 🟠 Majeur | Liens cassés ou dangereux en production |
| 5 | **Performance page admin** : Chargement tout-en-un, pas de cache client, re-fetch complet à chaque action | 🟠 Majeur | Page lente, UX dégradée |
| 6 | **Gestion statut édition** : Modification d'une pub active la repasse en brouillon, pas de confirmation claire | 🟠 Majeur | Perte de visibilité, confusion admin |

---

## 2. Analyse détaillée par composant

### 2.1 Slots publicitaires — Source de vérité divergente

| Fichier | Slots déclarés | Réalité frontend |
|---------|----------------|------------------|
| `lib/publicite-config.ts` (l.14-52) | **6 slots** : `home_hero`, `home_search`, `PUBLIC_ABOVE_CURRENT_SITUATION`, `PUBLIC_ABOVE_BENEFITS`, `PUBLIC_ABOVE_RELIABILITY`, `PUBLIC_ABOVE_SUBSCRIPTION_PLANS` | ❌ 4 non rendus |
| `app\(public)\page.tsx` | Utilise `getCachedPublicitesForBothSlots()` → `home_hero` + `home_search` uniquement | ✅ 2 slots fonctionnels |
| `app/hero.tsx` | Rend `home_search` au-dessus de « Trouver mon Gaz » | ✅ Fonctionnel |
| `app/_components/storytelling.tsx` | Section « Situation courante » existe (l.55) | ❌ Slot `PUBLIC_ABOVE_CURRENT_SITUATION` non inséré |
| `app/_components/benefices.tsx` | Section « Ce que cela vous apporte » existe (l.68) | ❌ Slot `PUBLIC_ABOVE_BENEFITS` non inséré |
| `app/_components/fiabilite.tsx` | Section « Fiabilité des informations » existe (l.18) | ❌ Slot `PUBLIC_ABOVE_RELIABILITY` non inséré |
| `app/_components/acces.tsx` | Section « Nos profils d'abonnement » existe (l.51) | ❌ Slot `PUBLIC_ABOVE_SUBSCRIPTION_PLANS` non inséré |
| Formulaires admin (`nouvelle/page.tsx`, `PubliciteForm.tsx`) | Affichent les 6 slots + `apropos` (legacy) | ⚠️ Incohérent |

**Constat** : La config définit 6 slots, le frontend n'en rend que 2. Les 4 slots « nouveaux » sont **fantômes** — ils existent en base et dans les formulaires mais **jamais affichés aux visiteurs**.

### 2.2 Aperçu temps réel — Composant incorrect utilisé

| Page | Composant aperçu | Problème |
|------|------------------|----------|
| `nouvelle/page.tsx` (l.678-728) | `AdBannerCard` (l.689) | Animations CSS `translateX` + `opacity` cycliques (2s enter → 2s display → 2s exit) → **clignotement permanent** |
| `PubliciteForm.tsx` | Pas d'aperçu du tout | Édition sans retour visuel |

`AdBannerCard` est conçu pour un **carrousel animé** (style panneaux LED), pas pour un aperçu statique fidèle.  
`PubliciteBannerCard` (dans `publicite-banner.tsx`) est le composant **référence** utilisé sur le frontend — il gère :
- Mode `composed` : image fond `cover` + overlay + textes positionnés + bouton
- Mode `full_banner` : image pleine largeur `object-cover` + lien cliquable
- `prefers-reduced-motion`, error handling, lazy loading, impression tracking

### 2.3 Formulaire édition (`PubliciteForm.tsx`) — Champs manquants

Champs du modèle `composed` **non exposés** dans le formulaire :
- `textAlign` (left/center/right) — alignement horizontal des textes
- `textColor` — couleur des textes
- `backgroundOverlay` — overlay pour lisibilité
- `imageFit` (cover/contain) — ajustement image
- `titlePosition` / `descriptionPosition` — 9 positions (top-left, center, bottom-right…)

Champs du modèle `full_banner` **non exposés** :
- `campaignName` (remplace `title` en mode full_banner)
- Pas de distinction visuelle des paramètres selon le mode

### 2.4 Validation URL — Couverture incomplète

| Niveau | Validation actuelle | Manquant |
|--------|---------------------|----------|
| Client (`PubliciteForm.tsx` l.76-89) | `validateUrl()` : bloque `javascript:`, `data:`, `vbscript:`, `file:` + impose `http:`/`https:` | Pas de feedback temps réel pendant la saisie, message d'erreur générique |
| Serveur (`route.ts` l.122-127) | Regex basique `/^https?:\/\//i` | Ne bloque pas `javascript:`, `data:`, etc. |
| Schéma Zod (`route.ts` l.17) | `z.string().url()` | Accepte `javascript:alert(1)` car URL valide RFC |

### 2.5 Page admin (`page.tsx`) — Performance

- `useEffect` unique qui refetch **toute la liste** à chaque changement (search, filter, page)
- Pas de cache client (pas de `useMemo`/`useRef` pour données)
- Pagination côté serveur mais rechargement complet à chaque action (toggle, delete)
- Skeletons fixes 5 lignes mais pas de streaming progressif
- Pas d'optimistic updates → latence perçue

**Comparaison Statistiques** (`statistiques-page.tsx`) :
- Cache par onglet en `Map` (l.141)
- Chargement par onglet à la demande (l.151-202)
- AbortController pour annuler requêtes obsolètes (l.160)
- Optimistic UI non nécessaire car lecture seule, mais feedback `loading` par onglet

### 2.6 Gestion statut à l'édition

`modifier/page.tsx` → `PubliciteForm` → `PATCH /api/admin/publicite/[id]`

Problème : Le formulaire envoie `status` si modifié, mais **aucune logique ne préserve le statut actif** lors d'une édition mineure. L'admin doit manuellement maintenir `active`. Pire : le formulaire `nouvelle` force `status: "draft"` par défaut mais `modifier` ne pré-remplit pas le statut actuel de façon claire.

---

## 3. Plan de correction — 4 axes

### Axe 1 : Unifier les slots — Source de vérité unique (4 slots exactly)

**Décision** : Conserver **exactement 4 slots** alignés avec la structure réelle de la landing page :

| Slot | Label | Position frontend | Composant cible |
|------|-------|-------------------|-----------------|
| `home_hero` | Accueil — sous la bannière | Après `<Hero />` dans `page.tsx` | `PubliciteWithBadge` + `PubliciteCarousel` |
| `home_search` | Accueil — au-dessus de « Trouver mon Gaz » | Dans `Hero` avant `RechercheGazLanding` | `PubliciteCarousel` |
| `PUBLIC_ABOVE_BENEFITS` | Au-dessus de « Ce que cela vous apporte » | Avant `<Benefices />` dans `page.tsx` | Nouveau wrapper `PubliciteWithBadge` |
| `PUBLIC_ABOVE_SUBSCRIPTION_PLANS` | Au-dessus de « Nos profils d'abonnement » | Avant `<Acces />` dans `page.tsx` | Nouveau wrapper `PubliciteWithBadge` |

**Slots supprimés** : `PUBLIC_ABOVE_CURRENT_SITUATION`, `PUBLIC_ABOVE_RELIABILITY` (pas de valeur commerciale forte, doublon contextuel)

**Actions** :
1. Modifier `lib/publicite-config.ts` → garder 4 slots
2. Insérer les 2 nouveaux emplacements dans `app\(public)\page.tsx`
3. Mettre à jour tous les formulaires admin (dropdown = 4 items exactement)
4. Mettre à jour API validation `isPubliciteSlot()` → 4 valeurs
5. Nettoyer base : migrer pubs sur slots supprimés → `home_hero` (ou archiver)

### Axe 2 : Aperçu temps réel fidèle — Un seul composant de rendu

**Principe** : **Zéro duplication** — l'aperçu admin utilise **exactement** `PubliciteBannerCard` (le même que le frontend).

**Actions** :
1. Remplacer `AdBannerCard` par `PubliciteBannerCard` dans `nouvelle/page.tsx` (PreviewPanel)
2. Ajouter `PubliciteBannerCard` dans `PubliciteForm.tsx` pour aperçu édition
3. Passer **tous** les champs du formulaire à l'aperçu (mode, positions, couleurs, overlay, etc.)
4. Désactiver `animate` et `interactive` dans l'aperçu → rendu statique, stable, sans clignotement
5. Supprimer `AdBannerCard` (devenu inutilisé)

### Axe 3 : Formulaire unifié complet — Création + Édition

**Objectif** : Un seul composant `PubliciteForm` qui gère :
- Mode `composed` : tous les champs (titre, description, image, linkUrl, slot, dates, duration, priority, **textAlign, textColor, backgroundOverlay, imageFit, titlePosition, descriptionPosition**)
- Mode `full_banner` : champs pertinents (campaignName, image, linkUrl, slot, dates, duration, priority)
- Aperçu temps réel synchronisé (même composant que frontend)
- Validation URL temps réel + soumission
- Gestion image : preview immédiat, dimensions recommandées dynamiques selon slot+mode, suppression, remplacement
- Boutons : Annuler, Enregistrer brouillon, Publier, Programmer (selon dates)

**Architecture** :
- `PubliciteForm` reçoit `initialData?` (édition) ou undefined (création)
- État local `formValues` + `useWatch` pour aperçu
- `onSubmit` reçoit valeurs complètes → appelle API
- `onCancel` → navigation retour liste

### Axe 4 : Performance page admin — Alignement sur Statistiques

**Pattern Statistiques** à reproduire :
1. **Chargement initial léger** : squelette + fetch liste paginée (déjà OK)
2. **Cache client** : `useRef(Map)` pour réponses API (éviter re-fetch onglet/filtre identiques)
3. **Fetch à la demande** : détails pub (édition) chargés seulement au clic « Modifier »
4. **AbortController** : annuler requêtes obsolètes (search debounced, pagination)
5. **Optimistic updates** : toggle statut, suspendre, supprimer → MAJ UI immédiate + rollback si erreur
6. **Pas de rechargement complet** : actions via `fetch` + `setState` local

**Actions** :
1. Extraire `fetchPublicites()` avec cache `Map<key, data>`
2. Ajouter `AbortController` dans `useEffect` liste
3. Implémenter optimistic updates pour toggle/suspend/delete
4. Page édition : charger détails seul via `fetch(`/api/admin/publicite/${id}`)` au montage

---

## 4. Spécifications techniques détaillées

### 4.1 Configuration slots — `lib/publicite-config.ts`

```typescript
export const PUBLICITE_SLOTS = [
  { value: "home_hero", label: "Accueil — sous la bannière d'accueil", short: "Sous la bannière", hint: "Juste sous la section d'accueil, en haut de la page." },
  { value: "home_search", label: "Accueil — au-dessus de « Trouver mon Gaz »", short: "Au-dessus de Trouver mon Gaz", hint: "Juste avant la recherche de points de vente." },
  { value: "PUBLIC_ABOVE_BENEFITS", label: "Au-dessus de « Ce que cela vous apporte »", short: "Au-dessus de Ce que cela vous apporte", hint: "Juste avant la section Ce que cela vous apporte." },
  { value: "PUBLIC_ABOVE_SUBSCRIPTION_PLANS", label: "Au-dessus de « Nos profils d'abonnement »", short: "Au-dessus de Nos profils d'abonnement", hint: "Juste avant la section Nos profils d'abonnement." },
] as const
```

### 4.2 Frontend — Insertion slots dans `app\(public)\page.tsx`

```tsx
// Après Hero, avant Storytelling : home_hero (existant)
<Hero searchPublicites={searchPublicites} />
{heroPublicites.length > 0 && (
  <PubliciteWithBadge className="py-8 md:py-12">
    <PubliciteCarousel publicites={heroPublicites} />
  </PubliciteWithBadge>
)}

// NOUVEAU : Avant Benefices
{benefitsPublicites.length > 0 && (
  <PubliciteWithBadge className="py-6 md:py-8">
    <PubliciteCarousel publicites={benefitsPublicites} />
  </PubliciteWithBadge>
)}
<Benefices />

// ... Solution, Fiabilite, Faq, Temoignages ...

// NOUVEAU : Avant Acces
{subscriptionPublicites.length > 0 && (
  <PubliciteWithBadge className="py-6 md:py-8">
    <PubliciteCarousel publicites={subscriptionPublicites} />
  </PubliciteWithBadge>
)}
<Acces />
```

Nécessite de modifier `getCachedPublicitesForBothSlots` → `getCachedPublicitesForFourSlots` ou ajout `getCachedPublicitesForSlot` pour les 2 nouveaux.

### 4.3 Aperçu admin — `PubliciteBannerCard` dans `PreviewPanel` et `PubliciteForm`

```tsx
// nouvelle/page.tsx - PreviewPanel
<PubliciteBannerCard
  ad={previewAd}
  interactive={false}
  animate={false}
  className="h-64 w-full rounded-2xl overflow-hidden border bg-white shadow-sm"
  onImageError={() => {}}
/>

// PubliciteForm.tsx - Aperçu intégré
{formValues.image && (
  <PubliciteBannerCard
    ad={buildPreviewAd(formValues)}
    interactive={false}
    animate={false}
    className="h-48 w-full rounded-xl border"
    onImageError={() => {}}
  />
)}
```

`buildPreviewAd()` doit mapper **tous** les champs du formulaire vers `PubliciteBannerData`.

### 4.4 Formulaire unifié — Champs par mode

| Champ | Mode `composed` | Mode `full_banner` | UI |
|-------|-----------------|-------------------|-----|
| `title` / `campaignName` | ✅ Requis (max 60) | ✅ Requis (max 60) | Input |
| `description` | ✅ Optionnel (max 160) | ❌ Masqué | Textarea |
| `image` | ✅ Requis | ✅ Requis | File upload + preview |
| `linkUrl` | ✅ Optionnel | ✅ Optionnel | Input URL + validation temps réel |
| `slot` | ✅ Requis (select 4) | ✅ Requis (select 4) | Select |
| `mode` | ✅ Requis | ✅ Requis | Select (change → maj champs) |
| `startAt` | ✅ Optionnel | ✅ Optionnel | datetime-local |
| `endAt` | ✅ Optionnel | ✅ Optionnel | datetime-local |
| `duration` | ✅ 5-30s (défaut 8) | ❌ Masqué | Number input |
| `priority` | ✅ 0-100 | ✅ 0-100 | Number input |
| `textAlign` | ✅ left/center/right | ❌ Masqué | Radio group |
| `textColor` | ✅ Couleur hex | ❌ Masqué | Color picker ou input |
| `backgroundOverlay` | ✅ CSS color/rgba | ❌ Masqué | Input + presets |
| `imageFit` | ✅ cover/contain | ✅ cover/contain | Select |
| `titlePosition` | ✅ 9 positions | ❌ Masqué | Select grille 3x3 |
| `descriptionPosition` | ✅ 9 positions | ❌ Masqué | Select grille 3x3 |

### 4.5 Validation URL — Renforcée

```typescript
// Partagée client/serveur
const DANGEROUS_PROTOCOLS = ["javascript:", "data:", "vbscript:", "file:", "blob:"]

function validateUrlStrict(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (DANGEROUS_PROTOCOLS.some(p => parsed.protocol.startsWith(p.replace(":", "")))) {
      return "Protocole non autorisé"
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "Seuls http:// et https:// sont acceptés"
    }
    if (!parsed.hostname || parsed.hostname === "localhost") {
      return "Nom de domaine invalide"
    }
    return null
  } catch {
    return "URL invalide"
  }
}
```

### 4.6 Image — Recommandations dynamiques

| Mode | Slot | Dimensions | Ratio | Note |
|------|------|------------|-------|------|
| `composed` | Tous | 600×600 | 1:1 | Image carrée, zone texte 50% largeur |
| `full_banner` | `home_hero` | 1200×300 | 4:1 | Pleine largeur, hauteur fixe 200px desktop |
| `full_banner` | `home_search` | 1200×200 | 6:1 | Plus fin, au-dessus recherche |
| `full_banner` | `PUBLIC_ABOVE_BENEFITS` | 1200×300 | 4:1 | Section benefits |
| `full_banner` | `PUBLIC_ABOVE_SUBSCRIPTION_PLANS` | 1200×300 | 4:1 | Section abonnement |

Affiché dynamiquement sous l'upload : « Recommandé : 1200×300 px (ratio 4:1) pour ce slot en mode bannière complète »

### 4.7 Positionnement textes — Contrôles simples

**Horizontal** (radio group) : `left` | `center` | `right` → mappe vers `textAlign`
**Vertical** (radio group) : `top` | `center` | `bottom` → mappe vers `titlePosition` / `descriptionPosition` (ex: `top-left`, `center`, `bottom-right`)

Présets combinés suggérés :
- « Haut-Gauche » (défaut) → `title: top-left`, `description: bottom-left`
- « Centré » → `title: center`, `description: center`
- « Bas-Droite » → `title: top-right`, `description: bottom-right`

Overlay par défaut : `rgba(0,0,0,0.35)` — curseur opacité 0-80%

---

## 5. Tests de régression obligatoires

| Scénario | Critère de réussite |
|----------|---------------------|
| Créer pub `composed` slot `home_hero` | Visible sur homepage après Hero |
| Créer pub `composed` slot `home_search` | Visible dans Hero au-dessus recherche |
| Créer pub `full_banner` slot `PUBLIC_ABOVE_BENEFITS` | Visible avant section Benefits |
| Créer pub `full_banner` slot `PUBLIC_ABOVE_SUBSCRIPTION_PLANS` | Visible avant section Acces |
| Modifier pub active → changer titre/image | Reste `active`, visible immédiatement (cache invalidé) |
| Modifier pub active → changer slot | Apparaît au nouvel emplacement, disparaît de l'ancien |
| URL `javascript:alert(1)` | Rejetée client + serveur, message clair |
| Image 6 Mo | Rejetée, message « max 5 Mo » |
| Image PNG 400×400 mode `full_banner` | Acceptée, warning « recommandé 1200×300 » |
| Aperçu admin = rendu frontend | Pixel-perfect (hors responsive) |
| Page admin liste : toggle statut | UI immédiate, pas de rechargement |
| Page admin : suppression | Disparue de la liste, toast succès |
| Chargement page admin < 1s | Squelette → données sans saut visuel |
| Mobile : aperçu formulaire | Lisible, scrolling fluide |
| `prefers-reduced-motion` | Aucune animation sur aperçu ni frontend |

---

## 6. Fichiers à modifier / créer

### Modifications existantes
1. `lib/publicite-config.ts` — Slots = 4, validations, recommandations images
2. `app\(public)\page.tsx` — Insérer 2 nouveaux emplacements, fetch 4 slots
3. `lib/publicite.ts` — `getCachedPublicitesForFourSlots` ou `getCachedPublicitesForSlot` générique
4. `app/dashboard/admin/publicite/page.tsx` — Cache client, optimistic updates, AbortController
5. `app/dashboard/admin/publicite/nouvelle/page.tsx` — Remplacer par `PubliciteForm` unifié
6. `app/dashboard/admin/publicite/[id]/modifier/page.tsx` — Utiliser `PubliciteForm` unifié
7. `app/dashboard/admin/publicite/PubliciteForm.tsx` — **Réécriture complète** : tous champs, aperçu `PubliciteBannerCard`, validation URL temps réel
8. `app/api/admin/publicite/route.ts` — Validation alignée (4 slots, URL stricte, tous champs)
9. `app/api/admin/publicite/[id]/route.ts` — Idem + préservation statut si non fourni
10. `app/_components/publicite-banner.tsx` — Exporter `PubliciteBannerCard` (déjà fait), vérifier `imageFit` par défaut `cover`

### Nouveaux fichiers
11. `app/_components/publicite/PubliciteForm.tsx` — Nouveau composant unifié (remplace l'actuel)
12. `app/_components/dashboard/admin/publicite-list.tsx` — Composant liste extrait (optionnel, pour séparation)
13. `lib/publicite-validation.ts` — Validations partagées client/serveur (optionnel, peut rester dans config)

### Suppressions
14. `app/_components/ad-banner-card.tsx` — **Supprimer** (remplacé par `PubliciteBannerCard`)

---

## 7. Ordre d'exécution recommandé

1. **Config & Types** : `publicite-config.ts` → 4 slots, validations, recommandations
2. **Frontend slots** : `page.tsx` + `lib/publicite.ts` → 4 slots rendus
3. **Composant aperçu** : Vérifier `PubliciteBannerCard` gère tous les champs `composed`
4. **Formulaire unifié** : Nouveau `PubliciteForm.tsx` avec aperçu temps réel
5. **Pages admin** : `nouvelle` + `modifier` → utilisent `PubliciteForm`
6. **API** : Validation alignée, statut préservé
7. **Page liste** : Performance (cache, optimistic, abort)
8. **Nettoyage** : Supprimer `ad-banner-card.tsx`, migrer données slots supprimés
9. **Tests** : `pnpm build` + scénarios ci-dessus
10. **Documentation** : Mettre à jour AGENTS.md / specs

---

## 8. Risques et mitigations

| Risque | Probabilité | Impact | Mitigation |
|--------|-------------|--------|------------|
| Migration données slots supprimés | Moyenne | Perte pubs existantes | Script migration avant déploiement : `PUBLIC_ABOVE_CURRENT_SITUATION` + `PUBLIC_ABOVE_RELIABILITY` → `home_hero` |
| Cache Neon non invalidé | Faible | Pub modifiée pas visible | `invalidatePubliciteCache()` déjà appelé dans API, vérifier `revalidateTag` |
| `PubliciteBannerCard` cas limites | Moyenne | Aperçu ≠ frontend | Tests visuels systématiques 4 slots × 2 modes |
| Performance build Next.js | Faible | Échec CI | `pnpm build` à chaque étape majeure |
| Régression Statistiques/Analytics | Faible | Autres modules cassés | Tests manuels dashboards admin après modifications |

---

**Fin de l'audit** — Prêt pour phase d'implémentation.