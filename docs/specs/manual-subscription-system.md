# Spécification : Système d'abonnement manuel avec validation administrateur

## Contexte
GazPoints dispose déjà d'une intégration Campay (mode démo) pour les paiements d'abonnement vendeur (5 000 FCFA / 30 jours). Le système manuel doit coexister sans casser l'existant, avec une bascule par configuration.

## Architecture existante (résumé)
- `vendorSubscription` : abonnements payés (Campay) — status `active|inactive|past_due|cancelled`, dates, montant, référence paiement
- `vendorPromoAccess` : accès gratuits accordés par admin — status `active|revoked|expired`, période, durée
- `paymentTransaction` : log des transactions Campay (webhook, retour navigateur)
- `checkVendorAccess()` : source unique de vérité pour les droits vendeur (abonnement OU promo)
- `resolveVendorSubscriptionDisplay()` : affichage UI déduit des données réelles
- `CampayPaymentModal` : modale paiement Campay (étape saisie téléphone → polling statut)
- Admin : `/dashboard/admin/vendeurs` (approbation), `/dashboard/admin/vendeurs/acces-promo` (promo)

## Nouvelles structures

### 1. Table `manual_subscription_request`
```sql
create table manual_subscription_request (
  id text primary key,
  vendor_id text not null references user(id) on delete cascade,
  amount integer not null, -- FCFA
  currency text not null default 'XAF',
  duration_days integer not null default 30,
  payment_provider text not null default 'manual', -- 'manual' | 'campay'
  -- Infos paiement manuel
  mobile_money_number text not null,
  mobile_money_operator text not null, -- 'MTN' | 'ORANGE'
  beneficiary_name text,
  whatsapp_number text not null,
  -- Statut
  status text not null default 'pending', -- 'pending' | 'approved' | 'rejected' | 'expired'
  submitted_at timestamp not null default now(),
  reviewed_at timestamp,
  reviewed_by text references user(id) on delete set null,
  rejection_reason text,
  -- Abonnement créé après validation
  subscription_id text references vendor_subscription(id) on delete set null,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now()
);
create index manual_subscription_request_vendor_idx on manual_subscription_request(vendor_id);
create index manual_subscription_request_status_idx on manual_subscription_request(status);
```

### 2. Configuration admin (stockée en base ou variables d'env)
- Numéro Mobile Money destinataire
- Opérateur (MTN/ORANGE)
- Nom du bénéficiaire
- Numéro WhatsApp réception reçus
- Montant abonnement (défaut 5000 FCFA)
- Durée validité (défaut 30 jours)
- Fournisseur actif : `manual` | `campay`

### 3. Nouveaux statuts d'affichage (étendre `VendorSubscriptionDisplayKind`)
- `manual_pending` : demande envoyée, en attente validation admin
- `manual_rejected` : demande refusée, peut en refaire une

## Flux vendeur

### Page abonnement (`/dashboard/vendeur/abonnement`)
- Si `display.kind === 'manual_pending'` : afficher statut "En attente de validation" + détails (montant, date soumission)
- Si `display.kind === 'manual_rejected'` : afficher motif refus + bouton "Refaire une demande"
- Sinon (none, promo_expired, paid_expired) : bouton "Payer mon abonnement" → ouvre `ManualPaymentModal`

### `ManualPaymentModal` (nouveau composant)
**ÉTAPE 1 – Effectuer le dépôt**
- Message : "Effectuez un dépôt de 5 000 FCFA sur le numéro ci-dessous pour régler votre abonnement GazPoints."
- Afficher : numéro, opérateur, montant, bénéficiaire
- Bouton "Copier le numéro"

**Séparateur visuel** : ligne horizontale + indicateur progression (1/2, 2/2)

**ÉTAPE 2 – Envoyer le reçu sur WhatsApp**
- Message : "Après avoir effectué votre dépôt, envoyez votre reçu de paiement à notre service via WhatsApp pour permettre la vérification de votre transaction."
- Bouton "Envoyer mon reçu sur WhatsApp" → `https://wa.me/<numero>?text=<message prérempli>`
- Message prérempli : "Bonjour, je suis [nom vendeur] (ID: [vendorId]). Je viens d'effectuer un dépôt de 5 000 FCFA pour mon abonnement GazPoints. Voici mon reçu."
- Après retour WhatsApp : bouton "J'ai envoyé mon reçu" → crée `manual_submission_request` status `pending`

### Après soumission
- Interface confirmation : "Votre demande d'abonnement a bien été enregistrée. Nous procédons actuellement à la vérification de votre paiement. Votre dashboard sera activé dès validation par notre équipe."
- Afficher : montant, date soumission, statut "En attente de validation"
- Empêcher double demande si une `pending` existe déjà

## Flux administrateur

### Nouvelle page : `/dashboard/admin/abonnements/manuels` (ou section dans admin existant)
- Titre : "Demandes d'abonnement manuel"
- Table/Cards : vendeur, email, téléphone, montant, date demande, ID transaction, statut
- Actions par ligne :
  - **Valider** : crée/active `vendorSubscription` (30 jours), lie `subscription_id`, notifie vendeur
  - **Refuser** : modal motif → status `rejected`, notifie vendeur

### Validation (côté serveur, transactionnel)
1. Vérifier que demande est `pending`
2. Créer ou mettre à jour `vendorSubscription` :
   - `status: 'active'`
   - `currentPeriodStart: now`
   - `currentPeriodEnd: now + 30 jours`
   - `lastPaymentAt: now`
   - `lastPaymentReference: manual_<requestId>`
   - `amount: request.amount`
3. Mettre à jour `manual_subscription_request` :
   - `status: 'approved'`
   - `reviewed_at: now`
   - `reviewed_by: adminId`
   - `subscription_id: <newSubId>`
4. Créer notification vendeur

### Refus
1. Vérifier `pending`
2. Mettre à jour request : `status: 'rejected'`, `rejection_reason`, `reviewed_at`, `reviewed_by`
3. Créer notification vendeur avec motif

## Configuration fournisseur paiement
Variable d'env : `VENDOR_PAYMENT_PROVIDER=manual|campay` (défaut `campay` pour compat)
- Si `manual` : page abonnement affiche `ManualPaymentModal`
- Si `campay` : page abonnement affiche `CampayPaymentModal` (existant)
- Admin peut changer via dashboard paramètre (persisté en base)

## Intégration avec l'existant
- `checkVendorAccess()` : ne change pas (lit `vendorSubscription` + `vendorPromoAccess`)
- `resolveVendorSubscriptionDisplay()` : ajoute `manual_pending`, `manual_rejected`
- `vendorSubscription` : inchangée, alimentée par validation admin
- Campay : aucun fichier supprimé, modale simplement non utilisée si provider=`manual`

## Sécurité
- Toutes mutations côté serveur (API routes)
- Vérification droits admin (`requireModuleApi('vendeurs')`)
- Vendeur ne peut JAMAIS activer son propre abonnement
- Protection double validation (contrainte unique, check status)
- Montant fixé côté serveur (config admin), jamais côté client

## Tests de validation obligatoires
1. Création compte vendeur → page abonnement
2. Ouverture modale 2 étapes
3. Copie numéro Mobile Money
4. Ouverture WhatsApp message prérempli
5. Soumission demande → statut "En attente"
6. Admin valide → abonnement actif (30j), dashboard débloqué
7. Bouton abonnement disparaît du dashboard vendeur
8. Admin refuse avec motif → vendeur notifié, peut refaire demande
9. Expiration auto 30j → bouton réapparaît
10. Accès promo admin → masque bouton tant que valide
11. Campay isolé : provider=`campay` → modale Campay fonctionne encore

## Fichiers à créer/modifier

### Nouveaux fichiers
1. `db/schema.ts` : ajouter table `manual_subscription_request`
2. `db/migrations/XXXX_manual_subscription_request.sql` : migration
3. `lib/manual-subscription.ts` : logique métier (créer demande, valider, refuser, config)
4. `app/api/vendor/subscription/manual/request/route.ts` : POST créer demande
5. `app/api/vendor/subscription/manual/status/route.ts` : GET statut demande vendeur
6. `app/api/admin/subscriptions/manual/route.ts` : GET liste, POST actions (validate/reject)
7. `app/_components/vendor/ManualPaymentModal.tsx` : nouvelle modale 2 étapes
8. `app/dashboard/admin/abonnements/manuels/page.tsx` : page admin demandes
9. `app/dashboard/admin/parametres/page.tsx` : ajouter config paiement (provider, numéros, montant, durée)

### Fichiers à modifier
1. `app/dashboard/vendeur/abonnement/page.tsx` : utiliser `ManualPaymentModal` si provider=`manual`, gérer statuts `manual_pending`/`manual_rejected`
2. `app/_components/vendor/vendor-overview.tsx` : ajouter CTA abonnement dynamique (selon accès)
3. `lib/vendor-subscription-display.ts` : ajouter kinds `manual_pending`, `manual_rejected`
4. `lib/vendor-access.ts` : inchangé (lit vendorSubscription + vendorPromoAccess)
5. `.env.example` : ajouter `VENDOR_PAYMENT_PROVIDER`, variables config manuelle

## Ordre d'implémentation
1. Migration DB + schema
2. Lib `manual-subscription.ts` (logique centrale)
3. API routes (vendor + admin)
4. Composant `ManualPaymentModal`
5. Intégration page abonnement vendeur
6. Page admin demandes
7. Config admin (paramètres)
8. Tests build + vérification manuelle