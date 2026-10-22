# L06 — Structure du dépôt Git

| | |
|---|---|
| Responsable | Agent 1 — Architecte |
| Relecteurs | Orchestrateur, Cybersécurité |
| Statut | Version 1 — proposition |
| Date | 2026-10-22 |

Légende : **[Vérifié]**, **[Non vérifié]**, **[Hypothèse]**, **[Recommandation]**, **[Décision à prendre par le propriétaire]**.

Hypothèse de départ : stack recommandée dans L01 (React/Vite, Netlify Functions TypeScript, Kysely + migrations SQL, Better Auth, Zod) et option B′ de L02. Si une autre option est retenue, seuls `db/` et `server/db/` changent.

---

## 1. Principes

1. **Un seul dépôt** (« monorepo ») avec **npm workspaces** : le frontend, le backend et les paquets partagés vivent ensemble et se mettent à jour dans la même pull request. *Workspace : sous-projet avec son propre `package.json`, dont les dépendances sont installées une seule fois à la racine.*
2. **Un dossier = un agent propriétaire.** Les autres agents proposent leurs changements via l'orchestrateur ou une revue ; ils ne modifient pas directement.
3. **Les fichiers transverses** (configuration racine, CI, `netlify.toml`) ont un propriétaire unique (Architecte) et une relecture Cyber obligatoire.
4. **Aucune donnée réelle, aucun secret** dans le dépôt, jamais.

---

## 2. Arborescence proposée

```text
RaynoxPlanning/
├── apps/
│   └── web/                      # Frontend React (SPA)
│       ├── src/
│       │   ├── app/              # routes, mise en page, fournisseurs (TanStack Query…)
│       │   ├── features/         # planning-week, planning-day, absences, admin…
│       │   ├── components/       # composants UI réutilisables
│       │   ├── lib/              # client API typé, formatage des heures
│       │   └── styles/
│       ├── public/
│       ├── index.html
│       ├── vite.config.ts
│       └── package.json
├── packages/
│   ├── domain/                   # Règles métier PURES (durées, pauses, repos 11 h, semaines ISO)
│   │   ├── src/
│   │   └── test/                 # tests unitaires en tableaux de cas
│   └── contracts/                # Schémas Zod + types de l'API (requêtes, réponses, codes d'erreur)
│       └── src/
├── server/                       # Code backend (testable sans Netlify)
│   ├── src/
│   │   ├── app.ts                # routeur Hono, enchaînement validation → authn → authz
│   │   ├── routes/               # lecture/écriture HTTP, aucune règle métier
│   │   ├── services/             # cas d'usage (sauvegarder un brouillon, publier, dupliquer)
│   │   ├── policies/             # autorisations (rôle × rayon × état)
│   │   ├── repositories/         # requêtes SQL (Kysely)
│   │   ├── auth/                 # configuration Better Auth
│   │   ├── db/                   # pool de connexions, types générés de la base
│   │   └── observability/        # journalisation sans données sensibles, journal d'audit
│   └── test/
│       └── integration/          # tests API contre une vraie base PostgreSQL jetable
├── netlify/
│   └── functions/
│       └── api.mts               # point d'entrée unique, très mince : délègue à server/src/app.ts
├── db/
│   ├── migrations/               # 0001_xxx.sql, 0002_xxx.sql … (SQL pur, jamais modifiées une fois en prod)
│   ├── roles/                    # création des rôles PostgreSQL et des droits (raynox_app, raynox_backup)
│   ├── seeds/                    # données FICTIVES uniquement (dev, staging, tests)
│   └── README.md                 # comment appliquer, comment revenir en arrière
├── scripts/
│   ├── backup/                   # sauvegarde logique chiffrée, test de restauration
│   └── checks/                   # contrôles CI (absence de secrets dans dist/, envPrefix Vite…)
├── tests/
│   └── e2e/                      # Playwright : parcours réels, ordinateur + mobile
├── docs/
│   ├── conception/               # livrables de conception (existant)
│   ├── adr/                      # « Architecture Decision Records » : 1 fichier par décision technique
│   └── admin/                    # guides d'administration du propriétaire (Agent 7)
├── .github/
│   ├── workflows/                # CI : lint, types, tests, gitleaks, audit, migrations, sauvegarde
│   ├── dependabot.yml
│   ├── CODEOWNERS
│   └── pull_request_template.md
├── .env.example                  # valeurs FICTIVES uniquement
├── .gitignore
├── .gitattributes
├── .gitleaks.toml
├── .nvmrc                        # version de Node fixée
├── netlify.toml                  # build, dossier des fonctions, en-têtes de sécurité, redirections
├── package.json                  # racine : workspaces, scripts communs
├── package-lock.json             # versions exactes, commité
├── tsconfig.base.json
├── eslint.config.js
├── .prettierrc
└── README.md
```

*ADR (Architecture Decision Record) : court document « contexte → décision → conséquences », pour se souvenir dans un an **pourquoi** on a choisi telle solution.*

Remarques :
- **Si Netlify Database (option A) était retenue**, ses migrations automatiques lisent `netlify/database/migrations/` [Vérifié : https://docs.netlify.com/build/data-and-storage/netlify-database/migrations/]. On déplacerait alors `db/migrations/` à cet endroit (même format `<numéro>_<slug>.sql`). Avec B′, on **évite** ce dossier pour ne pas déclencher le système de Netlify.
- `netlify/functions/api.mts` reste minuscule : toute la logique est dans `server/`, testable par Vitest sans Netlify.
- Les tests **unitaires** sont à côté du code qu'ils testent ; les tests **d'intégration** et **e2e** sont dans des dossiers dédiés (QA).

---

## 3. Propriétaires et relecteurs par dossier

| Chemin | Propriétaire principal | Relecteurs | Remarque |
|---|---|---|---|
| `apps/web/` | Frontend (2) | QA, Backend (pour l'usage de l'API), Cyber (bundle, stockage local) | |
| `packages/domain/` | Backend (3) | QA (cas limites), Frontend, Architecte | Règles horaires : toute modification exige un test |
| `packages/contracts/` | Backend (3) | Frontend, Cyber, Architecte | Reflète `docs/conception/contrats-api.md` |
| `server/src/` (hors `policies/`, `auth/`) | Backend (3) | Cyber, BDD, Architecte | |
| `server/src/policies/`, `server/src/auth/` | Backend (3) | **Cyber (relecture obligatoire)**, QA | Implémente L04 (matrice d'autorisations) |
| `server/test/integration/` | QA (6) | Backend | |
| `netlify/functions/` | Backend (3) | Architecte, Cyber | |
| `db/migrations/`, `db/roles/` | BDD (4) | **Cyber (obligatoire pour `roles/`)**, Backend | Une migration appliquée en prod n'est jamais modifiée |
| `db/seeds/` | BDD (4) | Cyber (vérifier qu'aucune donnée n'est réelle), QA | |
| `scripts/backup/` | BDD (4) | Cyber, Documentation | |
| `scripts/checks/` | Architecte (1) | Cyber | |
| `tests/e2e/` | QA (6) | Frontend | |
| `docs/conception/` | selon `00-cadrage.md` §5 | — | |
| `docs/adr/` | Architecte (1) | Orchestrateur | |
| `docs/admin/` | Documentation (7) | Cyber, BDD, Architecte | |
| `.github/`, `netlify.toml`, configs racine, `.env.example`, `.gitignore`, `.gitleaks.toml` | Architecte (1) | **Cyber (obligatoire)**, Orchestrateur | Fichiers à fort impact sécurité |

**[Recommandation]** Traduire ce tableau en fichier `.github/CODEOWNERS` le jour où le dépôt est sur GitHub, pour que les pull requests demandent automatiquement la bonne revue. Comme tous les agents agissent via le même compte, CODEOWNERS servira surtout de **liste de contrôle** pour l'orchestrateur et le propriétaire [Hypothèse].

---

## 4. Variables d'environnement

### 4.1 La règle

- **[Vérifié]** Vite n'expose au code navigateur que les variables préfixées `VITE_` ; elles sont **intégrées en clair** dans le bundle ; la documentation de Vite déconseille d'y mettre des secrets ; le préfixe est modifiable via l'option `envPrefix` ; les fichiers `*.local` sont destinés aux valeurs locales sensibles — https://vite.dev/guide/env-and-mode (consulté le 2026-10-22).
- **Règle : jamais de secret dans une variable `VITE_*`.** Tout ce qui commence par `VITE_` doit être considéré comme **affiché publiquement**.
- **Garde-fou** : un contrôle CI (`scripts/checks/`) vérifie que `envPrefix` n'est pas modifié dans `vite.config.ts` (un `envPrefix: ''` exposerait toutes les variables) et cherche dans `dist/` des motifs de secrets (`postgres://`, `postgresql://`, noms de variables serveur).

### 4.2 Inventaire initial

| Variable | Public / Secret | Où | Contextes |
|---|---|---|---|
| `VITE_APP_ENV` | Public | Bundle | `local` / `preview` / `production` (affiche un bandeau « environnement de test ») |
| `VITE_API_BASE_URL` | Public | Bundle | `/api` (même origine) |
| `APP_ENV` | Non secret, serveur | Fonctions | Vérifié contre le marqueur d'environnement de la base au démarrage (L01 §6.1) |
| `DATABASE_URL` | **Secret** | Fonctions (scope Functions, marqué secret) | Valeur **différente** par contexte : production → base prod (compte `raynox_app`, pooler) ; deploy previews → base staging fictive |
| `DATABASE_URL_MIGRATIONS` | **Secret** | **Pas dans Netlify** : secret GitHub Actions (environnement protégé) + `.env` local | Compte propriétaire du schéma, connexion directe |
| `DATABASE_URL_BACKUP` | **Secret** | Secret GitHub Actions | Compte `raynox_backup` en lecture seule |
| `BACKUP_ENCRYPTION_PUBLIC_KEY` | Non secret mais sensible (intégrité) | Secret GitHub Actions | La clé privée **n'est jamais** dans GitHub ni Netlify |
| `BETTER_AUTH_SECRET` | **Secret** | Fonctions | Différent par contexte ; régénéré en cas de fuite (déconnecte tout le monde) |
| `BETTER_AUTH_URL` | Non secret | Fonctions | URL publique du site par contexte |
| `EMAIL_API_KEY` | **Secret** | Fonctions | Plus tard, si réinitialisation par e-mail |

### 4.3 `.env.example` proposé (valeurs fictives, ne ressemblant à aucun vrai secret)

```dotenv
# ---------- PUBLIC (intégré au bundle navigateur) ----------
# Tout ce qui commence par VITE_ est visible par n'importe qui. JAMAIS de secret ici.
VITE_APP_ENV=local
VITE_API_BASE_URL=/api

# ---------- SERVEUR UNIQUEMENT (fonctions, scripts) ----------
APP_ENV=local
# Base locale de développement, données fictives uniquement
DATABASE_URL=postgres://raynox_app:CHANGE_ME@localhost:5432/raynox_dev
DATABASE_URL_MIGRATIONS=postgres://raynox_owner:CHANGE_ME@localhost:5432/raynox_dev
BETTER_AUTH_SECRET=CHANGE_ME
BETTER_AUTH_URL=http://localhost:8888
```

Le vrai fichier `.env` (non commité) est créé par copie de `.env.example`. **[Recommandation]** Netlify CLI peut aussi fournir les variables du contexte « Local development » ; on évitera d'y mettre des secrets de production.

### 4.4 Injection dans Netlify

**[Vérifié]** https://docs.netlify.com/build/environment-variables/overview/ : valeurs par contexte (Production, Deploy Previews, Branch deploys, Local development) ; option « Contains secret values » (non disponible pour Local development) ; restriction par **scope** (Builds / Functions / Runtime) **réservée aux forfaits Pro et Enterprise** ; seuls les Team Owners lisent et modifient les valeurs partagées.
**[Vérifié]** Analyse automatique des secrets dans le build, qui fait échouer le déploiement — https://docs.netlify.com/build/environment-variables/secrets-controller/ ; **ne jamais** utiliser `SECRETS_SCAN_ENABLED=false`.

---

## 5. Stratégie de branches et de revues (simple)

**[Recommandation] « GitHub Flow » simplifié** :

```mermaid
gitGraph
  commit id: "main (= production)"
  branch feat/planning-grille
  commit id: "travail"
  commit id: "tests"
  checkout main
  merge feat/planning-grille id: "PR relue + CI verte"
  branch fix/calcul-pause
  commit id: "correctif + test"
  checkout main
  merge fix/calcul-pause id: "PR"
```

- **`main`** = ce qui est (ou sera) en production. **Protégée** : pas de `push` direct, pas de réécriture d'historique (`force push` interdit), fusion uniquement par **pull request** avec CI verte.
- Une **branche courte par tâche** : `feat/…`, `fix/…`, `docs/…`, `db/…`. Une branche = un sujet = un agent propriétaire.
- Chaque pull request : description (quoi, pourquoi, comment tester), **case « aucun secret, aucune donnée réelle »**, relecteurs selon §3. Le **propriétaire fusionne** (il garde la main).
- Fusion en **« squash »** (un seul commit par PR) : historique lisible, retour arrière simple (`git revert` d'un seul commit).
- **Pas** de branche `develop` ni de flux complexe : inutile pour une équipe d'un propriétaire.
- **[Recommandation]** Une fois de vraies données en production : **verrouiller la publication automatique** dans Netlify (on publie manuellement un déploiement déjà construit et vérifié) et **étiqueter** les versions (`v1.0.0`) pour savoir à quoi revenir.
- Les migrations de production sont lancées par un **job CI manuel** protégé par un « environnement GitHub » avec approbation du propriétaire, **après** une sauvegarde.

---

## 6. Outils de qualité

| Outil | Rôle | Quand | Remarque |
|---|---|---|---|
| **TypeScript `strict`** | Erreurs de types | Éditeur + CI | `tsc --noEmit` sur tous les workspaces |
| **ESLint** (+ `typescript-eslint`, règles React Hooks, `eslint-plugin-security` [Hypothèse]) | Bogues et mauvaises pratiques | Éditeur + CI | Règle interdisant `sql.raw`/concaténation dans les requêtes [à configurer avec Backend/Cyber] |
| **Prettier** | Mise en forme automatique | Avant commit + CI | Évite les débats de style. Alternative tout-en-un : Biome [Hypothèse] |
| **gitleaks** | Détecteur de secrets | Hook avant commit (local) **et** CI sur chaque PR **et** scan complet de l'historique avant le premier déploiement | Configuration `.gitleaks.toml` ; les valeurs `CHANGE_ME` sont sur liste blanche |
| **Analyse des secrets Netlify** | Filet de sécurité au build | Chaque déploiement | [Vérifié] voir §4.4 |
| **`npm audit`** + **Dependabot** (alertes et PR de mise à jour) | Dépendances vulnérables | CI + hebdomadaire | Un audit propre n'est pas une garantie (cahier §1 Cyber) |
| **`npm ci`** + `package-lock.json` commité | Installations reproductibles | CI | Jamais `npm install` en CI |
| **Vitest** / **Playwright** | Tests | CI | Base PostgreSQL de test en conteneur Docker dans GitHub Actions |
| **Contrôle du bundle** (`scripts/checks/`) | Aucun secret, `envPrefix` inchangé | CI après build | |
| **Lefthook** ou **Husky** | Lance gitleaks + Prettier avant chaque commit | Local | Optionnel mais conseillé |
| **CodeQL** (analyse statique GitHub) | Failles dans le code | CI | Gratuit pour les dépôts publics ; pour un dépôt privé, nécessite une offre payante GitHub [Non vérifié] |

**[Recommandation] CI = GitHub Actions** (et non le build Netlify) pour les contrôles : les secrets de production ne sont pas exposés aux contrôles, les résultats apparaissent dans la PR, et Netlify ne fait que construire et publier. Chaîne d'une PR : `npm ci` → lint → types → tests unitaires → tests d'intégration (base jetable) → build → contrôle du bundle → gitleaks → `npm audit`. **[Décision à prendre par le propriétaire]** dépôt GitHub **privé** (recommandé : même sans données réelles, la structure de sécurité n'a pas à être publique).

Version de Node : fixée dans `.nvmrc` et `netlify.toml`, sur une version LTS supportée par Netlify (Node 22 ou 24) [Non vérifié : à confirmer au démarrage du développement].

---

## 7. Ajouts proposés au `.gitignore` (à appliquer par l'orchestrateur)

Le `.gitignore` actuel couvre déjà : `.env`, `.env.*` (sauf `.env.example`), clés (`*.pem`, `*.key`…), `secrets/`, sauvegardes (`*.dump`, `*.sql.gz`, `*.backup`, `backups/`), `node_modules/`, `dist/`, `build/`, `.netlify/`, `coverage/`, journaux et fichiers d'OS. **Attention : ne jamais ajouter `*.sql`**, cela ignorerait les migrations.

Ajouts proposés :

```gitignore
# --- Fichiers locaux sensibles (recommandé par Vite) ---
*.local

# --- Sauvegardes chiffrées / exports de données (peuvent contenir des données RH) ---
*.sql.gpg
*.age
*.gpg
exports/
*.xlsx
*.csv
!**/fixtures/**/*.csv
!**/fixtures/**/*.xlsx

# --- Résultats de tests ---
playwright-report/
test-results/
blob-report/
playwright/.cache/

# --- Caches d'outils ---
*.tsbuildinfo
.eslintcache
.vite/
.turbo/
.cache/

# --- Supabase CLI (si utilisée en local) ---
supabase/.temp/
supabase/.branches/

# --- Rapports d'outils de sécurité (peuvent citer des secrets détectés) ---
gitleaks-report*.json
```

Remarque : `.env.*` avec `!.env.example` fonctionne déjà ; garder cette exception explicite. Ignorer `*.csv` et `*.xlsx` hors dossiers `fixtures/` évite qu'un export réel soit commité par mégarde ; les données de test fictives vivent dans `fixtures/`.

---

## 8. Décisions à prendre

1. **[Propriétaire]** Dépôt GitHub privé (recommandé).
2. **[Propriétaire]** Publication automatique en production pendant le développement, verrouillée avant les vraies données (recommandé).
3. **[Orchestrateur]** Valider l'attribution des dossiers (§3) et l'ajouter à `00-cadrage.md`.
4. **[BDD + Backend]** Outil de migration (Kysely migrator / dbmate / node-pg-migrate) et emplacement final des migrations selon l'option de base retenue.
