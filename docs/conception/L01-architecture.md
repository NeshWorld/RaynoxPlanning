# L01 — Architecture globale (version 1)

| | |
|---|---|
| Responsable | Agent 1 — Architecte |
| Relecteurs | Cybersécurité, Backend, Base de données |
| Statut | Version 1 — proposition, rien n'est décidé tant que le propriétaire n'a pas validé |
| Date | 2026-10-22 |

Légende : **[Vérifié]** (source officielle consultée le 2026-10-22, lien fourni), **[Non vérifié]**, **[Hypothèse]**, **[Recommandation]**, **[Décision à prendre par le propriétaire]**.

Les comparaisons chiffrées de fournisseurs (forfaits, sauvegardes, régions) sont dans `L02-comparaison-netlify-supabase.md`. Ce document s'appuie sur leur conclusion.

---

## 1. Résumé en une page

RaynoxPlanning est **une seule application web** composée de trois blocs :

1. **Le frontend** (ce que le navigateur télécharge et exécute) : une application React, écrite en TypeScript, construite par Vite, hébergée comme simples fichiers statiques sur le **CDN** de Netlify. *CDN (Content Delivery Network) : réseau de serveurs qui distribue des fichiers statiques rapidement, sans exécuter de logique métier.* Le frontend **ne contient aucun secret** et **ne parle jamais directement à la base de données**.
2. **Le backend** : des **Netlify Functions** écrites en TypeScript. *Fonction serverless : petit programme qui s'exécute à la demande sur l'infrastructure du fournisseur, sans serveur à administrer ; il démarre quand une requête arrive et peut être arrêté ensuite.* C'est là, et seulement là, que se trouvent les secrets, l'authentification, les contrôles d'autorisation et les règles métier qui font foi.
3. **La base PostgreSQL**, hébergée par un fournisseur géré en **région UE**, accessible **uniquement depuis les fonctions** avec un compte technique à privilèges limités.

L'authentification (vérifier qui est connecté) est faite **dans les fonctions**, avec une bibliothèque éprouvée qui stocke ses données dans notre PostgreSQL et remet au navigateur un **cookie de session `HttpOnly`** (*cookie que le JavaScript de la page ne peut pas lire, ce qui limite le vol de session en cas de faille XSS*).

**[Recommandation]** Stack : React + TypeScript + Vite + Tailwind CSS · Netlify Functions (TypeScript) avec un petit routeur (Hono) · Zod pour la validation · Kysely (constructeur de requêtes typé) + migrations en **SQL pur** · Better Auth pour l'authentification · Vitest + Playwright pour les tests · un paquet partagé `domain` pour les règles métier pures.

**[Recommandation]** Base de données : PostgreSQL géré **Supabase, région Paris (`eu-west-3`)**, utilisé **uniquement depuis les fonctions** (API de données Supabase désactivée). Netlify Database reste une alternative sérieuse, à réévaluer si deux points bloquants sont levés (région non documentée, copie des données de production dans les deploy previews). Détails et arguments : L02.

---

## 2. Schéma des interactions

```mermaid
flowchart LR
  subgraph NAV["Navigateur (zone NON fiable)"]
    SPA["SPA React<br/>bundle JS public<br/>variables VITE_* publiques uniquement<br/>calcul métier IMMÉDIAT (indicatif)"]
  end

  subgraph NETLIFY["Netlify"]
    CDN["CDN<br/>fichiers statiques<br/>(HTML, JS, CSS)<br/>aucune logique, aucun secret"]
    subgraph FN["Netlify Functions — région UE (Francfort) [forfait Pro requis]"]
      ROUTER["Fonction /api/* (routeur Hono)<br/>1. Validation Zod des entrées"]
      AUTHN["2. Authentification<br/>Better Auth : vérifie le cookie de session"]
      AUTHZ["3. Autorisation<br/>rôle + rayon + statut du planning<br/>(contrôle qui FAIT FOI)"]
      DOMAIN["4. Règles métier (paquet domain)<br/>recalcul durées, pauses, repos 11 h<br/>(revalidation qui FAIT FOI)"]
      DATA["5. Accès données (Kysely)<br/>requêtes paramétrées"]
    end
    ENV[("Variables d'environnement serveur<br/>DATABASE_URL, BETTER_AUTH_SECRET…<br/>marquées « secret », scope Functions")]
  end

  subgraph DB["Fournisseur PostgreSQL — région UE"]
    POOL["Pooler de connexions<br/>(mode transaction)"]
    PG[("PostgreSQL<br/>rôle raynox_app (DML limité)<br/>rôle propriétaire du schéma<br/>RLS en défense en profondeur [à décider BDD/Cyber]")]
    BAK[("Sauvegardes fournisseur")]
  end

  subgraph CI["GitHub (dépôt + Actions)"]
    MIG["Job migrations<br/>(rôle propriétaire, connexion directe)"]
    DUMP["Job sauvegarde logique pg_dump<br/>chiffrée, hors fournisseur"]
  end

  SPA -- "HTTPS GET fichiers" --> CDN
  SPA -- "HTTPS /api/* + cookie HttpOnly<br/>même origine (pas de CORS)" --> ROUTER
  ROUTER --> AUTHN --> AUTHZ --> DOMAIN --> DATA
  ENV -. "injectées au démarrage<br/>(process.env)" .-> FN
  DATA -- "TLS, compte raynox_app" --> POOL --> PG
  PG --> BAK
  MIG -- "TLS, compte propriétaire<br/>(jamais dans les fonctions)" --> PG
  DUMP -- "TLS, compte lecture/sauvegarde" --> PG

  SPA -. "INTERDIT : aucune route" .-x PG
  SPA -. "INTERDIT : aucun secret" .-x ENV
```

### 2.1 Ce que le navigateur peut et ne peut pas atteindre

| Le navigateur **peut** | Le navigateur **ne peut pas** |
|---|---|
| Télécharger les fichiers statiques (HTML/JS/CSS) depuis le CDN | Joindre PostgreSQL (ni directement, ni via une API de données du fournisseur) |
| Appeler `https://<site>/api/*` (même domaine), avec son cookie de session | Lire le cookie de session (`HttpOnly`) |
| Lire les variables `VITE_*` (publiques par construction) | Lire une variable d'environnement serveur |
| Faire des calculs métier **indicatifs** (affichage immédiat) | Faire valider une règle métier ou une autorisation : tout est revérifié côté serveur |
| Afficher un mode « Voir en tant que… » **que le serveur a autorisé** | Choisir lui-même l'utilisateur dont il voit les données sans contrôle serveur |

### 2.2 Où sont les secrets

| Secret | Où il vit | Qui peut le lire |
|---|---|---|
| Chaîne de connexion du compte **`raynox_app`** (privilèges limités) | Variable d'environnement Netlify, marquée « contient des valeurs secrètes », scope *Functions*, valeur différente par contexte (production / previews) | Les fonctions à l'exécution ; le propriétaire (Team Owner) dans l'interface Netlify |
| Chaîne de connexion du compte **propriétaire du schéma** (migrations) | **Pas dans Netlify.** Secrets GitHub Actions (environnement protégé) + poste du propriétaire au moment d'une migration manuelle | Le job de migration ; le propriétaire |
| Secret de signature des sessions (`BETTER_AUTH_SECRET`) | Variable Netlify secrète, scope *Functions* | Les fonctions |
| Clé publique de chiffrement des sauvegardes | Secret GitHub Actions | Job de sauvegarde (la clé **privée** de déchiffrement reste hors ligne chez le propriétaire) |
| Mots de passe des utilisateurs | **Nulle part en clair** : seulement un hachage `scrypt` en base (Better Auth) [Vérifié : https://www.better-auth.com/docs/authentication/email-password] | Personne |

**[Vérifié]** Netlify permet des valeurs différentes par contexte de déploiement (Production, Deploy Previews, Branch deploys, Local development) et l'option « Contains secret values » ; la restriction par *scope* (Builds / Functions / Runtime) n'est disponible que sur les forfaits **Pro et Enterprise** — https://docs.netlify.com/build/environment-variables/overview/ (consulté le 2026-10-22).

**[Vérifié]** Netlify analyse le dépôt et le résultat du build à la recherche des valeurs des variables marquées secrètes et **fait échouer le build** s'il en trouve ; la « smart detection » (détection heuristique) est disponible à partir du forfait Personal — https://docs.netlify.com/build/environment-variables/secrets-controller/ (consulté le 2026-10-22). C'est un filet de sécurité, pas une garantie.

### 2.3 Où se font les contrôles d'autorisation

Un seul endroit fait foi : **la fonction serveur, avant tout accès aux données**, dans cet ordre fixe :

1. **Validation** du format de la requête (Zod) → `400`/`422` si invalide.
2. **Authentification** : session valide ? → sinon `401`.
3. **Autorisation** : ce rôle, sur ce rayon, pour ce planning dans cet état (brouillon/publié), a-t-il le droit de faire cette opération ? → sinon `403` (ou `404` si l'existence même de la ressource ne doit pas être révélée — à trancher par Cyber dans L04).
4. **Règles métier** (paquet `domain`) : recalcul des durées, pauses, alertes ; conflits de version → `409`.
5. **Accès aux données** avec des requêtes paramétrées, en filtrant toujours par le périmètre autorisé (par ex. `WHERE department_id = ANY($autorises)`), pas seulement par l'identifiant demandé.

Défense en profondeur (couches supplémentaires, jamais les seules) :
- côté base, le compte `raynox_app` n'a **aucun droit DDL** (*DDL : commandes qui modifient la structure, comme `CREATE`, `ALTER`, `DROP`*), pas de `TRUNCATE`, pas de droit sur les tables techniques non nécessaires ;
- **[Décision à prendre par BDD + Cyber]** ajouter ou non de la **RLS** (*Row Level Security : règles PostgreSQL qui filtrent les lignes visibles selon des paramètres de session*) en seconde barrière. Mon avis : utile mais coûteuse en complexité pour un débutant ; à envisager pour les tables les plus sensibles (absences, congés) plutôt que partout. Voir §11 « désaccords anticipés » du rapport.

Le **SUPER_ADMIN** est un rôle **fonctionnel** de l'application : il passe les contrôles d'autorisation applicatifs, mais il utilise le même compte technique `raynox_app` que tout le monde. Il n'obtient **jamais** d'accès DDL ni de contournement de la RLS par l'application (exigence n° 6 du cahier des charges).

Le mode **« Voir en tant que… »** : le serveur reçoit `viewAs=<userId>` uniquement si la session est SUPER_ADMIN ; il calcule alors les droits **de lecture** de l'utilisateur cible et **refuse toute écriture** pendant l'aperçu ; la session réelle reste celle du super-admin ; l'événement est journalisé. Contrat précis : Backend + Cyber.

---

## 3. Stack proposée, élément par élément

### 3.1 Frontend

| Élément | Proposition | Pourquoi (pour un débutant) |
|---|---|---|
| Langage | **TypeScript** | JavaScript avec des types : l'éditeur signale les erreurs (par ex. une durée passée en texte au lieu d'un nombre) avant l'exécution. Le même langage sert au backend, ce qui permet de partager types et règles métier. |
| Bibliothèque d'interface | **React** | La plus répandue ; énormément de documentation et de composants accessibles. Imposée comme piste par le cahier des charges ; aucune raison sérieuse d'en changer. |
| Outil de construction | **Vite** | Transforme le code source en fichiers statiques optimisés ; serveur de développement très rapide. Ne crée pas de serveur en production : le résultat est un dossier `dist/` déposé sur le CDN. |
| Styles | **Tailwind CSS** [Recommandation] | Classes utilitaires (`bg-red-500`, `p-2`) : pas de fichiers CSS qui grossissent sans contrôle, cohérence des espacements et couleurs via un thème. Alternative : CSS Modules. Le choix final de la bibliothèque de composants (par ex. composants Radix/shadcn) revient à l'agent Frontend. |
| Données serveur | **TanStack Query** [Recommandation] | Gère le chargement, le cache, les erreurs et le rafraîchissement des données de l'API ; évite d'écrire soi-même ces états fragiles. |
| Navigation | React Router ou TanStack Router [à trancher : Frontend] | Les deux conviennent pour une SPA. |
| Annuler / rétablir (Ctrl+Z / Ctrl+Y) | Historique local de « commandes » dans le navigateur, appliqué au **brouillon** | Le serveur n'a pas à connaître chaque Ctrl+Z ; il reçoit l'état sauvegardé. Contrat Frontend ↔ Backend à définir (sauvegarde par lot vs par créneau). |

*SPA (Single Page Application) : l'application est chargée une fois, puis les écrans changent sans recharger la page ; seules les données sont demandées au serveur.*

### 3.2 Backend

**[Recommandation] Netlify Functions en TypeScript**, avec **une seule fonction `api`** qui reçoit toutes les routes `/api/*` et les distribue avec un petit routeur (**Hono**).

- **[Vérifié]** Les Netlify Functions supportent TypeScript, JavaScript et Go ; Python n'est pas mentionné — https://docs.netlify.com/build/functions/lambda-compatibility/ (consulté le 2026-10-22). Les fonctions « modernes » reçoivent un objet `Request` standard du Web et renvoient une `Response` — https://docs.netlify.com/build/functions/overview/.
- **[Vérifié]** Limites : 60 s pour une requête synchrone, 15 min pour une fonction « background », 30 s pour une fonction planifiée ; réponse bufferisée 6 Mo, réponse en flux 20 Mo — https://docs.netlify.com/build/functions/optional-configuration/ (consulté le 2026-10-22). Largement suffisant pour notre API ; à garder en tête pour les exports.
- **[Vérifié]** Région par défaut des fonctions : **Ohio (États-Unis)**. Le changement de région (par ex. `fra` Francfort, `dub` Irlande ; Paris `cdg` sur demande au support) n'est disponible **que sur les forfaits Pro et Enterprise** — même source. **Conséquence importante** : sur les forfaits Free/Personal, chaque requête traverserait l'Atlantique (latence ~80–120 ms par aller-retour vers une base à Paris [Hypothèse], plusieurs allers-retours par requête API) et les données personnelles seraient traitées aux États-Unis. **[Décision à prendre par le propriétaire]** forfait Netlify Pro avant la mise en production avec de vraies données.

Pourquoi **une seule fonction routeur** plutôt qu'une fonction par point d'accès :
- un seul endroit où l'enchaînement validation → authentification → autorisation est appliqué (impossible d'« oublier » le contrôle sur une nouvelle route si le routeur l'impose par défaut) ;
- un seul pool de connexions par instance, moins de démarrages à froid (*cold start : délai du premier appel quand la fonction n'était pas active*) ;
- le code est testable sans Netlify : Hono accepte une `Request` et renvoie une `Response`, on peut l'appeler directement dans un test.

Organisation interne en couches : `routes` (lecture de la requête) → `services` (cas d'usage : « publier une semaine ») → `policies` (autorisations) → `repositories` (SQL). Contrats API : `contrats-api.md`, agent Backend.

**Alternatives écartées** : un serveur Node permanent (Express/Fastify sur un VPS) demanderait d'administrer un serveur, ce que le propriétaire n'a jamais fait ; Supabase Edge Functions ajouteraient un second environnement d'exécution (Deno) ; Next.js imposerait du rendu serveur dont on n'a pas besoin.

### 3.3 Accès aux données : ORM ou constructeur de requêtes

*ORM (Object-Relational Mapping) : outil qui traduit des objets du code en lignes de tables et génère le SQL pour vous. Constructeur de requêtes (query builder) : outil qui aide à écrire du SQL en code, avec vérification des types, sans cacher le SQL.*

Versions vérifiées sur le registre npm le 2026-10-22 (https://registry.npmjs.org/-/package/<nom>/dist-tags) : `drizzle-orm` stable **0.45.4**, branche 1.0 en **1.0.0-rc.5** ; `kysely` **0.29.7** ; `prisma` étiquette `latest` = **8.0.0-rc.25**, dernière 7.x = 7.10.1 ; `zod` **4.6.7** ; `better-auth` **1.7.12**.

| Critère | SQL brut paramétré (`pg` / `postgres`) | **Kysely** | Drizzle | Prisma |
|---|---|---|---|---|
| Proximité du SQL (pédagogie) | Totale | Très forte : se lit comme du SQL | Forte | Faible : langage propre (schéma `.prisma`) |
| Sécurité injections | Bonne **si** on n'utilise que les paramètres (`$1`), risque de concaténation par erreur | Paramétré par défaut ; le SQL brut reste possible via `sql\`...\`` (paramétré) | Idem Kysely | Paramétré par défaut ; `$queryRawUnsafe` dangereux |
| Types TypeScript | Manuels | Générés depuis la base (`kysely-codegen`) [Hypothèse : outil à confirmer au démarrage] | Déclarés dans un schéma TypeScript | Générés depuis le schéma Prisma |
| Migrations | À organiser | Pas de générateur → migrations **SQL écrites à la main** | `drizzle-kit` génère du SQL depuis le schéma TS | `prisma migrate` génère du SQL |
| Maturité / stabilité | Très haute | Stable depuis des années, toujours en 0.x | Très utilisé, mais 1.0 en RC depuis longtemps : migration 0.x → 1.0 à prévoir | Mature mais grosses refontes récentes (7 sans moteur Rust, 8 en RC) |
| Serverless | Excellent | Excellent | Excellent (adaptateur natif Netlify DB) [Vérifié : https://docs.netlify.com/build/data-and-storage/netlify-database/tooling/] | Correct depuis v7 (adaptateurs JS) |
| Rôles PostgreSQL, RLS, `SET LOCAL` | Naturel | Naturel | Possible | Plus contraint |

**[Recommandation] Kysely + migrations en SQL pur.** Raisons :
1. Le propriétaire **apprend le SQL** : les migrations SQL et des requêtes qui ressemblent au SQL sont lisibles par lui, et ce qu'il apprend reste valable quel que soit l'outil.
2. Le schéma fait foi **dans la base** (fichiers SQL relus par l'agent BDD), pas dans un fichier propre à un outil ; on peut changer d'outil sans réécrire les migrations.
3. Le passage en SQL brut paramétré reste simple pour les requêtes complexes (calculs de repos entre semaines, etc.).
4. Better Auth fonctionne avec Kysely [Hypothèse : à confirmer par un prototype en phase de développement].

**Alternative crédible : Drizzle**, surtout si l'on choisit Netlify Database (adaptateur natif). Le choix final revient à l'agent BDD avec l'agent Backend. Prisma est écarté : sa couche d'abstraction éloigne du SQL et ses versions majeures évoluent beaucoup.

**Outil d'exécution des migrations** : un exécutable simple qui applique des fichiers `NNNN_nom.sql` dans l'ordre et note ceux déjà appliqués (par ex. le migrateur de Kysely en mode SQL, `dbmate` ou `node-pg-migrate`) [Hypothèse : choix à faire par BDD]. Le format `<numéro>_<slug>.sql` est compatible avec le système de migrations de Netlify Database [Vérifié : https://docs.netlify.com/build/data-and-storage/netlify-database/migrations/], ce qui garde l'option A ouverte.

### 3.4 Validation

**[Recommandation] Zod** (v4). Un schéma Zod décrit une donnée attendue (« `startTime` est une chaîne `HH:MM` ») ; il sert à la fois :
- côté serveur, à **rejeter** toute entrée mal formée avant de toucher la base ;
- côté client, à afficher des erreurs de formulaire cohérentes ;
- à produire automatiquement les **types TypeScript** de l'API (pas de divergence entre front et back).

Les schémas vivent dans le paquet partagé `contracts` (voir §4). La validation côté client est un confort ; seule celle du serveur protège.

### 3.5 Authentification

*Authentification : prouver qui l'on est (identifiant + mot de passe). Autorisation : décider ce que l'on a le droit de faire. Ce sont deux choses distinctes ; ici, l'autorisation est toujours notre code (§2.3).*

| Option | État vérifié (2026-10-22) | Avantages | Inconvénients |
|---|---|---|---|
| **Better Auth** (bibliothèque, tourne dans nos fonctions) | **[Vérifié]** Maintenu, v1.7.12 ; a repris la maintenance d'Auth.js (sept. 2025) — https://www.better-auth.com/blog/authjs-joins-better-auth ; a rejoint Vercel (juillet 2026) en restant open source et indépendant des plateformes — https://better-auth.com/blog/better-auth-joins-vercel. Hachage `scrypt` par défaut, mots de passe 8 à 128 caractères, réinitialisation par lien e-mail via une fonction que l'on fournit — https://www.better-auth.com/docs/authentication/email-password | Données dans **notre** PostgreSQL (portabilité totale entre fournisseurs) ; sessions en base + cookie `HttpOnly` ; aucun service tiers joint par le navigateur ; possibilité de désactiver l'inscription publique (comptes créés par l'admin) | C'est **nous** qui configurons correctement (cookies, limitation de débit, envoi d'e-mails) ; une bibliothèque mal configurée est une faille ; dépendance à suivre (mises à jour de sécurité) |
| **Supabase Auth** (service géré) | **[Vérifié]** Service maintenu ; e-mails via le SMTP intégré limités à **2 par heure** par projet → SMTP personnalisé obligatoire en pratique — https://supabase.com/docs/guides/auth/rate-limits | Service géré, éprouvé, MFA, limitation de débit intégrée | Pensé pour un usage **depuis le navigateur** ; l'utiliser uniquement depuis nos fonctions (option B) est possible mais moins courant ; utilisateurs stockés dans le schéma `auth` propre à Supabase → dépendance au fournisseur |
| **Auth.js** | **[Vérifié]** Maintenu en mode correctifs de sécurité ; ses mainteneurs recommandent Better Auth pour les nouveaux projets (même source) | — | Ne pas démarrer un projet neuf dessus |
| **Netlify Identity** | **[Vérifié, statut ambigu]** Annoncé obsolète en février 2025, puis maintenu par une mise à jour de février 2026 ; une page de doc le dit encore déprécié — https://docs.netlify.com/visitor-access/identity/usage-and-billing ; https://www.netlify.com/blog/auth0-extension-identity-changes | Intégré à Netlify | Message officiel contradictoire : **à écarter** pour une application qui doit durer |
| Auth0 / Clerk (services tiers) | [Non vérifié] tarifs 2026 | Très complets | Un fournisseur de plus, hors UE par défaut [Non vérifié], données personnelles chez un tiers supplémentaire |
| Lucia | [Hypothèse] dépréciée par son auteur en 2025 au profit d'un guide | — | À écarter |

**[Recommandation] Better Auth**, exécuté dans la fonction `api`, avec : inscription publique **désactivée** (seuls SUPER_ADMIN et, si validé, les managers créent des comptes), sessions en base révocables, cookie `HttpOnly; Secure; SameSite=Lax` (ou `Strict`, à trancher par Cyber), limitation de débit sur la connexion, journalisation des connexions échouées.
**[Décision à prendre par le propriétaire]** Réinitialisation du mot de passe : (a) par e-mail, ce qui impose un service d'envoi d'e-mails (fournisseur UE à choisir), ou (b) uniquement par un administrateur dans l'application, plus simple au démarrage. Je recommande (b) pour la v1 et (a) plus tard.
**MFA du SUPER_ADMIN** : obligatoire (risque bloquant RB-05 de L05, que je soutiens). Passkey ou TOTP via les extensions de Better Auth [Hypothèse : extensions « two-factor » et « passkey » à confirmer par un prototype].
**Hachage, à aligner avec Cyber** : L05 §4.1 préfère **Argon2id**. Better Auth utilise `scrypt` par défaut (accepté par l'OWASP quand Argon2id n'est pas disponible) et permet de fournir ses propres fonctions `hash`/`verify` ; la documentation donne un exemple Argon2 [Vérifié : même page]. Je n'ai pas vérifié les paramètres `scrypt` par défaut de Better Auth face au minimum OWASP (N=2^17) [Non vérifié]. **[Recommandation]** Configurer explicitement Argon2id avec les paramètres de L05 ; la mémoire des fonctions (1 024 Mo par défaut [Vérifié, §3.2]) le permet largement.

Si l'option B « pure » est retenue (Supabase Auth), l'architecture reste la même : seul le module « authentification » de la fonction change.

### 3.6 Tests

| Niveau | Outil | Ce qu'il teste |
|---|---|---|
| Unitaires | **Vitest** | Paquet `domain` (durées, pauses, repos de 11 h, changement d'heure) — tests nombreux, rapides, sans base |
| Intégration API | Vitest + **vraie base PostgreSQL** jetable (conteneur Docker en CI, ou base locale) | Chaque route : autorisations (manager d'un autre rayon → 403), publication, conflits de version → 409 |
| Bout en bout | **Playwright** | Parcours réels dans un navigateur, y compris taille téléphone |

Pas de base simulée (« mock ») pour les tests d'autorisation : les filtres SQL font partie de la sécurité. Stratégie détaillée : L09 (QA).

---

## 4. Partager la logique métier pure entre frontend et backend

Le cahier des charges veut un **recalcul immédiat** à l'écran et une **revalidation qui fait foi** côté serveur. La solution : **un seul code**, écrit une fois, utilisé deux fois.

```mermaid
flowchart TB
  DOMAIN["packages/domain<br/>fonctions PURES TypeScript<br/>(entrée → sortie, aucun accès réseau/BDD/horloge)"]
  CONTRACTS["packages/contracts<br/>schémas Zod + types de l'API"]
  WEB["apps/web (navigateur)<br/>recalcul immédiat, alertes indicatives"]
  API["netlify/functions + server/<br/>revalidation qui fait foi,<br/>enregistrement"]
  DOMAIN --> WEB
  DOMAIN --> API
  CONTRACTS --> WEB
  CONTRACTS --> API
```

Règles d'organisation **[Recommandation]** :
1. **Fonctions pures** : `computeDailyWorkedMinutes(shifts)`, `computeBreakMinutes(workedMinutes, rule)`, `findRestViolations(periods, minRestMinutes)`. Mêmes entrées → mêmes sorties ; pas de `Date.now()`, pas de lecture de configuration cachée : la règle (3 min/heure, 11 h) est **passée en paramètre** (elle vient des paramètres métier en base).
2. **Représentation du temps** : les créneaux sont manipulés en **instants absolus** (UTC) pour les calculs de durée et de repos, et convertis en heure locale `Europe/Paris` uniquement à l'affichage et à la saisie. Cela traite correctement les nuits de 23 h ou 25 h et les créneaux passant minuit. Le format de stockage exact est à décider par BDD + Backend (cadrage §3). Toutes les durées en **minutes entières**.
3. **Aucune dépendance lourde** dans `domain` (au plus une petite bibliothèque de fuseaux horaires), pour que le paquet reste léger dans le bundle navigateur.
4. **Le serveur ne fait jamais confiance aux totaux envoyés par le client** : il les recalcule. Le client peut envoyer ses totaux uniquement pour détecter une divergence (signe de bogue ou de version obsolète).
5. **Versionnement** : si une règle change (par ex. arrondi des pauses), un client resté ouvert sur l'ancienne version affichera un total différent du serveur ; le serveur renvoie ses propres totaux et le client les affiche. Acceptable, à documenter.
6. Ce paquet est la cible n° 1 des tests (QA) : tableaux de cas « entrée → résultat attendu », y compris les scénarios du cahier des charges (fin 20 h, reprise 6 h le lendemain ; deux créneaux le même jour).

Mise en œuvre : **npm workspaces** (fonction intégrée à npm, aucun outil supplémentaire) ; le frontend et les fonctions importent `@raynox/domain` et `@raynox/contracts`. Structure détaillée : L06.

---

## 5. Connexions PostgreSQL depuis du serverless

**Le problème.** PostgreSQL accepte un nombre limité de connexions simultanées, et chaque connexion coûte de la mémoire. Une fonction serverless peut exister en plusieurs **instances** en parallèle (une par requête concurrente au pire), chacune ouvrant ses connexions. Sans précaution, un pic d'activité (lundi matin, tous les managers ouvrent le planning) peut épuiser les connexions et rendre l'application indisponible.

**La solution : un *pooler*** (*réservoir de connexions placé devant PostgreSQL, qui partage un petit nombre de vraies connexions entre beaucoup de clients*).

**[Vérifié]** Supabase recommande, pour les fonctions serverless, son pooler partagé en **mode transaction (port 6543)** ; dans ce mode, les *prepared statements* ne sont pas supportés et l'état de session n'est pas conservé entre transactions ; il conseille un client créé au niveau du module, une taille de pool de **1** et SSL obligatoire. La connexion directe (port 5432) sert aux migrations et à `pg_dump` — https://supabase.com/docs/guides/database/connecting-to-postgres (consulté le 2026-10-22).

**[Non vérifié]** Netlify Database ne documente pas (pages consultées le 2026-10-22) son pooling ni ses limites de connexions ; Neon, son ancien fournisseur, propose des points d'accès « pooled » [Hypothèse].

Règles **[Recommandation]** :
1. Un seul pool par instance de fonction, créé **hors** du gestionnaire de requête (réutilisé tant que l'instance est « chaude »), `max: 1` à `2`.
2. Les fonctions utilisent l'URL **poolée** ; les migrations et sauvegardes l'URL **directe**, avec un autre compte.
3. Conséquence du mode transaction : pas de `SET` de session ; pour transmettre l'identité à la RLS (si elle est retenue), utiliser `SET LOCAL` / `set_config(..., true)` **à l'intérieur de chaque transaction**. Point d'attention pour BDD et Backend.
4. Délais d'attente explicites (`statement_timeout`, délai de connexion) pour qu'une requête lente échoue proprement au lieu de bloquer la fonction 60 s.
5. Chaque requête API métier est **une transaction courte** ; pas de transaction ouverte pendant une interaction utilisateur.
6. À notre échelle (quelques dizaines d'utilisateurs, quelques managers simultanés), le risque d'épuisement est faible si ces règles sont suivies [Hypothèse].

---

## 6. Environnements : local, preview, production

| Environnement | Base de données | Données | Qui y accède | Secrets |
|---|---|---|---|---|
| **Local** (poste du propriétaire / agents) | PostgreSQL local (Docker Desktop ou installation Windows native) [Décision à prendre par le propriétaire] | **Fictives** (seeds) | Développeur | `.env` local, jamais commité, mots de passe faibles tolérés (cahier §8.10) |
| **Preview** (deploy previews Netlify, une par pull request) | Base **distincte** « staging » (autre projet chez le fournisseur) | **Fictives uniquement, toujours** | Propriétaire, relecteurs ; previews **privées** | Valeurs propres au contexte « Deploy Previews » |
| **Production** | Base de production | Réelles **après** validation sécurité (exigence n° 10) | Utilisateurs authentifiés | Valeurs du contexte « Production » uniquement |

*Deploy preview : version temporaire du site que Netlify construit automatiquement pour chaque proposition de modification (pull request), à une adresse distincte, pour la tester avant de la publier.*

### 6.1 Le risque des deploy previews

Une preview exécute **du code non encore relu et validé**. Si elle reçoit la chaîne de connexion de production :
- un bogue (une migration ratée, une requête `DELETE` sans `WHERE`) peut détruire des données réelles ;
- un code malveillant (dépendance compromise) peut exfiltrer les données RH ;
- l'adresse de la preview peut être partagée par erreur, exposant des données réelles.

**[Vérifié]** Avec **Netlify Database**, chaque deploy preview reçoit une branche de base contenant **une copie des données de production** au moment de sa création ; seules les productions accèdent à la base principale — https://docs.netlify.com/build/data-and-storage/netlify-database/ (consulté le 2026-10-22). Cela protège la production contre les écritures des previews, mais **recopie les données RH réelles** dans chaque preview. Je n'ai pas trouvé d'option documentée pour désactiver cette copie [Non vérifié]. C'est contraire au principe de minimisation du RGPD et à l'exigence « données fictives pendant les développements » dès qu'il y a de vraies données en production.

**[Vérifié]** Sur les forfaits à crédits, les previews sont **privées par défaut** (connexion Netlify requise) ; le mot de passe partagé n'est disponible qu'en Pro — https://www.netlify.com/knowledge-base/how-to-password-protect-a-netlify-site-or-deploy-previews/ (consulté le 2026-10-22).

Mesures **[Recommandation]** :
1. La variable `DATABASE_URL` du contexte **Deploy Previews** pointe vers la base **staging fictive** ; celle du contexte **Production** vers la production. Jamais l'inverse ; vérifié dans la checklist avant chaque mise en production.
2. Le code refuse de démarrer si `APP_ENV` et la base ne concordent pas (par ex. une table `environment_marker` contenant `staging` / `production` lue au démarrage) [Recommandation à valider par Backend + BDD].
3. Previews laissées **privées**.
4. Les **migrations de production** ne sont jamais lancées par une preview : seulement par le job CI de production ou manuellement par le propriétaire.
5. Si Netlify Database est retenue : soit obtenir de Netlify une option sans copie de données, soit **désactiver les deploy previews** une fois de vraies données en production, soit n'y stocker que des données fictives (ce qui n'a pas de sens pour une production). **Point bloquant** pour l'option A avec de vraies données.

---

## 7. Anticipation des évolutions (sans les développer)

| Évolution | Ce que l'architecture prévoit dès maintenant | Ce qui est repoussé |
|---|---|---|
| **Exports PDF / Excel** | Les calculs sont dans `domain` et les données passent par l'API autorisée → un export réutilisera **la même route de lecture et les mêmes contrôles** (« un export n'est qu'une autre présentation d'une lecture autorisée »). Deux pistes : génération **dans le navigateur** à partir des données déjà autorisées (simple, aucune charge serveur), ou génération **serveur** (fonction normale ≤ 60 s / 6 Mo, ou fonction *background* ≤ 15 min) [Vérifié, limites §3.2]. | Choix de la bibliothèque, mise en page |
| **Historique détaillé** | Dès la v1 : colonnes `created_at`, `updated_at`, `updated_by`, numéro de `version` (verrouillage optimiste) ; **journal technique des événements sensibles** (connexion, publication, changement de rôle, « Voir en tant que… ») exigé par le §5 du cahier. Les **versions publiées** sont des instantanés immuables (décision BDD). | Historique fin « qui a déplacé quel créneau », écran d'historique |
| **Notifications** (e-mail, plus tard push) | Prévoir une table *outbox* (*boîte d'envoi : on enregistre « à notifier » dans la même transaction que la publication, et un traitement séparé envoie ensuite*) le jour où l'on en aura besoin ; fonctions **planifiées** Netlify pour l'envoi | Fournisseur d'e-mails, contenu, préférences |
| **Import Excel** | Validation Zod réutilisable pour chaque ligne importée | Tout le reste |
| **Plusieurs magasins** | [Recommandation à BDD] prévoir dès maintenant une entité `store` (même avec une seule ligne) coûte peu et évite une migration lourde plus tard | Interface multi-magasins |
| **Application native** | L'API JSON est indépendante du frontend ; elle pourra servir une app mobile | Tout |

Principe : **ne pas construire, mais ne pas fermer la porte**.

---

## 8. Hébergement des données en UE (RGPD)

| Composant | Région possible | Statut |
|---|---|---|
| Fichiers statiques (CDN Netlify) | Mondial, non choisi | [Vérifié] ne contiennent aucune donnée personnelle (le bundle est public) — sans enjeu |
| Netlify Functions | **Francfort `fra`, Irlande `dub`, Londres `lhr`** en libre-service ; **Paris `cdg`**, Milan `mxp` sur demande ; **défaut Ohio (US)** ; changement réservé **Pro/Enterprise** | [Vérifié] https://docs.netlify.com/build/functions/optional-configuration/ |
| Supabase (PostgreSQL + Auth) | UE : **Paris `eu-west-3`**, Francfort `eu-central-1`, Irlande `eu-west-1`, Stockholm `eu-north-1` ; (Londres, Zurich : Europe hors UE) ; éviter la région générique « Europe » | [Vérifié] https://supabase.com/docs/guides/platform/regions |
| Neon | Francfort `aws-eu-central-1`, Londres `aws-eu-west-2` | [Vérifié] https://neon.com/docs/introduction/regions |
| Netlify Database | **Non documentée** dans les pages consultées | [Non vérifié] — à demander au support Netlify avant tout choix |
| Netlify (société) | Société américaine ; DPA (accord de traitement des données) et clauses contractuelles types ; adhésion au Data Privacy Framework UE–US annoncée sur son « trust center » | [Non vérifié directement] — vu via résultats de recherche (https://www.netlify.com/trust-center, https://www.netlify.com/pdf/netlify-dpa.pdf) ; à faire vérifier par Cyber |

*DPA (Data Processing Agreement) : contrat qui encadre le traitement des données personnelles par un sous-traitant, obligatoire au titre de l'article 28 du RGPD.*

**[Recommandation]** Base en **Paris (`eu-west-3`)** + fonctions en **Francfort (`fra`)** (ou Paris sur demande au support). Les deux étant en UE et proches, la latence reste faible [Hypothèse : ~10 ms]. Les fournisseurs étant des sociétés américaines, un accès par une autorité américaine reste juridiquement envisageable (« CLOUD Act ») ; c'est une question juridique, pas technique, que je signale sans la trancher **[Décision à prendre par le propriétaire, avec avis Cyber]**.

---

## 9. Et si le backend était en Python ?

**[Vérifié]** Les Netlify Functions supportent **TypeScript, JavaScript et Go** ; la documentation officielle consultée ne mentionne **pas Python** — https://docs.netlify.com/build/functions/lambda-compatibility/ (consulté le 2026-10-22). Les fils du forum communautaire vont dans le même sens. Un backend Python **ne peut donc pas tourner dans Netlify Functions**.

Options réalistes si l'on voulait Python :

| Option | Ce que cela implique |
|---|---|
| A. API Python (FastAPI) sur un autre hébergeur (Render, Fly.io, Scaleway, Clever Cloud…) | Deux hébergeurs, deux déploiements, deux jeux de journaux ; domaine d'API séparé → **CORS** (*mécanisme qui autorise un site à appeler une API d'un autre domaine ; mal configuré, c'est une faille*) et cookies inter-domaines plus délicats ; parfois mise en veille des forfaits gratuits ; un serveur ou conteneur à surveiller |
| B. Python seulement pour des outils annexes | Scripts d'administration, vérification de sauvegarde, analyses SQL, futurs exports — exécutés en local ou en GitHub Actions |

| | Backend Python | Backend TypeScript (recommandé) |
|---|---|---|
| Pédagogie pour le propriétaire | **+** Il apprend Python : il lirait le backend plus facilement | **–** Un langage de plus à lire ; mais TypeScript se lit bien quand on connaît Python |
| Partage des règles métier avec le frontend | **–** Règles écrites **deux fois** (Python + TS) → risque de divergence des calculs d'heures, à tester en double | **+** Un seul code `domain` |
| Hébergement | **–** Hors Netlify, plus d'administration | **+** Tout chez Netlify, pas de serveur |
| Types partagés API | **–** À générer (OpenAPI) | **+** Directs (Zod) |
| Sécurité | **–** Surface plus grande (CORS, deux plateformes, deux jeux de secrets) | **+** Même origine, un seul jeu de secrets serveur |

**[Recommandation]** Backend en **TypeScript** dans Netlify Functions. Le propriétaire pratique Python et SQL là où c'est utile et sans risque : **migrations et requêtes SQL** (relues par lui), **scripts d'exploitation** (option B), et plus tard les exports. **[Décision à prendre par le propriétaire]** — je recommande, je ne décide pas.

---

## 10. Sauvegardes : principe d'architecture

Le détail est dans L02 et la stratégie dans `strategie-protection-donnees.md` (Cyber + BDD), mais le principe structure l'architecture :

**[Recommandation]** Ne pas dépendre **uniquement** des sauvegardes du fournisseur :
1. **Sauvegardes du fournisseur** (forfait payant en production) pour les restaurations rapides.
2. **Sauvegarde logique indépendante** (`pg_dump`) planifiée chaque nuit par GitHub Actions avec un compte dédié en lecture, **chiffrée** avec une clé publique (la clé privée reste hors ligne chez le propriétaire), stockée hors du fournisseur de base (stockage objet UE), rétention définie avec Cyber/RGPD. Elle permet aussi de **changer de fournisseur**.
3. **Test de restauration** périodique (mensuel au début) dans une base jetable, avec contrôle automatique (nombre de lignes, dernière publication) — exigence n° 9 « restaurables et testées ».

Note : `pg_dump` ne peut pas tourner dans une Netlify Function (pas l'outil, limite de 30 s pour les fonctions planifiées) [Vérifié pour la limite ; Hypothèse pour l'outil] ; d'où GitHub Actions.

---

## 11. Coûts indicatifs (à confirmer dans L02)

| Phase | Configuration | Coût mensuel indicatif |
|---|---|---|
| Développement (données fictives) | Netlify Free + Supabase Free (2 projets : staging et « future prod » vide) | 0 $ |
| Production avec vraies données | Netlify **Pro** (20 $) + Supabase **Pro** (à partir de 25 $) + stockage des sauvegardes externes (quelques centimes) | ≈ 45 $/mois [Vérifié pour les prix publics, voir L02] |

**[Décision à prendre par le propriétaire]** budget de production.

---

## 12. Décisions demandées au propriétaire (récapitulatif)

1. Valider la stack (§3) — en particulier TypeScript côté serveur plutôt que Python (§9).
2. Fournisseur PostgreSQL : recommandation Supabase serveur uniquement (L02).
3. Forfaits payants (Netlify Pro, Supabase Pro) **avant** toute donnée réelle : condition pour la région UE des fonctions, les scopes de variables et les sauvegardes.
4. Réinitialisation des mots de passe : par l'admin (v1) ou par e-mail.
5. PostgreSQL local : Docker Desktop ou installation native Windows.
6. Question juridique : hébergeurs américains avec régions UE — acceptable ?
