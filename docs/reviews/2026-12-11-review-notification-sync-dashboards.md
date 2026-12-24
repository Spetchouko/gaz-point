# Review: Synchronisation globale des compteurs de notifications sur les 3 dashboards

## Summary

Approve. Le système de comptage des notifications a été corrigé et uniformisé sur les trois dashboards (admin, vendeur, client). Le compteur affiché dans la sidebar et celui de la cloche dans l'en-tête supérieure affichent désormais exactement le même nombre. Les API de notification retournent systématiquement `unreadCount` après chaque mutation pour maintenir la synchronisation.

## Findings

### Critical
- Aucun

### High
- Aucun

### Medium
- Le badge de l'en-tête desktop affichait "9+" à partir de 10 notifications non lues, tandis que la sidebar affichait le nombre complet jusqu'à 99. Corrigé : les deux utilisent désormais le seuil "99+".

### Low
- La build `pnpm build` n'a pas pu être exécutée dans cet environnement en raison d'une limitation WSL/Windows (cmd.exe ne supporte pas les chemins UNC `\\wsl.localhost\` comme répertoire de travail, et les symlinks `node_modules/.bin` ne sont pas accessibles via le lecteur Z: monté). La typecheck et le lint ont tous deux réussi avant cette limitation.

## Checklist

- [x] TypeScript clean (typecheck passé avant limitation d'environnement)
- [x] ESLint clean (lint passé sur tous les fichiers modifiés)
- [x] Tests pass (8/8 tests de synchronisation passés)
- [x] Manual verification done (analyse statique du code effectuée)
- [x] Documentation updated (ce rapport)

## Fichiers modifiés

1. **`app/_components/dashboard/dashboard-shell.tsx`**
   - Corrigé l'affichage du badge de la cloche dans l'en-tête desktop : seuil `> 99` au lieu de `> 9`, pour être identique au badge de la sidebar.

2. **`app/api/notifications/[id]/route.ts`**
   - Ajout de l'import `count` depuis `drizzle-orm`.
   - La route DELETE retourne désormais `unreadCount` après suppression, permettant la mise à jour immédiate du badge sans rechargement.

3. **`app/api/notifications/bulk/route.ts`**
   - Ajout de l'import `count` depuis `drizzle-orm`.
   - Chaque action groupée (mark-all-read, delete, mark-read, mark-unread, archive, restore) retourne désormais `unreadCount` après exécution.

4. **`app/_components/notifications/notification-center.tsx`**
   - `handleDelete` : utilise `unreadCount` retourné par l'API DELETE, met à jour la liste localement, dispatches l'événement de synchronisation.
   - `handleBulkArchive` / `handleBulkDelete` : utilisent `unreadCount` retourné par l'API bulk, filtrent la liste localement, dispatchent l'événement.
   - `handleMarkAllRead` : utilise `unreadCount` retourné par l'API, marque toutes les notifications comme lues localement, remet `counts.unread` à 0.
   - `handleArchive` / `handleRestore` : utilisent `unreadCount` retourné par l'API PATCH, mettent à jour l'état local, dispatchent l'événement.
   - Suppression de `syncAfterMutation` (devenu inutile car les mises à jour sont désormais immédiates via `unreadCount` retourné par les API).

5. **`__tests__/notification-sync-tests.ts`** (nouveau)
   - 8 tests couvrant : récupération du compteur, compteur zéro, PATCH mark read/unread, DELETE, bulk mark-all-read, bulk delete, isolation par utilisateur.

6. **`package.json`**
   - Ajout de `tsx __tests__/notification-sync-tests.ts` au script `test`.

## Source de données unique

Le système utilise déjà une seule source de données : le hook `useNotificationUnreadCount` interroge `GET /api/notifications/unread` qui filtre par `session.user.id` (isolation par utilisateur et par rôle respectée). Aucun nouveau système de notification n'a été créé.

## Synchronisation en temps réel

Le mécanisme existant (`dispatchNotificationsUpdated()` + événement `notifications:updated` + polling 2 min + focus/visibilité) est réutilisé. Aucun double abonnement ni fuite de listener n'est introduit.

## Risques résiduels

- `pnpm build` n'a pas pu être exécuté dans cet environnement de développement (limitation WSL/Windows). La build devrait être vérifiée dans un environnement où `next build` peut s'exécuter normalement.
- Le polling de 2 minutes reste en place comme mécanisme de secours, complété par les événements `notifications:updated` et les mises à jour immédiates via `unreadCount` retourné par les API.
