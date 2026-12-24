# Règles permanentes - GazPoints

## 0. Règle d'or — Skills d'abord

Avant d'écrire ou de modifier la moindre ligne de code :

1. **Analyser** la demande et repérer les domaines concernés.
2. **Identifier** les Agent Skills pertinentes avec la matrice du §3.
3. **Charger** chaque skill avec l'outil `skill` (ID exact) — ou en la citant `@skill-id` — **avant** de commencer le travail.
4. **Ne jamais ignorer** une skill pertinente déjà installée.
5. **Combiner** plusieurs skills dès que la tâche touche plusieurs domaines (ex. Next.js + Neon + UI + tests).
6. Si aucune skill ne correspond, l'indiquer explicitement et continuer avec les conventions du dépôt.

Une skill non chargée n'apporte aucune bonne pratique : la sélection est un prérequis, pas une option.

---

## 1. Les 10 règles obligatoires

1. Avant chaque tâche, analyser la demande et identifier les Skills pertinentes.
2. Charger les Skills appropriées **avant** de commencer le travail.
3. Ne jamais ignorer une Skill pertinente déjà installée.
4. Pour toute modification **Next.js / React / UI**, utiliser `vercel-react-best-practices`, `vercel-composition-patterns` et, si pertinent, `next-cache-components-adoption` / `next-cache-components-optimizer`.
5. Pour toute modification **Neon ou Drizzle**, utiliser `neon-postgres` et la famille `drizzle*` correspondante.
6. Pour les **corrections d'erreurs**, utiliser `debug`, puis `test` et `verification-before-completion`.
7. Pour les **interfaces**, utiliser `web-design-guidelines`, `ui-ux-pro-max`, `frontend-design`, `ui-styling`, `impeccable`, `design-system` (selon le besoin), `vercel-react-best-practices` et, pour la validation navigateur, `playwright-best-practices` / `webapp-testing`.
8. Pour les fonctionnalités **SEO**, utiliser `seo-audit` et `ai-seo`.
9. Pour les fonctionnalités **IA**, utiliser `ai-sdk`.
10. **Combiner plusieurs Skills** lorsque la tâche touche plusieurs domaines.

---

## 5. Critères de sortie d'une tâche

Une tâche n'est terminée que si :
- les skills pertinentes ont été chargées ;
- le code respecte les conventions ci-dessus ;
- `pnpm typecheck`, `pnpm lint` et les tests concernés passent (ou les échecs sont expliqués) ;
- `pnpm build` a été exécuté quand c'est pertinent ;
- les données, l'authentification et les fonctionnalités métier sont intactes ;
- le rapport final liste les changements, les tests et les risques restants.

---

## 6. Compétences disponibles (référence rapide)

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
- `drizzle-output-modes` — `--output text` vs `--output json`, contexte non-TTY.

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

## 6. Critères de sortie d'une tâche

Une tâche n'est terminée que si :
- les skills pertinentes ont été chargées ;
- le code respecte les conventions ci-dessus ;
- `pnpm typecheck`, `pnpm lint` et les tests concernés passent (ou les échecs sont expliqués) ;
- `pnpm build` a été exécuté quand c'est pertinent ;
- les données, l'authentification et les fonctionnalités métier sont intactes ;
- le rapport final liste les changements, les tests et les risques restants.

---

## 6. Compétences disponibles (référence rapide)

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
- `drizzle-output-modes` — `--output text` vs `--output json`, contexte non-TTY.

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

## 7. Archivage des rapports

Tous les rapports de vérification doivent être archivés dans `docs/reviews/` avec le format :
```markdown
# Review: Feature Name

## Summary
Overall assessment (approve / request changes / reject).

## Findings
### Critical
- Issue requiring fix before merge.

### High
- Significant improvement needed.

### Medium
- Should fix, not blocking.

### Low
- Nice to have.

## Checklist
- [ ] TypeScript clean
- [ ] ESLint clean
- [ ] Tests pass
- [ ] Manual verification done
- [ ] Documentation updated
```