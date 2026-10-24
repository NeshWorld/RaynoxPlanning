# L10 — Plan de formation du super-administrateur

| | |
|---|---|
| Responsable | Agent 7 — Documentation / Accompagnement administrateur |
| Relecteurs | Cybersécurité (Agent 5), Base de données (Agent 4), Architecte (Agent 1) |
| Version | **2.1** (étape 4, compléments), 2026-10-23 : script SQL aligné sur **L03 v3** (`shift_draft.department_id`, `audience` retirée, couleur `amber` interdite, jointures prénom + nom, `db_default`, notes du magasin versionnées) ; clé privée `age` protégée par une **phrase de passe** (Cyber) ; proxy signé dans `netlify.toml` avec un secret par contexte (Architecte A-01) ; interdiction de revenir à un déploiement Render antérieur à une rotation de secret (Architecte A-07). Version **2** (étape 4), 2026-10-23. v1 (étape 3) : première version. **v2** : calendrier aligné sur les phases 0 à 5 de `L07-plan-developpement.md` ; module E coupé en E1 (phase 1) et E2 (phase 4) ; module G avancé à la phase 1 ; nouvelle procédure E-00 (comptes techniques, phase 0) ; script SQL d'exemple aligné sur `L03-schema-relationnel.md` v2 (19 tables, `notes_version`, `day_note`, `day_note_published`, `must_change_password`) ; DT-6 rattachée à Q15 de L11 ; « Voir en tant que… » reporté après l'alpha (L07). |
| Statut | Proposition, à valider par le propriétaire. Calendrier calé sur L07 v1. |
| Hypothèses de pile | Celles de L01 v2 et L06 v2 : interface React sur **Netlify Free**, API **Django** sur **Render Free** (Francfort), base **PostgreSQL** sur **Neon Free** (Francfort), sauvegardes **GitHub Actions** chiffrées avec **`age`**, dépôt GitHub **privé**. Décisions D-001 à D-021 du cadrage. |
| Documents liés | `00-cahier-des-charges.md` §1 (Agent 7) ; `L01-architecture.md` v2 ; `L03-schema-relationnel.md` ; `L04-matrice-autorisations.md` ; `L05-analyse-risques.md` v2 (§4.9, §5, §9) ; `L06-structure-depot.md` v2 ; `contrats-api.md` ; `L11-decisions-ouvertes.md` |

Légende : **[Vérifié]** (source consultée, lien et date) · **[Non vérifié]** · **[Hypothèse]** · **[Recommandation]** · **[Décision à prendre par le propriétaire]**.

---

> ### La règle qui passe avant tout le reste
>
> **Tu ne transmets jamais un mot de passe, une clé, un jeton, une chaîne de connexion ou un code MFA dans une conversation** : ni à un agent, ni à un assistant d'intelligence artificielle, ni par e-mail, ni dans un ticket, ni sur une capture d'écran. Aucune personne ni aucun agent de ce projet n'a besoin de les voir pour t'aider.
>
> Si tu dois montrer un message d'erreur, **relis-le avant de le coller** et remplace toute valeur sensible par `CHANGE_ME`. Si un secret a été collé par mégarde, ce n'est pas grave mais c'est urgent : suis la procédure « Réagir à une fuite de secret » (§3.3). Le simple fait qu'il ait quitté ton gestionnaire de mots de passe suffit pour le considérer comme compromis.

---

## Sommaire

1. [Comment lire ce plan](#1-comment-lire-ce-plan)
2. [Le parcours en neuf modules](#2-le-parcours-en-neuf-modules)
   - [A. Comprendre l'architecture](#module-a--comprendre-larchitecture)
   - [B. Git et GitHub au quotidien](#module-b--git-et-github-au-quotidien)
   - [C. Lancer le projet en local sous Windows](#module-c--lancer-le-projet-en-local-sous-windows)
   - [D. PostgreSQL](#module-d--postgresql)
   - [E. Comptes et droits](#module-e--comptes-et-droits)
   - [F. Déployer et revenir en arrière](#module-f--déployer-et-revenir-en-arrière)
   - [G. Sauvegardes](#module-g--sauvegardes)
   - [H. Sécurité au quotidien](#module-h--sécurité-au-quotidien)
   - [I. Surveiller les forfaits gratuits](#module-i--surveiller-les-forfaits-gratuits)
3. [Le futur guide d'administration (`docs/admin/`)](#3-le-futur-guide-dadministration-docsadmin)
   - [3.1 Sommaire détaillé](#31-sommaire-détaillé)
   - [3.2 Procédure modèle n° 1 : créer ses propres données de test en SQL dans la console Neon](#32-procédure-modèle-n-1--créer-ses-propres-données-de-test-en-sql-dans-la-console-neon)
   - [3.3 Procédure modèle n° 2 : réagir à une fuite de secret](#33-procédure-modèle-n-2--réagir-à-une-fuite-de-secret)
4. [Glossaire](#4-glossaire)
5. [Calendrier suggéré](#5-calendrier-suggéré)
6. [Faits externes vérifiés pour ce document](#6-faits-externes-vérifiés-pour-ce-document)
7. [Questions et désaccords](#7-questions-et-désaccords)

---

## 1. Comment lire ce plan

**Ce que tu vas apprendre.** À la fin du parcours, tu sauras faire seul ce qu'un administrateur de petite application fait vraiment : lancer le projet sur ton PC, lire la base de données sans risque, gérer les comptes, mettre en ligne une nouvelle version et revenir en arrière, vérifier et restaurer une sauvegarde, et réagir correctement à un incident de sécurité.

**Comment c'est organisé.** Neuf modules, du plus simple au plus avancé. Chaque module contient :

| Rubrique | À quoi elle sert |
|---|---|
| Objectif | Ce que le module t'apporte, en une phrase |
| Prérequis | Ce que tu dois savoir ou avoir avant de commencer |
| Durée estimée | Une estimation pour un débutant motivé, pauses comprises [Hypothèse] |
| À la fin, tu sauras | La liste des gestes concrets |
| Contenu | L'essentiel à comprendre, avec des exemples |
| Exercice pratique | Toujours sur **ton PC** ou sur la **préproduction**, avec des **données inventées**. Jamais en production au début. |
| Je sais le faire seul | Le critère de validation : tu coches quand tu as réussi **sans relire le pas-à-pas** |

**Trois environnements, trois couleurs mentales.** Tout au long du parcours, demande-toi toujours « où suis-je ? » avant de taper une commande :

| Environnement | Où | Données | Droit à l'erreur |
|---|---|---|---|
| **Local** | Ton PC Windows | Inventées, effaçables | Total : on casse, on recommence |
| **Préproduction** | Netlify (deploy preview) + 2ᵉ service Render + projet Neon « préproduction » | Inventées | Large : on répare, on recommence |
| **Production** | Site Netlify principal + service Render principal + projet Neon « production » | Celles de l'alpha (inventées au départ, D-021 ; réelles plus tard, sous conditions de L05 §8.3) | **Faible** : sauvegarde avant, procédure écrite, retour arrière prévu |

**Le carnet de bord.** [Recommandation] Tiens un simple fichier texte ou un cahier papier hors du dépôt Git : date, ce que tu as fait, où (local / préproduction / production), résultat. C'est ce carnet qui prouvera, par exemple, que le test de restauration mensuel a bien eu lieu (L05 T-15, condition 3). **Aucun secret dans ce carnet.**

---

## 2. Le parcours en neuf modules

Vue d'ensemble :

Phases de `L07-plan-developpement.md` : **0** prototype technique · **1** socle sécurisé · **2** règles métier et API · **3** grille de la semaine · **4** absences, administration, téléphone · **5** recette et mise en ligne de l'alpha.

| Module | Thème | Durée estimée | Quand (phases de L07, détail au §5) |
|---|---|---|---|
| A | Comprendre l'architecture | 2 h | Avant la phase 0 |
| B | Git et GitHub au quotidien | 4 à 6 h | Avant la phase 0 |
| H | Sécurité au quotidien | 3 h, puis 15 min par semaine | **MFA et comptes techniques avant la phase 0** (procédure E-00) ; le reste au fil des phases, terminé en phase 5 |
| C | Lancer le projet en local sous Windows | 4 à 6 h | Phase 1 |
| D | PostgreSQL | 8 à 10 h | Séance 1 et migrations en phase 1 ; données de test en phase 2 |
| E1 | Ton compte : MFA, codes de secours, break-glass | 1 h 30 | Phase 1 (le MFA du SUPER_ADMIN arrive en phase 1) |
| G | Sauvegardes | 4 à 5 h | **Phase 1** : pour valider la phase 1, L07 exige que tu aies déchiffré toi-même une sauvegarde |
| F | Déployer et revenir en arrière | 4 h | Préproduction dès la phase 1 ; retour arrière répété en phase 3 ; production en phase 5 |
| E2 | Comptes de test et droits par rayon | 2 h | Phase 4 (les écrans d'administration arrivent en phase 4) |
| I | Surveiller les forfaits gratuits | 1 à 2 h, puis 10 min par semaine | Phase 4, avant la mise en ligne |
| | **Total** | **environ 35 à 45 h** | Étalées sur la durée du développement |

Les modules restent présentés dans l'ordre alphabétique ci-dessous ; suis l'ordre de ce tableau.

```mermaid
flowchart LR
  A["A. Architecture"] --> B["B. Git / GitHub"]
  B --> H0["H. MFA + comptes techniques<br/>(avant la phase 0)"]
  H0 --> C["C. Local Windows<br/>(phase 1)"]
  C --> D["D. PostgreSQL<br/>(phases 1-2)"]
  D --> E1["E1. Ton compte, break-glass<br/>(phase 1)"]
  E1 --> G["G. Sauvegardes<br/>(phase 1)"]
  G --> F["F. Déployer / revenir<br/>(phases 1, 3, 5)"]
  F --> E2["E2. Comptes de test<br/>(phase 4)"]
  E2 --> I["I. Forfaits gratuits<br/>(phase 4)"]
  I --> H5["H. Fin : exercice de fuite<br/>(phase 5)"]
```

---

### Module A — Comprendre l'architecture

**Objectif.** Savoir dessiner de mémoire les quatre blocs de RaynoxPlanning, dire où se trouvent les données et les secrets, et expliquer pourquoi le navigateur ne parle jamais directement à la base.

**Prérequis.** Aucun.

**Durée estimée.** 2 h (lecture, schéma à refaire à la main, quiz).

**À la fin, tu sauras :**
- nommer le frontend, le backend (l'API), la base de données et les sauvegardes, et dire chez quel hébergeur chacun vit ;
- suivre le trajet d'un clic sur « Publier » depuis le navigateur jusqu'à la base ;
- distinguer une variable d'environnement **publique** (`VITE_*`) d'une variable **secrète** ;
- expliquer pourquoi l'application met parfois une minute à répondre le matin.

**Contenu.**

*L'analogie du restaurant.*

| Dans un restaurant | Dans RaynoxPlanning | Chez qui |
|---|---|---|
| La **salle** et le **menu** que voit le client | Le **frontend** : les pages, les boutons, la grille du planning. C'est du code envoyé au navigateur, donc **lisible par tout le monde**. | Netlify |
| Le **serveur** qui prend la commande et la porte en cuisine | Le **proxy** `/api/*` de Netlify : il transmet chaque demande à l'API en la signant (en-tête `x-nf-sign`) | Netlify |
| La **cuisine**, où le chef vérifie la commande, applique les recettes et refuse ce qui n'est pas possible | Le **backend** (l'**API** Django) : il vérifie qui tu es, ce que tu as le droit de faire, calcule les heures et les pauses | Render |
| Le **garde-manger** fermé à clé | La **base de données** PostgreSQL : salariés, rayons, créneaux, comptes | Neon |
| Le **coffre à la banque**, avec une copie des recettes et de l'inventaire | Les **sauvegardes** chiffrées | GitHub Actions + ton PC |
| Le **bon de commande** standardisé | Le **contrat d'API** (`contrats-api.md`) : la liste exacte des demandes possibles et de leurs réponses | — |
| Les **clés** de la cuisine et du garde-manger | Les **secrets** : clé de signature des sessions, mot de passe de la base, clé de signature du proxy | Variables d'environnement Render, Netlify, GitHub |

Le client (le navigateur) **n'entre jamais dans la cuisine ni dans le garde-manger**. S'il essaie de passer par la porte de service (l'adresse directe `*.onrender.com`), la cuisine refuse : il manque la signature du serveur de salle (403, L01 v2 §2.1).

*Le schéma à savoir redessiner.*

```mermaid
flowchart LR
  NAV["Ton navigateur<br/>(PC ou téléphone)"] -- "1. pages" --> NET["Netlify<br/>fichiers + proxy /api"]
  NAV -- "2. /api/... + cookie" --> NET
  NET -- "3. demande signée" --> API["Render<br/>API Django"]
  API -- "4. SQL (rôle raynox_app)" --> DB[("Neon<br/>PostgreSQL")]
  GH["GitHub Actions<br/>sauvegarde chaque nuit"] -- "lecture (raynox_backup)" --> DB
  GH -. "fichier chiffré" .-> PC["Ton PC<br/>clé privée age"]
  NAV -. "INTERDIT" .-x DB
```

*Le trajet d'un clic sur « Publier ».*
1. Le navigateur envoie `POST /api/v1/departments/{rayon}/weeks/2026-W45/publications` avec ton cookie de session et le jeton CSRF.
2. Netlify reçoit la demande sur la même adresse que le site, ajoute sa signature et la transmet à Render.
3. L'API vérifie, **dans cet ordre** : la signature, le format de la demande, ta session, ton droit d'**Édition** sur ce rayon, les règles métier (L01 v2 §2.3).
4. L'API écrit en base dans une **transaction** : tout réussit ou rien n'est écrit.
5. La réponse revient par le même chemin. Le navigateur n'a jamais vu ni l'adresse de la base ni son mot de passe.

*Les variables d'environnement.* Ce sont des réglages donnés au programme **au moment où il démarre**, en dehors du code. Exemple : `DATABASE_URL` dit à l'API où est la base et avec quel compte s'y connecter. Deux familles :
- **publiques** : tout ce qui commence par `VITE_` est **copié en clair** dans le code envoyé au navigateur [Vérifié : https://vite.dev/guide/env-and-mode, consulté par l'Architecte le 2026-10-22]. Exemple : `VITE_APP_ENV=production` sert seulement à afficher un bandeau. **Jamais de secret en `VITE_`.**
- **secrètes** : `DJANGO_SECRET_KEY`, `DATABASE_URL`, `API_PROXY_SIGNING_SECRET`… Elles vivent **uniquement** dans les réglages de Render, Netlify ou GitHub, et dans le fichier `.env` de ton PC pour le local (jamais commité). L'inventaire complet est dans L06 v2 §4.2.

*Pourquoi l'attente du matin.* Render Free met l'API en veille après 15 minutes sans visite et met environ une minute à la réveiller ; Neon met la base en veille après 5 minutes [Vérifié : https://render.com/docs/free, consulté le 2026-10-23 ; https://neon.com/docs/introduction/plans, consulté par l'Architecte le 2026-10-22]. Ce n'est pas une panne. L'interface affiche « Démarrage du serveur… » et réessaie (L01 v2 §8.3, D-018).

**Exercice pratique.**
1. Sur une feuille blanche, sans regarder, redessine le schéma ci-dessus avec les quatre hébergeurs et les flèches.
2. Ouvre `L06-structure-depot.md` §4.2 et classe chaque variable en « publique » ou « secrète ». Compare avec la colonne du tableau.
3. Quiz oral (réponds à voix haute) : « Un collègue me demande l'adresse de la base pour faire un tableau Excel. Que se passe-t-il si je la lui donne ? » ; « Que fait l'API si quelqu'un appelle directement `*.onrender.com` ? » ; « Où est la clé privée qui déchiffre les sauvegardes ? »

**Je sais le faire seul** quand je redessine le schéma de mémoire, que je classe toutes les variables sans erreur et que je réponds aux trois questions du quiz.

---

### Module B — Git et GitHub au quotidien

**Objectif.** Utiliser Git et GitHub sans peur : créer une branche, enregistrer un changement, ouvrir une pull request, la fusionner, et ne **jamais** y faire entrer un secret.

**Prérequis.** Module A. Un compte GitHub **avec MFA activé** (module H, étape 1). Git installé sur le PC (installation à faire par toi, en suivant la documentation officielle de Git pour Windows ; ce plan n'installe rien).

**Durée estimée.** 4 à 6 h, réparties sur deux séances.

**À la fin, tu sauras :**
- expliquer la différence entre ton dossier local, l'historique Git et le dépôt GitHub ;
- créer une branche, faire un commit, pousser, ouvrir une pull request (PR), lire la CI, fusionner en « squash » ;
- annuler un changement avec `git revert` ;
- vérifier, avant chaque commit, qu'aucun secret ni aucune donnée réelle ne part.

**Contenu.**

*Trois endroits à ne pas confondre.*

| Endroit | Analogie | Commande pour le voir |
|---|---|---|
| Ton **dossier de travail** | Le brouillon sur ton bureau | `git status` : liste ce qui a changé |
| L'**historique local** (commits) | Les photocopies datées que tu ranges dans un classeur | `git log --oneline` : liste des commits |
| Le **dépôt GitHub** (privé) | Le classeur partagé, au bureau | La page du dépôt sur github.com |

*Les commandes du quotidien, expliquées.*

| Commande | Ce qu'elle fait | Conséquence |
|---|---|---|
| `git status` | Montre les fichiers modifiés, ajoutés, non suivis | Aucune : lecture seule. **À taper tout le temps.** |
| `git switch main` puis `git pull` | Se place sur la branche principale et récupère les dernières versions | Ton dossier est mis à jour |
| `git switch -c docs/mon-sujet` | Crée une **branche** (une copie de travail isolée) et s'y place | Tes changements n'affectent pas `main` |
| `git diff` | Montre ligne par ligne ce que tu as changé | Lecture seule. C'est ici que tu repères un secret avant qu'il parte. |
| `git add chemin/du/fichier` | Prépare **ce fichier précis** pour le prochain commit | Évite `git add .` qui embarque tout, y compris un `.env` oublié si le `.gitignore` était faux |
| `git diff --staged` | Montre exactement ce qui partira dans le commit | Dernière vérification |
| `git commit -m "docs: corrige la procédure X"` | Enregistre une photo de ce qui est préparé, avec un message | Le commit est dans l'historique **local** |
| `git push -u origin docs/mon-sujet` | Envoie la branche sur GitHub | Le commit est maintenant **sur GitHub** : s'il contient un secret, celui-ci est compromis |
| `git revert <identifiant>` | Crée un nouveau commit qui annule un commit précédent | L'historique reste propre et lisible ; rien n'est effacé |

*La pull request.* Sur GitHub, tu ouvres une PR « de `docs/mon-sujet` vers `main` ». La **CI** (intégration continue, L06 v2 §6) lance automatiquement les contrôles : Ruff, tests pytest, audit des dépendances, Vitest, contrôle du bundle, **gitleaks** (détecteur de secrets). Tu fusionnes seulement si tout est vert, en « **Squash and merge** » (un seul commit par PR). `main` est protégée : pas de poussée directe, pas de `force push` (L06 v2 §5). **C'est toi qui fusionnes.**

*Ne jamais commiter de secret.* Trois barrières, dans l'ordre :
1. **Toi** : `git diff --staged` avant chaque commit ; tu cherches `postgres://`, `SECRET`, `PASSWORD`, `KEY`, une longue suite de caractères aléatoires.
2. **Le `.gitignore`** : il ignore `.env`, `.env.*` (sauf `.env.example`), les clés, les sauvegardes, `*.age`, `age-key*.txt` (L06 v2 §7).
3. **gitleaks** : en local avant chaque commit (hook) et dans la CI.

Si un secret a été poussé, **le retirer du code ne suffit pas** : il reste dans l'historique et il a pu être copié. On le **révoque** et on le **régénère** (§3.3).

*Dépôt privé.* Le dépôt reste **privé** (L06 v2 §8, point 1) : il contient les workflows de sauvegarde et les sauvegardes chiffrées y sont stockées comme artefacts. Le rendre public, même un instant, exige d'abord un scan complet de l'historique.

**Exercice pratique** (dans un **dépôt d'entraînement privé** créé pour l'occasion, pas dans RaynoxPlanning) :
1. Crée un dépôt privé `entrainement-git`, clone-le, ajoute un `README.md`, fais un commit et pousse-le.
2. Crée une branche `docs/essai`, modifie le fichier, ouvre une PR, fusionne-la en squash, supprime la branche.
3. Crée un fichier `.env` contenant `MON_SECRET=CHANGE_ME` **et** un `.gitignore` qui contient `.env`. Tape `git status` : le `.env` ne doit pas apparaître. Retire `.env` du `.gitignore`, retape `git status` : il apparaît. Remets la ligne. Tu viens de voir la barrière n° 2 fonctionner.
4. Fais un commit volontairement faux, puis annule-le avec `git revert`.

**Je sais le faire seul** quand je fais les étapes 1, 2 et 4 sans aide, que j'explique à voix haute ce que fait chaque commande, et que je sais dire pourquoi supprimer un secret dans un nouveau commit ne suffit pas.

---

### Module C — Lancer le projet en local sous Windows

**Objectif.** Démarrer et arrêter RaynoxPlanning sur ton PC Windows, avec une base PostgreSQL locale et des données inventées, et savoir lire les journaux quand quelque chose ne va pas.

**Prérequis.** Modules A et B. Le dépôt RaynoxPlanning cloné sur ton PC, **hors d'un dossier synchronisé** (OneDrive, Dropbox) [Recommandation] : la synchronisation peut copier ton `.env` dans le cloud et gêne les environnements virtuels.

**Durée estimée.** 4 à 6 h (dont 1 à 2 h d'installations, à faire par toi selon les documentations officielles).

**À la fin, tu sauras :**
- installer et vérifier Python, l'outil `uv`, Node.js et PostgreSQL ;
- expliquer ce qu'est un environnement virtuel ;
- créer ton fichier `.env` à partir de `.env.example` ;
- lancer l'API et l'interface, les arrêter, les relancer ;
- lire une erreur dans le terminal et trouver la ligne utile.

**Contenu.**

*Les outils et leur rôle.*

| Outil | Rôle | Vérification après installation |
|---|---|---|
| **Python** (version fixée dans `.python-version`) | Langage de l'API | `python --version` |
| **uv** | Installe les bibliothèques Python aux versions exactes de `uv.lock` et gère l'environnement virtuel (L06 v2 §6) | `uv --version` |
| **Node.js** (version fixée dans `.nvmrc`) | Construit et sert l'interface en local | `node --version` |
| **PostgreSQL** (même version majeure que Neon, 17 ou 18 selon L03 §8) | La base locale | `psql --version` |
| **gitleaks** | Détecteur de secrets avant commit | `gitleaks version` |

*L'environnement virtuel.* C'est un dossier (`backend/.venv/`) qui contient **les bibliothèques de ce projet uniquement**, aux versions exactes. Analogie : une boîte à outils dédiée à un chantier, pour ne pas mélanger avec les outils d'un autre chantier. `uv` le crée et le remplit pour toi. Il est ignoré par Git.

*Décision DT-6 : PostgreSQL local avec Docker Desktop ou installation native ?*

| Critère | **Installation native** (installateur EDB) | **Docker Desktop** |
|---|---|---|
| Ce que c'est | PostgreSQL installé comme un programme Windows, qui tourne comme un **service** | PostgreSQL dans un **conteneur** (une petite machine isolée), lancé par Docker |
| Ce qu'il faut sur le PC | Rien de particulier. L'installateur fournit le serveur, **pgAdmin** (outil graphique) et StackBuilder [Vérifié : https://www.postgresql.org/download/windows/, consulté le 2026-10-23]. Les outils en ligne de commande (`psql`, `pg_dump`, `pg_restore`) sont proposés par l'installateur [Non vérifié sur la page lue] | WSL 2, virtualisation activée dans le BIOS/UEFI, 8 Go de RAM [Vérifié : https://docs.docker.com/desktop/setup/install/windows-install/, consulté le 2026-10-23]. **Attention** : pour le moteur WSL 2, la page lue cite Windows 11 **Enterprise, Pro ou Education** ; elle ne mentionne Home que pour dire que Home n'exécute que des conteneurs Linux [Vérifié, même page]. **Ton PC est sous Windows 11 Home** : compatibilité à confirmer avant d'installer |
| Licence | Libre | Gratuite pour les entreprises de moins de 250 salariés **et** de moins de 10 M$ de chiffre d'affaires annuel, l'usage personnel, l'éducation [Vérifié : https://docs.docker.com/subscription/desktop-license/, consulté le 2026-10-23]. À vérifier pour l'entité qui utilisera l'outil |
| Couches à comprendre | Une seule : PostgreSQL | Trois : Windows, WSL 2 (Linux), Docker, puis PostgreSQL. Une panne peut venir de chacune |
| Mémoire utilisée | Faible | Plus élevée (machine virtuelle WSL 2) [Hypothèse] |
| Démarrage | Automatique avec Windows (service) | Il faut lancer Docker Desktop, puis le conteneur |
| Repartir de zéro | Supprimer la base locale et la recréer (`DROP DATABASE` / `CREATE DATABASE`) | Supprimer le conteneur et son volume : très rapide |
| Plusieurs versions de PostgreSQL | Possible, mais encombrant | Très simple |
| Ressemblance avec la CI | La CI utilise un PostgreSQL en conteneur (L06 v2 §6) | Identique |
| Ce qu'on apprend | PostgreSQL lui-même, ses services, `psql`, pgAdmin | En plus : Docker, utile plus tard mais hors sujet aujourd'hui |

**[Recommandation de l'Agent 7] Installation native**, pour quatre raisons : ton PC est sous **Windows 11 Home**, pour lequel la page Docker lue ne garantit pas le moteur WSL 2 ; une seule couche à comprendre quand tu débutes ; pgAdmin fourni pour **voir** les tables ; pas de question de licence. L'écart avec la CI est sans conséquence si tu gardes **la même version majeure** que Neon. Docker pourra venir plus tard, par exemple pour tester une restauration avec une autre version. **[Décision à prendre par le propriétaire]** : c'est la question **Q15 de `L11-decisions-ouvertes.md`** (DT-6, L01 v2 §16 point 8). L07 (phase 1) reprend déjà cette recommandation ; tant que tu n'as pas répondu à Q15, elle n'est pas décidée. Si tu choisis Docker, seule la partie « installer PostgreSQL » de ce module change ; le reste est identique.

Pendant l'installation native : note le **port** (5432 par défaut) ; choisis un mot de passe pour le compte `postgres` **local**, rangé dans ton gestionnaire de mots de passe. En local isolé, avec des données fictives, un mot de passe simple est toléré (cahier §8.10), mais l'habitude du gestionnaire est bonne à prendre. **Ce mot de passe local ne doit jamais servir ailleurs.**

*Démarrer le projet (pas à pas prévisionnel).* Les noms exacts des commandes seront fixés par l'Agent 3 au démarrage du développement [Hypothèse].

| Étape | Commande (PowerShell) | Ce qu'elle fait |
|---|---|---|
| 1 | `Copy-Item .env.example .env` (à la racine) | Crée ton fichier de réglages local à partir du modèle. Tu y remplaces les `CHANGE_ME` par tes valeurs **locales**. Le fichier `.env` est ignoré par Git. |
| 2 | `cd backend` puis `uv sync` | Crée `.venv` et installe les bibliothèques aux versions exactes de `uv.lock` |
| 3 | `uv run python manage.py migrate` | Crée ou met à jour les tables de ta base **locale** selon les migrations du dépôt (module D) |
| 4 | `uv run python manage.py <commande de données fictives>` | Charge le jeu de données fictives de `backend/db/seeds/` (D-021) [Hypothèse : nom de commande à fixer par BDD] |
| 5 | `uv run python manage.py runserver` | Démarre l'API sur `http://localhost:8000`. Le terminal reste occupé et affiche les journaux. |
| 6 | Dans un **second** terminal : `cd frontend`, `npm ci`, puis `npm run dev` | Installe les dépendances de l'interface aux versions exactes, puis démarre Vite sur `http://localhost:5173`, qui relaie `/api` vers `localhost:8000` (L01 v2 §9) |
| Arrêter | `Ctrl+C` dans chaque terminal | Arrête proprement le serveur. Rien n'est perdu : les données sont dans PostgreSQL |
| Relancer | Reprendre aux étapes 5 et 6 | Les étapes 1 à 4 ne sont à refaire qu'après un changement de dépendances ou de migrations |

`uv run` signifie « exécute cette commande **dans** l'environnement virtuel du projet ». Tu n'as pas besoin d'« activer » l'environnement à la main.

*Lire les journaux.* En local, les journaux s'affichent dans le terminal de `runserver`. Une ligne normale ressemble à :

```text
"GET /api/v1/health HTTP/1.1" 200 15
```

Lecture : méthode `GET`, adresse `/api/v1/health`, code **200** (succès), taille de la réponse. Les codes à connaître : **2xx** succès ; **400/422** demande mal formée ; **401** pas connecté ; **403** interdit ; **404** introuvable (ou invisible pour toi, L11 §C) ; **409** conflit de version ; **500** erreur du programme.

Une **erreur Python** (trace, « traceback ») se lit **de bas en haut** : la dernière ligne dit *quoi* (`ValidationError: ...`), les lignes juste au-dessus disent *où* (fichier et numéro de ligne). Commence par chercher le premier fichier qui appartient au projet (`backend/planning/...`), pas aux bibliothèques.

**Exercice pratique.**
1. Installe PostgreSQL (option recommandée) et vérifie `psql --version`. Ouvre pgAdmin et connecte-toi au serveur local.
2. Fais les étapes 1 à 6 (dès que le code existe, phase 1). Ouvre `http://localhost:5173`.
3. Arrête l'API (`Ctrl+C`) et recharge la page : observe le message de l'interface. Relance l'API.
4. Arrête le **service** PostgreSQL (Windows → « Services » → `postgresql-x64-<version>` → Arrêter), puis appelle `http://localhost:8000/api/v1/health/db` : tu dois voir une erreur `503` dans le navigateur et une trace dans le terminal. Trouve la ligne qui dit « connexion refusée ». Redémarre le service.

**Je sais le faire seul** quand je démarre et arrête le projet sans fiche, et que je retrouve en moins de deux minutes la cause d'une erreur simple (base arrêtée, mauvais mot de passe dans `.env`, port déjà utilisé).

---

### Module D — PostgreSQL

**Objectif.** Te connecter à la base (locale et Neon), lire les tables en toute sécurité, créer tes propres données de test, comprendre les migrations Django, et utiliser au quotidien le rôle en lecture seule.

**Prérequis.** Module C. Tu sais taper du SQL simple (`SELECT`, `WHERE`). Accès à la console Neon avec MFA activé (module H).

**Durée estimée.** 8 à 10 h, en trois séances : (1) se connecter et lire ; (2) créer des données de test ; (3) migrations et rôles.

**À la fin, tu sauras :**
- te connecter en local (pgAdmin, `psql`) et dans la console Neon, et **vérifier où tu es** ;
- consulter les tables du schéma `raynox` et les vues du schéma `diag` ;
- écrire des requêtes de lecture qui ne risquent rien ;
- créer tes données de test par les **trois méthodes** de D-021 ;
- lire une migration Django en SQL avant qu'elle soit appliquée ;
- expliquer à quoi sert chacun des rôles `raynox_owner`, `raynox_app`, `raynox_readonly`, `raynox_backup`.

**Contenu.**

*Se connecter et savoir où l'on est.*

| Où | Comment | Avec quel rôle |
|---|---|---|
| Local | pgAdmin (graphique) ou `psql -h localhost -U <rôle> -d raynox_dev` | Ton rôle local ; en local, tout est permis |
| Neon, préproduction | Console Neon → projet **préproduction** → **SQL Editor**, en choisissant la branche et la base [Vérifié : https://neon.com/docs/get-started/query-with-neon-sql-editor, consulté le 2026-10-23] | Le rôle utilisé par l'éditeur n'est pas précisé par la page lue [Non vérifié] ; c'est probablement le rôle créé avec le projet (du type `neondb_owner`) |
| Neon, production | **Consultation : `raynox_readonly` seulement**, avec `psql` depuis ton PC (L03 §5.4, L05 T-22) | `raynox_readonly` |

**Attention au rôle de la console Neon.** Le rôle créé avec le projet et ceux créés depuis la console sont membres de `neon_superuser`, qui possède notamment `CREATEROLE`, `BYPASSRLS`, `pg_read_all_data` et **`pg_write_all_data`** [Vérifié : https://neon.com/docs/manage/roles, consulté le 2026-10-23]. Autrement dit : dans l'éditeur SQL de la console, **tu peux tout lire et tout modifier**. C'est pour cela que la console sert à l'**amorçage** et à la **préproduction**, et jamais à la consultation quotidienne de la production.

Première requête à taper, **toujours**, avant toute autre :

```sql
SELECT environment FROM raynox.deployment_marker;
-- 'local', 'staging' (préproduction) ou 'production' (L03 §2.17)
```

*Les 19 tables du schéma `raynox` (L03 v2 §2.18), en une phrase chacune.*

| Famille | Tables | En bref |
|---|---|---|
| Référentiel | `store`, `department`, `public_holiday`, `business_setting` | Le magasin, les rayons et leurs couleurs, les jours fériés, les paramètres (pause, repos, magnétisme, méthode de pause `break_rule`, tolérance `contract_tolerance_minutes`) |
| Personnes | `employee`, `employment_contract`, `department_assignment` | Les salariés, leurs contrats datés (minutes par semaine), leurs rattachements temporaires datés |
| Comptes et droits | `app_user`, `department_permission` | Les comptes (avec `must_change_password` : vrai tant qu'un mot de passe temporaire n'a pas été changé) et les droits Lecture / Édition par rayon |
| Planning | `planning_week`, `shift_draft`, `planning_publication`, `shift_published` | L'enveloppe rayon × semaine (avec deux compteurs : `draft_version` pour les créneaux, `notes_version` pour les notes), les créneaux du brouillon, chaque publication, les créneaux figés |
| Absences et notes | `absence`, `day_note`, `day_note_published` | « Absent » / « Congés » ; les notes de journée en cours ; les notes **du rayon et du magasin figées** à chaque publication |
| Technique | `audit_event`, `deployment_marker`, `api_idempotency` | Le journal d'audit (ajout seul) ; l'étiquette « local / staging / production » ; la mémoire des écritures déjà faites (purgée après 24 h) |

À cela s'ajoutent les tables de Django et d'allauth (sessions, MFA, index des sessions `usersessions_usersession`…), que **personne** ne lit à la main et auxquelles `raynox_readonly` n'a pas accès (L03 §2.5).

**Trois tables figées** (`planning_publication`, `shift_published`, `day_note_published`) ne sont **jamais** remplies à la main : seul le bouton « Publier » les écrit, et l'API n'a même pas le droit de les modifier ensuite (L03 §2.18).

*Requêtes de lecture sûres.* Une requête qui commence par `SELECT` ne modifie rien. Bonnes habitudes :
- toujours un `LIMIT` (`LIMIT 20`) pour ne pas afficher des milliers de lignes ;
- nommer les colonnes au lieu de `SELECT *` sur les tables qui contiennent des données personnelles ;
- en production, passer par les **vues `diag.*`**, qui ne montrent ni noms, ni contrats, ni données d'authentification (L03 §5.4).

```sql
-- Combien de lignes dans chaque table ? (vue de diagnostic, sans donnée personnelle)
SELECT table_name, approx_rows FROM diag.v_table_sizes ORDER BY table_name;

-- État des plannings : brouillon, publié, publié avec modifications non publiées
-- (« modifications non publiées » si draft_version > source_draft_version
--  OU notes_version > source_notes_version : une note seule suffit)
SELECT department, week_start, draft_version, source_draft_version,
       notes_version, source_notes_version, last_publication
FROM diag.v_planning_status
ORDER BY week_start DESC
LIMIT 20;

-- Comptes : rôle, actif, dernière connexion, nombre de droits (aucune empreinte, aucun secret)
SELECT global_role, is_active, last_login, permission_count FROM diag.v_accounts;
```

*Créer ses propres données de test : les trois méthodes de D-021.*

| Méthode | Quand l'utiliser | Avantages | Limites |
|---|---|---|---|
| **1. Par l'application** (écrans d'administration et de planning) | Toujours en premier ; **seule méthode recommandée en production** | Toutes les règles et autorisations sont appliquées ; tout est journalisé dans l'audit | Plus lent pour de gros volumes |
| **2. En SQL dans la console Neon** (procédure modèle §3.2) | Préproduction, ou base locale ; pour fabriquer vite une situation précise (repos de 9 h, journée coupée, congés) | Rapide, et excellent exercice de SQL | Contourne les règles de l'API : seules les contraintes de la base protègent. **Ne crée pas de comptes** (les mots de passe doivent être hachés par Django) |
| **3. Le jeu de données fictives modifiable** (`backend/db/seeds/`, chargé par une commande Django) | Local et préproduction, pour repartir d'une situation connue | Reproductible, versionné dans Git, relu par Cyber (aucune donnée réelle) | Il faut modifier un fichier, puis relancer la commande |

*Les migrations Django.* Une **migration** est un fichier Python, rangé dans `backend/*/migrations/`, qui décrit une modification du schéma (ajouter une table, une colonne, une contrainte). Elles s'appliquent dans l'ordre et Django note celles déjà appliquées dans la table `django_migrations`.

| Commande | Ce qu'elle fait | Où l'utiliser |
|---|---|---|
| `uv run python manage.py makemigrations` | Compare les modèles Python (`models.py`) avec les migrations existantes et **écrit** un nouveau fichier de migration. Ne touche pas la base. | Local (en pratique, ce sont les agents BDD et Backend qui la lancent pendant le développement) |
| `uv run python manage.py sqlmigrate planning 0007` | **Affiche** le SQL qu'exécuterait la migration n° 0007 de l'application `planning`, sans rien exécuter. Ce SQL est collé dans la PR (L01 v2 §5.2). | Local, pour **relire** avant d'accepter la PR |
| `uv run python manage.py showmigrations` | Liste les migrations, avec `[X]` pour celles déjà appliquées | Local, préproduction |
| `uv run python manage.py migrate` | **Applique** les migrations manquantes à la base désignée par la variable de connexion | **Local seulement.** En préproduction et en production, les migrations passent par le **job GitHub Actions manuel** approuvé, avec `raynox_owner`, **après une sauvegarde** (L01 v2 §5.2) |

Deux règles d'or : **une migration appliquée en production n'est jamais modifiée** (on en écrit une nouvelle) ; **l'API ne lance jamais de migration au démarrage** (elle n'en a pas le droit, RB-10).

*Les rôles PostgreSQL.* Un rôle est un compte de connexion à la base avec des droits précis (L03 §5.1).

| Rôle | Qui l'utilise | Ce qu'il peut faire | Analogie |
|---|---|---|---|
| `raynox_owner` | Le job de migration ; toi en urgence (break-glass) | Créer, modifier, supprimer des tables | Le **maître d'œuvre**, qui a les plans et les clés du chantier |
| `raynox_app` | L'API sur Render | Lire et écrire les données métier, **sans** modifier la structure ; ajout seul dans l'audit | Le **cuisinier** : il cuisine, il ne casse pas les murs |
| `raynox_readonly` | **Toi, au quotidien** | Lire les vues `diag.*`, rien d'autre | Le **visiteur** avec un badge « lecture seule » |
| `raynox_backup` | Le job de sauvegarde nocturne | Lire toutes les tables pour faire la copie | Le **convoyeur de fonds** |

Être SUPER_ADMIN dans l'application **ne te donne aucun droit dans la base** (L05 §5.1). Ce sont deux choses séparées, exprès.

**Exercice pratique** (local, puis préproduction ; jamais en production) :
1. En local, avec `psql` ou pgAdmin : exécute la requête `deployment_marker`, puis les trois requêtes `diag.*` ci-dessus.
2. Liste les colonnes d'une table : `SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'raynox' AND table_name = 'shift_draft' ORDER BY ordinal_position;`
3. Méthode 1 : crée un rayon « Rayon Essai » dans l'application locale. Méthode 2 : déroule la procédure §3.2 sur la **préproduction**. Méthode 3 : modifie un prénom dans le jeu de données fictives, recharge-le en local, vérifie le changement.
4. Lance `sqlmigrate` sur une migration existante et explique trois lignes du SQL affiché.
5. Connecte-toi en `raynox_readonly` (local) et essaie `SELECT * FROM raynox.app_user;` : la base doit refuser (`permission denied`). Tu viens de vérifier le moindre privilège.

**Je sais le faire seul** quand je vérifie toujours l'environnement avant d'agir, que je crée une semaine de planning fictive en SQL en moins de 30 minutes sur la préproduction, et que j'explique sans notes à quoi sert chaque rôle.

---

### Module E — Comptes et droits

Ce module se suit **en deux temps**, parce que les fonctions arrivent à deux phases différentes de L07 :
- **E1 — Ton compte (phase 1, 1 h 30)** : MFA de ton compte SUPER_ADMIN, codes de secours, break-glass. Le MFA du SUPER_ADMIN et la création du premier compte SUPER_ADMIN font partie du socle (phase 1).
- **E2 — Les comptes de l'alpha (phase 4, 2 h)** : comptes de test, droits par rayon, désactivation, réinitialisation. Les écrans d'administration arrivent en phase 4.

Dans le contenu ci-dessous, les paragraphes « Ton propre MFA » et « Break-glass » relèvent de E1 ; les autres de E2.

**Objectif.** Gérer les comptes de l'alpha (environ 3 personnes) dans l'application : créer, donner des droits par rayon, désactiver, réinitialiser un mot de passe ; protéger ton propre compte par le MFA et savoir le récupérer en dernier recours.

**Prérequis.** E1 : modules A, C et D, préproduction de la phase 1. E2 : E1, application de préproduction de la phase 4 (ou locale).

**Durée estimée.** 3 à 4 h au total (E1 : 1 h 30 ; E2 : 2 h).

**À la fin, tu sauras :**
- créer un compte de test et remettre sa phrase de passe temporaire correctement ;
- attribuer **Lecture** ou **Édition** sur un rayon, et retirer un droit ;
- désactiver un compte et vérifier que ses sessions sont coupées ;
- réinitialiser le mot de passe d'un utilisateur ;
- activer le MFA de ton compte, conserver les codes de secours ;
- expliquer et répéter la procédure **break-glass**.

**Contenu.**

*Le modèle de droits en une minute (L04 §1).* Chaque personne a, **pour chaque rayon**, un niveau : **Aucun** (par défaut, aucune ligne en base), **Lecture** (planning publié seulement), **Édition** (brouillon, sauvegarde **et** publication, D-015). Toi seul (SUPER_ADMIN) attribues ces niveaux. Aucun droit n'est déduit du rayon habituel : tout est explicite. Un salarié voit toujours **ses propres** créneaux publiés.

*Créer un compte de test.* Écran d'administration → Comptes → Nouveau (`POST /api/v1/admin/users`, contrats-api §3.9.3). L'application te demande de **confirmer ton mot de passe** (réauthentification), puis génère une **phrase de passe temporaire**, affichée **une seule fois** (L11 Q13, S4).

Format fixé par la Cybersécurité (L05 §4.8 bis) : **4 mots en minuscules séparés par des tirets**, tirés au hasard dans une liste de **7 776 mots** (exemple de forme seulement : `cerise-lampe-orage-tiroir`). Elle est **valable 72 h** : passé ce délai, elle ne fonctionne plus et tu en génères une nouvelle. Règles :
- tu la remets **en main propre** ou la fais recopier sur place ; jamais par SMS, messagerie ou e-mail (L05 §4.10) ;
- l'utilisateur doit la changer à sa première connexion. En base, c'est la colonne `app_user.must_change_password` (L03 v2 §2.4) : elle vaut `true` à la création et après chaque réinitialisation ; tant qu'elle vaut `true`, l'API n'accepte que le changement de mot de passe et la déconnexion (contrats-api §2.6). Elle repasse à `false` quand la personne a choisi son propre mot de passe ;
- si tu l'as perdue avant de la remettre, tu relances une réinitialisation : une nouvelle remplace l'ancienne ;
- [Recommandation, L11 S7] si les testeurs sont de vraies personnes, donne-leur des **identifiants neutres** (`testeur1`, `testeur2`…) plutôt que leur vrai nom, et demande-leur d'utiliser pour RaynoxPlanning un mot de passe qui ne sert **nulle part ailleurs** (stratégie de protection des données §0).

*Ton premier compte SUPER_ADMIN (E1).* Il n'est **pas** créé par une page web : une commande dédiée, lancée une seule fois par un job GitHub approuvé, le crée (L05 §4.9 point 4). Il n'existe aucune page « créer le premier administrateur » qui resterait accessible.

*Attribuer un droit.* Tableau « personnes × rayons » → choisir Lecture ou Édition (réauthentification exigée). L'effet est **immédiat**. Donner **Édition** rend le MFA obligatoire pour cette personne (contrats-api §3.9.4) : à sa prochaine action, l'application lui demande de l'enregistrer.

*Désactiver un compte.* Bouton « Désactiver » : la personne ne peut plus se connecter et **toutes ses sessions sont révoquées** immédiatement (T-19). On ne supprime pas : l'historique reste cohérent. Tu ne peux pas te désactiver toi-même (403 `SELF_ACTION_FORBIDDEN`).

*Réinitialiser un mot de passe* (D-019 : pas d'e-mail). « Réinitialiser » → nouvelle phrase de passe temporaire (même format : 4 mots, valable 72 h) affichée une fois → remise en main propre → changement obligatoire à la première connexion. Ses sessions sont révoquées. Son MFA n'est **pas** supprimé ; s'il a perdu son téléphone, c'est une action séparée « Réinitialiser le MFA ».

*Ton propre MFA.* Obligatoire et non négociable pour toi (L05 §4.3, RB-05). Méthodes : **passkey** (sur ton téléphone ou ton PC) de préférence, application TOTP acceptée, **pas de SMS**. À l'activation, l'application te donne des **codes de secours** à usage unique : imprime-les, range-les dans un lieu physique sûr (enveloppe, coffre), jamais en photo dans ton téléphone, jamais dans le dépôt.

*Break-glass : la vitre à briser en dernier recours* (L05 §4.9 et §4.10). Si tu as perdu à la fois ton facteur MFA **et** tes codes de secours :
1. tu te connectes à **GitHub** (avec ton propre MFA et, au besoin, **tes codes de secours GitHub**, eux aussi imprimés) ;
2. tu lances à la main le workflow d'urgence, dans un **environnement protégé** qui exige ton approbation ;
3. il exécute une commande Django relue et testée, qui ne fait **qu'une chose** : réinitialiser ton MFA et forcer un changement de mot de passe, puis écrire `BREAK_GLASS_USED` dans le journal d'audit ;
4. tu te reconnectes, tu changes ton mot de passe, tu réenregistres ton MFA, tu imprimes de nouveaux codes, tu relis le journal d'audit.

Il n'existe **aucune** route secrète, aucun mot de passe maître, aucune variable `ADMIN_BYPASS`. Conséquence importante : **ton compte GitHub est la clé de secours de tout le reste**. Ses propres codes de secours méritent le même soin que ceux de l'application.

*« Voir en tant que… ».* L07 place cette fonction **après l'alpha** : elle n'est donc pas dans ce module pour l'instant. Ce report modifie le cahier des charges (§3.6) ; l'Agent 7 a demandé qu'il te soit soumis dans L11 (revue de l'étape 4).

**Exercice pratique E1** (préproduction, phase 1) :
1. Active le MFA de ton compte SUPER_ADMIN **de préproduction** (passkey ou TOTP), imprime les codes de secours, teste-en un.
2. **Répétition break-glass** : déroule les quatre étapes et retrouve l'entrée `BREAK_GLASS_USED` dans le journal d'audit.

**Exercice pratique E2** (préproduction, phase 4, comptes fictifs « testeur-lecture », « testeur-edition ») :
1. Crée les deux comptes. Donne Lecture sur « Caisses » au premier, Édition sur « Caisses » au second.
2. Dans une fenêtre de navigation privée, connecte-toi avec « testeur-lecture » : l'application exige d'abord un nouveau mot de passe (`must_change_password`). Vérifie ensuite qu'il voit le planning publié et pas le brouillon.
3. Connecte « testeur-edition » : il doit être invité à enregistrer un MFA.
4. Réinitialise le mot de passe de « testeur-lecture », vérifie que sa session ouverte est coupée.
5. Désactive « testeur-edition », vérifie qu'il ne peut plus se connecter.

**Je sais le faire seul** quand, pour E1, mes codes de secours (application **et** GitHub) sont imprimés et rangés et que j'ai réussi la répétition break-glass ; et quand, pour E2, je fais les étapes 1 à 5 sans fiche.

---

### Module F — Déployer et revenir en arrière

**Objectif.** Mettre en ligne une nouvelle version dans le bon ordre, gérer les variables d'environnement par contexte, et revenir à la version précédente en sachant ce que ce retour **ne** répare **pas**.

**Prérequis.** Modules B, C, D et E1. Accès Netlify, Render, Neon, GitHub avec MFA (module H).

**Quand.** En trois temps, selon L07 : **phase 1**, suivre les déploiements automatiques de la préproduction ; **phase 3**, répéter le retour arrière en préproduction (exercice ci-dessous) ; **phase 5**, première mise en production réelle, avec l'ordre complet.

**Durée estimée.** 4 h.

**À la fin, tu sauras :**
- dérouler l'ordre de mise en production : sauvegarde → migrations → API → interface ;
- vérifier les variables d'environnement de chaque contexte (production / préproduction) ;
- revenir à un déploiement précédent sur Render et sur Netlify ;
- dire pourquoi un retour arrière ne restaure jamais la base.

**Contenu.**

*Le circuit normal.* Une PR fusionnée dans `main` met automatiquement à jour la **préproduction** (L06 v2 §5). La **production** est déployée **à la main**, après validation, et regroupée (au plus une ou deux fois par semaine) parce que chaque déploiement de production Netlify coûte **15 crédits** sur 300 par mois [Vérifié : https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/, consulté le 2026-10-23].

*L'ordre de mise en production* (L01 v2 §9, L06 v2 §5) :
1. **Checklist** de L05 §9 (version courte) ;
2. **Sauvegarde** : lancer le workflow de sauvegarde à la main + instantané manuel Neon (L02 v2 §5.4, point 7) ;
3. **Migrations** : job GitHub Actions manuel, que tu approuves ;
4. **API** : déploiement manuel du service Render de production ;
5. **Interface** : publication du déploiement Netlify ;
6. **Vérification** : `GET /api/v1/health`, connexion, ouverture d'une semaine, diagnostics (C-05).

*Variables d'environnement par contexte.* Sur Netlify, une variable a par défaut **une seule valeur pour tous les contextes** ; il faut définir explicitement une valeur par contexte (L05 T-14, [Vérifié par Cyber le 2026-10-22]). Règle : les secrets de production n'existent **que** dans le contexte Production ; la préproduction a ses propres valeurs, **différentes** (deux secrets de signature distincts, L05 T-14 condition 1). Sur Render, chaque service (production, préproduction) a ses propres variables.

*Le proxy signé est dans `netlify.toml`.* Netlify exige que le proxy **signé** `/api/*` soit déclaré dans le fichier de configuration `netlify.toml`, et non dans un fichier `_redirects` (revue de l'Architecte A-01, L01 v2.1 §7.2). La règle contient une adresse « marqueur », remplacée au moment du build par la variable `API_ORIGIN` **du contexte** (production ou préproduction) ; le build échoue si le marqueur reste. Chaque contexte a **son propre** `API_PROXY_SIGNING_SECRET`. Ce que tu vérifies : `API_ORIGIN` et `API_PROXY_SIGNING_SECRET` ont bien une valeur **par contexte** chez Netlify, et le secret de chaque contexte est le même que celui du service Render correspondant. Tu ne modifies jamais `netlify.toml` toi-même : c'est un fichier à fort impact, relu par Cyber (L06 v2 §3).

*Revenir en arrière.*

| Où | Comment | Ce qu'il faut savoir |
|---|---|---|
| **Render** (API) | Service → **Deploys** → choisir un déploiement réussi → **Rollback** → **Rollback to this deploy** [Vérifié : https://render.com/docs/rollbacks, consulté le 2026-10-23] | Sur l'offre gratuite, retour possible **seulement vers les deux déploiements précédents les plus récents** [Vérifié : https://render.com/docs/free, consulté le 2026-10-23]. Un retour arrière depuis le tableau de bord **désactive le déploiement automatique** du service ; on le réactive dans **Settings** [Vérifié : rollbacks]. Les variables d'environnement reprennent celles du déploiement visé [Vérifié : rollbacks] : une variable corrigée depuis peut donc revenir à son ancienne valeur. **Règle absolue : après la rotation d'un secret, ne jamais revenir à un déploiement antérieur à cette rotation** : il remettrait l'ancien secret, révoqué (panne) ou compromis (faille). On corrige en avant : nouveau déploiement de l'ancien code avec les variables actuelles (L01 v2.1 §6). |
| **Netlify** (interface) | **Deploys** → choisir un déploiement réussi → **Publish deploy**. C'est instantané et ne reconstruit rien [Vérifié : https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/, consulté le 2026-10-23] | Ce retour **ne consomme pas de crédits** [Vérifié : page des crédits citée plus haut]. Si la publication automatique est active, le prochain déploiement Git l'écrasera : utiliser **Lock to stop auto publishing** [Vérifié : manage deploys] |
| **Base** (Neon) | **Aucun bouton** de retour arrière lié au code | Voir ci-dessous |

*Ce qu'un retour arrière ne restaure pas : la base.* Revenir à l'ancienne version du **code** ne remet pas les **données** ni le **schéma** dans leur état précédent [Vérifié pour Render : https://render.com/docs/rollbacks ne couvre que le code, la configuration et les disques]. Exemple : la version 1.4 ajoute une colonne ; tu reviens à la 1.3 ; la colonne est toujours là. C'est pourquoi les migrations suivent le principe « ajouter, migrer, puis supprimer » (L01 v2 §5.2) : la version précédente du code doit fonctionner avec le nouveau schéma. Pour remettre la **base** en arrière, il faut une **restauration** (module G), opération plus lourde, qui fait perdre les modifications faites depuis la sauvegarde.

> **Interdit : publier une deploy preview en production.** « Publish deploy » met le déploiement choisi **en production**. Une preview est construite pour le contexte preview : la règle signée de `netlify.toml` y vise l'**API de préproduction**, avec le secret de préproduction. La publier brancherait le site de production sur la préproduction. Sur Netlify, on ne publie que des déploiements **de production** antérieurs. Après tout retour arrière, on vérifie le **contexte** (étiquette « Production » du déploiement publié) et la **cible du proxy** (les données affichées sont celles de la bonne base).

**Exercice pratique** (préproduction et site Netlify d'entraînement), chaque étape avec son critère observable :
1. **Retour arrière Render.** Fusionne une petite PR qui touche l'API. Note le commit affiché par les diagnostics (`commit` dans `GET /api/v1/admin/diagnostics`, C-05) sur la préproduction. Fais un retour arrière vers le déploiement précédent du service Render **de préproduction**. *Réussi si* `commit` affiche l'identifiant précédent **et** si Render indique que le déploiement automatique est désactivé. Réactive-le ensuite (*réussi si* le réglage apparaît activé dans **Settings**).
2. **Retour arrière Netlify**, sur un **site d'entraînement** (un second site Netlify gratuit, page statique avec un texte visible) : publie deux versions de production (« Version 1 », puis « Version 2 »), puis **Publish deploy** sur le déploiement de production « Version 1 ». *Réussi si* la page affiche « Version 1 » **et** si le déploiement publié porte l'étiquette de contexte « Production ». Republie ensuite le plus récent.
3. **Isolation des contextes**, vérifiée par une requête et non à l'œil (les secrets ne doivent jamais être affichés côte à côte) : depuis une deploy preview, ouvre une page de données. *Réussi si* elle affiche les données **fictives de préproduction** (par exemple les rayons « (test) ») ; l'essai d'une preview vers l'API de production doit recevoir **403** (test automatique de QA, L09 P-03 bis, dont tu lis le résultat dans la CI ou le rapport de recette).
4. Après les étapes 1 et 2 : *réussi si* `GET /api/v1/health` répond `{"status":"ok"}` sur la préproduction et si le site d'entraînement affiche la dernière version.

**Je sais le faire seul** quand je récite l'ordre de mise en production, que j'ai réussi les étapes 1 à 4 avec leurs critères, et que j'explique avec un exemple pourquoi la base ne revient pas en arrière et pourquoi on ne publie jamais une preview.

---

### Module G — Sauvegardes

**Objectif.** Savoir chaque jour si la sauvegarde a marché, et chaque mois **prouver** qu'elle est restaurable : la télécharger, la déchiffrer, la restaurer sur une base de test, vérifier.

**Prérequis.** Modules C et D. Ta paire de clés `age` (clé publique dans GitHub, clé privée **hors ligne** en deux copies).

**Durée estimée.** 4 à 5 h la première fois ; ensuite 30 à 45 min par mois.

**À la fin, tu sauras :**
- lire le résultat du job de sauvegarde nocturne ;
- télécharger un artefact, le déchiffrer avec `age` ;
- le restaurer dans une base **locale** de test et vérifier les comptages ;
- consigner le test dans ton carnet de bord.

**Contenu.**

*Le montage (L02 v2 §5).* Chaque nuit, GitHub Actions : (1) copie la base de production avec `pg_dump` et le rôle `raynox_backup` ; (2) **restaure** cette copie dans un PostgreSQL jetable et vérifie les comptages ; (3) **chiffre** la copie avec ta clé **publique** `age` ; (4) la conserve comme **artefact** 30 jours. Si une étape échoue, le job est rouge et GitHub t'envoie un e-mail [Hypothèse : réglage par défaut des notifications].

*Les deux clés `age`.* La clé **publique** sert à fermer le coffre : on peut la donner à tout le monde (elle est dans GitHub). La clé **privée** est la seule qui ouvre : elle reste sur ton PC **hors dossier synchronisé** et sur une clé USB ou une feuille au coffre. **Perdre les deux copies = n'avoir aucune sauvegarde** (L05 T-15, condition 2). *La clé privée est protégée par une phrase de passe* (demande de la Cybersécurité). Ton PC est sous **Windows 11 Home**, sans BitLocker : un fichier de clé en clair serait lisible par quiconque accède au disque ou à la clé USB. `age` sait chiffrer le fichier de clé lui-même avec une phrase de passe ; lors du déchiffrement d'une sauvegarde, il la demande automatiquement (« *If an identity file passed to `-i` is a passphrase encrypted age file, it will be automatically decrypted* ») [Vérifié : https://github.com/FiloSottile/age, section « Passphrase-protected key files », consulté le 2026-10-23].

Génération (une fois, en **phase 1**, quand le job de sauvegarde est mis en place) :

```text
age-keygen | age -p -o C:\RaynoxCles\age-cle-privee.age
```

- `age-keygen` fabrique une nouvelle paire de clés et l'écrit sur sa sortie.
- `|` (le « tuyau ») envoie cette sortie à la commande suivante **sans l'écrire en clair sur le disque**. Tape cette commande dans l'**invite de commandes `cmd`** (ou Git Bash), pas dans Windows PowerShell 5.1, qui peut réencoder le texte transmis entre deux programmes [Hypothèse : comportement de PowerShell 5.1 avec les programmes externes ; à vérifier au premier essai en déchiffrant aussitôt un petit fichier de test].
- `age -p` chiffre ce qu'il reçoit avec une **phrase de passe**, qu'il te demande deux fois. Choisis une phrase de passe générée par ton gestionnaire (au moins 5 mots), différente de toutes les autres.
- `-o …\age-cle-privee.age` : le fichier obtenu, la clé privée **chiffrée**.
- La ligne `Public key: age1...` s'affiche à l'écran : c'est la clé **publique** à donner au workflow. [Hypothèse : `age-keygen` l'affiche quand sa sortie est redirigée ; si ce n'est pas le cas, ne la reconstitue pas en déchiffrant la clé sur le disque, demande de l'aide.]

Rangement : le fichier `.age` en deux copies (PC hors OneDrive + clé USB au coffre) ; la **phrase de passe** dans ton gestionnaire **et** sur une feuille rangée **ailleurs** que la clé USB. Il faut **les deux** pour lire une sauvegarde ; perdre la phrase de passe revient à perdre la clé. Installation de `age` possible sous Windows avec `winget install --id FiloSottile.age` [Vérifié, même page].

*Lire le résultat du job.* GitHub → dépôt → onglet **Actions** → workflow de sauvegarde → dernière exécution [Vérifié : https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/downloading-workflow-artifacts, consulté le 2026-10-23]. Coche verte = sauvegarde faite **et** restauration de test réussie. Dans le résumé : comptages par table (jamais de données). La checklist de L05 §9 exige une sauvegarde réussie de moins de 24 h avant tout déploiement.

*Le test mensuel, en résumé* (la procédure complète sera G-03 du guide, §3.1) :

| Étape | Commande ou action | Ce qu'elle fait |
|---|---|---|
| 1 | Actions → exécution récente → section **Artifacts** → télécharger | Récupère le fichier chiffré `*.dump.age` (illisible sans ta clé) |
| 2 | `age -d -i C:\RaynoxCles\age-cle-privee.age -o C:\RaynoxRestauration\sauvegarde.dump C:\RaynoxRestauration\sauvegarde.dump.age` | **Déchiffre** : `-d` = déchiffrer, `-i` = fichier de clé privée (ici chiffré : `age` te **demande la phrase de passe**), `-o` = fichier de sortie [Vérifié : syntaxe `age -d -i key.age`, page `age` citée]. Tape la phrase de passe au clavier, jamais en argument de la commande (elle resterait dans l'historique de PowerShell). Le dossier de sortie **n'est pas** synchronisé par OneDrive : la copie déchiffrée contient des empreintes de mots de passe et des secrets MFA. |
| 3 | Créer une base locale vide `raynox_restore_test` et y exécuter le **script d'amorçage des rôles** (`backend/db/roles/`, L03 §5.2) | Les rôles ne sont pas dans la sauvegarde (L03 §5.5) : il faut les recréer d'abord |
| 4 | `pg_restore --no-owner --role=raynox_owner -d raynox_restore_test C:\RaynoxRestauration\sauvegarde.dump` | Recharge tables et données dans la base de test (L03 §8). `--no-owner` : ne pas essayer de redonner les tables aux propriétaires d'origine ; `--role` : tout créer au nom de `raynox_owner` |
| 5 | Requêtes de contrôle (comptages par table, totaux des dernières publications, dernière migration) | Compare avec le résumé du job |
| 6 | **Ne jamais lancer l'API sur cette copie** ; `deployment_marker` y vaut `production` (L03 §8, point 4) | Évite qu'une copie locale se fasse passer pour la production |
| 7 | Supprimer la base de test **et** le fichier déchiffré ; ranger le fichier **chiffré** sur le support hors ligne, en gardant **les 3 dernières copies mensuelles** au plus (stratégie de protection des données §5.1) | Minimisation (RGPD) |
| 8 | Noter dans le carnet : date, sauvegarde utilisée, comptages, résultat | Preuve exigée : deux mois sans test = RB-07 n'est plus levé (L05 T-15) |

**Exercice pratique.** En **phase 1** (critère de validation de L07 : « le propriétaire a déchiffré lui-même une sauvegarde ») : dès que le job de sauvegarde tourne sur la base de **préproduction**, déroule les huit étapes. En **phase 5**, avant l'ouverture de l'alpha, refais un test complet sur la sauvegarde de la **production** et une restauration complète à blanc sur une branche Neon de test (stratégie de protection des données §6.4).

**Je sais le faire seul** quand j'ai réussi deux tests complets à au moins une semaine d'intervalle sans relire la procédure, et que les deux copies de ma clé privée sont rangées à deux endroits différents.

---

### Module H — Sécurité au quotidien

**Objectif.** Prendre les réflexes qui protègent l'application et tes comptes : MFA partout, gestionnaire de mots de passe, repérer une configuration dangereuse, réagir à une fuite, connaître les interdits de la production.

**Prérequis.** Module A. Ce module commence **dès le module B** et **avant la phase 0** : L07 te demande de créer toi-même les comptes GitHub, Netlify, Render et Neon, **sans carte bancaire et avec le MFA partout**, avant le prototype (procédure E-00, §3.1). Il se termine en phase 5 (exercice de fuite à blanc).

**Durée estimée.** 3 h, puis 15 min par semaine.

**À la fin, tu sauras :**
- activer et vérifier le MFA sur chaque compte technique ;
- ranger chaque secret dans un gestionnaire de mots de passe ;
- reconnaître les configurations dangereuses de la liste ci-dessous ;
- déclencher la procédure de fuite de secret ;
- citer les actions interdites en production.

**Contenu.**

*1. MFA sur tous les comptes techniques (RB-05).* Ce sont souvent eux, et non l'application, les vrais maillons faibles (T-20).

| Compte | Pourquoi il est critique | À faire |
|---|---|---|
| **Messagerie de récupération** (l'adresse qui reçoit les « mot de passe oublié » des autres comptes) | Qui la contrôle peut reprendre **tous** les autres comptes | MFA **en premier** ; codes de secours imprimés |
| **GitHub** | Code, workflows, sauvegardes chiffrées, **clé du break-glass** | MFA (passkey ou application) ; codes de secours imprimés |
| **Neon** | Accès direct à la base | MFA |
| **Render** | Variables secrètes de l'API | MFA |
| **Netlify** | Site, proxy, secret de signature | MFA |
| **Gestionnaire de mots de passe** | Il contient tout | Phrase maîtresse longue, MFA si proposé, kit de secours imprimé |

La disponibilité gratuite du MFA sur chacun de ces services est une **hypothèse forte** à vérifier compte par compte au moment de l'activation (L01 v2 §11.2, RB-05).

*2. Gestionnaire de mots de passe.* Un mot de passe différent, long et **généré** pour chaque compte. Ton compte SUPER_ADMIN : 15 caractères minimum, générés (L11 S4). Les mots de passe des rôles de base : au moins 32 caractères, générés, jamais tapés à la main (L05 §5.3). Le gestionnaire est **l'unique** endroit où vivent tes secrets, en dehors des réglages des hébergeurs.

*3. Reconnaître une configuration dangereuse.* Si tu vois l'un de ces signes, **tu t'arrêtes** et tu demandes une revue Cyber :

| Signe | Pourquoi c'est dangereux | Référence |
|---|---|---|
| Une variable `VITE_` qui contient `SECRET`, `KEY`, `PASSWORD`, `postgres://` | Elle est publiée dans le navigateur | Cahier §8.2 |
| `DJANGO_DEBUG=true` (ou `DEBUG = True`) en production | Les pages d'erreur montrent des détails internes | RB-16 |
| `ALLOWED_HOSTS` ou `CSRF_TRUSTED_ORIGINS` contenant `*` ou `*.netlify.app` | N'importe quel site pourrait se faire accepter | RB-18 |
| `DATABASE_URL` de Render qui contient `raynox_owner` ou le rôle de la console Neon | L'API aurait le droit de détruire le schéma | RB-10 |
| Le même `API_PROXY_SIGNING_SECRET` en production et en préproduction | Une preview mal routée pourrait atteindre la production | L05 T-14 |
| Une variable de production définie aussi pour les deploy previews | Même raison | RB-08 |
| Le dépôt GitHub passé en **public** | Historique, workflows et artefacts exposés | L06 v2 §8 |
| `SECRETS_SCAN_ENABLED=false` sur Netlify | Coupe le filet de sécurité | L06 v2 annexe A §4.4 |
| Une carte bancaire enregistrée chez un fournisseur | Fin de la garantie « coupure plutôt que facture » | D-008 |
| Un fichier `.env`, `*.dump`, `*.age`, `age-cle*.txt` dans `git status` | Il est sur le point d'être commité | L06 v2 §7 |

*4. Réagir à une fuite de secret.* Procédure complète au §3.3. Le réflexe à retenir : **révoquer, régénérer, vérifier**. Supprimer le secret du code ne suffit pas.

*5. Ce qu'il ne faut jamais faire en production.*
1. Taper un `UPDATE` ou un `DELETE` dans la console Neon de production (T-22).
2. Utiliser `raynox_owner` ou le rôle de la console pour « juste regarder » : la consultation se fait en `raynox_readonly`.
3. Lancer `manage.py migrate` depuis ton PC sur la production : les migrations passent par le job approuvé, après sauvegarde.
4. Restaurer une sauvegarde sans avoir vérifié **deux fois** la base cible.
5. Copier la base de production vers ton PC ou la préproduction sans anonymisation (exigence n° 8), hors test de restauration mensuel encadré.
6. Activer `DEBUG`, monter l'admin Django, créer un compte de test en production (RB-16).
7. Désactiver gitleaks, le scan de secrets de Netlify ou un contrôle de la CI « pour que ça passe ».
8. Coller un message d'erreur, une capture ou un fichier `.env` dans une conversation sans l'avoir relu.
9. **Enregistrer une carte bancaire** chez Netlify, Render, Neon ou GitHub, même « pour débloquer » un service suspendu (D-008). Sans carte, chaque service **coupe** au lieu de facturer : c'est ta protection financière.

*6. La routine du lundi (15 min).* MFA toujours actifs ? Dernière sauvegarde verte ? Alertes de dépendances (`pip-audit`, `npm audit`) dans la CI ? Un correctif de sécurité Django annoncé (abonnement django-announce, L01 v2 §4) ? Consommation des forfaits (module I) ?

**Exercice pratique.**
1. Active le MFA sur les six comptes du tableau ; imprime les codes de secours ; note dans le carnet « MFA activé le … » (sans aucun code). *Réussi si* une déconnexion puis une reconnexion à chaque compte demande bien le second facteur.
2. **Exercice de fuite à blanc**, dans ton **dépôt d'entraînement seulement** (module B). Une valeur `CHANGE_ME…` ne serait **pas** détectée par gitleaks, qui l'ignore exprès. Ajoute donc au dépôt d'entraînement une règle gitleaks d'exercice qui reconnaît le motif `RAYNOX_EXERCICE_` suivi de 16 chiffres : c'est un motif volontairement irréaliste, qui ne ressemble à aucun vrai secret (cadrage §2, règle 2). Écris `RAYNOX_EXERCICE_0000000000000000` dans un fichier, tente un commit, puis déroule la procédure §3.3 comme si c'était réel, en chronométrant. *Réussi si* gitleaks **bloque** le commit en citant le fichier et la ligne, si ta fiche d'incident est complète (étape 7 de §3.3, sans valeur) et si le tout prend moins de 30 minutes.
3. Passe la liste du point 3 sur les variables de Render et Netlify de **préproduction**, en lisant les **noms** et les contextes, jamais les valeurs secrètes. *Réussi si* aucune ligne du tableau n'est concernée, ou si chaque écart est noté et signalé à Cyber.

**Je sais le faire seul** quand mes six comptes ont un MFA vérifié, que j'ai fait l'exercice de fuite à blanc en moins de 30 minutes, et que je cite de mémoire au moins sept des neuf interdits.

---

### Module I — Surveiller les forfaits gratuits

**Objectif.** Savoir où lire la consommation de chaque service gratuit, reconnaître une suspension, et avoir un plan si un fournisseur coupe ou change ses conditions.

**Prérequis.** Module F.

**Durée estimée.** 1 à 2 h, puis 10 min par semaine.

**À la fin, tu sauras :**
- trouver la consommation sur Netlify, Render, Neon et GitHub ;
- dire ce qui se passe quand un quota est atteint ;
- appliquer le plan de secours de L01 v2 §12.

**Contenu.**

| Service | Quota qui compte pour nous | Où le voir | Au dépassement |
|---|---|---|---|
| **Netlify** | 300 crédits par mois ; **15 par déploiement de production** ; previews gratuites ; un retour arrière ne consomme pas de crédit [Vérifié : page des crédits, consultée le 2026-10-23] | Page de suivi de consommation de l'équipe (guide « Monitor credit usage » de Netlify) [Non vérifié : emplacement exact du menu] | **Tous** les sites sont mis en pause et affichent « Site not available » ; pas d'achat possible sur Free [Vérifié, même page] |
| **Render** | 750 h d'instance par mois et par espace de travail ; un service endormi ne consomme pas [Vérifié : https://render.com/docs/free, consulté le 2026-10-23] | Tableau de bord → **Billing** → section **Monthly Included Usage** ; Render envoie un e-mail à l'approche de la limite et au dépassement [Vérifié, même page] | Tous les services gratuits suspendus jusqu'au mois suivant ; un trafic anormal peut aussi suspendre [Vérifié, même page] |
| **Neon** | Calcul (100 unités-heure par projet), stockage (1 Go par projet) [Vérifié par l'Architecte, L02 v2 §2.1] | Console → **Projects** (résumé) et page **Overview** du projet, panneau **Usage** ; chiffres possiblement en retard d'environ une heure [Vérifié : https://neon.com/docs/introduction/monitor-usage, consulté le 2026-10-23] | Calcul suspendu jusqu'au mois suivant ; au plafond de stockage, les écritures échouent ; **aucune donnée supprimée** [Vérifié par l'Architecte] |
| **GitHub Actions** | 2 000 min par mois, 500 Mo d'artefacts en dépôt privé [Vérifié par l'Architecte, L02 v2 §5.3] | Paramètres du compte → facturation / utilisation [Non vérifié : chemin exact] | Exécutions bloquées : **plus de sauvegarde** tant que ça dure [Vérifié par l'Architecte] |

*Que faire si un service est suspendu ?*
1. **Ne pas enregistrer de carte bancaire** pour débloquer (D-008, module H).
2. Identifier la cause : quota normal atteint (trop de déploiements ?) ou trafic anormal (robot ?).
3. Prévenir les 3 testeurs de l'alpha (message préparé à l'avance).
4. Si c'est **GitHub Actions** : faire une sauvegarde **manuelle** depuis ton PC avec `raynox_backup`, chiffrée avec `age` immédiatement (procédure G-05 du guide).
5. Attendre le mois suivant, ou appliquer le plan de déménagement.

*Plan de déménagement* (L01 v2 §12). Tout est standard : une sauvegarde `pg_dump` se restaure ailleurs (Supabase Free région Paris en secours pour la base), l'API se redéploie sur un autre hébergeur sans réécriture. Pour l'API, **aucun équivalent gratuit, sans carte et en UE n'est vérifié** : le repli temporaire est la lecture seule ou le retour aux données fictives. [Recommandation de L01] Faire **une fois** un déménagement à blanc pendant le développement.

**Exercice pratique.** Trouve la page de consommation de chacun des quatre services et note dans le carnet le chiffre du jour. Calcule combien de déploiements de production il te reste ce mois-ci sur Netlify.

**Je sais le faire seul** quand je retrouve les quatre pages en moins de cinq minutes et que je sais dire, pour chaque service, ce que voient les utilisateurs si le quota est dépassé.

---

## 3. Le futur guide d'administration (`docs/admin/`)

Le guide sera rédigé **pendant le développement**, procédure par procédure, au moment où chaque fonctionnalité existe vraiment, puis testé par toi en préproduction (L06 v2 §3 : propriétaire Agent 7, relecteurs Cyber, BDD, Architecte). Chaque procédure suit les **8 rubriques imposées** par le cahier des charges (§1, Agent 7) :

1. **Objectif** · 2. **Prérequis** · 3. **Étapes** · 4. **Commandes expliquées** · 5. **Résultat attendu** · 6. **Erreurs courantes** · 7. **Risques** · 8. **Retour arrière**

Organisation prévue des fichiers [Recommandation] : un fichier par section (`docs/admin/A-architecture.md`, `B-backend.md`, `C-postgresql.md`, `D-comptes.md`, `E-securite.md`), plus `docs/admin/README.md` (index, carnet de bord type, rappel « aucun secret dans une conversation »).

### 3.1 Sommaire détaillé

Pour chaque procédure : identifiant, titre, puis le contenu prévu des 8 rubriques, en résumé. « Phase » renvoie aux **phases 0 à 5 de L07** : c'est la phase où la procédure pourra être rédigée et testée, parce que la fonction existe alors (§5).

#### Section A — Architecture

| # | Procédure | Objectif | Prérequis | Étapes (résumé) | Commandes expliquées | Résultat attendu | Erreurs courantes | Risques | Retour arrière | Phase |
|---|---|---|---|---|---|---|---|---|---|---|
| A-01 | Comprendre les blocs de RaynoxPlanning | Savoir qui fait quoi | Aucun | Lire le schéma ; suivre un clic « Publier » | Aucune | Schéma redessiné de mémoire | Confondre Netlify (interface) et Render (API) | Aucun | Sans objet | 0 |
| A-02 | Où sont les secrets | Savoir où chaque secret vit et qui le lit | A-01 | Parcourir l'inventaire L06 §4.2 ; ouvrir les réglages de chaque hébergeur en **lecture** | Aucune | Tableau personnel « secret → emplacement » (sans valeurs) | Croire qu'une variable `VITE_` est privée | Afficher une valeur à l'écran pendant un partage d'écran | Sans objet | 1 |
| A-03 | Lire et modifier une variable d'environnement | Changer un réglage sans casser | A-02, MFA | Choisir le service et le **contexte** ; modifier ; redéployer si nécessaire. Pour le proxy : `API_ORIGIN` et `API_PROXY_SIGNING_SECRET` par contexte, utilisés par la règle signée de `netlify.toml` | Aucune (interfaces web) | Nouvelle valeur active après redéploiement | Oublier le contexte (production vs preview) ; oublier que Netlify a besoin d'un nouveau build ; chercher un fichier `_redirects` (il n'y en a pas) | Mettre un secret de production dans le contexte preview | Remettre l'ancienne valeur (gardée dans le gestionnaire) et redéployer | 1 |
| A-04 | Pourquoi l'application est lente le matin | Distinguer veille et panne | A-01 | Ouvrir `/api/v1/health` ; attendre ; vérifier le statut Render | `GET /api/v1/health` : réveille l'API sans toucher la base | Réponse `{"status":"ok"}` en moins d'une minute | Recharger en boucle (ne sert à rien) | Aucun | Sans objet | 1 |

#### Section B — Backend

| # | Procédure | Objectif | Prérequis | Étapes (résumé) | Commandes expliquées | Résultat attendu | Erreurs courantes | Risques | Retour arrière | Phase |
|---|---|---|---|---|---|---|---|---|---|---|
| B-01 | Installer le poste de travail Windows | Avoir tous les outils | Droits administrateur du PC | Installer Python, uv, Node, Git, PostgreSQL natif, gitleaks ; vérifier les versions | `python --version`, `uv --version`… : vérifient l'installation | Toutes les versions attendues s'affichent | Mauvaise version majeure de PostgreSQL ; dépôt cloné dans OneDrive | Faible | Désinstaller l'outil fautif | 1 |
| B-02 | Lancer le projet en local | API + interface sur le PC | B-01 | `.env`, `uv sync`, `migrate`, données fictives, `runserver`, `npm run dev` | Voir module C | Planning fictif visible sur `localhost:5173` | Port 8000 déjà pris ; `.env` incomplet | Faible (local) | `Ctrl+C` ; supprimer et recréer la base locale | 1 |
| B-03 | Arrêter et redémarrer (local, Render) | Relancer proprement | B-02 | Local : `Ctrl+C` puis relance. Render : **Manual Deploy** ou redémarrage du service | `Ctrl+C` : arrêt propre | Service de nouveau joignable | Confondre redémarrage et redéploiement | Coupure de quelques secondes | Sans objet | 1 |
| B-04 | Lire les journaux | Trouver ce qui s'est passé | B-02 | Local : terminal. Render : onglet **Logs**. GitHub : journal du job | Lecture des codes HTTP et des traces Python | Ligne d'erreur identifiée | Lire la trace de haut en bas | Copier un journal contenant une donnée dans une conversation | Sans objet | 1 |
| B-05 | Identifier une erreur courante | Diagnostiquer seul | B-04 | Arbre de décision : 401/403/404/409/500/503, base injoignable, signature refusée | `GET /api/v1/health/db` : teste la base | Cause nommée | Chercher dans le code avant de lire le journal | Faible | Sans objet | 2 |
| B-06 | Déployer en préproduction | Valider une PR | Module F | Fusionner la PR ; suivre les déploiements automatiques ; tester | Aucune (GitHub, Render, Netlify) | Nouvelle version visible en préproduction | Oublier une migration | Faible | Revert de la PR | 1 |
| B-07 | Mettre en production | Livrer une version | B-06, G-01 vert, checklist L05 §9 | Sauvegarde → migrations → API → interface → vérification | Workflow de migration : applique les migrations avec `raynox_owner` | Version visible ; diagnostics OK | Ordre inversé (interface avant API) | Élevé si migration destructive | B-08, puis G-04 si la base doit revenir | 5 |
| B-08 | Revenir à une version précédente | Annuler un déploiement raté | B-07 | Render : **Rollback** (2 derniers déploiements sur Free) ; Netlify : **Publish deploy** ; réactiver l'auto-déploiement. **Jamais vers un déploiement antérieur à une rotation de secret** : redéployer l'ancien code à la place | Aucune | Ancienne version en ligne | Oublier que la base ne revient pas ; oublier de réactiver l'auto-déploiement ; revenir avant une rotation et remettre un secret révoqué | Incompatibilité code ancien / schéma nouveau | Republier la version la plus récente | 3 (répétition), 5 |
| B-09 | Appliquer un correctif de sécurité Django | Rester à jour dans la semaine | B-06 | Lire l'annonce ; PR de mise à jour de `uv.lock` ; CI ; préproduction ; production | `uv lock --upgrade-package django` [Hypothèse : syntaxe à vérifier] : met à jour une seule dépendance | Version corrigée en production | Mettre à jour toutes les dépendances d'un coup | Régression | B-08 | 2 |

#### Section C — PostgreSQL

| # | Procédure | Objectif | Prérequis | Étapes (résumé) | Commandes expliquées | Résultat attendu | Erreurs courantes | Risques | Retour arrière | Phase |
|---|---|---|---|---|---|---|---|---|---|---|
| C-01 | Se connecter (local, console Neon, `raynox_readonly`) | Accéder à la bonne base avec le bon rôle | Module D | Choisir l'outil ; se connecter ; **vérifier `deployment_marker`** | `SELECT environment FROM raynox.deployment_marker;` | Environnement attendu affiché | Être sur la production en croyant être en préproduction | Écriture accidentelle en production | Sans objet (lecture) | 1 |
| C-02 | Consulter les tables et les vues de diagnostic | Lire sans risque | C-01 | Vues `diag.*` ; `information_schema` ; `LIMIT` | Requêtes du module D | Comptages, états des plannings | `SELECT *` sur une grosse table | Afficher des données personnelles à l'écran | Sans objet | 1 |
| C-03 | Vérifier les données après une action | Contrôler un résultat | C-02 | Requêtes de contrôle types (planning publié, totaux, droits) | `count(*)`, `sum(worked_minutes)` | Chiffres cohérents avec l'écran | Comparer brouillon et publié | Faible | Sans objet | 2 |
| C-04 | **Créer ses propres données de test en SQL dans la console Neon** | Fabriquer une situation fictive | C-01 | **Rédigée en entier au §3.2** | | | | | | 2 |
| C-05 | Créer ses données de test par l'application | Méthode 1 de D-021 | Module E | Rayons → salariés → contrats → comptes → droits → planning | Aucune | Données visibles et journalisées | Créer un salarié sans contrat | Faible | Désactiver les éléments créés | 4 |
| C-06 | Modifier et recharger le jeu de données fictives | Méthode 3 de D-021 | B-02 | Modifier le fichier de `backend/db/seeds/` ; relancer la commande ; PR | Commande Django de chargement [Hypothèse] | Nouvelles données en local | Mettre un vrai nom dans un fichier versionné | Donnée réelle dans Git | Revert de la PR | 1 |
| C-07 | Relire et appliquer une migration | Savoir ce qui va changer | Module D | `sqlmigrate` en local ; lire le SQL dans la PR ; sauvegarde ; job de migration | `sqlmigrate`, `showmigrations` | Migration appliquée, `showmigrations` à jour | Modifier une migration déjà appliquée | Perte de données si `DROP` | Restauration (G-04) ; migration inverse écrite et testée en préproduction | 1 |
| C-08 | Lancer une sauvegarde manuelle | Avant migration ou intervention | G-01 | Lancer le workflow à la main ; instantané Neon | Bouton **Run workflow** | Job vert, artefact créé | Oublier l'instantané Neon | Faible | Sans objet | 1 |
| C-09 | Restaurer une sauvegarde sur une base de test | Vérifier qu'elle est utilisable | G-02 | Voir module G, étapes 1 à 7 | `age -d`, `pg_restore` | Comptages identiques | Restaurer sans recréer les rôles | Copie déchiffrée laissée sur le disque | Supprimer la base de test | 1 |
| C-10 | Vérifier une restauration | Prouver qu'elle est complète | C-09 | Comptages, totaux des publications, dernière migration | Requêtes de contrôle | Tous les contrôles égaux | Comparer avec une sauvegarde d'une autre date | Faible | Sans objet | 1 |
| C-11 | Restaurer la production (incident majeur) | Remettre la base dans un état antérieur | C-09 maîtrisée, décision écrite | Mettre l'appli en maintenance ; instantané ; restaurer dans une nouvelle branche ou un nouveau projet Neon ; vérifier ; basculer `DATABASE_URL` | `pg_restore`, script des rôles | Application fonctionnelle sur les données restaurées | Écraser la base sans copie préalable | **Critique** : perte des modifications depuis la sauvegarde | Revenir à l'ancienne base, conservée intacte | 5 |
| C-12 | Changer le mot de passe d'un rôle de base | Rotation ou fuite | C-01 | Générer ; changer avec `\password` dans `psql` ; mettre à jour le secret chez Render/GitHub ; redéployer ; tester | `\password raynox_app` : demande le mot de passe sans l'écrire dans l'historique | L'API fonctionne avec le nouveau mot de passe | Saisir le mot de passe dans l'éditeur SQL de la console (il garderait la requête dans l'historique) | Coupure si le secret n'est pas mis à jour partout | Remettre l'ancien mot de passe seulement s'il n'est pas compromis | 1 |

#### Section D — Comptes

| # | Procédure | Objectif | Prérequis | Étapes (résumé) | Commandes expliquées | Résultat attendu | Erreurs courantes | Risques | Retour arrière | Phase |
|---|---|---|---|---|---|---|---|---|---|---|
| D-01 | Créer un compte avec phrase de passe temporaire | Donner un accès | Module E2 | Admin → Comptes → Nouveau ; identifiant neutre (`testeur1`, L11 S7) ; réauthentification ; phrase de 4 mots séparés par des tirets (liste de 7 776 mots), affichée une fois, **valable 72 h** (L05 §4.8 bis) ; la remettre en main propre | Aucune | `must_change_password = true` à la création ; l'utilisateur est obligé de changer sa phrase à la première connexion, puis la colonne repasse à `false` | Envoyer la phrase par SMS ; oublier de lier la fiche salarié ; la remettre après 72 h (elle a expiré : en générer une nouvelle) | Phrase interceptée | Désactiver le compte (D-03) | 4 |
| D-02 | Attribuer, modifier, retirer un droit par rayon | Lecture / Édition | D-01 | Tableau personnes × rayons ; réauthentification | Aucune | Effet immédiat ; entrée `PERMISSION.GRANT` dans l'audit | Donner Édition au lieu de Lecture | Accès à des brouillons | Remettre l'ancien niveau | 4 |
| D-03 | Désactiver ou réactiver un compte | Couper un accès (départ, doute) | D-01 | Bouton Désactiver ; vérifier la coupure des sessions | Aucune | Connexion refusée | Supprimer au lieu de désactiver | Faible | Réactiver | 4 |
| D-04 | Réinitialiser le mot de passe d'un utilisateur | Mot de passe oublié (D-019) | D-01 | Réinitialiser ; remettre en main propre | Aucune | `must_change_password` repasse à `true` ; sessions révoquées ; changement forcé à la connexion | Réinitialiser aussi le MFA sans raison | Faible | Nouvelle réinitialisation | 4 |
| D-05 | Réinitialiser le MFA d'un utilisateur | Téléphone perdu | D-01 | Vérifier l'identité en personne ; réinitialiser ; il réenregistre | Aucune | Nouveau facteur enregistré | Le faire sur demande par message | Usurpation | Sans objet | 4 |
| D-06 | Activer son MFA et ranger ses codes de secours | Protéger le compte SUPER_ADMIN | Module H | Passkey ou TOTP ; imprimer les codes ; tester un code | Aucune | Connexion avec second facteur | Photographier les codes | Perte d'accès | D-07 | 1 |
| D-07 | Récupérer l'accès administrateur (break-glass) | Dernier recours | GitHub avec MFA, répétition faite | Workflow d'urgence ; approbation ; reconnexion ; nouveau mot de passe et MFA ; relecture de l'audit | Commande Django dédiée, exécutée par le job | `BREAK_GLASS_USED` dans l'audit, accès rétabli | Lancer le job sur la mauvaise cible (préproduction / production) | Élevé si GitHub est compromis | Sans objet : on enchaîne sur E-03 si l'usage n'était pas de toi | 1 (commande), 5 (répétition) |
| D-08 | Revue trimestrielle des comptes | Pas de compte oublié (T-19) | D-03 | Comparer comptes actifs et personnes présentes ; relire les droits | `SELECT ... FROM diag.v_accounts` | Liste à jour | Oublier les comptes de test | Faible | Réactiver un compte désactivé à tort | 5 |
| D-09 | Utiliser « Voir en tant que… » | Vérifier ce que voit une personne | D-02 | Démarrer l'aperçu ; constater ; quitter | Aucune | Bandeau d'aperçu ; écritures refusées | Croire qu'on peut corriger pendant l'aperçu | Faible | Quitter l'aperçu | Après l'alpha (L07) |

#### Section E — Sécurité

| # | Procédure | Objectif | Prérequis | Étapes (résumé) | Commandes expliquées | Résultat attendu | Erreurs courantes | Risques | Retour arrière | Phase |
|---|---|---|---|---|---|---|---|---|---|---|
| E-00 | Créer ses comptes techniques (GitHub privé, Netlify, Render, Neon) | Ouvrir les quatre comptes gratuits du projet, comme L07 le demande au propriétaire avant la phase 0 | Messagerie de récupération protégée par MFA ; gestionnaire de mots de passe | Pour chaque service, dans cet ordre : GitHub (dépôt **privé**), Neon (région Francfort), Render (région Francfort), Netlify. Pour chacun : mot de passe généré, **MFA activé tout de suite**, codes de secours imprimés, **aucune carte bancaire** (refuser toute proposition d'essai payant), noter dans le carnet « compte créé le … » sans aucune valeur | Aucune (interfaces web) | Quatre comptes avec MFA, zéro moyen de paiement enregistré | Se connecter « avec Google / GitHub » sans réfléchir : un seul compte compromis ouvrirait alors tous les autres ; accepter un essai d'une offre payante | Compte pris par un tiers ; facturation si une carte est enregistrée | Supprimer le compte créé par erreur (procédure du fournisseur) | 0 |
| E-01 | Protéger ses identifiants | Hygiène de base | Module H | Gestionnaire ; MFA sur les six comptes ; codes imprimés | Aucune | Tableau de contrôle coché | Même mot de passe sur deux comptes | Compromission en chaîne | Sans objet | 0 |
| E-02 | Gérer les secrets (créer, ranger, faire tourner) | Cycle de vie d'un secret | A-02 | Générer ; ranger dans le gestionnaire ; saisir chez l'hébergeur ; noter la date de rotation (sans valeur) | Générateur du gestionnaire | Aucun secret hors gestionnaire et hébergeurs | Copier dans un fichier texte | Fuite | E-03 | 1 |
| E-03 | **Réagir à une fuite de secret** | Limiter les dégâts | E-02 | **Rédigée en entier au §3.3** | | | | | | 1 (rédaction), 5 (exercice à blanc) |
| E-04 | Reconnaître une configuration dangereuse | Repérer avant l'incident | Module H | Passer la liste du module H point 3 sur chaque environnement | Aucune | Aucune case rouge | Ne vérifier que la production | Faible | Corriger la variable (A-03) | 1 |
| E-05 | Vérifier les droits | Moindre privilège réel | C-01, D-02 | Base : tester un `CREATE TABLE` en `raynox_app` (doit échouer). Application : tableau des droits | Requête sur `information_schema.role_table_grants` | Droits conformes à L03 §2.18 | Tester avec le mauvais rôle | Faible | Sans objet | 1 |
| E-06 | Dérouler la checklist avant déploiement | RB-01 à RB-18 | B-07 | Checklist L05 §9, version courte ou complète | gitleaks sur l'historique complet | Toutes les cases justifiées | Cocher sans vérifier | Mise en ligne vulnérable | Ne pas déployer | 5 |
| E-07 | Actions à ne jamais faire en production | Mémoriser les interdits | Module H | Lire, puis quiz | Aucune | Interdits connus | — | — | — | 5 |
| E-08 | Réagir à un compte compromis ou à un accès suspect | Reprendre la main | E-03, D-03 | Désactiver, révoquer les sessions, changer les mots de passe, relire l'audit, documenter | Aucune | Accès coupé, cause identifiée | Effacer des traces en voulant nettoyer | Élevé | Sans objet | 5 |
| E-09 | Violation de données personnelles (dès qu'il y a de vraies données) | Respecter le délai de 72 h | E-08 | Évaluer ; documenter ; avis juriste ; notification CNIL si nécessaire | Aucune | Dossier d'incident daté | Attendre d'avoir « tout compris » | Sanction, perte de confiance | Sans objet | Avant de vraies données |
| E-10 | Routine hebdomadaire sécurité et forfaits | Ne rien laisser dériver | Modules H et I | Liste des 15 + 10 minutes | Aucune | Carnet à jour | Sauter des semaines | Dérive silencieuse | Sans objet | 5 |

#### Section G — Sauvegardes (rattachée à C dans le cahier, détaillée à part pour la clarté)

| # | Procédure | Résumé | Phase |
|---|---|---|---|
| G-01 | Lire le résultat du job de sauvegarde nocturne | Onglet Actions, coche verte, comptages, e-mail d'échec | 1 |
| G-02 | Créer et ranger la paire de clés `age` | `age-keygen \| age -p` : clé privée **chiffrée par une phrase de passe** ; clé publique dans GitHub ; deux copies du fichier de clé hors ligne ; phrase de passe dans le gestionnaire **et** sur papier, rangée **à part** des copies de la clé | 1 |
| G-03 | Test mensuel de déchiffrement et de restauration | Module G, étapes 1 à 8 | 1 |
| G-04 | Restaurer en cas d'incident | Voir C-11 | 5 |
| G-05 | Sauvegarde manuelle depuis le PC si GitHub Actions est bloqué | `pg_dump` avec `raynox_backup`, chiffrement `age` immédiat, aucune copie en clair | 5 |
| G-06 | Perte d'une copie de la clé privée | Refaire une copie depuis l'autre ; si les deux sont perdues : nouvelle paire, et les anciennes sauvegardes sont perdues | 1 |

Chaque procédure G suivra aussi les 8 rubriques ; le tableau est abrégé ici pour ne pas répéter le module G.

---

### 3.2 Procédure modèle n° 1 : créer ses propres données de test en SQL dans la console Neon

> **Statut de cette fiche.** Elle est alignée sur **L03 v3** (19 tables), qui n'est pas encore une migration réelle. Les noms de colonnes seront **revérifiés après la première migration** (`information_schema.columns`, étape 3), et la fiche sera corrigée si besoin avant d'entrer dans `docs/admin/`. Exécution prévue : **phase 2 de L07**, sur la **préproduction** (les 19 tables existent depuis la phase 1).

#### 1. Objectif

Remplir la base de **préproduction** avec une petite situation **inventée** et réaliste : trois rayons, quatre salariés fictifs, leurs contrats, une semaine de planning en brouillon (avec une journée coupée et un repos trop court pour voir l'alerte), une note du jour pour le rayon, et des congés. C'est la **méthode 2** de D-021 : rapide, et un excellent exercice de SQL.

Ce que cette méthode **ne fait pas**, exprès :

| Table | Pourquoi on ne la remplit pas en SQL | Comment la remplir |
|---|---|---|
| `app_user` | Le mot de passe doit être **haché** par Django (exigence n° 1) ; `must_change_password` et le MFA sont gérés par l'application | Écran d'administration (D-01), en phase 4 |
| `department_permission` | Dépend des comptes ; c'est la carte des accès, toute modification doit être auditée | Écran d'administration (D-02) |
| `planning_publication`, `shift_published`, `day_note_published` | **Tables figées** : elles ne sont écrites **que** par le bouton « Publier », qui calcule aussi les durées réelles (`worked_minutes`) et les totaux | Bouton « Publier » dans l'application |
| `audit_event`, `api_idempotency` | Tables techniques de l'API | Jamais à la main |
| `store`, `business_setting`, `deployment_marker` | Créées par les migrations et l'amorçage | Déjà présentes (vérification au bloc 2) |

#### 2. Prérequis

- Modules A et D suivis ; tu sais ce qu'est une transaction.
- Accès à la console Neon avec **MFA**.
- La base de **préproduction** existe et les migrations y sont appliquées (les tables du schéma `raynox` existent).
- Le compte SUPER_ADMIN **de préproduction** existe (il sert d'auteur `created_by` des congés).
- Une **sauvegarde** n'est pas exigée en préproduction (données fictives), mais l'instantané Neon est un filet gratuit si tu veux pouvoir revenir en arrière en un clic.
- **Jamais sur la production.** La console Neon donne un rôle très puissant (membre de `neon_superuser`, avec `pg_write_all_data` [Vérifié : https://neon.com/docs/manage/roles, consulté le 2026-10-23]) : une erreur y serait réelle. En production, crée tes données **par l'application** (C-05).

#### 3. Étapes

1. Ouvre la console Neon, choisis le projet **préproduction**, puis **SQL Editor** ; sélectionne la branche et la base [Vérifié : https://neon.com/docs/get-started/query-with-neon-sql-editor, consulté le 2026-10-23].
2. **Vérifie où tu es** (bloc 0 ci-dessous). Si la réponse n'est pas `staging`, ferme l'onglet.
3. Vérifie les colonnes réelles d'une table si la fiche a plus d'un mois (bloc « vérifier les colonnes »).
4. Colle le **script complet** (blocs 0 à 11), avec `ROLLBACK;` à la fin, et exécute : c'est une **répétition à blanc**. Les `SELECT` de contrôle affichent ce qui *serait* créé, puis tout est annulé.
5. Si les contrôles sont bons, remplace la dernière ligne `ROLLBACK;` par `COMMIT;` et exécute à nouveau.
6. Ouvre l'application de préproduction : la semaine 2026-W45 des Caisses apparaît en brouillon, avec les alertes attendues.
7. Note dans ton carnet : date, préproduction, « données de test SQL v1 chargées ».

**Remarque sur les transactions dans l'éditeur.** L'éditeur exécute plusieurs instructions d'un coup et affiche un résultat par instruction [Vérifié, page SQL Editor citée]. La page lue ne dit pas si `BEGIN` … `COMMIT` couvre bien toutes les instructions d'une même exécution [Non vérifié] : **à tester une fois** avec un script minuscule (`BEGIN; INSERT …; ROLLBACK;` puis vérifier que la ligne n'existe pas). Si ce n'est pas le cas, exécute le script depuis `psql` sur ton PC (C-01), où les transactions sont garanties.

#### 4. Commandes expliquées

**Vérifier les colonnes d'une table** (lecture seule, à faire en cas de doute) :

```sql
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'raynox' AND table_name = 'shift_draft'
ORDER BY ordinal_position;
```

- `information_schema.columns` : catalogue standard qui décrit toutes les colonnes de toutes les tables.
- `column_default` : la valeur par défaut que **la base** applique quand on n'en donne pas. L03 v3 (§2.0, règle 7) demande au Backend de déclarer les défauts avec **`db_default`** de Django, pour qu'ils soient écrits dans la base et que les insertions SQL faites à la main fonctionnent. Si la colonne est **vide**, le défaut est calculé seulement en Python, et un `INSERT` qui oublie la colonne échoue sur `NOT NULL`. Le script ci-dessous fournit **toujours** `id`, `created_at`, `updated_at` et les compteurs lui-même : il marche dans les deux cas.

**Le script complet.**

```sql
-- ===== Bloc 0 : garde-fou. Le script s'arrête net si on n'est pas en préproduction =====
DO $$
BEGIN
  IF (SELECT environment FROM raynox.deployment_marker) IS DISTINCT FROM 'staging' THEN
    RAISE EXCEPTION 'STOP : cette base n''est pas la préproduction. Rien n''a été modifié.';
  END IF;
END $$;
```

- `DO $$ … $$` : exécute un petit programme PostgreSQL anonyme, une seule fois.
- `SELECT environment FROM raynox.deployment_marker` : lit l'étiquette d'environnement de la base (L03 §2.17).
- `IS DISTINCT FROM 'staging'` : vrai si la valeur est différente **ou absente** (`NULL`). Un simple `<>` laisserait passer une valeur absente.
- `RAISE EXCEPTION` : provoque une erreur qui **arrête** tout le script. Le `''` est la façon d'écrire une apostrophe dans un texte SQL.

```sql
-- ===== Bloc 1 : ouvrir une transaction (tout ou rien) =====
BEGIN;
```

- `BEGIN` : à partir d'ici, rien n'est définitif tant qu'on n'a pas écrit `COMMIT`. Une erreur au milieu, ou un `ROLLBACK`, annule **tout**.

```sql
-- ===== Bloc 2 : le magasin et ses paramètres (créés par les migrations) =====
SELECT id, name, time_zone FROM raynox.store;
-- Doit afficher UNE ligne. S'il n'y en a aucune, décommente les deux lignes suivantes :
-- INSERT INTO raynox.store (id, name, time_zone, created_at)
-- VALUES (gen_random_uuid(), 'Magasin Démo (fictif)', 'Europe/Paris', now());

SELECT break_minutes_per_hour, break_rule, min_daily_rest_minutes, snap_minutes,
       contract_tolerance_minutes, rules_version
FROM raynox.business_setting;
-- Attendu (valeurs par défaut de L03 v2 §2.14) : 3, PER_DAY_FLOOR, 660, 15, 0, 1
```

- `gen_random_uuid()` : fabrique un identifiant unique aléatoire (L03 §2.0).
- `'Europe/Paris'` : seule valeur acceptée au MVP (contrainte `CHECK`, L03 §2.1).
- `now()` : l'instant présent.
- Les lignes qui commencent par `--` sont des commentaires : PostgreSQL les ignore.
- `business_setting` : les paramètres de calcul (L03 v2 §2.14). On les **lit** seulement, pour savoir quelles alertes attendre : 660 minutes = 11 h de repos minimum ; `PER_DAY_FLOOR` = pause calculée par jour, arrondie à la minute inférieure (L11 Q2). On ne les modifie pas en SQL : c'est l'écran des paramètres qui le fait, avec un verrou de version (`version`) et une trace dans l'audit.

```sql
-- ===== Bloc 3 : trois rayons fictifs =====
INSERT INTO raynox.department
  (id, store_id, name, palette_color, sort_order, is_active, created_at, updated_at)
VALUES
  (gen_random_uuid(), (SELECT id FROM raynox.store), 'Caisses (test)',           'teal',  1, true, now(), now()),
  (gen_random_uuid(), (SELECT id FROM raynox.store), 'Fruits et légumes (test)', 'plum',  2, true, now(), now()),
  (gen_random_uuid(), (SELECT id FROM raynox.store), 'Boucherie (test)',         'slate', 3, true, now(), now());
```

- `INSERT INTO table (colonnes) VALUES (…), (…)` : ajoute plusieurs lignes d'un coup ; l'ordre des valeurs suit l'ordre des colonnes listées.
- `(SELECT id FROM raynox.store)` : une **sous-requête** qui va chercher l'identifiant du magasin. Elle ne marche que s'il y a **une seule** ligne dans `store` (sinon : erreur « more than one row », et tout est annulé).
- `palette_color` : un **identifiant de palette**, pas un code couleur (L03 §2.2). `teal` et `plum` sont cités par L08 et les contrats d'API ; `slate` est une supposition [Hypothèse] : remplace-la par un identifiant de la palette réelle quand elle sera figée (L08). **Interdits** : `amber`, `orange` et `red`, réservés aux alertes et aux erreurs ; la base les refuse (`CHECK`, L03 v3 §2.2). Deux rayons actifs ne peuvent pas avoir la même couleur (index unique).
- Le suffixe « (test) » rend la donnée **visiblement fictive**, à l'écran comme dans un export.

```sql
-- ===== Bloc 4 : quatre salariés fictifs =====
INSERT INTO raynox.employee
  (id, store_id, home_department_id, first_name, last_name, is_active, created_at, updated_at)
VALUES
  (gen_random_uuid(), (SELECT id FROM raynox.store),
   (SELECT id FROM raynox.department WHERE name = 'Caisses (test)'),           'Zoé',  'Exemple', true, now(), now()),
  (gen_random_uuid(), (SELECT id FROM raynox.store),
   (SELECT id FROM raynox.department WHERE name = 'Caisses (test)'),           'Hugo', 'Démo',    true, now(), now()),
  (gen_random_uuid(), (SELECT id FROM raynox.store),
   (SELECT id FROM raynox.department WHERE name = 'Fruits et légumes (test)'), 'Nina', 'Essai',   true, now(), now()),
  (gen_random_uuid(), (SELECT id FROM raynox.store),
   (SELECT id FROM raynox.department WHERE name = 'Boucherie (test)'),         'Paul', 'Fictif',  true, now(), now());
```

- `home_department_id` : le **rayon habituel** (L03 §2.3), retrouvé par son nom grâce à une sous-requête.
- Des noms **manifestement inventés** (« Exemple », « Démo »…) : aucune ressemblance avec un vrai salarié (exigence n° 8).
- `is_active = true` : un salarié inactif devrait avoir une date de désactivation (contrainte `CHECK`, L03 §2.3).

```sql
-- ===== Bloc 5 : un contrat par salarié (volume hebdomadaire en minutes) =====
INSERT INTO raynox.employment_contract
  (id, employee_id, weekly_minutes, valid_from, valid_to, created_at, updated_at)
SELECT gen_random_uuid(), e.id, v.weekly_minutes, DATE '2026-11-02', NULL, now(), now()
FROM (VALUES ('Zoé', 'Exemple', 2100), ('Hugo', 'Démo', 1440),
             ('Nina', 'Essai', 1800),   ('Paul', 'Fictif', 2100))
       AS v(first_name, last_name, weekly_minutes)
JOIN raynox.employee e ON e.first_name = v.first_name AND e.last_name = v.last_name;
```

- `INSERT INTO … SELECT …` : au lieu de valeurs fixes, on insère le **résultat d'une requête**.
- `(VALUES (…), (…)) AS v(first_name, last_name, weekly_minutes)` : un petit **tableau temporaire** écrit dans la requête, avec trois colonnes nommées.
- `JOIN raynox.employee e ON e.first_name = v.first_name AND e.last_name = v.last_name` : associe chaque ligne du tableau au salarié qui porte **ce prénom et ce nom**, pour récupérer son `id`. Avec le prénom seul, un autre « Zoé » déjà présent en préproduction recevrait aussi un contrat, et la contrainte d'exclusion arrêterait le script. Joindre sur une combinaison **unique** est la règle à retenir.
- `2100` minutes = 35 h ; `1440` = 24 h ; `1800` = 30 h. Les durées sont **toujours en minutes entières** (cadrage §3), entre 60 et 2 880 (`CHECK`, L03 §2.7).
- `DATE '2026-11-02'` : un lundi. `valid_to = NULL` : contrat sans date de fin.
- Deux contrats valides le même jour pour une même personne seraient **refusés** par la contrainte d'exclusion (L03 §2.7) : si tu relances le script après un `COMMIT`, c'est elle qui t'arrêtera.

```sql
-- ===== Bloc 6 : l'« enveloppe » du planning Caisses, semaine ISO 2026-W45 =====
INSERT INTO raynox.planning_week
  (id, department_id, week_start, draft_version, draft_updated_at, draft_updated_by,
   last_save_key, notes_version, created_at)
VALUES
  (gen_random_uuid(),
   (SELECT id FROM raynox.department WHERE name = 'Caisses (test)'),
   DATE '2026-11-02',          -- lundi de la semaine 2026-W45
   1,                          -- version des créneaux : comme après une première sauvegarde
   now(),
   (SELECT id FROM raynox.app_user WHERE global_role = 'SUPER_ADMIN'),
   NULL,                       -- pas de clé d'idempotence : aucune sauvegarde n'est passée par l'API
   0,                          -- version des notes : aucune note pour l'instant (le bloc 8 l'augmente)
   now());
```

- `week_start` doit être un **lundi** : sinon la contrainte `CHECK (EXTRACT(ISODOW FROM week_start) = 1)` refuse (L03 §2.9). Le 26 octobre 2026 est le lundi de la W44 (L03 §3.4), donc le 2 novembre est celui de la W45.
- `draft_version = 1` : le numéro du verrouillage optimiste **des créneaux**. L'application l'augmentera à chaque sauvegarde.
- `notes_version = 0` (**nouveau en L03 v2**) : un second compteur, **séparé**, pour les **notes** du rayon. Il sert à savoir s'il reste des notes non publiées : l'état « PUBLIÉ + MODIFICATIONS NON PUBLIÉES » se déduit de ces deux compteurs (L03 v2 §2.9). On l'écrit explicitement, car Django ne met pas toujours la valeur par défaut dans la base.
- `last_save_key = NULL` : la clé d'idempotence (identifiant unique d'une sauvegarde, qui empêche de l'appliquer deux fois) ne concerne que les sauvegardes faites par l'application.
- `draft_updated_by` : l'identifiant de ton compte SUPER_ADMIN **de préproduction**, retrouvé par son rôle (il est unique, L03 §2.4).
- Un seul planning par rayon et par semaine : relancer ce bloc après un `COMMIT` serait refusé (`UNIQUE`).

```sql
-- ===== Bloc 7 : les créneaux du brouillon =====
INSERT INTO raynox.shift_draft
  (id, planning_week_id, department_id, week_start, employee_id, work_date, start_time, end_time,
   ends_next_day, created_at, updated_at)
SELECT gen_random_uuid(), pw.id, pw.department_id, pw.week_start, e.id,
       v.work_date::date, v.start_time::time, v.end_time::time, false, now(), now()
FROM (VALUES
        ('Zoé',  'Exemple', '2026-11-02', '09:00', '12:30'),   -- lundi matin
        ('Zoé',  'Exemple', '2026-11-02', '14:00', '18:00'),   -- lundi après-midi : journée coupée
        ('Hugo', 'Démo',    '2026-11-02', '13:00', '21:00'),   -- lundi, fin à 21 h…
        ('Hugo', 'Démo',    '2026-11-03', '06:00', '12:00'),   -- …reprise mardi 6 h : repos de 9 h < 11 h → alerte
        ('Nina', 'Essai',   '2026-11-04', '07:00', '10:00')    -- mercredi : renfort de Nina (F&L) aux Caisses
     ) AS v(first_name, last_name, work_date, start_time, end_time)
JOIN raynox.employee e       ON e.first_name = v.first_name AND e.last_name = v.last_name
JOIN raynox.department d     ON d.name = 'Caisses (test)'
JOIN raynox.planning_week pw ON pw.department_id = d.id AND pw.week_start = DATE '2026-11-02';
```

- Chaque ligne du petit tableau `v` devient un créneau.
- `v.work_date::date` : `::` **convertit** le texte `'2026-11-02'` en vraie date ; idem `::time` pour les heures.
- `planning_week_id`, `department_id` et `week_start` viennent **tous les trois** de l'enveloppe créée au bloc 6 (jointure `pw`), jamais tapés à la main. **Nouveau en L03 v3** : `department_id` est une copie du rayon du planning. La base la vérifie avec une **clé étrangère composée** `(planning_week_id, department_id, week_start)` : si tu mettais un autre rayon, l'insertion serait refusée. Cette copie permet de refuser un chevauchement dans un même rayon **d'une semaine à l'autre** (dimanche 22:00 → lundi 06:00, L03 v3 §2.10.2). La base vérifie aussi que le créneau tombe **dans** la semaine.
- Jointure sur **prénom et nom** : en préproduction, un autre « Zoé » peut déjà exister.
- `ends_next_day = false` : aucun créneau ne passe minuit ici. Pour un inventaire 22:00 → 02:00, il faudrait `true` (et la contrainte refuserait `false`).
- On **n'écrit pas** `local_range` : c'est une colonne **générée** par la base (L03 §3.5). Essayer de l'écrire provoquerait une erreur.
- La ligne de Nina illustre la règle « un créneau appartient au planning du rayon où il est effectué » (L03 §4.1) : son `department_id` est celui des Caisses (le planning), pas celui de son rayon habituel.
- Les deux créneaux de Zoé se suivent sans se chevaucher. Deux créneaux qui se chevauchent pour la même personne dans le même rayon seraient refusés par la contrainte `draft_no_overlap_same_department` (L03 v3, L11 Q1), même s'ils sont dans deux semaines voisines.

```sql
-- ===== Bloc 8 : une note du jour pour le rayon Caisses, et son compteur =====
INSERT INTO raynox.day_note
  (id, store_id, department_id, note_date, body, created_by, created_at, updated_at)
VALUES
  (gen_random_uuid(),
   (SELECT id FROM raynox.store),
   (SELECT id FROM raynox.department WHERE name = 'Caisses (test)'),
   DATE '2026-11-04',
   'Livraison exceptionnelle à 7 h (note de test)',
   (SELECT id FROM raynox.app_user WHERE global_role = 'SUPER_ADMIN'),
   now(), now());

UPDATE raynox.planning_week
SET    notes_version = notes_version + 1
WHERE  week_start = DATE '2026-11-02'
  AND  department_id = (SELECT id FROM raynox.department WHERE name = 'Caisses (test)');
-- Doit afficher « UPDATE 1 » : exactement une ligne modifiée.
```

- `day_note` : la **table de travail** des notes (L03 v3 §2.13). `department_id` renseigné = note **d'un rayon** ; `NULL` = note du magasin entier (réservée au SUPER_ADMIN). **En L03 v3, les deux sortes de notes sont versionnées** : une note du magasin augmente le `notes_version` de **tous** les plannings de la semaine (il faudrait alors retirer la condition `department_id = …` du `UPDATE`).
- `body` : texte brut, 280 caractères au plus (`CHECK`). **Jamais** d'information personnelle ou de santé dans une note (« X est malade ») : c'est le risque résiduel signalé par la stratégie de protection des données (§1.1).
- Il n'y a **plus** de colonne `audience` (retirée en L03 v3) : une note publiée est visible de toutes les personnes qui ont accès au rayon (L04 N-02).
- Le `UPDATE` reproduit ce que fait l'application à **chaque** écriture d'une note : il augmente `notes_version`. **Si tu l'oublies**, l'application croira qu'il n'y a rien de nouveau à publier, et la note ne serait jamais montrée à l'équipe. C'est exactement le genre de règle que l'API applique pour toi, et que le SQL t'oblige à connaître.
- `UPDATE … WHERE …` : **toujours** un `WHERE`. Sans lui, la ligne modifierait **tous** les plannings. Le message « UPDATE 1 » confirme qu'une seule ligne a changé.
- **Ce que tu ne fais pas** : écrire dans `day_note_published`. Cette table reçoit une **copie figée** de toutes les notes de la semaine, celles du rayon **et** celles du magasin, au moment où quelqu'un clique sur « Publier » ; c'est elle que lisent les salariés (L03 v3 §2.13.1). Tant que personne n'a publié la W45, l'équipe ne voit pas la note : c'est voulu (D-009, L11 Q14).

```sql
-- ===== Bloc 9 : des congés pour Paul =====
INSERT INTO raynox.absence
  (id, employee_id, kind, start_date, end_date, created_by, created_at, updated_at)
VALUES
  (gen_random_uuid(),
   (SELECT id FROM raynox.employee WHERE first_name = 'Paul' AND last_name = 'Fictif'),
   'LEAVE',                    -- « Congés » ; 'ABSENT' pour « Absent »
   DATE '2026-11-05', DATE '2026-11-06',
   (SELECT id FROM raynox.app_user WHERE global_role = 'SUPER_ADMIN'),
   now(), now());
```

- `kind` n'accepte que `'ABSENT'` ou `'LEAVE'` (D-012). Il n'existe **aucune** colonne de motif : c'est voulu.
- `end_date` est **incluse** : Paul est en congé jeudi et vendredi. Une absence dure au plus 366 jours (`CHECK`, L03 v3) : ici 2 jours.
- Une absence n'est **pas** soumise à « Publier » : c'est un fait, visible des personnes autorisées dès son enregistrement (L03 §2.11, L11 Q4).

```sql
-- ===== Bloc 10 : contrôles AVANT de valider =====
SELECT d.name AS rayon, count(e.id) AS salaries
FROM raynox.department d
LEFT JOIN raynox.employee e ON e.home_department_id = d.id
WHERE d.name LIKE '%(test)'
GROUP BY d.name
ORDER BY d.name;
-- Attendu : Boucherie 1, Caisses 2, Fruits et légumes 1

SELECT e.first_name, s.work_date, s.start_time, s.end_time
FROM raynox.shift_draft s
JOIN raynox.employee e ON e.id = s.employee_id
JOIN raynox.planning_week pw ON pw.id = s.planning_week_id
JOIN raynox.department d     ON d.id = pw.department_id
WHERE pw.week_start = DATE '2026-11-02'
  AND d.name = 'Caisses (test)'
ORDER BY s.work_date, s.start_time;
-- Attendu : 5 lignes (filtrées sur le rayon de test : la préproduction peut
-- contenir d'autres plannings de la semaine 45)

SELECT draft_version, notes_version
FROM raynox.planning_week
WHERE week_start = DATE '2026-11-02'
  AND department_id = (SELECT id FROM raynox.department WHERE name = 'Caisses (test)');
-- Attendu : 1 et 1

-- ===== Bloc 11 : décision =====
ROLLBACK;   -- 1re exécution : répétition à blanc. Remplacer par COMMIT; pour valider.
```

- `LEFT JOIN` : garde aussi les rayons sans salarié (ils afficheraient 0).
- `LIKE '%(test)'` : « se termine par (test) » ; `%` remplace n'importe quelle suite de caractères.
- `GROUP BY` + `count()` : compte les salariés par rayon.
- `ROLLBACK` annule tout depuis `BEGIN` ; `COMMIT` rend tout définitif.

#### 5. Résultat attendu

- Répétition à blanc : les trois contrôles affichent les chiffres attendus, puis plus rien n'existe (relance le premier contrôle seul pour vérifier : 0 ligne).
- Après `COMMIT` : dans l'application de préproduction, la semaine 2026-W45 des Caisses est en **BROUILLON** (aucune publication), Zoé a une journée coupée, Hugo déclenche l'alerte « Repos 9 h avant mar. 3 », Nina apparaît en renfort entrant, la note du mercredi est visible **par toi** (éditeur), Paul est en congés jeudi et vendredi dans la vue Boucherie.
- Pour aller plus loin (exercice facultatif) : clique sur « Publier » pour la W45 des Caisses, puis vérifie en SQL qu'une ligne est apparue dans `planning_publication`, cinq dans `shift_published` et une dans `day_note_published`, sans que tu les aies écrites toi-même.
- Les heures affichées correspondent exactement à ce que tu as saisi (stockage en heure locale, L03 §3.2).

#### 6. Erreurs courantes

| Message (extrait) | Cause probable | Que faire |
|---|---|---|
| `STOP : cette base n'est pas la préproduction` | Tu es sur un autre projet ou une autre branche | Rien n'a été modifié. Change de projet dans la console. |
| `relation "raynox.department" does not exist` | Migrations non appliquées, ou mauvaise base | Vérifie la base choisie ; demande l'état des migrations (`showmigrations`) |
| `more than one row returned by a subquery` | Deux magasins, ou deux rayons du même nom, ou le script a déjà été validé une fois | Tout est annulé. Lis les données existantes avant de relancer. |
| `duplicate key value violates unique constraint` | Le script a déjà été validé (nom de rayon, semaine déjà créée) | Normal : les données existent déjà. Ne relance pas. |
| `conflicting key value violates exclusion constraint "contract_no_overlap"` | Un contrat existe déjà sur la période | Normal si le script a déjà tourné |
| `null value in column "id" … violates not-null constraint` | Une colonne obligatoire manque dans l'`INSERT` | Compare avec `information_schema.columns` (étape 3) |
| `cannot insert a non-DEFAULT value into column "local_range"` | Tu as ajouté la colonne générée à la liste | Retire-la |
| `new row … violates check constraint` | Valeur hors règle (pas un lundi, heure de fin avant le début, couleur mal formée ou **réservée** comme `amber`, `kind` inconnu, absence de plus de 366 jours) | Lis le nom de la contrainte dans le message : il dit quelle règle |
| `insert or update on table "shift_draft" violates foreign key constraint` | Le `department_id` ou le `week_start` du créneau ne correspond pas au planning | Reprends-les depuis `planning_week` (jointure `pw`), jamais à la main |
| `conflicting key value violates exclusion constraint "draft_no_overlap_same_department"` | Deux créneaux de la même personne se chevauchent dans le même rayon, éventuellement d'une semaine à l'autre | Corrige les heures ; entre deux rayons différents, ce n'est qu'une alerte |
| `permission denied for table …` | Le rôle de l'éditeur n'a pas accès au schéma `raynox` | Fais l'exercice en `psql` depuis ton PC avec le rôle approprié de préproduction [Hypothèse : comportement à confirmer au prototype] |

Ces erreurs sont **rassurantes** : c'est la base qui te protège. Grâce à la transaction, une erreur n'a laissé aucune moitié de données.

#### 7. Risques

- **Se tromper d'environnement** : le plus grave. Parades : le bloc 0, le `ROLLBACK` de répétition, et la règle « jamais dans la console de production ».
- **Contourner les règles de l'API** : le SQL ne passe ni par les autorisations ni par l'audit. Les données créées ainsi n'ont pas de trace `audit_event`. C'est acceptable en préproduction, pas en production.
- **Glisser une vraie donnée** (« je mets le vrai prénom de Sophie, c'est plus parlant ») : interdit (exigence n° 8). Les noms doivent rester visiblement fictifs.
- **Laisser des secrets dans l'historique** : l'éditeur garde l'historique des requêtes [Vérifié, page SQL Editor citée]. Ce script n'en contient aucun ; n'y tape **jamais** de mot de passe (`ALTER ROLE … PASSWORD`).

#### 8. Retour arrière

- **Avant `COMMIT`** : `ROLLBACK;` (ou simplement une erreur) annule tout.
- **Après `COMMIT`**, au choix :
  1. le plus simple : **désactiver** les rayons et salariés de test dans l'application (pas de suppression, L03 §2.0) ;
  2. si tu avais pris un **instantané Neon** juste avant : restaurer la branche de préproduction depuis cet instantané ;
  3. suppression en SQL, **enfants d'abord** (créneaux et note → planning → congés → contrats → salariés → rayons). Si la semaine a été publiée entre-temps, les tables figées la référencent : la suppression sera refusée, et seule la désactivation reste possible (c'est voulu), car aucune clé étrangère ne supprime en cascade (L03 §2.0). Script à écrire et à répéter à blanc avec `ROLLBACK` exactement comme ci-dessus.

---

### 3.3 Procédure modèle n° 2 : réagir à une fuite de secret

> Procédure à **imprimer** et à garder près de ton poste. Pendant un incident, on ne lit pas un long document : on suit une liste. Elle s'applique dès la phase 1 (secrets de préproduction) et devient vitale en production.

#### 1. Objectif

Rendre **inutilisable**, le plus vite possible, un secret qui a pu être vu par quelqu'un d'autre, le remplacer par un nouveau sans casser l'application, vérifier que personne ne s'en est servi, et garder une trace écrite. Cahier des charges §8.9 : arrêter, révoquer, régénérer, vérifier. **Supprimer le secret du code ne suffit pas s'il a déjà été publié.**

#### 2. Prérequis

- MFA actif sur GitHub, Netlify, Render, Neon et la messagerie de récupération ; codes de secours accessibles (module H).
- Ton gestionnaire de mots de passe ouvert (pour générer et ranger les nouveaux secrets).
- La liste « secret → emplacement » d'A-02 (sans valeurs).
- `psql` installé sur ton PC (pour les mots de passe des rôles de base).

**Qu'est-ce qu'une fuite ?** Un secret est **compromis** dès qu'il a été copié hors de son emplacement normal (gestionnaire, réglages de l'hébergeur), même si tu penses que personne ne l'a lu. Exemples : `.env` poussé sur GitHub ; chaîne de connexion collée dans un message ou dans une conversation avec un assistant IA ; capture d'écran partagée ; journal Render qui l'affiche ; ordinateur perdu ; variable `VITE_` contenant un secret ; alerte de gitleaks ou du scan de secrets de Netlify. **En cas de doute, c'est une fuite.**

#### 3. Étapes

**Étape 1 — Arrêter l'hémorragie (5 minutes).**
- Ne supprime rien pour « cacher » : tu as besoin des traces.
- Si un déploiement est en cours avec le secret exposé : **ne le publie pas** ; sur Netlify, **Lock to stop auto publishing** [Vérifié : https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/, consulté le 2026-10-23].
- Si le secret est dans une PR non fusionnée : ferme la PR (sans supprimer la branche pour l'instant).
- Note l'heure de découverte dans le carnet.

**Étape 2 — Identifier le secret et sa portée (5 minutes).** Repère la ligne correspondante dans le tableau ci-dessous. Si plusieurs secrets ont fuité (un `.env` complet par exemple), traite-les **tous**, en commençant par la base de production.

**Étape 3 — Révoquer et régénérer, à la source.**

> **À partir de cette étape, plus aucun retour arrière Render vers un déploiement antérieur à la rotation.** Render rejoue un ancien déploiement avec **ses** variables d'origine [Vérifié : https://render.com/docs/rollbacks, 2026-10-23] : il remettrait le secret compromis. Si la nouvelle version pose problème, on **redéploie** (en avant) avec les variables actuelles.

| Secret | Ce qu'un attaquant peut faire | Révoquer et régénérer | Puis mettre à jour | Effet visible |
|---|---|---|---|---|
| `DATABASE_URL` (rôle `raynox_app`) | Lire et modifier toutes les données métier | Nouveau mot de passe généré (32 caractères au moins), saisi avec `\password raynox_app` dans `psql` connecté avec le rôle d'administration Neon (C-12) | Variable `DATABASE_URL` du service Render concerné ; redéployer | Courte coupure de l'API |
| `DATABASE_URL_MIGRATIONS` (rôle `raynox_owner`) | **Tout**, y compris détruire le schéma et désactiver le garde-fou de l'audit | Même méthode pour `raynox_owner` | Secret de l'environnement protégé GitHub ; `.env` local si présent | Aucun pour les utilisateurs |
| `DATABASE_URL_BACKUP` (rôle `raynox_backup`) | Lire **toutes** les tables, y compris empreintes et secrets MFA | Même méthode pour `raynox_backup` | Secret GitHub du job de sauvegarde ; relancer le job pour vérifier | Aucun |
| Rôle d'administration Neon (`neondb_owner` ou équivalent) | Presque tout sur le projet | Console Neon → **Roles** → **Reset password** (valeur générée, affichée une fois) [Vérifié : https://neon.com/docs/manage/roles, consulté le 2026-10-23] | Ton gestionnaire seulement : ce rôle ne doit être nulle part ailleurs | Aucun |
| `DJANGO_SECRET_KEY` | Fabriquer des cookies de session ou des jetons valides | Nouvelle valeur générée (longue, aléatoire) | Variable Render du service ; redéployer. **Ne pas** garder l'ancienne clé comme clé de secours | **Tout le monde est déconnecté** (normal, L06 v2 §4.2) |
| `API_PROXY_SIGNING_SECRET` | Appeler l'API directement en se faisant passer pour Netlify | Nouvelle valeur générée | **Les deux côtés en même temps** : Netlify (contexte concerné seulement : chaque contexte a son propre secret) **et** le service Render correspondant ; redéployer l'API, puis l'interface, pour que la règle signée de `netlify.toml` utilise la nouvelle valeur (un déploiement de production Netlify = 15 crédits) | API en 403 entre les deux mises à jour : quelques minutes |
| Clé **privée** `age` | Déchiffrer **toutes** les sauvegardes, y compris les anciennes | Nouvelle paire, **protégée par une nouvelle phrase de passe** (`age-keygen | age -p`, module G) ; nouvelle clé publique dans GitHub ; relancer la sauvegarde. Si seule la phrase de passe a fuité, le fichier de clé reste protégé tant qu'il n'a pas été copié : par prudence, traiter comme une fuite de la clé | Les **anciennes** sauvegardes restent lisibles avec l'ancienne clé : supprimer les artefacts anciens dans GitHub et les copies hors ligne chiffrées avec l'ancienne clé, après avoir vérifié qu'une nouvelle sauvegarde est bonne | Aucun |
| Mot de passe ou session d'un compte GitHub, Netlify, Render, Neon, messagerie | Prendre le contrôle du compte | Changer le mot de passe ; « déconnecter toutes les sessions » ; vérifier que le MFA est toujours le tien ; régénérer les codes de secours | Gestionnaire | Reconnexion nécessaire sur tes appareils |
| Jeton d'accès personnel GitHub (si tu en crées un) | Agir sur le dépôt en ton nom | Le **supprimer** dans les paramètres GitHub ; en créer un nouveau seulement si nécessaire | Là où il était utilisé | Aucun |
| Ton mot de passe SUPER_ADMIN de l'application | Se connecter (le MFA le protège encore) | Le changer dans l'application ; vérifier tes sessions ; si le MFA est aussi douteux, le réenregistrer | Gestionnaire | Reconnexion |

**Étape 4 — Vérifier que l'ancien secret ne marche plus.**
- Base : essaie de te connecter avec l'**ancienne** chaîne depuis `psql` (sur ton PC, sans la coller nulle part) : la connexion doit être refusée.
- API : `GET /api/v1/health/db` répond `ok` avec la nouvelle configuration.
- Proxy : un appel direct à `*.onrender.com` répond toujours 403.

**Étape 5 — Chercher des traces d'utilisation.**
- Neon : surveillance et activité du projet ; connexions inhabituelles (L05 §5.3) [Non vérifié : écran exact].
- Render : onglet **Events** et **Logs** du service.
- GitHub : journal de sécurité du compte ; exécutions de workflows que tu n'as pas lancées.
- Application : journal d'audit (`GET /api/v1/admin/audit`, ou `diag.v_audit_recent`) : connexions, publications, changements de droits inattendus.

**Étape 6 — Nettoyer la source de la fuite.**
- Retirer le secret du fichier, du message, du ticket. Dans Git, un nouveau commit ne l'efface pas de l'historique : c'est **pour cela** que l'étape 3 vient avant. Réécrire l'historique est une opération délicate, à faire seulement avec l'Agent Architecte et Cyber, et **jamais** à la place de la révocation.
- Si le secret a été collé dans une conversation (assistant IA, messagerie) : supprime le message si l'outil le permet ; considère-le compromis de toute façon.
- Relancer gitleaks sur l'historique complet.

**Étape 7 — Documenter (15 minutes).** Dans le carnet, **sans le secret** : date et heure de découverte, quel secret (son **nom**, jamais sa valeur), comment il a fuité, depuis quand, ce qui a été fait et à quelle heure, résultat des vérifications, ce qui change pour que cela ne se reproduise pas.

**Étape 8 — Données personnelles.** Si de **vraies** données de salariés étaient accessibles avec ce secret (alpha 2 et après) : c'est potentiellement une **violation de données**. La notification à la CNIL doit intervenir dans les **72 heures** après en avoir pris connaissance [Vérifié par Cyber : https://cnil.fr/mot-de-passe, consulté le 2026-10-22] ; demande l'avis du juriste ou du DPO immédiatement (E-09). Pendant l'alpha 1 en données inventées, ce point est sans objet, mais l'exercice reste utile.

#### 4. Commandes expliquées

```text
psql "host=<hôte Neon> dbname=<base> user=<rôle d'administration> sslmode=require"
```
- Ouvre une session `psql` vers Neon. `sslmode=require` impose une connexion chiffrée. Le mot de passe est demandé de manière masquée : **ne le mets pas** dans la ligne de commande (il resterait dans l'historique de PowerShell).

```text
\password raynox_app
```
- Commande de `psql` (et non du SQL) : demande deux fois le nouveau mot de passe **sans l'afficher** et l'envoie à la base déjà transformé. Il n'apparaît ni dans l'historique de `psql` ni dans celui de la console Neon. C'est pour cela qu'on l'utilise plutôt que `ALTER ROLE … PASSWORD '…'`, qui écrirait le mot de passe en clair dans un historique.

```text
gitleaks git --verbose
```
- Analyse **tout l'historique** du dépôt à la recherche de secrets [Hypothèse : syntaxe des versions récentes de gitleaks, à vérifier avec `gitleaks --help`]. `--verbose` détaille chaque trouvaille. **Attention** : le rapport peut lui-même contenir le secret ; ne le partage pas et ne le commite pas (`gitleaks-report*.json` est ignoré, L06 v2 §7).

#### 5. Résultat attendu

- L'ancien secret est refusé partout où il était valable.
- L'application fonctionne avec le nouveau secret (santé, connexion, ouverture d'une semaine).
- Le nouveau secret n'existe qu'à ses emplacements normaux et dans ton gestionnaire.
- Le carnet contient une fiche d'incident complète, sans aucune valeur secrète.

#### 6. Erreurs courantes

| Erreur | Conséquence | Bonne pratique |
|---|---|---|
| Supprimer le secret du code et s'arrêter là | Le secret reste valable et visible dans l'historique | Révoquer d'abord, nettoyer ensuite |
| Changer le secret chez Render mais pas chez Netlify (secret de signature) | L'API refuse tout (403) | Mettre à jour les deux, puis redéployer les deux |
| Oublier de redéployer après avoir changé une variable | L'ancien secret reste chargé en mémoire | Redéployer, puis vérifier |
| Changer le mot de passe d'un rôle dans l'éditeur SQL de la console | Le nouveau mot de passe reste dans l'historique de l'éditeur | `\password` dans `psql` |
| Réutiliser l'ancienne valeur « un peu modifiée » | Facile à deviner | Toujours une valeur **générée** |
| Coller le nouveau secret dans une conversation pour « vérifier le format » | Nouvelle fuite | Personne n'a besoin de voir la valeur |
| Attendre d'être sûr que quelqu'un s'en est servi | Laisse le temps à l'attaquant | Agir dès le doute |

#### 7. Risques

- **Coupure de service** pendant la rotation (quelques minutes) : acceptable pour une alpha de 3 personnes ; prévenir les testeurs si besoin.
- **Déconnexion générale** si `DJANGO_SECRET_KEY` change : normal.
- **Consommation de crédits Netlify** si l'interface doit être redéployée en production (15 crédits).
- **Perte des anciennes sauvegardes** si tu supprimes les artefacts avant d'avoir une nouvelle sauvegarde vérifiée (clé `age`) : vérifie d'abord le job suivant.
- **Fausse sécurité** : une réécriture d'historique Git ne garantit pas que personne n'a copié le secret avant.

#### 8. Retour arrière

Il n'y a **pas de retour arrière vers l'ancien secret** : il est compromis par définition. Si la nouvelle configuration ne fonctionne pas :
1. vérifie la nouvelle valeur dans ton gestionnaire et ressaisis-la (une espace en trop est l'erreur la plus fréquente) ;
2. redéploie ;
3. au besoin, génère une **troisième** valeur et recommence l'étape 3 pour ce secret ;
4. si l'application reste en panne, mets-la en lecture seule ou coupe-la volontairement le temps de corriger : une application arrêtée vaut mieux qu'une application ouverte avec un secret compromis.

---

## 4. Glossaire

| Terme | En mots simples |
|---|---|
| **age** | Petit outil de chiffrement. On ferme le coffre avec une clé **publique** (qu'on peut donner), on l'ouvre avec une clé **privée** (qu'on garde). |
| **API** | Le « guichet » du backend : la liste des demandes que l'interface peut faire (« donne-moi la semaine 45 », « publie ») et leurs réponses. |
| **Artefact** (GitHub) | Fichier produit par un job GitHub Actions et conservé un certain temps (ici : la sauvegarde chiffrée, 30 jours). |
| **Audit** (journal d'audit) | Table où l'application note les événements sensibles : qui, quoi, quand, résultat. On ajoute, on ne modifie jamais. |
| **Backend** | La partie qui tourne sur un serveur (ici Django sur Render) : vérifie les droits, applique les règles, parle à la base. |
| **Branche** (Git) | Une copie de travail isolée, pour préparer un changement sans toucher à la version principale. |
| **Break-glass** | Procédure d'urgence pour retrouver l'accès administrateur quand tout le reste a échoué. Elle passe par GitHub, jamais par une porte secrète. |
| **Bundle** | Le paquet de fichiers JavaScript envoyé au navigateur. Tout ce qu'il contient est lisible par n'importe qui. |
| **CDN** | Réseau de serveurs qui distribue des fichiers rapidement partout dans le monde (Netlify). |
| **CI** (intégration continue) | Contrôles automatiques lancés à chaque pull request : tests, analyse, détection de secrets. |
| **Commit** | Une photo datée et commentée de tes modifications, enregistrée dans l'historique Git. |
| **Console Neon** | Le site web de Neon où l'on gère les projets et où l'on peut taper du SQL (SQL Editor). |
| **Contexte de déploiement** | Netlify distingue « Production », « Deploy previews », « Branch deploys » : chaque contexte peut avoir ses propres variables. |
| **Contrainte** (`CHECK`, `UNIQUE`, exclusion) | Règle que la base vérifie elle-même à chaque écriture et qui refuse une donnée incohérente, quel que soit le programme. |
| **Cookie de session** | Petit fichier que le navigateur garde pour prouver que tu es connecté. Ici `HttpOnly` : le JavaScript de la page ne peut pas le lire. |
| **CSRF** | Attaque où un autre site fait agir ton navigateur à ta place. Le jeton CSRF prouve que la demande vient bien de notre page. |
| **DDL** | Les commandes SQL qui changent la **structure** de la base (`CREATE`, `ALTER`, `DROP TABLE`), par opposition à celles qui changent les **données** (`INSERT`, `UPDATE`, `DELETE`). L'API n'a pas le droit au DDL. |
| **Déploiement** | Mettre une nouvelle version du code en ligne. |
| **Deploy preview** | Version de test du site créée par Netlify pour une branche ou une PR, à une adresse distincte. |
| **Django** | Bibliothèque Python qui fournit l'essentiel d'un backend : comptes, sessions, sécurité, accès à la base, migrations. |
| **Environnement virtuel** | Dossier qui contient les bibliothèques Python d'un seul projet, aux versions exactes. |
| **Frontend** | La partie qui s'affiche dans le navigateur (React sur Netlify). |
| **gitleaks** | Outil qui cherche des secrets dans les fichiers et dans l'historique Git. |
| **Hachage** (empreinte) | Transformation à sens unique d'un mot de passe : on peut vérifier un mot de passe, pas le retrouver. Ici Argon2id. |
| **Idempotence** (clé d'idempotence) | Pouvoir renvoyer la même demande sans risque de la faire deux fois. Chaque écriture porte un identifiant unique ; si le serveur le reconnaît, il renvoie la réponse déjà faite au lieu de recommencer (table `api_idempotency`). |
| **Journal** (log) | Liste chronologique de ce que fait un programme : demandes reçues, erreurs. |
| **MFA** | Authentification à plusieurs facteurs : le mot de passe **plus** une deuxième preuve (passkey, code d'une application). |
| **Migration** | Fichier qui décrit une modification de la structure de la base, appliqué dans l'ordre. |
| **Moindre privilège** | Donner à chacun (personne ou programme) uniquement les droits dont il a besoin. |
| **Neon** | Hébergeur de la base PostgreSQL (Francfort). |
| **Netlify** | Hébergeur de l'interface et du proxy `/api`. |
| **ORM** | Couche qui traduit du code Python en requêtes SQL **paramétrées**, ce qui protège des injections SQL. |
| **Playwright** | Outil de test qui pilote un vrai navigateur pour cliquer dans l'application comme un utilisateur (tests « de bout en bout »). |
| **Passkey** | Clé d'accès liée à ton téléphone ou ton PC, qui remplace ou complète le mot de passe, et résiste à l'hameçonnage. |
| **Phrase de passe** | Mot de passe composé de plusieurs mots tirés au hasard (forme : `cerise-lampe-orage-tiroir`) : long, donc solide, et facile à recopier. Les phrases provisoires de l'application ont 4 mots tirés d'une liste de 7 776 et expirent après 72 h. |
| **PostgreSQL** | Le système de base de données utilisé. |
| **Préproduction** (staging) | Copie de l'application, avec des données inventées, pour tester avant la production. |
| **Production** | L'application réellement utilisée par les testeurs de l'alpha. |
| **Proxy** | Intermédiaire qui reçoit une demande et la transmet ailleurs. Ici, Netlify transmet `/api/*` à Render en le signant. |
| **Pull request** (PR) | Demande de fusion d'une branche dans `main`, avec relecture et contrôles automatiques. |
| **Render** | Hébergeur de l'API Django (Francfort). |
| **Restauration** | Recharger une sauvegarde dans une base. |
| **Retour arrière** (rollback) | Remettre en ligne une version précédente du code. Ne remet pas la base en arrière. |
| **Rôle PostgreSQL** | Compte de connexion à la base, avec des droits précis. |
| **Schéma PostgreSQL** | Dossier qui regroupe des tables dans une base (`raynox`, `diag`). |
| **Secret** | Toute valeur qui donne un accès : mot de passe, clé, jeton, chaîne de connexion. |
| **Session** | La période pendant laquelle tu es connecté, gardée côté serveur et révocable. |
| **SQL** | Le langage pour interroger et modifier une base de données. |
| **Squash** | Fusionner une PR en un seul commit : historique lisible, annulation simple. |
| **SUPER_ADMIN** | Ton rôle dans l'application : tous les droits fonctionnels, mais aucun droit technique dans la base. |
| **TOTP** | Code à 6 chiffres qui change toutes les 30 secondes, généré par une application sur ton téléphone. |
| **Transaction** | Groupe d'écritures qui réussissent toutes ou aucune (`BEGIN` … `COMMIT` / `ROLLBACK`). |
| **uv** | Outil qui installe les bibliothèques Python aux versions exactes du fichier `uv.lock`. |
| **UUID** | Identifiant unique aléatoire, très long, impossible à deviner. |
| **Variable d'environnement** | Réglage donné au programme au démarrage, en dehors du code (adresse de la base, clés). |
| **`VITE_`** | Préfixe des variables publiques de l'interface : elles sont copiées en clair dans le navigateur. |
| **Vue** (SQL) | Requête enregistrée sous un nom, qu'on lit comme une table ; sert à montrer seulement certaines colonnes. |
| **Workflow** (GitHub Actions) | Suite d'étapes automatiques lancées par GitHub : tests, sauvegarde, migrations. |

---

## 5. Calendrier suggéré

Calendrier aligné sur les **phases 0 à 5 de `L07-plan-developpement.md` v1**. L07 ne donne volontairement pas de durées en jours ; les durées ci-dessous sont **ton temps de formation**, pas celui des agents.

| Phase de L07 | Contenu du développement (résumé de L07) | Modules et procédures **avant ou pendant** | Ton temps de formation | Ce que tu sais faire à la fin de la phase |
|---|---|---|---|---|
| **Avant la phase 0** | — | **A**, **B** ; **H** partie MFA ; procédure **E-00** (créer toi-même GitHub privé, Netlify, Render, Neon, sans carte, avec MFA : L07 te le confie) | 8 à 10 h | Dessiner l'architecture ; faire une PR ; quatre comptes techniques protégés par MFA, aucune carte bancaire |
| **Phase 0 — Prototype technique** | Proxy Netlify signé, cookie de session (RB-17), Render et Neon à Francfort, rôles PostgreSQL, comportement du SQL Editor de Neon | Relecture de ce que prouve le prototype ; A-04 (veille du serveur) | 1 h | Dire, en une phrase par point, ce que le prototype a prouvé ou non, et pourquoi un échec de RB-17 arrête tout |
| **Phase 1 — Socle sécurisé** | Dépôt et outils, Django et `app_user` (avec `must_change_password`), allauth et MFA du SUPER_ADMIN, **19 tables** (L03 v2), `authorize()`, jeu de données fictives, sauvegarde nocturne chiffrée, environnements | **C** (PostgreSQL natif si Q15 de L11 est validée) ; **D** séance 1 et migrations (C-01, C-02, C-06, C-07) ; **E1** (D-06, D-07) ; **G** (G-01 à G-03, G-06) ; **F** première partie (B-06) ; **H** suite (E-02, E-03 rédigée, E-04, E-05) | 14 à 18 h | Lancer le projet en local ; consulter la base en lecture seule ; activer ton MFA et ranger tes codes ; **déchiffrer et restaurer toi-même une sauvegarde** (critère de validation de la phase 1 dans L07) |
| **Phase 2 — Règles métier et API** | Règles horaires Python, cas de test JSON, endpoints de lecture et d'écriture, tests d'autorisation | **D** séance 2 : **procédure C-04** (§3.2, données de test en SQL) ; C-03 ; B-05 ; B-09 | 4 à 6 h | Créer une semaine fictive en SQL en préproduction ; vérifier un résultat par une requête de contrôle |
| **Phase 3 — Grille de la semaine** | Écran principal, règles TypeScript, Sauvegarder / Publier, conflit 409, annuler / rétablir | **F** : répétition du retour arrière en préproduction (B-08) ; exercice facultatif « Publier » de C-04 | 2 à 3 h | Revenir en arrière sur Render et Netlify ; expliquer pourquoi la base ne revient pas en arrière |
| **Phase 4 — Absences, administration, téléphone** | Absences et congés, écrans d'administration (comptes de test avec phrase de passe, droits par rayon, rayons, paramètres, jours fériés, notes), vue téléphone | **E2** (D-01 à D-05) ; C-05 (données par l'application) ; **I** | 3 à 4 h | Créer les comptes de l'alpha, donner Lecture / Édition, désactiver, réinitialiser ; lire la consommation des quatre services |
| **Phase 5 — Recette et mise en ligne de l'alpha** | Checklist de sécurité L05 §9, recette QA, accord explicite du propriétaire | **F** en production (B-07) ; **G** test sur la sauvegarde de production + restauration complète à blanc ; **H** fin : exercice de fuite à blanc (E-03), E-06 à E-08, E-10 ; répétition du break-glass (D-07) | 4 à 6 h | Les cinq gestes de L07 ci-dessous, plus la liste complète |
| **Après l'alpha** | Fonctions différées (« Voir en tant que… », duplication, vue mensuelle…) ; avant de vraies données : conditions de L11 §D | D-09 (« Voir en tant que… ») quand il existera ; **E-09** (violation de données) **avant** toute donnée réelle ; D-08 (revue des comptes) | 1 à 2 h | Réagir dans les 72 h à une violation de données ; revue trimestrielle des comptes |

### Avant la première mise en ligne de l'alpha (phase 5)

**Les cinq gestes exigés par L07 (phase 5, critère obligatoire)**, chacun réussi seul au moins une fois :

- [ ] **MFA sur tous les comptes** : GitHub, Netlify, Render, Neon, messagerie de récupération, gestionnaire de mots de passe, et ton compte SUPER_ADMIN (RB-05) ; codes de secours (application **et** GitHub) imprimés et rangés.
- [ ] **Consultation de la production en lecture seule** : uniquement avec `raynox_readonly` et les vues `diag.*`.
- [ ] **Restauration testée** : au moins un test complet réussi et consigné (RB-07), dont un sur une sauvegarde de production ; deux copies de la clé privée `age` à deux endroits.
- [ ] **Retour arrière** : fait sur Render et Netlify en préproduction ; je connais l'ordre de mise en production.
- [ ] **Exercice de fuite de secret à blanc** : procédure §3.3 déroulée en moins de 30 minutes.

**Recommandé en plus par l'Agent 7** :

- [ ] **A** : je redessine l'architecture et je sais où vit chaque secret.
- [ ] **B** : je fais une PR complète et je sais quoi faire si un secret part dans Git.
- [ ] **C** : je lance et arrête le projet en local, je lis une erreur.
- [ ] **D** : je crée des données de test en préproduction (C-04).
- [ ] **E** : break-glass répété en préproduction ; comptes de l'alpha créés avec des identifiants neutres (L11 S7).
- [ ] **H** : **aucune carte bancaire** enregistrée nulle part.
- [ ] **I** : je sais lire la consommation des quatre services.

Si l'un des cinq gestes de L07 manque, la mise en ligne ne peut pas être validée. Si une case recommandée manque, l'Agent 7 conseille de **reporter** : chacune correspond à un risque bloquant ou à une routine dont dépend la levée d'un risque bloquant (L05 §8.2).

---

## 6. Faits externes vérifiés pour ce document

Pages consultées par l'Agent 7 le **2026-10-23** (les autres faits marqués [Vérifié] sont repris des livrables cités, avec leur date) :

| Fait | Source |
|---|---|
| SQL Editor de Neon : choix de la branche et de la base, plusieurs instructions par exécution, historique limité à 9 Ko par requête, méta-commandes partiellement prises en charge ; rôle utilisé et transactions non précisés | https://neon.com/docs/get-started/query-with-neon-sql-editor |
| `neon_superuser` : `CREATEDB`, `CREATEROLE`, `BYPASSRLS`, `pg_read_all_data`, `pg_write_all_data` ; rôle par défaut et rôles créés en console membres ; « Reset password » en console | https://neon.com/docs/manage/roles |
| Suivi de consommation Neon (Projects, Overview → Usage), retard d'environ une heure | https://neon.com/docs/introduction/monitor-usage |
| Render : retour arrière par **Deploys → Rollback**, désactive l'auto-déploiement depuis le tableau de bord, variables du déploiement visé | https://render.com/docs/rollbacks |
| Render Free : veille après 15 min, réveil d'environ 1 min, 750 h, suspension, retour arrière limité aux deux derniers déploiements, **Billing → Monthly Included Usage**, e-mails d'alerte | https://render.com/docs/free |
| Netlify : **Publish deploy** instantané, **Lock to stop auto publishing** | https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/ |
| Netlify Free : limite stricte, « Site not available », 15 crédits par déploiement de production, previews et retours arrière sans crédit | https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/ |
| Docker Desktop : licence gratuite sous 250 salariés et 10 M$ ; prérequis Windows (WSL 2, virtualisation, 8 Go) ; éditions citées | https://docs.docker.com/subscription/desktop-license/ ; https://docs.docker.com/desktop/setup/install/windows-install/ |
| Installateur PostgreSQL pour Windows (serveur, pgAdmin, StackBuilder) | https://www.postgresql.org/download/windows/ |
| `age` : installation `winget`, `age-keygen`, `age -r`, `age -d -i` ; fichiers de clé protégés par phrase de passe (`age-keygen \| age -p`, déchiffrement automatique avec `-i`) | https://github.com/FiloSottile/age |
| Téléchargement d'artefacts GitHub Actions (interface et `gh run download`) | https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/downloading-workflow-artifacts |

---

## 7. Questions et désaccords

| # | Sujet | Pour qui | Proposition de l'Agent 7 |
|---|---|---|---|
| Q-L10-1 | **DT-6** : PostgreSQL local natif ou Docker Desktop (= **Q15 de L11**) | Propriétaire | **Natif** (installateur EDB), même version majeure que Neon. Recommandation reprise par L07 phase 1, **non décidée** tant que Q15 n'a pas de réponse |
| Q-L10-2 | Rôle utilisé par le SQL Editor de Neon et comportement de `BEGIN`/`COMMIT` dans une exécution | Architecte / BDD | **Intégré au prototype** (L07 phase 0) ; adapter la fiche §3.2 au résultat |
| Q-L10-3 | Le propriétaire a-t-il besoin d'un accès en **écriture** à la préproduction hors console (par exemple `raynox_app` de préproduction dans son `.env`) pour la méthode SQL ? | BDD + Cyber | Préférer la console de **préproduction** ; ne jamais détenir localement un identifiant d'écriture de **production** |
| Q-L10-4 | Nom de la commande Django de chargement des données fictives, et format du jeu de données (D-021, méthode 3) | BDD + Backend | Une commande unique, idempotente, qui refuse de tourner si `deployment_marker = 'production'` |
| Q-L10-5 | Dépôt cloné dans un dossier OneDrive | Propriétaire | Cloner hors OneDrive (par exemple `D:\RaynoxPlanning`, déjà le cas) ; clés `age` et copies déchiffrées hors OneDrive |
| Q-L10-6 | Vue `diag.v_employees` avec les noms (L03 §5.4) | Cyber | Utile pour diagnostiquer, mais pas indispensable à la formation : la consultation des noms se fait dans l'application |
| Q-L10-7 | Calendrier | Orchestrateur | **Fait en v2** (§5 aligné sur L07 v1) |
| Q-L10-8 | Report de « Voir en tant que… » après l'alpha (L07), qui modifie le cahier des charges §3.6 | Orchestrateur, puis propriétaire | L'inscrire dans L11 ; L10 traite la fonction comme « après l'alpha » |
| Q-L10-9 | Phase de la commande de création du premier SUPER_ADMIN et de la commande break-glass (L05 §4.9, §4.10), absentes de L07 | Orchestrateur, Backend | Phase 1 (création des deux commandes), répétition en phase 5. L10 les place ainsi |

Aucun désaccord de fond avec les livrables relus. Point d'attention signalé : L01 v2 §6 indique qu'un retour arrière Render se fait « en un clic » ; la page Render Free précise qu'il est **limité aux deux déploiements précédents** sur l'offre gratuite [Vérifié le 2026-10-23]. Cela renforce l'intérêt de regrouper les mises en production et de garder une version stable connue.
