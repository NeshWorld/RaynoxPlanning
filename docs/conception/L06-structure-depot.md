# L06 — Structure du dépôt Git (version 2 : backend Python, 0 €, MVP)

| | |
|---|---|
| Responsable | Agent 1 — Architecte |
| Relecteurs | Orchestrateur, Cybersécurité |
| Statut | **Version 2.1** (2026-10-23, revue de l'étape 4) : proxy signé déclaré dans `netlify.toml` au lieu d'un `_redirects` généré (L01 v2.1 §7.2) ; dossier `frontend/e2e/` et Playwright dès la phase 3 (demande QA, L09 DQ-1) ; vérification des types dès la phase 1 (L07) ; dépendance `tzdata` ; chemin de santé Render. La v1 (monorepo TypeScript) est conservée en **annexe A** |
| Date | 2026-10-22 |
| Hypothèses | Stack et hébergement de L01 v2 : Django + Ninja sur Render Free, React + Vite sur Netlify Free, Neon Free, sauvegardes GitHub Actions ; alpha à ~3 utilisateurs ; budget 0 € |

Légende : **[Vérifié]**, **[Non vérifié]**, **[Hypothèse]**, **[Recommandation]**, **[Décision à prendre par le propriétaire]**.

---

## 1. Principes

1. **Un seul dépôt GitHub privé** pour l'interface, l'API, les règles, les cas de test communs et la documentation : une modification de règle horaire (Python + TypeScript + cas de test) tient dans **une seule pull request**.
2. **Un dossier = un agent propriétaire** ; les autres relisent.
3. **Aucun fichier propre à un hébergeur dans le code applicatif** : seuls `netlify.toml`, `scripts/netlify/` et `render.yaml` (facultatif) dépendent des fournisseurs → portabilité (L01 v2 §12).
4. **MVP** : seuls les outils indispensables sont mis en place au départ (§6).

---

## 2. Arborescence proposée

```text
RaynoxPlanning/
├── backend/                         # API Python (Django + Django Ninja)
│   ├── pyproject.toml               # dépendances déclarées
│   ├── uv.lock                      # versions exactes (commité)
│   ├── manage.py
│   ├── config/                      # réglages Django (lus depuis les variables d'environnement)
│   │   ├── settings.py
│   │   ├── urls.py
│   │   └── wsgi.py
│   ├── accounts/                    # utilisateurs, rôles, MFA (allauth), « Voir en tant que… »
│   ├── planning/
│   │   ├── models.py
│   │   ├── migrations/              # migrations Django (SQL relu via sqlmigrate)
│   │   ├── api/                     # routes Ninja (aucune règle métier)
│   │   ├── services/                # cas d'usage : sauvegarder, publier, dupliquer
│   │   ├── policies/                # autorisations (rôle × rayon × état)
│   │   └── rules/                   # RÈGLES HORAIRES PURES — FONT FOI
│   ├── security/                    # vérification x-nf-sign, en-têtes, journal d'audit
│   ├── db/
│   │   ├── roles/                   # SQL de création des rôles raynox_owner / raynox_app / raynox_backup
│   │   ├── backup/                  # scripts de sauvegarde, restauration de test, contrôles
│   │   └── seeds/                   # données FICTIVES uniquement
│   └── tests/                       # pytest : autorisations, règles, API
├── frontend/                        # Interface React + TypeScript + Vite
│   ├── src/
│   ├── public/
│   ├── e2e/                         # Playwright : ~20 parcours, ordinateur + téléphone (QA, dès la phase 3)
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.ts
├── packages/
│   └── rules-ts/                    # COPIE TypeScript des règles horaires (affichage seulement)
├── shared/
│   └── rules-fixtures/              # cas de test JSON communs, lus par pytest ET Vitest
├── scripts/
│   └── netlify/                     # substitution de la cible du proxy signé dans netlify.toml selon le contexte (échoue si le marqueur subsiste)
├── .github/
│   ├── workflows/
│   │   ├── ci.yml                   # MVP : lint, tests, audits, gitleaks
│   │   ├── backup.yml               # sauvegarde quotidienne chiffrée + restauration de test
│   │   └── migrate.yml              # migrations : déclenchement manuel, environnement protégé
│   └── pull_request_template.md
├── docs/
│   ├── conception/
│   ├── adr/                         # une décision technique = un fichier (contexte, décision, conséquences)
│   └── admin/                       # guides du propriétaire (Agent 7)
├── netlify.toml                     # build du frontend, en-têtes de sécurité, règle /api/* SIGNÉE (cible = marqueur remplacé au build), puis repli SPA
├── render.yaml                      # facultatif : description du service Render (« blueprint »)
├── .env.example                     # valeurs FICTIVES
├── .gitignore
├── .gitattributes
├── .gitleaks.toml
├── .python-version                  # version de Python fixée
├── .nvmrc                           # version de Node fixée (build du frontend)
└── README.md
```

Remarques :
- **Pas de npm workspaces obligatoires** pour le MVP : `frontend/` importe `packages/rules-ts` par un chemin relatif (alias Vite) [Recommandation : le plus simple ; à confirmer par Frontend].
- `backend/planning/rules/` et `packages/rules-ts/` ne dépendent de rien d'autre (fonctions pures) et lisent tous deux `shared/rules-fixtures/`.
- `render.yaml` permet de recréer le service à l'identique ; il est facultatif et ne contient **aucun secret** (les valeurs secrètes sont saisies dans le tableau de bord Render) [Hypothèse : format « Blueprint » de Render, non vérifié en détail].

---

## 3. Propriétaires et relecteurs

| Chemin | Propriétaire | Relecteurs | Remarque |
|---|---|---|---|
| `backend/` (hors sous-dossiers ci-dessous) | Backend (3) | Cyber, BDD, Architecte | Le propriétaire reprendra la maintenance |
| `backend/planning/rules/` | Backend (3) | QA, Frontend | Toute modification commence par `shared/rules-fixtures/` |
| `backend/planning/policies/`, `backend/accounts/`, `backend/security/` | Backend (3) | **Cyber (obligatoire)**, QA | Implémente L04 |
| `backend/planning/models.py`, `backend/*/migrations/` | BDD (4) | Backend, Cyber | Une migration appliquée en production n'est jamais modifiée |
| `backend/db/roles/` | BDD (4) | **Cyber (obligatoire)** | RB-10 |
| `backend/db/backup/` | BDD (4) | Cyber, Documentation, QA | RB-07 |
| `backend/db/seeds/` | BDD (4) | Cyber (aucune donnée réelle), QA | |
| `backend/tests/` | QA (6) pour les scénarios d'autorisation ; Backend pour les tests unitaires | Backend / QA | |
| `frontend/` (hors `e2e/`) | Frontend (2) | QA, Backend, Cyber (bundle) | |
| `frontend/e2e/` (v2.1) | QA (6) | Frontend | Parcours Playwright, dès la phase 3 (L09) |
| `packages/rules-ts/` | Frontend (2) | **Backend (obligatoire)**, QA | |
| `shared/rules-fixtures/` | QA (6) | Backend, Frontend | Source commune des deux implémentations |
| `.github/workflows/backup.yml`, `migrate.yml` | BDD (4) | **Cyber (obligatoire)**, Architecte | |
| `.github/workflows/ci.yml`, `netlify.toml`, `render.yaml`, `scripts/netlify/`, `.env.example`, `.gitignore`, `.gitleaks.toml`, fichiers de version | Architecte (1) | **Cyber (obligatoire)**, Orchestrateur | Fichiers à fort impact sécurité |
| `docs/adr/` | Architecte (1) | Orchestrateur | |
| `docs/admin/` | Documentation (7) | Cyber, BDD, Architecte | |
| `docs/conception/` | selon `00-cadrage.md` §5 | | |

---

## 4. Variables d'environnement

### 4.1 Règles

- **Frontend** : seules les variables `VITE_*` arrivent dans le bundle, **en clair** ; Vite déconseille d'y mettre des secrets ; le préfixe est modifiable par `envPrefix` [Vérifié : https://vite.dev/guide/env-and-mode]. **Jamais de secret en `VITE_*`.** Un contrôle CI vérifie que `envPrefix` n'est pas modifié et cherche des motifs de secrets (`postgres://`, `postgresql://`, noms des variables serveur) dans `frontend/dist/`.
- **Backend** : Django lit **toute** sa configuration dans les variables d'environnement ; aucun réglage de production dans le code. `DEBUG` est faux par défaut et ne devient vrai qu'en local.

### 4.2 Inventaire

| Variable | Public / secret | Où | Remarque |
|---|---|---|---|
| `VITE_APP_ENV` | Public | Build Netlify / `.env` local | `local` / `staging` / `production` (bandeau « préproduction ») |
| `API_ORIGIN` | Non secret | Netlify (build), **une valeur par contexte** | URL de l'API substituée au build dans la règle signée de `netlify.toml` (production vs préproduction), L01 v2.1 §7.2 |
| `API_PROXY_SIGNING_SECRET` | **Secret** | Netlify (variable marquée secrète, **une valeur par contexte** ; sur Free, pas de restriction de scope : aussi lisible au build) **et** Render (chaque service ne connaît que la valeur de son contexte) | Signature `x-nf-sign` [Vérifié : https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/] |
| `APP_ENV` | Non secret | Render | Doit correspondre au `deploy_context` accepté |
| `DJANGO_SECRET_KEY` | **Secret** | Render (une valeur par service) | Régénérée en cas de fuite (déconnecte tout le monde) |
| `DJANGO_ALLOWED_HOSTS`, `DJANGO_CSRF_TRUSTED_ORIGINS` | Non secret | Render | Origine du site Netlify |
| `DATABASE_URL` | **Secret** | Render | Rôle `raynox_app`, `sslmode=require` |
| `DATABASE_URL_MIGRATIONS` | **Secret** | Secret GitHub Actions (environnement protégé) + `.env` local | Rôle `raynox_owner` ; **jamais** chez Render |
| `DATABASE_URL_BACKUP` | **Secret** | Secret GitHub Actions | Rôle `raynox_backup` |
| `BACKUP_AGE_RECIPIENT` | Public (clé publique) | Variable GitHub Actions | La clé privée reste hors ligne |

### 4.3 `.env.example` proposé (valeurs fictives)

```dotenv
# ================= FRONTEND (PUBLIC) =================
# Tout ce qui commence par VITE_ est visible par n'importe qui. JAMAIS de secret ici.
VITE_APP_ENV=local

# ================= BACKEND (SERVEUR UNIQUEMENT) =================
APP_ENV=local
DJANGO_DEBUG=true
DJANGO_SECRET_KEY=CHANGE_ME
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1
DJANGO_CSRF_TRUSTED_ORIGINS=http://localhost:5173
# Base locale, données fictives uniquement
DATABASE_URL=postgres://raynox_app:CHANGE_ME@localhost:5432/raynox_dev
DATABASE_URL_MIGRATIONS=postgres://raynox_owner:CHANGE_ME@localhost:5432/raynox_dev
# Secret de signature du proxy. Le code doit échouer « fermé » : sans secret valide,
# l'API refuse toutes les requêtes, sauf en local (APP_ENV=local ET DJANGO_DEBUG=true).
API_PROXY_SIGNING_SECRET=CHANGE_ME
```

---

## 5. Branches et revues (simple)

- **`main`** protégée : fusion uniquement par pull request avec CI verte ; pas de `force push`. Elle alimente automatiquement la **préproduction** (Render staging, previews Netlify).
- **Production** : déploiement **manuel** après validation (Render : déploiement manuel ou étiquette ; Netlify : publication manuelle). **Rappel 0 €** : chaque déploiement de production Netlify coûte 15 des 300 crédits mensuels [Vérifié : https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/] → regrouper les mises en production (au plus une ou deux par semaine).
- Branches courtes `feat/…`, `fix/…`, `db/…`, `docs/…` ; une branche = un sujet = un agent propriétaire.
- Fusion « squash » ; le **propriétaire fusionne**.
- Ordre de mise en production : sauvegarde → migrations (job manuel) → API → interface.
- **Éviter** l'action « review app » de Clever Cloud ou tout workflow `pull_request_target` qui exposerait des secrets au code d'une PR.

---

## 6. Outils : indispensables au MVP ou plus tard

| Outil | Rôle | MVP ? |
|---|---|---|
| **uv** + `uv.lock` | Installe les versions exactes des dépendances Python (le fichier de verrouillage est commité). Éditeur racheté par OpenAI en 2026, outil open source [Vérifié via presse] ; repli : pip-tools (`requirements.txt` avec empreintes) | **Oui** |
| **Ruff** (lint + format, règles de sécurité `S`) | Erreurs, style, SQL construit par chaîne, secrets en dur | **Oui** |
| **pytest** (+ pytest-django) | Tests des règles, des autorisations, de l'API | **Oui** |
| **pip-audit** | Dépendances Python vulnérables (base PyPA/OSV) | **Oui** |
| `npm audit`, ESLint, Prettier, Vitest | Équivalents côté frontend | **Oui** (Vitest pour les cas de test communs) |
| **gitleaks** | Détecteur de secrets : hook local avant commit **et** CI ; scan de l'historique avant le premier déploiement | **Oui** (exigence du cahier §8.3) |
| Contrôle du bundle (`envPrefix`, motifs de secrets) | Script de CI | **Oui** |
| mypy ou pyright | Vérification des types Python | **Oui, en mode de base dès la phase 1** (alignement sur L07) ; mode strict plus tard (mypy 2.4.0 ou pyright 1.1.414 disponibles [Vérifié PyPI]) |
| Bandit (séparé) | Analyse de sécurité Python | Hebdomadaire, pour information (L09 §6) ; les règles `S` de Ruff restent la barrière bloquante |
| Dependabot | Propositions de mises à jour | Plus tard (gratuit, mais génère du bruit) |
| **Playwright** | Tests bout en bout dans un vrai navigateur (Ctrl+Z / Ctrl+Y, vue téléphone, réveil du serveur, conflit) | **Oui, dès la phase 3** (v2.1, demande QA L09 DQ-1 acceptée) : ~20 parcours sous Linux, un sous-ensemble à chaque PR qui touche l'interface ou l'API, le reste chaque nuit ouvrée avec commit ; budget L09 §10 |
| `tzdata` (paquet Python) | Base des fuseaux horaires figée par `uv.lock`, identique sur Render, en CI et en local (L01 v2.1 §5.5) | **Oui** |
| CodeQL | Analyse statique | Plus tard ; sur dépôt privé, nécessite une offre GitHub payante [Non vérifié] |
| Supervision, tableaux de bord | — | Plus tard |

**CI = GitHub Actions** (2 000 minutes/mois gratuites en dépôt privé [Vérifié : https://docs.github.com/en/billing/concepts/product-billing/github-actions]). Chaîne MVP d'une PR : Ruff → vérification des types (mode de base) → pytest (avec un PostgreSQL de service) → pip-audit → Vitest → build du frontend → contrôle du bundle → npm audit → gitleaks ; à partir de la phase 3, **+ Playwright court** si la PR touche `frontend/` ou l'API. Le détail des déclencheurs, des durées et des garde-fous de quota est dans **L09 §10**, qui fait foi (≈ 1 240 min/mois en développement soutenu, sur 2 000).

**Contrôle de santé Render (v2.1)** : soit aucun chemin de santé configuré, soit `/healthz`, seul chemin exempté de la vérification de signature, sans accès à la base ni information (L01 v2.1 §7.3).

---

## 7. Ajouts proposés au `.gitignore` (à appliquer par l'orchestrateur)

L'existant couvre `.env*` (sauf `.env.example`), clés, `secrets/`, dumps (`*.dump`, `*.sql.gz`, `*.backup`, `backups/`), `node_modules/`, `dist/`, `build/`, `.netlify/`, `coverage/`, journaux. **Ne jamais ignorer `*.sql`** (scripts de rôles).

```gitignore
# --- Python ---
__pycache__/
*.py[cod]
.venv/
.pytest_cache/
.ruff_cache/
.mypy_cache/
htmlcov/
.coverage
staticfiles/
media/
*.sqlite3

# --- Fichiers locaux sensibles (recommandé par Vite) ---
*.local

# --- Sauvegardes chiffrées et clés age (jamais dans Git) ---
*.age
age-key*.txt
*.gpg

# --- Exports pouvant contenir des données RH ---
exports/
*.xlsx
*.csv
!shared/rules-fixtures/**
!**/fixtures/**/*.csv

# --- Résultats de tests et caches ---
playwright-report/
test-results/
*.tsbuildinfo
.eslintcache
.vite/

# --- Rapports d'outils de sécurité ---
gitleaks-report*.json
```

---

## 8. Décisions à prendre

1. **[Propriétaire]** Dépôt GitHub **privé** (indispensable : les sauvegardes chiffrées et les workflows y vivent).
2. **[Orchestrateur]** Valider l'attribution des dossiers (§3) et l'inscrire dans `00-cadrage.md`.
3. **[Backend + Frontend]** Alias Vite vers `packages/rules-ts` ou npm workspaces.
4. **[BDD + Cyber]** Rétention des artefacts de sauvegarde (30 jours proposés).

---

# Annexe A — Version 1 (2026-10-22) : structure du dépôt pour un backend TypeScript

> Conservée comme option comparée (décision D-007 : backend Python). Titres décalés d'un niveau.


## L06 — Structure du dépôt Git

| | |
|---|---|
| Responsable | Agent 1 — Architecte |
| Relecteurs | Orchestrateur, Cybersécurité |
| Statut | Version 1 — proposition |
| Date | 2026-10-22 |

Légende : **[Vérifié]**, **[Non vérifié]**, **[Hypothèse]**, **[Recommandation]**, **[Décision à prendre par le propriétaire]**.

Hypothèse de départ : stack recommandée dans L01 (React/Vite, Netlify Functions TypeScript, Kysely + migrations SQL, Better Auth, Zod) et option B′ de L02. Si une autre option est retenue, seuls `db/` et `server/db/` changent.

---

### 1. Principes

1. **Un seul dépôt** (« monorepo ») avec **npm workspaces** : le frontend, le backend et les paquets partagés vivent ensemble et se mettent à jour dans la même pull request. *Workspace : sous-projet avec son propre `package.json`, dont les dépendances sont installées une seule fois à la racine.*
2. **Un dossier = un agent propriétaire.** Les autres agents proposent leurs changements via l'orchestrateur ou une revue ; ils ne modifient pas directement.
3. **Les fichiers transverses** (configuration racine, CI, `netlify.toml`) ont un propriétaire unique (Architecte) et une relecture Cyber obligatoire.
4. **Aucune donnée réelle, aucun secret** dans le dépôt, jamais.

---

### 2. Arborescence proposée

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

### 3. Propriétaires et relecteurs par dossier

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

### 4. Variables d'environnement

#### 4.1 La règle

- **[Vérifié]** Vite n'expose au code navigateur que les variables préfixées `VITE_` ; elles sont **intégrées en clair** dans le bundle ; la documentation de Vite déconseille d'y mettre des secrets ; le préfixe est modifiable via l'option `envPrefix` ; les fichiers `*.local` sont destinés aux valeurs locales sensibles — https://vite.dev/guide/env-and-mode (consulté le 2026-10-22).
- **Règle : jamais de secret dans une variable `VITE_*`.** Tout ce qui commence par `VITE_` doit être considéré comme **affiché publiquement**.
- **Garde-fou** : un contrôle CI (`scripts/checks/`) vérifie que `envPrefix` n'est pas modifié dans `vite.config.ts` (un `envPrefix: ''` exposerait toutes les variables) et cherche dans `dist/` des motifs de secrets (`postgres://`, `postgresql://`, noms de variables serveur).

#### 4.2 Inventaire initial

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

#### 4.3 `.env.example` proposé (valeurs fictives, ne ressemblant à aucun vrai secret)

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

#### 4.4 Injection dans Netlify

**[Vérifié]** https://docs.netlify.com/build/environment-variables/overview/ : valeurs par contexte (Production, Deploy Previews, Branch deploys, Local development) ; option « Contains secret values » (non disponible pour Local development) ; restriction par **scope** (Builds / Functions / Runtime) **réservée aux forfaits Pro et Enterprise** ; seuls les Team Owners lisent et modifient les valeurs partagées.
**[Vérifié]** Analyse automatique des secrets dans le build, qui fait échouer le déploiement — https://docs.netlify.com/build/environment-variables/secrets-controller/ ; **ne jamais** utiliser `SECRETS_SCAN_ENABLED=false`.

---

### 5. Stratégie de branches et de revues (simple)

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

### 6. Outils de qualité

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

### 7. Ajouts proposés au `.gitignore` (à appliquer par l'orchestrateur)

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

### 8. Décisions à prendre

1. **[Propriétaire]** Dépôt GitHub privé (recommandé).
2. **[Propriétaire]** Publication automatique en production pendant le développement, verrouillée avant les vraies données (recommandé).
3. **[Orchestrateur]** Valider l'attribution des dossiers (§3) et l'ajouter à `00-cadrage.md`.
4. **[BDD + Backend]** Outil de migration (Kysely migrator / dbmate / node-pg-migrate) et emplacement final des migrations selon l'option de base retenue.
