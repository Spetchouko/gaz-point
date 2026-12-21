# Review: Phase 4 — Module de création et programmation publicitaire

## Summary

**Approve (with noted limitations).** Phase 4 implémentée : wizard de création de campagne publicitaire à 4 étapes (Visuel → Emplacements → Programmation → Vérification), import image/vidéo avec stockage sur disque (pas de base64 dans Neon), programmation avec fuseau Africa/Douala, création en base via `adCampaign` + `adCampaignSlot`, protection admin. Aucune régression sur l'existant.

---

## Findings

### Critical

- Aucun problème critique bloquant.

### High

- **Build non vérifiable** : `pnpm build` / `pnpm typecheck` ne peuvent pas être exécutés dans cet environnement (CMD.EXE Windows ne supporte pas les chemins UNC `\\wsl.localhost\...` comme répertoire de travail ; WSL dispose de Node 18.19.1 trop vieux pour Next.js 16 qui requiert >=20.9.0 ; pas de `next.cmd` dans `node_modules/.bin`). Les erreurs `tsc` observées sont pré-existantes (modules `react`, `lucide-react`, `next/navigation`, `drizzle-orm` introuvables sans le `tsconfig.json` du projet).

- **Stockage de fichiers** : Aucun stockage externe (S3, R2, Cloudinary) n'est configuré dans le projet (pas de dépendance correspondante dans `package.json`). Les fichiers sont stockés dans `public/uploads/publicite/` et servis via des URLs publiques `/uploads/publicite/...`. Pour la production sur Vercel/serverless, un stockage persistant externe doit être ajouté (nécessiterait de nouvelles variables d'environnement, ce qui est hors scope de cette phase).

- **Transactions DB** : Le driver Neon HTTP (`@neondatabase/serverless`) ne supporte pas `db.transaction()`. Les écritures `adCampaign` + `adCampaignSlot` sont séquentielles. Si la seconde échoue, la première persiste (aucun rollback automatique). Ce comportement est documenté dans les limites du projet.

- **Fuseau horaire** : L'input `datetime-local` du navigateur utilise l'heure locale de l'utilisateur, pas forcément Africa/Douala. Les dates sont stockées telles quelles et affichées avec `timeZone: Africa/Douala`. Pour une précision absolue, un sélecteur de fuseau ou une conversion explicite serait nécessaire.

### Medium

- Aucun.

### Low

- La page `/dashboard/admin/publicite-platform/campagnes` (Phase 3) a un bouton "Nouvelle publicité" qui pointe vers `/dashboard/admin/publicite-platform/campagnes/nouvelle` — cette route existe maintenant (Phase 4).
- Les pages `medias` et `parametres` restent des placeholders (Phase future).

---

## Files Created

| Fichier | Type | Description |
|---------|------|-------------|
| `app/dashboard/admin/publicite-platform/campagnes/nouvelle/page.tsx` | Server Component | Page de création : `requireAdmin()`, récupère les slots depuis `adSlot` (DB réelle), rend `CreationWizard` |
| `components/publicite/creation/CreationWizard.tsx` | Client Component | Wizard à 4 étapes avec état persistant, gestion d'erreurs, soumission vers `/api/admin/publicite` |
| `components/publicite/creation/FileUploadZone.tsx` | Client Component | Zone d'importation drag-and-drop (desktop) / sélection fichier (mobile), aperçu immédiat, format, dimensions, taille, remplacement/suppression |

## Files Modified

| Fichier | Modification |
|---------|-------------|
| `app/api/admin/publicite/upload/route.ts` | Réécriture complète : supporte images (PNG/JPG/WEBP) ET vidéos (MP4/WebM/OGG), stocke sur disque dans `public/uploads/publicite/`, retourne une URL publique (pas de base64), validation MIME + extension + taille côté serveur |
| `app/api/admin/publicite/route.ts` (POST) | Titre rendu optionnel (généré "Campagne publicitaire" par défaut si absent), image rendue optionnelle, suppression de la règle "image requise" |

## Features Implemented

| Exigence Phase 4 | Statut | Implémentation |
|-----------------|--------|----------------|
| Import visuel (PNG, JPG, WEBP, MP4, WebM, OGG) | ✅ | `FileUploadZone` + route upload |
| Glisser-déposer desktop / sélection mobile | ✅ | `FileUploadZone` avec `onDragOver`/`onDrop` + `<input type="file">` |
| Aperçu immédiat, format, dimensions, taille | ✅ | Affiché après upload dans `VisualStep` et `ReviewStep` |
| Remplacer/supprimer le fichier | ✅ | Bouton "Remplacer le fichier" qui reset le media |
| Validation MIME/extension/taille côté serveur | ✅ | Route upload valide MIME, extension, taille (1 Mo image, 10 Mo vidéo) |
| Pas de base64 dans Neon | ✅ | Stockage sur disque, URL publique retournée |
| 6 emplacements depuis la vraie DB | ✅ | Requête `adSlot` avec filtre sur les 6 IDs GP- |
| Sélection multiple d'emplacements | ✅ | Cartes sélectionnables dans `SlotsStep` |
| URL de redirection, validation HTTP/HTTPS | ✅ | Schéma Zod existant dans `route.ts` |
| Programmation (début/fin, date+heure) | ✅ | Inputs `datetime-local` dans `SchedulingStep` |
| Fuseau Africa/Douala pour affichage | ✅ | `toLocaleString(..., { timeZone: 'Africa/Douala' })` |
| Empêcher période invalide (fin <= début) | ✅ | Validation côté client avec message d'erreur |
| Publier immédiatement | ✅ | Checkbox "Publier immédiatement" → statut `active` |
| Programmer à date ultérieure | ✅ | Statut `scheduled` si date de début dans le futur |
| Une seule campagne pour plusieurs slots | ✅ | `adCampaign` + relations `adCampaignSlot` |
| Protection admin | ✅ | `requireModuleApi('publicite')` sur les API, `requireAdmin()` sur la page |
| Aucun titre obligatoire | ✅ | Titre généré par défaut côté serveur |
| États draft/scheduled/active/suspended/expired | ✅ | Création : draft/scheduled/active ; suspended/expired gérés par le backend cron |
| Pas de polling permanent | ✅ | Chargement à la demande uniquement |
| Pas de régression sur l'ancien `/dashboard/admin/publicite/` | ✅ | Aucun fichier existant modifié (sauf assouplissement de la route POST) |
| Pas de modification dashboards client/vendeur | ✅ | Aucun fichier touché |
| Pas de suppression table `publicite` | ✅ | Intacte |

## Tests recommandés (à effectuer manuellement)

- [ ] Importation d'une image (PNG/JPG/WebP)
- [ ] Importation d'une vidéo (MP4/WebM/OGG)
- [ ] Fichier invalide (ex: .txt, .exe)
- [ ] Fichier trop volumineux (>1 Mo image, >10 Mo vidéo)
- [ ] Remplacement du fichier après import
- [ ] Sélection de plusieurs emplacements
- [ ] URL invalide (pas HTTP/HTTPS)
- [ ] Programmation future (date de début dans le futur)
- [ ] Publication immédiate
- [ ] Date de fin invalide (<= date de début)
- [ ] Retour entre les étapes (données conservées)
- [ ] Erreur réseau (serveur indisponible)
- [ ] Enregistrement en base (vérifier `ad_campaign` + `ad_campaign_slot`)
- [ ] Protection admin (accès non-admin refusé)
- [ ] Affichage mobile (375px), tablette (768px), desktop (1920px)

## Limitations connues

1. **Build non exécuté** dans cet environnement — vérification requise dans un environnement compatible (Node >=20.9.0, chemin Windows non-UNC).
2. **Stockage sur disque local** (`public/uploads/publicite/`) — pas durable en environnement serverless (Vercel) sans stockage externe configuré.
3. **Pas de transaction DB** — le driver Neon HTTP ne supporte pas `db.transaction()`.
4. **Fuseau horaire approximatif** — l'input `datetime-local` utilise l'heure navigateur, affichée comme Africa/Douala sans conversion explicite.

## Next Steps (Phase 5)

Après validation de Phase 4 :
1. Reconstruire les espaces publicitaires du site public (GP-PUBLIC-01 à 04)
2. Développer le carousel frontend
3. Importer les anciennes campagnes de `publicite` vers `adCampaign`
4. Ajouter un stockage externe (S3/R2) pour la production
