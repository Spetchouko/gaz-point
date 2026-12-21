# Rapport de correction build - NEXT_PUBLIC_SITE_URL

## Problème
La commande `pnpm build` échouait avec les erreures suivantes :
- `Error occurred prerendering page "/politique-confidentialite"`
- `Error occurred prerendering page "/dashboard/parametres"`
- `Error occurred prerendering page "/services"`
- `Error occurred prerendering page "/dashboard/historique"`
- `Error occurred prerendering page "/_not-found"`

Erreur principale :
```
Error: NEXT_PUBLIC_SITE_URL ne doit pas être localhost en production. 
Définissez-la sur https://www.gazpoints.com
    at lib/site.ts:20
```

## Cause
Deux fichiers de variables d'environnement entraient en conflit :

1. **`.env`** : `NEXT_PUBLIC_SITE_URL=https://www.gazpoints.com` (correct)
2. **`.env.local`** : `NEXT_PUBLIC_SITE_URL=http://localhost:3000` (posait problème)

Dans Next.js, `.env.local` a priorité sur `.env` dans tous les environnements. Comme `.env.local` contenait `localhost`, la validation de production dans `lib/site.ts:20` échouait, même si `.env` avait la bonne valeur.

## Corrections apportées

1. **`.env.local`** (ligne 9) : Modifié `NEXT_PUBLIC_SITE_URL=http://localhost:3000` → `NEXT_PUBLIC_SITE_URL=https://www.gazpoints.com`

2. **`.env`** : Déjà correcte avec `NEXT_PUBLIC_SITE_URL=https://www.gazpoints.com` (aucune modification nécessaire)

## Pourquoi le build progressait partiellement
Le build atteignait l'étape `"✓ Compil successfully in 1715ms"` car Next.js lit `.env` pendant la compilation. Cependant, la phase de prerender utilise toujours les variables d'environnement résolues, et `.env.local` remplace `.env`, provoquant l'erreur de validation sur les pages.

## Pages maintenant pré-renderables
- `/politique-confidentialite`
- `/dashboard/parametres`
- `/services`
- `/dashboard/historique`
- `/_not-found`