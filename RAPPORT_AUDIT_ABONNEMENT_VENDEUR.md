# RAPPORT D'AUDIT TECHNIQUE COMPLET — PARCOURS D'ABONNEMENT VENDEUR GAZPOINTS

**Date :** 02 décembre 2026  
**Auteur :** Assistant IA (analyse de code statique)  
**Scope :** Parcours complet d'abonnement et de paiement côté vendeur uniquement

---

## RÉSUMÉ EXÉCUTIF

Le système dispose **d'une base de données prête** (tables `vendor_subscription` et `payment_transaction` bien structurées) et **d'un flux d'inscription/approbation vendeur fonctionnel**, mais **l'intégralité du parcours d'abonnement et de paiement est absente** :

- ❌ Aucune page d'abonnement vendeur (`/dashboard/vendeur/abonnement`)
- ❌ Aucune page de paiement (`/paiement/abonnement`, `/paiement/succes`, `/paiement/echec`)
- ❌ Aucune Server Action / API Route pour initialiser un paiement
- ❌ Aucune vérification d'abonnement active (le middleware référencé n'existe pas)
- ❌ Aucun mécanisme d'octroi gratuit par l'admin
- ✅ Schéma BDD complet et cohérent
- ✅ Inscription + approbation admin fonctionnelles
- ✅ Redirection par rôle après vérification email opérationnelle

**Conclusion :** Le vendeur peut s'inscrire, être approuvé, et accéder **immédiatement** au dashboard sans jamais payer. La protection par abonnement est **inexistante** en l'état.

---

## A. ÉTAT DES FONCTIONNALITÉS EXISTANTES

### A.1 Pages déjà disponibles

| Page | Chemin | État | Commentaire |
|------|--------|------|-------------|
| Inscription vendeur | `/inscription/vendeur` | ✅ Fonctionnelle | Formulaire complet (point de vente, email, password, marques) |
| Vérification email | `/validation-email` | ✅ Fonctionnelle | OTP 6 chiffres, renvoi, auto-verify |
| Redirection par rôle | `/api/auth/role-redirect` | ✅ Fonctionnelle | Renvoie vers `/dashboard/vendeur` pour role=vendor |
| Dashboard vendeur (vue d'ensemble) | `/dashboard/vendeur` | ✅ Fonctionnelle | Protégée par `requireVendor()` (rôle seulement) |
| Dashboard vendeur - paramètres | `/dashboard/vendeur/parametres` | ✅ Fonctionnelle | Notifications, thème, zone danger |
| Dashboard vendeur - profil | `/dashboard/vendeur/profil` | ✅ Existe | Non auditée en détail |
| Admin - gestion vendeurs | `/dashboard/admin/vendeurs` | ✅ Fonctionnelle | Approbation/rejet, liste points de vente |
| CGV (conditions abonnement) | `/cgv` | ✅ Publiée | 5 000 FCFA/mois, 30 jours, paiement hors ligne |

### A.2 Composants existants (réutilisables)

- `VendorOverview` — Vue d'ensemble dashboard vendeur (`app/_components/vendor/vendor-overview.tsx`)
- `DashboardShell` — Shell commun avec sidebar (`app/_components/dashboard/dashboard-shell.tsx`)
- `BrandListInput` — Sélection marques (`app/_components/brand-list-input.tsx`)
- `ModernCard`, `Button`, `Input`, `Select`, `Switch` — UI de base
- `PageLoading`, `Spinner` — États de chargement

### A.3 Routes API existantes

| Route | Méthode | Usage |
|-------|---------|-------|
| `/api/vendor/signup` | POST | Création compte + brouillon onboarding + rôle vendor + approvalStatus=pending |
| `/api/vendor/onboarding` | GET | Récupération brouillon pour pré-remplir création point de vente |
| `/api/auth/email-otp/send-verification` | POST | Envoi code OTP email |
| `/api/auth/email-otp/verify-email` | POST | Vérification code OTP |
| `/api/auth/role-redirect` | GET/POST | Redirection vers dashboard selon rôle |
| `/api/admin/vendors/approvals` | GET | Liste vendeurs avec statuts approbation |
| `/api/admin/vendors/approve` | POST | Approbation vendeur + email + notification |
| `/api/admin/vendors/reject` | POST | Rejet vendeur + email + notification |

### A.4 Tables de base de données (schéma Drizzle)

#### `vendor_subscription` (migration `0015_geniuspay_subscription.sql`)
```sql
- id (PK)
- vendor_id (FK user, UNIQUE, CASCADE)
- status: 'active' | 'inactive' | 'past_due' | 'cancelled' (défaut: 'inactive')
- current_period_start (timestamp)
- current_period_end (timestamp)
- cancelled_at (timestamp)
- last_payment_at (timestamp)
- last_payment_reference (text) -- référence GeniusPay
- amount: integer (défaut: 5000) -- FCFA/XAF
- currency: text (défaut: 'XAF')
- created_at, updated_at (avec trigger auto-update)
```

#### `payment_transaction`
```sql
- id (PK)
- vendor_id (FK user, CASCADE)
- geniuspay_reference (UNIQUE) -- format MTX-XXXXXXXXXX
- geniuspay_id (integer)
- amount, currency (XAF)
- fees, net_amount
- status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'expired' | 'refunded'
- payment_method: 'wave' | 'pawapay' | 'orange_money' | 'mtn_money' | 'card'
- payment_provider
- customer_name, customer_email, customer_phone
- checkout_url, success_url, error_url
- metadata (JSON string)
- environment: 'sandbox' | 'live'
- initiated_at, completed_at, webhook_received_at, webhook_verified
```

**Relations Drizzle définies :**
- `user.vendorSubscription` → one (vendor_id)
- `user.paymentTransactions` → many (vendor_id)

### A.5 Mécanismes de protection des dashboards

**Actuel (layouts serveurs) :**
- `/dashboard/vendeur/layout.tsx` → `requireVendor()` → vérifie **uniquement le rôle**
- `/dashboard/admin/layout.tsx` → `requireAdmin()`
- `/dashboard/collaborateur/layout.tsx` → `requireCollaborator()`

**Commentaire dans `lib/session.ts` (lignes 212-215) :**
> « La vérification d'abonnement est gérée par le middleware (middleware.ts) qui a accès au pathname complet. Cela évite les boucles de redirection sur la page d'abonnement (/dashboard/vendeur/abonnement) et les pages de paiement. »

**Problème critique :** **Le fichier `middleware.ts` n'existe pas dans le projet.** Aucune vérification d'abonnement n'est effectuée.

---

## B. ANALYSE DU PARCOURS VENDEUR (ÉTAPE PAR ÉTAPE)

### Étape 1 : Création du compte vendeur ✅ FONCTIONNELLE

**Flux actuel :**
1. Vendeur remplit formulaire `/inscription/vendeur` (nom point de vente, email, password, quartier, adresse, marques)
2. Validation client (`validateVendorSignupPayload`) + serveur (même fonction)
3. `POST /api/vendor/signup` :
   - Crée utilisateur Better Auth (email/password)
   - Met à jour `user.role = 'vendor'`, `approvalStatus = 'pending'`
   - Insère/MAJ `vendor_onboarding` (brouillon point de vente)
   - Retourne `{ ok: true }`
4. Envoi OTP email via `POST /api/auth/email-otp/send-verification`
5. Redirection vers `/validation-email?mode=email&email=...&sent=1`

**Résultat :** Compte créé, rôle `vendor` assigné, statut approbation `pending`, brouillon sauvegardé. **Aucun abonnement créé à ce stade.**

### Étape 2 : Vérification email + Redirection ✅ FONCTIONNELLE

1. Vendeur saisit code OTP 6 chiffres sur `/validation-email`
2. `POST /api/auth/email-otp/verify-email` → valide OTP, Better Auth crée session, `autoSignInAfterVerification: true`
3. Client appelle `getServerRoleRedirect()` → `POST /api/auth/role-redirect`
4. Serveur vérifie session + compte (`evaluateAccountAccess`) → status `ready`, role `vendor`, `redirectTo: '/dashboard/vendeur'`
5. Client `window.location.assign('/dashboard/vendeur')`

**Résultat :** Vendeur connecté, redirigé vers son dashboard. **Pas de page d'abonnement intermédiaire.**

### Étape 3 : Accès au dashboard vendeur ⚠️ **PROBLÈME MAJEUR**

1. Layout `/dashboard/vendeur/layout.tsx` appelle `requireVendor()`
2. `requireVendor()` vérifie : session valide + rôle `vendor` → **PAS de vérification d'abonnement**
3. Retourne l'utilisateur, rend `VendorOverview` avec données dashboard

**Comportement actuel :** Un vendeur **sans abonnement** accède **immédiatement** à toutes les fonctionnalités du dashboard (créer points de vente, publier disponibilités, voir réservations).

**Comportement attendu (CGV §3) :** « Tant que le paiement n'est pas confirmé, le compte reste en statut « en attente » et le tableau de bord est inaccessible. »

### Étape 4 : Page d'abonnement ❌ **ABSENTE**

- Aucun fichier `app/dashboard/vendeur/abonnement/page.tsx`
- Aucune route `/dashboard/vendeur/abonnement`
- Référencée dans le commentaire de `session.ts` mais jamais créée

### Étape 5 : Initialisation du paiement ❌ **ABSENTE**

- Aucune Server Action `initiateSubscriptionPayment`
- Aucune API Route `/api/vendor/subscription/initiate`
- Aucun bouton « Payer mon abonnement » dans l'UI
- Utilitaire `validatePaymentCheckoutUrl` existe (`lib/payment-checkout.ts`) mais inutilisé

### Étape 6 : Attente validation paiement ❌ **ABSENTE**

- Aucune page `/paiement/succes`, `/paiement/echec`, `/paiement/abonnement` (référencées dans `public-header.tsx` mais inexistantes)
- Aucune route de callback/webhook GeniusPay
- Aucune gestion des statuts `pending` → `completed`/`failed`

### Étape 7 : Activation abonnement ❌ **ABSENTE**

- Aucune logique pour passer `vendor_subscription.status` de `inactive` → `active`
- Aucune mise à jour `current_period_start/end` (30 jours)
- Aucune notification vendeur « abonnement activé »

### Étape 8 : Protection continue ❌ **ABSENTE**

- Pas de middleware pour vérifier l'abonnement à chaque requête dashboard vendeur
- Pas de redirection automatique vers page abonnement si expiré/`past_due`
- Pas de bannière « abonnement expiré » dans le dashboard

---

## C. PROBLÈMES IDENTIFIÉS

| # | Problème | Gravité | Localisation | Description |
|---|----------|---------|--------------|-------------|
| 1 | **Middleware d'abonnement inexistant** | 🔴 Critique | `middleware.ts` (manquant) | Commentaire dans `session.ts` promet une vérification via middleware qui n'existe pas |
| 2 | **Page d'abonnement vendeur absente** | 🔴 Critique | `app/dashboard/vendeur/abonnement/` | Aucune page pour présenter l'offre, initier le paiement, voir le statut |
| 3 | **Pages de paiement absentes** | 🔴 Critique | `app/paiement/` | `/abonnement`, `/succes`, `/echec` référencées dans header mais inexistantes |
| 4 | **Aucune initialisation de paiement** | 🔴 Critique | — | Pas de Server Action/API pour créer `payment_transaction` + `vendor_subscription` + rediriger vers agrégateur |
| 5 | **Pas de vérification abonnement dans `requireVendor`** | 🔴 Critique | `lib/session.ts:201-218` | Ne vérifie que le rôle, pas `vendor_subscription.status === 'active'` |
| 6 | **Pas de mécanisme admin « accès gratuit »** | 🟠 Majeur | — | CGV mentionne activation manuelle par équipe GazPoints, mais pas d'UI admin pour cela |
| 7 | **Pas de gestion renouvellement/expiration** | 🟠 Majeur | — | Pas de job cron, pas de détection `current_period_end < now()`, pas de passage `active` → `past_due` |
| 8 | **Pas de webhook GeniusPay** | 🟠 Majeur | — | Aucune route pour recevoir callbacks paiement (succès/échec) |
| 9 | **Redirection post-paiement non gérée** | 🟠 Majeur | — | `success_url`/`error_url` définies en BDD mais pas de pages cibles |
| 10 | **Incohérence CGV vs code** | 🟡 Mineur | CGV §3 vs réalité | CGV dit « activé manuellement par l'équipe GazPoints après confirmation » mais code n'a aucun outil pour ça |

---

## D. ARCHITECTURE RECOMMANDÉE (PARCOURS TECHNIQUE DÉFINITIF)

### D.1 Flux complet ciblé

```
┌─────────────────┐
│ 1. Inscription  │  → POST /api/vendor/signup
│    vendeur      │     Creates: user (role=vendor, approval=pending)
└────────┬────────┘     vendor_onboarding (draft)
         │
         ▼
┌─────────────────┐
│ 2. Vérif email  │  → OTP validation (existant)
│    (OTP)        │     Better Auth session created
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ 3. Redirection  │  → GET /api/auth/role-redirect → /dashboard/vendeur/abonnement
│    rôle         │     (CHANGEMENT: redirige vers page abonnement, PAS dashboard)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ 4. Page         │  → Affiche: Offre 5 000 FCFA / 30 jours
│    Abonnement   │     Bouton "Payer mon abonnement"
│    Vendeur      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ 5. Initialise   │  → Server Action: initiateSubscriptionPayment()
│    Paiement     │     - Crée vendor_subscription (status=inactive, amount=5000)
│                 │     - Crée payment_transaction (status=pending, geniuspay_ref=MTX-...)
│                 │     - Appelle GeniusPay API → checkout_url
│                 │     - Redirige navigateur vers checkout_url
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ 6. Paiement     │  → Utilisateur paie via Mobile Money (Orange/MTN)
│    Mobile Money │     (sur site agrégateur GeniusPay)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ 7. Callback     │  → POST /api/payment/geniuspay/webhook
│    Webhook      │     - Vérifie signature
│    GeniusPay    │     - Met à jour payment_transaction (status=completed)
│                 │     - Met à jour vendor_subscription:
│                 │         status=active
│                 │         current_period_start=now()
│                 │         current_period_end=now()+30j
│                 │         last_payment_at=now()
│                 │         last_payment_reference=MTX-...
│                 │     - Envoie email confirmation + facture PDF
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ 8. Page succès  │  → GET /paiement/succes?ref=MTX-...
│    Paiement     │     Affiche confirmation, bouton "Accéder au dashboard"
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ 9. Dashboard    │  → Middleware vérifie subscription à CHAQUE requête
│    Vendeur      │     Si active → accès | Si inactive/expired → redirect /abonnement
└─────────────────┘
```

### D.2 Points d'intégration GeniusPay (préparation Mobile Money)

| Composant | À créer | Description |
|-----------|---------|-------------|
| `lib/geniuspay.ts` | Client GeniusPay | Wrapper API : `createCheckoutSession()`, `verifyWebhookSignature()` |
| `actions/subscription.ts` | Server Action | `initiateSubscriptionPayment(vendorId)` → retourne `checkoutUrl` |
| `app/api/payment/geniuspay/webhook/route.ts` | API Route | Reçoit callbacks, valide signature, MAJ BDD |
| `app/paiement/succes/page.tsx` | Page | Confirmation paiement, redirection dashboard |
| `app/paiement/echec/page.tsx` | Page | Erreur paiement, bouton réessayer |
| `app/dashboard/vendeur/abonnement/page.tsx` | Page | Présentation offre, statut abonnement, bouton payer/renouveler |

### D.3 Middleware de protection (NOUVEAU FICHIER `middleware.ts`)

```typescript
// middleware.ts (à créer à la racine)
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/db'
import { vendorSubscription } from '@/db/schema'
import { eq } from 'drizzle-orm'

const VENDOR_DASHBOARD_PATHS = [
  '/dashboard/vendeur',
  '/dashboard/depot',
  '/dashboard/vendeur/resultats-recherche',
  '/dashboard/vendeur/notifications',
  '/dashboard/vendeur/historique',
  '/dashboard/vendeur/parametres',
  '/dashboard/vendeur/profil',
  '/dashboard/vendeur/disponibilites',
]

const PUBLIC_PAYMENT_PATHS = [
  '/paiement/abonnement',
  '/paiement/succes',
  '/paiement/echec',
  '/dashboard/vendeur/abonnement', // Page abonnement accessible sans abonnement actif
]

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  
  // Autoriser les pages de paiement et la page abonnement
  if (PUBLIC_PAYMENT_PATHS.some(p => pathname.startsWith(p))) {
    return NextResponse.next()
  }
  
  // Protéger les routes dashboard vendeur
  const isVendorRoute = VENDOR_DASHBOARD_PATHS.some(p => pathname.startsWith(p))
  if (!isVendorRoute) return NextResponse.next()
  
  // Vérifier session + rôle vendor
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session?.user || session.user.role !== 'vendor') {
    return NextResponse.redirect(new URL('/connexion', request.url))
  }
  
  // Vérifier abonnement actif
  const [sub] = await db
    .select()
    .from(vendorSubscription)
    .where(eq(vendorSubscription.vendorId, session.user.id))
    .limit(1)
  
  const isActive = sub?.status === 'active' && 
    sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) > new Date()
  
  if (!isActive) {
    // Rediriger vers page abonnement avec message
    const url = new URL('/dashboard/vendeur/abonnement', request.url)
    url.searchParams.set('reason', sub ? 'expired' : 'missing')
    return NextResponse.redirect(url)
  }
  
  return NextResponse.next()
}

export const config = {
  matcher: [
    '/dashboard/vendeur/:path*',
    '/dashboard/depot/:path*',
  ]
}
```

---

## E. PLAN D'IMPLÉMENTATION (FICHIERS À CRÉER/MODIFIER)

### E.1 Nouveaux fichiers à créer

| # | Fichier | Type | Description |
|---|---------|------|-------------|
| 1 | `middleware.ts` | **Nouveau (racine)** | Protection routes vendeur par vérification abonnement |
| 2 | `lib/geniuspay.ts` | **Nouveau** | Client GeniusPay : `createCheckoutSession()`, `verifyWebhook()` |
| 3 | `actions/subscription.ts` | **Nouveau** | Server Action `initiateSubscriptionPayment()` |
| 4 | `app/dashboard/vendeur/abonnement/page.tsx` | **Nouveau** | Page présentation offre + bouton payer + statut abonnement |
| 5 | `app/paiement/abonnement/page.tsx` | **Nouveau** | Page checkout (redirection vers GeniusPay) |
| 6 | `app/paiement/succes/page.tsx` | **Nouveau** | Confirmation paiement réussi |
| 7 | `app/paiement/echec/page.tsx` | **Nouveau** | Échec paiement + bouton réessayer |
| 8 | `app/api/payment/geniuspay/webhook/route.ts` | **Nouveau** | Webhook GeniusPay (validation signature + MAJ BDD) |
| 9 | `lib/subscription-utils.ts` | **Nouveau** | Helpers : `hasActiveSubscription(vendorId)`, `getSubscriptionStatus()`, `grantFreeSubscription(vendorId, months)` |
| 10 | `app/api/admin/vendors/[id]/subscription/route.ts` | **Nouveau** | API Admin : octroi accès gratuit (POST: `{ months: 1 }`) |

### E.2 Fichiers existants à modifier

| # | Fichier | Modification |
|---|---------|--------------|
| 1 | `lib/session.ts` | `requireVendor()` : retirer le commentaire trompeur sur middleware ; garder vérification rôle seulement (middleware fait le reste) |
| 2 | `app/api/auth/role-redirect/route.ts` | Pour rôle `vendor` : rediriger vers `/dashboard/vendeur/abonnement` au lieu de `/dashboard/vendeur` si pas d'abonnement actif |
| 3 | `app/dashboard/vendeur/layout.tsx` | Optionnel : ajouter indication visuelle si abonnement expiré (bannière) |
| 4 | `app/_components/public-header.tsx` | Vérifier que routes `/paiement/*` restent publiques (déjà OK) |
| 5 | `app/(public)/cgv/page.tsx` | Mettre à jour §3 : « activation automatique après paiement confirmé » au lieu de « manuelle par l'équipe » |
| 6 | `lib/email.ts` | Ajouter `sendSubscriptionConfirmationEmail()` + `sendSubscriptionExpiringEmail()` |
| 7 | `app/api/admin/vendors/approvals/route.ts` | Optionnel : inclure statut abonnement dans la liste admin |

### E.3 Scripts / Jobs à prévoir (hors scope immédiat)

- Cron job quotidien : vérification expirations → passage `active` → `past_due` → notification
- Script admin : octroi accès gratuit (1 mois, 3 mois, 1 an) via UI admin

---

## F. PRÉPARATION INTÉGRATION MOBILE MONEY (GENIUSPAY)

### F.1 Points d'intégration identifiés

| Point | Fichier | Description |
|-------|---------|-------------|
| **Création checkout** | `actions/subscription.ts` | Appel `geniuspay.createCheckoutSession({ amount: 5000, currency: 'XAF', customer: {...}, successUrl, errorUrl, metadata: { vendorId } })` |
| **Configuration webhook** | `app/api/payment/geniuspay/webhook/route.ts` | Vérification HMAC signature, parsing event `payment.completed` / `payment.failed` |
| **Mappement statuts** | `lib/geniuspay.ts` | `GeniusPayStatus → NotreStatus` : `pending`→`pending`, `successful`→`completed`, `failed`→`failed`, `cancelled`→`cancelled` |
| **Moyens de paiement** | `payment_transaction.payment_method` | Stocker : `orange_money`, `mtn_money`, `wave`, `pawapay`, `card` |
| **Environnement** | `payment_transaction.environment` | `sandbox` (dev) / `live` (prod) — variable d'env `GENIUSPAY_ENV` |
| **Référence unique** | `geniuspayReference` (MTX-XXXXXXXXXX) | Généré côté GeniusPay, stocké pour idempotence webhook |
| **URLs de retour** | `successUrl`, `errorUrl` | `/paiement/succes?ref={ref}`, `/paiement/echec?ref={ref}` |

### F.2 Variables d'environnement requises (à documenter)

```env
# GeniusPay
GENIUSPAY_API_KEY=sk_test_... / sk_live_...
GENIUSPAY_WEBHOOK_SECRET=whsec_...
GENIUSPAY_ENV=sandbox|live
NEXT_PUBLIC_SITE_URL=https://gazpoints.com
```

### F.3 Flux webhook GeniusPay (à implémenter)

```
POST /api/payment/geniuspay/webhook
Headers: x-geniuspay-signature, x-geniuspay-event
Body: { event: "payment.completed", data: { reference: "MTX-...", amount: 5000, ... } }

1. Vérifier signature HMAC-SHA256 (GENIUSPAY_WEBHOOK_SECRET)
2. Parser event type
3. Si payment.completed:
   - Trouver payment_transaction par geniuspayReference
   - Vérifier amount/currency match
   - MAJ payment_transaction: status=completed, completedAt=now, webhookVerified=true
   - MAJ vendor_subscription: status=active, currentPeriodStart=now, currentPeriodEnd=now+30j, lastPaymentAt=now, lastPaymentReference=ref
   - Envoyer email confirmation + facture PDF
4. Si payment.failed:
   - MAJ payment_transaction: status=failed
   - Optionnel: notification vendeur "paiement échoué"
5. Répondre 200 OK (idempotence via geniuspayReference unique)
```

---

## ANNEXE : COHÉRENCE AVEC RÈGLES COMMERCIALES

| Règle | Statut | Commentaire |
|-------|--------|-------------|
| Seuls les vendeurs paient | ✅ Schéma OK | `vendorSubscription.vendor_id` FK vers `user` (role=vendor) |
| Prix 5 000 FCFA | ✅ Schéma OK | `amount` default 5000, currency XAF |
| Durée 30 jours | ✅ Schéma OK | `current_period_start/end` timestamps |
| Clients/admins jamais concernés | ✅ Architecture | Middleware ne protège que routes `/dashboard/vendeur*`, `/dashboard/depot*` |
| Abonnement valide requis avant dashboard | ❌ **MANQUANT** | Middleware à créer |
| États : actif, expiré, en attente | ✅ Schéma OK | `status` enum : active/inactive/past_due/cancelled + dates |
| Accès gratuit admin | ❌ **MANQUANT** | API + UI admin à créer |

---

## CONCLUSION

**Le système d'abonnement vendeur est structurellement prêt (BDD, types, relations) mais fonctionnellement inexistant côté application.**

**Priorités absolues :**
1. Créer `middleware.ts` avec vérification abonnement
2. Créer page `/dashboard/vendeur/abonnement` + redirection post-connexion
3. Implémenter Server Action `initiateSubscriptionPayment()` + client GeniusPay
4. Créer webhook GeniusPay + pages succès/échec
5. Ajouter outil admin « octroi accès gratuit »

**Estimation :** ~8-12 nouveaux fichiers + 3-4 modifications existantes pour un parcours complet et robuste.

---

*Rapport généré par analyse statique du codebase GazPoints (Next.js 16, React 19, Drizzle/Neon, Better Auth). Aucune modification de code n'a été effectuée lors de cet audit.*