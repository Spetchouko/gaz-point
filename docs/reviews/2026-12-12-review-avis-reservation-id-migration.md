# Review: Suppression point de vente 500 (avis.reservation_id)

## Summary
Request changes (sur un seul point, bloquant) : la cause racine est prouvée et le correctif est prêt et testé, mais la migration n'est pas encore appliquée sur Neon. La suppression de point de vente reste en échec 500 tant que l'application n'a pas lieu. Aucun commit de ma part ; les fichiers ont été suivis côté utilisateur dans le commit `2b81c59`.

**Cause racine prouvée :** le commit `36689e7` (« notation venteur », 7 déc. 2026) a ajouté `avis.reservationId` (+ index `avis_reservation_id_idx`, unique `avis_vendor_reservation_unique_idx`) à `db/schema.ts` sans aucun fichier de migration. Vérifié en lecture seule sur Neon : les colonnes réelles de `avis` sont `id, user_id, author_name, author_role, author_image, city, quote, status, created_at, updated_at, rating` — pas de `reservation_id` ; les index réels sont `avis_pkey, avis_status_created_idx, avis_user_id_idx, avis_user_id_unique_idx` (l'ancien unique « un avis par utilisateur » de la migration 0020 est toujours là). Toute requête joignant `avis.reservationId` échoue donc en 42703 : `DELETE /api/depot/[id]`, `DELETE /api/admin/points-de-vente/[id]`, `POST /api/rating/create` (notation vendeur).

## Findings
### Critical
- Migration `drizzle/0027_avis_reservation_id.sql` prête mais **non appliquée** : application sur Neon en attente d'autorisation explicite (règle projet : aucune modification de production sans validation). La fenêtre de question a été interrompue deux fois par des redémargements du serveur ; autorisation redemandée en texte clair dans le rapport de mission.

### High
- Même écart potentiel, non vérifié en direct (réseau Neon en timeout pendant le contrôle) : le commit `36689e7` a aussi remplacé l'unique `rating_user_point_unique_idx` par `rating_user_reservation_unique_idx` sur `point_de_vente_rating`, toujours sans migration. Si l'ancien unique existe encore en base, une deuxième notation du même utilisateur sur le même point de vente (réservations différentes) sera refusée. À vérifier en lecture seule (`pg_indexes` sur `point_de_vente_rating`), puis migration additive 0028 si confirmé.

### Medium
- `avisCountNum` est compté dans les deux routes DELETE de point de vente mais jamais utilisé dans la réponse ni dans les suppressions (les avis sont conservés volontairement). Sans danger une fois la colonne créée ; nettoyage facultatif hors périmètre.

### Low
- Aucune.

## Correctif préparé
- `drizzle/0027_avis_reservation_id.sql` : migration additive et idempotente dans le style de `0020` — `ADD COLUMN IF NOT EXISTS "reservation_id" text`, clé étrangère `avis_reservation_id_reservation_id_fkey` vers `reservation(id)` en cascade (garde `pg_constraint`), index simple et unique `(user_id, reservation_id)`, retrait de l'ancien `avis_user_id_unique_idx` remplacé par le schéma. Aucune ligne touchée, les avis existants gardent `reservation_id` à NULL.
- `__tests__/avis-reservation-id-migration-tests.ts` + scripts `test:avis-reservation-migration` et entrée dans la chaîne `pnpm test` : schéma, présence/contenu de la migration, caractère non destructif, consommateurs de la colonne intacts.
- Aucune modification de code applicatif : les trois routes consommaient déjà la colonne correctement.

## Checklist
- [x] TypeScript clean (aucun .ts applicatif modifié ; suite de test exécutée par tsx sans erreur. Le typecheck global garde ses échecs préexistants publicité, non relancé ici)
- [x] ESLint clean (fichier de test : 0 erreur, seul l'avertissement préexistant `.eslintignore`)
- [x] Tests pass (nouvelle suite 17/17, rouge avant correctif avec 7 échecs ; suite avis 14/14 ; `pnpm build` terminé avec le manifeste complet des routes)
- [ ] Manual verification done (en attente : appliquer 0027 sur Neon, redémarrer le serveur dev, retester la suppression du point de vente `7695aea6-a4d6-4125-b83e-ddb7d40877a7` dans le navigateur)
- [x] Documentation updated (présent rapport)
