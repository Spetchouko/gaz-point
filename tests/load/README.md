# Tests de charge GazPoints (k6)

## ⚠️ AVERTISSEMENT IMPORTANT

**NE JAMAIS exécuter ces tests contre l'environnement de production sans autorisation explicite.**

Ces tests sont conçus pour un **environnement de staging** isolé. Lancer des tests de charge sur la production pourrait :
- Rendre le site indisponible pour de vrais utilisateurs
- Générer des coûts Neon (egress) importants
- Perturber les paiements et réservations réelles

---

## Structure des fichiers

```
tests/load/
├── config/
│   └── k6.config.js            # Configuration globale, seuils, paliers
├── scenarios/
│   ├── all-scenarios.js        # Agrégation de tous les scénarios
│   ├── public-visitor.js       # Visiteur non connecté
│   ├── search.js               # Recherche de disponibilités
│   ├── client-dashboard.js     # Client connecté
│   ├── vendor-dashboard.js     # Vendeur connecté
│   ├── reservation.js          # Création de réservation (coûteuse)
│   ├── admin-dashboard.js      # Administrateur
│   └── auth-flow.js            # Authentification (inscription/connexion/OTP)
├── data/
│   └── test-users.json         # Comptes de test dédiés (fictifs)
└── README.md                   # Ce fichier
```

---

## Prérequis

1. **Node.js** et **k6** installés (https://k6.io/docs/getting-started/install/)
2. Un **environnement de staging** avec :
   - Base de données Neon distincte (branche ou copie des données de production)
   - Comptes de test créés (voir `data/test-users.json`)
   - Déploiement de l'application sur un serveur de staging (pas la production)
   - Service d'email factice (MailHog ou équivalent) pour éviter d'envoyer de vrais emails
   - Paiements simulés (sandbox)

---

## Comment lancer les tests

### 1. Configurer l'URL de base

Exporter l'URL du environnement de staging :

```bash
export BASE_URL="https://staging.gazpoints.com"
```

### 2. Lancer un scénario individuel

Exemple : test de recherche avec 150 utilisateurs virtuels pendant 5 minutes :

```bash
cd tests/load
k6 run scenarios/search.js
```

### 3. Lancer tous les scénarios (configuration globale)

```bash
cd tests/load
k6 run config/k6.config.js
```

### 4. Lancer un palier spécifique

Pour tester à 500 VU pendant 5 minutes sur le scénario recherche :

```bash
cd tests/load
k6 run -vus 500 -duration 5m scenarios/search.js
```

---

## Paliers de test recommandés

Exécuter les paliers dans l'ordre, en vérifiant la stabilité à chaque étape :

| Palier | VU | Durée | Objectif |
|--------|----|-------|----------|
| Montée 1 | 50 | 5 min | Baseline |
| Montée 2 | 100 | 5 min | Stabilité |
| Montée 3 | 250 | 5 min | Premiers goulots |
| Montée 4 | 500 | 5 min | Charge modérée |
| Montée 5 | 1 000 | 5 min | Charge élevée |
| Pic | 1 500-2 000 | 5 min | Stress maximal |
| Récupération | 0 | 5 min | Retour à la normale |

Exemple pour le palier 500 VU :

```bash
k6 run -vus 500 -duration 5m scenarios/search.js
```

---

## Types de tests supplémentaires

### Pic soudain (spike test)
Passer directement de 50 VU à 2 000 VU :

```bash
k6 run -vus 2000 -duration 2m scenarios/search.js
```

### Endurance
500 VU pendant 1 heure :

```bash
k6 run -vus 500 -duration 1h scenarios/search.js
```

### Stress (jusqu'à rupture)
Augmenter progressivement jusqu'à ce que le système cède :

```bash
k6 run -vus 2500 -duration 10m scenarios/search.js
```

---

## Métriques à surveiller

| Métrique | Seuil d'alerte | Où surveiller |
|----------|---------------|---------------|
| Temps de réponse p95 | > 2 000 ms | k6 output / Grafana |
| Temps de réponse p99 | > 5 000 ms | k6 output / Grafana |
| Taux d'erreur HTTP 5xx | > 5% | k6 output `http_req_failed` |
| Requêtes par seconde | < 10 RPS (anormal) | k6 output `http_reqs` |
| Requêtes Neon par seconde | > 50 req/s | Dashboard Neon |
| Egress Neon | > 5 Mo/s | Dashboard Neon billing |
| Cold starts Vercel | > 2s sur >10% requêtes | Logs Vercel |

---

## Nettoyage après les tests

**IMPORTANT** : Après chaque session de test sur le staging :

1. **Ne pas supprimer de données de production** — uniquement les données de test créées pendant le test
2. **Réinitialiser les comptes de test** : remettre `isActive = true`, `mustChangePassword = false`
3. **Vider les tables de test créées** : `reservation`, `disponibilite` (celles créées par les comptes de test), `manualSubscriptionRequest`
4. **Vérifier qu'aucune donnée de production n'a été modifiée**

---

## Limites connues

- Le `RateLimiter` côté serveur est in-memory (par instance serverless). En production distribuée, il peut être contourné en touchant différentes instances.
- Le cache serveur est in-memory (500 entrées, TTL 10s), pas partagé entre les fonctions serverless.
- Les images stockées en base64 dans la table `publicite` peuvent augmenter l'egress Neon significativement.

---

## Dépannage

| Problème | Cause probable | Solution |
|----------|---------------|----------|
| Taux d'erreur > 5% | Surcharge serveur | Réduire le nombre de VU, augmenter les paliers progressivement |
| p95 > 2s | Base de données lente, cold starts | Vérifier Neon, augmenter les ressources, optimiser les requêtes |
| Connexions refusées | Pool de connexions épuisé | Réduire le nombre de VU parallèles, augmenter les limites Neon |
| Erreurs 401/403 sur toutes les requêtes | Comptes de test non créés | Créer les comptes dans l'environnement de staging d'abord |
