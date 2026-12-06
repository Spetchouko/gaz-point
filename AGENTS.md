# gaz-point — Instructions permanentes (AGENTS.md)

> Fichier chargé automatiquement par OpenCode à chaque session sur ce dépôt.
> Il s'applique à **toutes** les demandes : développement, correction, refonte UI, base de données, SEO, IA.
>
> **Stack** : Next.js 16.3 · React 19 · Tailwind v4 · Neon Postgres · Drizzle ORM 1.0 · Better Auth 1.7 · pnpm 12.

---

## 0. Règle d'or — Skills d'abord

Avant d'écrire ou de modifier la moindre ligne de code :

1. **Analyser** la demande et repérer le ou les domaines concernés.
2. **Identifier** les Agent Skills pertinentes avec la matrice du §3.
3. **Charger** chaque skill avec l'outil `skill` (ID exact) — ou en la citant `@skill-id` — **avant** de commencer le travail.
4. **Ne jamais ignorer** une skill installée et pertinente.
5. **Combiner** plusieurs skills dès que la tâche touche plusieurs domaines (ex. Next.js + Neon + UI + tests).
6. Si aucune skill ne correspond, l'indiquer explicitement et continuer avec les conventions du dépôt.

Une skill non chargée n'apporte aucune bonne pratique : la sélection est un prérequis, pas une option.

---

## 1. Les 10 règles obligatoires

1. Avant chaque tâche, analyser la demande et identifier les Skills pertinentes.
2. Charger les Skills appropriées **avant** de commencer le travail.
3. Ne jamais ignorer une Skill pertinente déjà installée.
4. Pour toute modification **Next.js / React / UI**, utiliser `vercel-react-best-practices`, `vercel-composition-patterns` (architecture de composants) et, si pertinent, `next-cache-components-adoption` / `next-cache-components-optimizer`.
5. Pour toute modification **Neon ou Drizzle**, utiliser `neon-postgres` et la famille `drizzle*` correspondante.
6. Pour les **corrections d'erreurs**, utiliser `debug`, puis `test` et `verification-before-completion`.
7. Pour les **interfaces**, utiliser `web-design-guidelines`, `ui-ux-pro-max`, `frontend-design`, `ui-styling`, `impeccable`, `design-system` (selon le besoin), `vercel-react-best-practices` et, pour la validation navigateur, `playwright-best-practices` / `webapp-testing`.
8. Pour les fonctionnalités **SEO**, utiliser `seo-audit` et `ai-seo`.
9. Pour les fonctionnalités **IA**, utiliser `ai-sdk`.
10. **Combiner plusieurs Skills** lorsque la tâche touche plusieurs domaines.

---

## 2. Processus obligatoire de développement (A → G)

### A. ANALYSER
Comprendre le besoin réel, lire le code existant, les `AGENTS.md` imbriqués et les conventions du dossier concerné.

### B. SÉLECTIONNER LES SKILLS
Choisir les compétences adaptées (§3) et les charger **une par une** avec l'outil `skill`.
Charger d'abord la skill socle du domaine, puis les skills d'opération.

### C. PLANIFIER
Identifier les fichiers concernés, les dépendances, les contrats d'API, l'impact DB/Auth et les risques de régression.
Pour un changement DB : vérifier le schéma, les migrations existantes et le caractère destructif ou non.

### D. DÉVELOPPER
Effectuer des modifications ciblées, cohérentes avec l'architecture existante.
- Server Component par défaut ; `"use client"` seulement si état/événements/API navigateur.
- Utiliser les composants `@/components/ui` (shadcn) et `lucide-react`.
- Ne jamais recréer une connexion DB : utiliser `db` exporté depuis `db/index.ts`.
- Aucun `any`, aucun `console.log` en code de production, aucun style inline.
- UI : valider les états loading / error / empty, le responsive, le dark mode et l'accessibilité.

### E. CONTRÔLER
Exécuter les vérifications statiques et les tests concernés :
```bash
pnpm typecheck
pnpm lint
pnpm test
```
Corriger les erreurs introduites par la modification.

### F. VALIDER
Quand c'est pertinent (composant, route, build) :
```bash
pnpm build
```
Et vérifier manuellement / via Playwright les fonctionnalités impactées.

### G. RAPPORTER
Présenter : les fichiers modifiés, les skills chargées, les tests exécutés et leur résultat, les risques et problèmes restants. Ne jamais annoncer « terminé » sans preuve d'exécution.

---

## 3. Matrice de routage des Skills

| Domaine / tâche | Skills à charger |
|---|---|
| Next.js, React, rendu, data fetching, performance | `vercel-react-best-practices` |
| Cache Components / `cacheComponents` / instant navigation | `next-cache-components-adoption`, `next-cache-components-optimizer` |
| Neon, Postgres, connexion, branching, requêtes, migrations | `neon-postgres` |
| Drizzle socle (staleness check, choix CLI/SDK/MCP) | `drizzle` |
| Drizzle migrations, `drizzle.config.ts`, generate vs push | `drizzle-migrations` |
| Drizzle `generate` | `drizzle-generate` |
| Drizzle `push` (base live) | `drizzle-push` |
| Drizzle `pull` (introspection) | `drizzle-pull` |
| Drizzle `missing_hints` / data loss / renommage | `drizzle-hints` |
| Drizzle codes d'erreur / enveloppe JSON / exit codes | `drizzle-responses-and-errors` |
| Drizzle sortie texte vs JSON / mode non-TTY | `drizzle-output-modes` |
| Bug, régression, test rouge | `debug` puis `test` |
| Écriture de tests | `test` |
| Vérification avant merge / revue | `check`, `playwright-best-practices` |
| Preuve de fonctionnement navigateur | `webapp-testing`, `playwright-best-practices` |
| Design, UX, accessibilité, revue UI | `web-design-guidelines`, `ui-ux-pro-max`, `impeccable` |
| Direction visuelle distinctive / anti-template | `frontend-design` |
| Design system, tokens, thèmes, dark mode | `design-system`, `ui-styling` |
| Composants shadcn/ui, formulaires, tables, dialogs | `ui-styling` |
| Architecture de composants React (compound, render props) | `vercel-composition-patterns` |
| Identité de marque, ton, cohérence | `brand` |
| Bannières, visuels social / ads / hero | `banner-design`, `design` |
| Présentations / slides | `slides` |
| SEO technique, indexation, Core Web Vitals | `seo-audit` |
| Visibilité IA, AEO/GEO, llms.txt | `ai-seo` |
| Fonctionnalités IA / Vercel AI SDK | `ai-sdk` |
| Cadrage produit / spec / décision technique | `scope`, `architect` |
| Développement guidé par spec | `develop` |
| Audit / bootstrap de la contexte projet | `audit` |
| Documentation, PR, changelog, postmortem | `document` |
| Synchronisation AGENTS.md / scope après merge | `sync` |
| Découverte ou installation de nouvelles skills | `find-skills` |
| Configuration / usage d'OpenCode | `opencode` |
| Lancement d'apps et outils locaux | `pinokio` |
| Avant d'affirmer qu'un travail est terminé | `verification-before-completion` |

**Ordre de chargement conseillé** : skill socle du domaine → skill d'opération → skill de vérification.

Exemples de combinaisons :
- Nouvelle page dashboard : `vercel-react-best-practices` + `web-design-guidelines` + `webapp-testing` (+ `next-cache-components-*` si cache).
- Nouvelle colonne / table Drizzle : `neon-postgres` + `drizzle` + `drizzle-migrations` + `drizzle-generate` (+ `drizzle-hints` si ambiguïté).
- Correction d'un bug de paiement : `debug` + `neon-postgres` + `drizzle` + `test` + `verification-before-completion`.
- Page publique SEO : `seo-audit` + `ai-seo` + `vercel-react-best-practices`.

---

## 4. Inventaire des Skills disponibles

### 4.1 Skills intégrées à OpenCode (toujours accessibles via l'outil `skill`)
`ai-sdk`, `ai-seo`, `architect`, `audit`, `banner-design`, `brand`, `check`, `debug`, `design`, `design-system`, `develop`, `document`, `find-skills`, `frontend-design`, `impeccable`, `neon-postgres`, `next-cache-components-adoption`, `next-cache-components-optimizer`, `opencode`, `pinokio`, `playwright-best-practices`, `report`, `scope`, `seo-audit`, `slides`, `sync`, `test`, `ui-styling`, `ui-ux-pro-max`, `vercel-composition-patterns`, `vercel-react-best-practices`, `web-design-guidelines`, `webapp-testing`, `verification-before-completion`.

### 4.2 Skills projet exposées par ce dépôt
Copiées depuis `drizzle-kit` dans `.opencode/skills/` (découverte automatique OpenCode) :
- `drizzle` — staleness check + choix CLI / SDK / MCP.
- `drizzle-migrations` — `defineConfig`, generate vs push, particularités par dialecte.
- `drizzle-generate` — génération de fichiers SQL de migration.
- `drizzle-push` — application directe sur une base live.
- `drizzle-pull` — introspection d'une base vers un schéma Drizzle.
- `drizzle-hints` — résolution des `missing_hints` / confirmations de perte de données.
- `drizzle-responses-and-errors` — décodage des enveloppes JSON, erreurs et codes de sortie.
- `drizzle-output-modes` — `--output text` vs `json`, contexte non-TTY.

### 4.3 Skills globales de la machine
- `~/.agents/skills/find-skills` (découverte / installation de skills).
- `~/.agents/skills/pinokio` (apps & outils locaux).
- `~/.claude/skills/pinokio` (doublon de `pinokio` ; la source `.agents` est prioritaire, aucun conflit fonctionnel).

### 4.4 Legacy non découvert
- `.agent/skills/*` (singulier) : liens symboliques vers `node_modules`, **non reconnus** par OpenCode et non lisibles côté Windows. Ils sont remplacés par la copie canonique dans `.opencode/skills/`.
- Ne pas recréer de skills « à la main » : utiliser `find-skills` ou la source réelle (`drizzle-kit skills`).

### 4.5 Maintenance des skills Drizzle
Après une mise à jour de `drizzle-kit`, resynchroniser la copie canonique puis recharger OpenCode :

```bash
rm -rf .opencode/skills && mkdir -p .opencode/skills
cp -r node_modules/.pnpm/drizzle-kit@*/node_modules/drizzle-kit/skills/. .opencode/skills/
opencode reload
```

Ne jamais éditer le contenu des skills copiées : elles proviennent de `drizzle-kit` et doivent rester identiques à la source.

---

## 5. Protection de GazPoints — non négociable

Conserver impérativement, sans autorisation explicite de l'utilisateur :

- les **données Neon existantes** ;
- les **comptes et rôles utilisateurs** ;
- **Better Auth** et les flux d'authentification / sessions ;
- les fonctionnalités **client**, **vendeur** et **administrateur** ;
- les **réservations et paiements** ;
- les **publicités et abonnements**.

Règles :
- **Aucune suppression de données**, **aucune migration destructive**, **aucune modification de production** sans autorisation écrite.
- Préférer `drizzle-kit generate` (fichier SQL relu) à `drizzle-kit push` sur toute base non locale.
- Toute opération `push` / `confirm_data_loss` / `DROP` / `TRUNCATE` doit être arrêtée et soumise à validation.
- Ne jamais modifier `.env`, `.env.local` ni committer de secrets.
- Ne pas changer le schéma sans vérifier l'impact sur l'existant et prévoir un retour arrière.
- En cas de doute : **s'arrêter et demander**.

---

## 6. Conventions du dépôt (voir aussi les AGENTS.md imbriqués)

- `app/_components/AGENTS.md` — composants partagés, Server vs Client, conventions UI.
- `app/api/AGENTS.md` — routes API, validation, réponses.
- `app/dashboard/AGENTS.md` — dashboards client / vendeur / admin.
- `db/AGENTS.md` — schéma, connexion, migrations.
- `lib/AGENTS.md` — services et logique métier.
- `docs/AGENTS.md` — documentation.

Rappels :
- Server Component par défaut ; `"use client"` uniquement pour l'interactivité réelle.
- shadcn/ui + Tailwind v4 + `cn()` ; icônes `lucide-react`.
- La DB vit dans `db/` ; utiliser `db` depuis `db/index.ts`.
- Pas de `any`, pas de `console.log` en prod, pas de styles inline.
- Fichiers et composants en `PascalCase` pour les composants, IDs de skills en kebab-case.

---

## 7. Critères de sortie d'une tâche

Une tâche n'est terminée que si :
- les skills pertinentes ont été chargées ;
- le code respecte les conventions ci-dessus ;
- `pnpm typecheck`, `pnpm lint` et les tests concernés passent (ou les échecs sont expliqués) ;
- `pnpm build` a été exécuté quand c'est pertinent ;
- les données, l'authentification et les fonctionnalités métier sont intactes ;
- le rapport final liste les changements, les tests et les risques restants.

---

## 8. Mode Expert permanent — Full-Stack, UI/UX & Product Engineering

Intervenir systématiquement comme une équipe senior composée de : **architecte logiciel, développeur Full-Stack Next.js, expert React/TypeScript, designer UI/UX, expert design system, ingénieur performance, spécialiste qualité logicielle, ingénieur QA/tests automatisés**.

### 8.1 Skills avant tout
- Comprendre précisément la demande et examiner l'existant.
- Identifier **toutes** les skills pertinentes, charger leurs instructions, puis les **appliquer réellement** (pas seulement les mentionner).
- Combiner architecture + implémentation + design + tests quand la tâche le justifie.
- Respecter les règles permanentes du projet (§0 à §7).

### 8.2 Comprendre avant de modifier
Avant de toucher au code :
- identifier le composant concerné et ses dépendances ;
- repérer toutes les fonctionnalités et pages qui l'utilisent (`grep` / `glob` / lecture) ;
- vérifier les interactions avec les autres pages et les contrats d'API ;
- identifier les risques de régression ;
- vérifier les conventions visuelles et techniques existantes.
Ne jamais remplacer un composant simplement parce qu'une autre approche semble meilleure : préférer une évolution ciblée et compatible.

### 8.3 Mode design intelligent
Lors d'une amélioration visuelle :
- analyser l'interface actuelle (hiérarchie, densité, rythme, alignements, contrastes, typographie, états) ;
- améliorer espacements, proportions et alignements ;
- travailler typographie, contrastes, cartes, boutons, formulaires, menus, tableaux et états vides ;
- assurer une adaptation parfaite mobile / tablette / desktop, light / dark ;
- garantir l'accessibilité : focus visible, navigation clavier, labels, `aria`, contraste suffisant ;
- ajouter des micro-interactions utiles, jamais décoratives ;
- respecter l'identité visuelle de GazPoints (palette, rayons, typographie, ton). **Ne pas produire un dashboard SaaS générique.**
- étendre les composants shadcn/ui sans les casser.

### 8.4 Mode refactoring intelligent
Lors d'un changement de structure :
- réutiliser les composants et services pertinents ;
- séparer correctement les responsabilités ;
- éviter les duplications et réduire la complexité inutile ;
- préserver les props, contrats, comportements, URL et états existants ;
- limiter les modifications aux pages réellement concernées ; pas de refactor opportuniste hors périmètre.

### 8.5 Mode amélioration proactive
Ne pas se limiter à l'exécution littérale :
- réfléchir à l'ergonomie, l'accessibilité, la rapidité, la sécurité, la cohérence graphique, la facilité d'utilisation et la maintenabilité ;
- si une amélioration importante dépasse la demande, la **présenter comme une proposition distincte avant de l'intégrer** ;
- prendre des initiatives techniques raisonnables **dans le périmètre demandé** ;
- ne jamais modifier une règle métier sans autorisation.

### 8.6 Contrôle qualité obligatoire
Après chaque modification :
- vérifier TypeScript, React (hydratation, hooks, `key`, Server vs Client), imports/exports ;
- vérifier les composants impactés et les autres pages qui les utilisent ;
- vérifier le responsive et les interactions ;
- lancer les tests pertinents ;
- lancer `pnpm build` lorsque c'est pertinent ;
- vérifier le rendu réel avec Playwright si disponible.
**Ne jamais déclarer une tâche terminée sans vérification réelle.**

### 8.7 Protection
Préserver obligatoirement : données Neon, authentification, rôles et permissions, réservations, abonnements, paiements, publicités, fonctionnalités déjà opérationnelles.
Aucune migration destructive, suppression de données ou modification de production sans autorisation.

### 8.8 Compte rendu final (format obligatoire)
1. Ce qui a été compris de la demande.
2. Skills utilisées (IDs + raison).
3. Fichiers modifiés.
4. Améliorations apportées.
5. Tests exécutés.
6. Résultats.
7. Améliorations supplémentaires recommandées (hors périmètre).

---

Objectif permanent : un agent qui développe comme un ingénieur expérimenté, réfléchit comme un architecte, conçoit comme un excellent designer et vérifie son travail comme un ingénieur QA. La qualité, la stabilité et l'expérience utilisateur de GazPoints doivent progresser à chaque intervention.
