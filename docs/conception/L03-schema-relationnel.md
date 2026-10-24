# L03 — Schéma relationnel PostgreSQL

| | |
|---|---|
| Responsable | Agent 4 — Ingénieur base de données |
| Relecteurs | Backend (Agent 3), Cybersécurité (Agent 5), QA (Agent 6) |
| Version | **3** (étape 4, revue croisée), 2026-10-23. Voir l'historique ci-dessous. |
| Statut | Proposition, à valider. Aucune migration écrite. Les extraits SQL sont **illustratifs** : les vraies migrations seront produites plus tard par l'outil retenu, puis relues. |
| Pile | **Django 5.2 LTS** (ORM et migrations) + **django-allauth** (authentification, MFA) : décision **D-016**. **PostgreSQL chez Neon Free (Francfort)** : décision **D-017**. Pas d'e-mail : décision **D-019**. Si la pile changeait, le schéma resterait valable ; seuls changeraient les §2.5, §5 et l'annexe B. |
| Décisions appliquées | D-008 (0 €), D-009 (brouillon et publié séparés), D-010 / D-011 (renfort par créneau, rattachement daté), D-012 (aucun motif médical), D-013 (alpha d'environ 3 utilisateurs), D-014 (un planning par rayon et par semaine ISO), D-015 (droits par personne et par rayon : Aucun / Lecture / Édition) |

Légende : **[Vérifié]** (source consultée, avec lien et date) · **[Non vérifié]** · **[Hypothèse]** · **[Recommandation]** · **[Décision à prendre par le propriétaire]**.

## Historique des versions

| Version | Date | Auteur | Changements |
|---|---|---|---|
| 1 | 2026-10-22 | Agent 4 (BDD) | Première version (étape 2a) : 17 tables, heure murale, modèle brouillon + instantanés publiés, rôles PostgreSQL. |
| **2** | 2026-10-23 | Agent 4 (BDD) | Traitement des écarts relevés par le Backend (`contrats-api.md` §7.1, `rapports/etape2b-backend.md` §7). La décision et sa justification pour chaque point sont au **§11**. **Acceptés** : table `api_idempotency` (§2.17 bis), ce qui contredit le §9 de la v1 ; colonne `app_user.must_change_password` (§2.4) ; index des sessions par utilisateur via `allauth.usersessions` (§2.5) ; publication dans une requête distincte de la sauvegarde (§6.2 réécrit) ; colonnes `business_setting.break_rule` et `contract_tolerance_minutes` (§2.14). **Accepté sous une autre forme** : le versionnement des notes passe par une table `day_note_published` et un compteur `planning_week.notes_version` (§2.13, §2.9, §2.10.3), au lieu de la colonne `notes_snapshot jsonb`. **Nouveau** : §12, points à signaler à la Cybersécurité et au Backend. Le document tient compte des décisions D-016 à D-021 (Django et Neon validés, pas d'e-mail). Le schéma passe de 17 à **19 tables**. |
| **3** | 2026-10-23 | Agent 4 (BDD) | Corrections issues de la revue croisée de l'étape 4 (`revues/bdd.md`). (1) `shift_draft.department_id`, imposé par une FK composée à trois colonnes : le refus des chevauchements dans un même rayon couvre aussi le passage d'une semaine à l'autre (§2.10.2). (2) Colonne `day_note.audience` **retirée**, ce qui tranche l'écart de valeur par défaut relevé par QA (§2.13). (3) Notes du magasin versionnées comme celles des rayons (L11 Q14) ; `day_note_published.department_id`. (4) Règle `db_default` pour les défauts (§2.0). (5) `CHECK` sur les couleurs réservées, sur la durée des absences (366 jours) et unicité du `username` sans tenir compte des majuscules. (6) Vue `diag.v_planning_status` avec `notes_version`. (7) Anonymisation : la table `api_idempotency` est vidée. (8) Sauvegarde : comptages dans le même instantané et seuils de taille (§8). Compléments demandés par l'orchestrateur après les revues Cyber et Architecte : (9) **déclencheurs d'audit sur les droits, obligatoires** (`department_permission`, `app_user.global_role` / `is_active`, `department_assignment`, §2.16.1) ; (10) table **`django_cache`** pour la limitation de débit, avec des clés en empreinte et une limite par compte (§2.17 ter) ; (11) `search_path` fixé par `ALTER ROLE` et point d'accès direct de Neon (§2.0, §5.2) ; (12) **règle unique de purge** en deux familles (§7.1) ; (13) anonymisation : suppression des sessions ; `client_ip_prefix` laissée `NULL` jusqu'au prototype. Le schéma passe à **20 tables**. Demandes du Backend (`revues/backend.md` D-4) : (14) `business_setting.short_notice_days` (D-022, 7 par défaut) ; (15) `app_user.temporary_password_expires_at` (72 h, L05 §4.8 bis), avec un `CHECK` de cohérence avec `must_change_password` ; (16) `DELETE` explicite de `raynox_app` sur `django_session` et `usersessions` (purge de famille A). |

---

## Sommaire

0. [Vocabulaire SQL utilisé dans ce document](#0-vocabulaire-sql-utilisé-dans-ce-document)
1. [Diagramme entité-relation](#1-diagramme-entité-relation)
2. [Les tables, une par une](#2-les-tables-une-par-une)
3. [Représentation du temps](#3-représentation-du-temps)
4. [Où un créneau « appartient »](#4-où-un-créneau--appartient-)
5. [Rôles PostgreSQL et droits](#5-rôles-postgresql-et-droits)
6. [Brouillon et publication : les transactions](#6-brouillon-et-publication--les-transactions)
7. [Conservation, purge et anonymisation](#7-conservation-purge-et-anonymisation)
8. [Sauvegarde et restauration (principes côté base)](#8-sauvegarde-et-restauration-principes-côté-base)
9. [Hors MVP : ce qu'on ne crée pas tout de suite](#9-hors-mvp--ce-quon-ne-crée-pas-tout-de-suite)
10. [Questions ouvertes](#10-questions-ouvertes)
11. [v2 : décisions sur les écarts relevés par le Backend](#11-v2--décisions-sur-les-écarts-relevés-par-le-backend)
12. [v2 : points à signaler à la Cybersécurité et au Backend](#12-v2--points-à-signaler-à-la-cybersécurité-et-au-backend)
- [Annexe A — Neon Free : ce qui touche le schéma](#annexe-a--neon-free--ce-qui-touche-le-schéma)
- [Annexe B — Ce qui passe par Django et ce qui reste en SQL brut](#annexe-b--ce-qui-passe-par-django-et-ce-qui-reste-en-sql-brut)
- [Annexe C — Sources](#annexe-c--sources)

---

## 0. Vocabulaire SQL utilisé dans ce document

Chaque terme est réexpliqué brièvement à sa première apparition. Ce tableau sert d'aide-mémoire.

| Terme | Explication simple |
|---|---|
| **Table, ligne, colonne** | Une table ressemble à une feuille de calcul : chaque ligne est un enregistrement (un salarié), chaque colonne une information (son nom). |
| **Type** | Nature d'une colonne : `text` (texte), `integer` (nombre entier), `date` (jour), `time` (heure de la journée), `timestamptz` (instant précis, avec fuseau), `uuid` (identifiant unique de 128 bits), `boolean` (vrai/faux), `jsonb` (document JSON). |
| **`NOT NULL`** | La colonne doit toujours avoir une valeur. `NULL` signifie « inconnu ou absent ». |
| **`DEFAULT`** | Valeur mise automatiquement quand on n'en fournit pas. |
| **Clé primaire (PK)** | Colonne(s) qui identifie(nt) chaque ligne de façon unique. |
| **Clé étrangère (FK)** | Colonne qui pointe vers la clé primaire d'une autre table. La base refuse un lien vers une ligne qui n'existe pas. |
| **`ON DELETE`** | Ce que fait la base quand on supprime la ligne pointée : `RESTRICT` / `NO ACTION` (refuse la suppression), `CASCADE` (supprime aussi les lignes qui pointent, **dangereux**), `SET NULL` (efface le lien). |
| **`CHECK`** | Règle vérifiée par la base à chaque écriture. Exemple : `CHECK (weekly_minutes > 0)`. Une ligne qui ne la respecte pas est refusée, quel que soit le programme qui écrit. |
| **`UNIQUE`** | Interdit deux lignes avec la même valeur, ou la même combinaison de valeurs. |
| **Index** | Structure annexe, comme l'index d'un livre, qui accélère les recherches sur une colonne. Il coûte un peu d'espace et ralentit légèrement les écritures. |
| **Index partiel** | Index qui ne couvre que les lignes vérifiant une condition (`WHERE …`). Utile pour « un seul SUPER_ADMIN ». |
| **Contrainte d'exclusion** | Généralisation de `UNIQUE` : « deux lignes ne peuvent pas avoir le même salarié **et** des plages horaires qui se chevauchent ». Elle s'appuie sur un index de type **GiST** et, pour mélanger égalité et chevauchement, sur l'extension **`btree_gist`**. |
| **Plage (range)** | Type PostgreSQL qui représente un intervalle : `daterange` (de tel jour à tel jour), `tsrange` (de telle date-heure à telle date-heure). L'opérateur `&&` signifie « se chevauchent ». |
| **Colonne générée** | Colonne calculée automatiquement par la base à partir d'autres colonnes de la même ligne (`GENERATED ALWAYS AS (…) STORED`). On ne peut pas l'écrire à la main, donc elle ne peut pas devenir incohérente. |
| **Transaction** | Groupe d'écritures qui réussissent **toutes** ou **aucune** (`BEGIN` … `COMMIT`, ou `ROLLBACK` pour tout annuler). C'est ce qui garantit qu'une sauvegarde de planning n'est jamais « à moitié faite ». |
| **Verrou de ligne** | Pendant une transaction, une ligne modifiée est réservée : une autre transaction qui veut la modifier attend la fin de la première. |
| **Verrouillage optimiste** | On ne bloque rien pendant que l'utilisateur travaille. Au moment d'enregistrer, on vérifie que le numéro de version n'a pas changé depuis la lecture. S'il a changé, on refuse (HTTP **409**). |
| **Vue** | Requête enregistrée sous un nom, qu'on interroge comme une table. Elle permet de montrer seulement certaines colonnes. |
| **Rôle PostgreSQL** | Compte de connexion à la base, avec des droits précis (`GRANT` donne un droit, `REVOKE` le retire). |
| **Schéma PostgreSQL** | Dossier qui regroupe des tables dans une base (par défaut `public`). À ne pas confondre avec « le schéma relationnel », c'est-à-dire ce document. |

---

## 1. Diagramme entité-relation

Lecture des liens Mermaid : `||--o{` se lit « un … pour zéro, un ou plusieurs … » ; `|o--o|` se lit « zéro ou un … pour zéro ou un … ».

```mermaid
erDiagram
  STORE ||--o{ DEPARTMENT : "contient"
  STORE ||--o{ EMPLOYEE : "emploie"
  STORE ||--|| BUSINESS_SETTING : "paramètres"
  STORE ||--o{ PUBLIC_HOLIDAY : "jours fériés"
  STORE ||--o{ DAY_NOTE : "notes"
  DEPARTMENT |o--o{ DAY_NOTE : "note d'un rayon (facultatif)"

  DEPARTMENT ||--o{ EMPLOYEE : "rayon habituel"
  EMPLOYEE ||--o{ EMPLOYMENT_CONTRACT : "contrats datés"
  EMPLOYEE ||--o{ DEPARTMENT_ASSIGNMENT : "rattachements datés (D-011)"
  DEPARTMENT ||--o{ DEPARTMENT_ASSIGNMENT : "rayon temporaire"
  EMPLOYEE ||--o{ ABSENCE : "Absent / Congés (D-012)"

  EMPLOYEE |o--o| APP_USER : "compte éventuel"
  APP_USER ||--o{ DEPARTMENT_PERMISSION : "droits par rayon (D-015)"
  DEPARTMENT ||--o{ DEPARTMENT_PERMISSION : "objet du droit"
  APP_USER ||--|| AUTH_BOITE_NOIRE : "sessions, MFA, e-mails (Django + allauth)"

  DEPARTMENT ||--o{ PLANNING_WEEK : "un planning par semaine ISO (D-014)"
  PLANNING_WEEK ||--o{ SHIFT_DRAFT : "créneaux du brouillon"
  PLANNING_WEEK ||--o{ PLANNING_PUBLICATION : "publications successives"
  PLANNING_PUBLICATION ||--o{ SHIFT_PUBLISHED : "instantané immuable"
  PLANNING_PUBLICATION ||--o{ DAY_NOTE_PUBLISHED : "notes figées (v2)"
  APP_USER ||--o{ API_IDEMPOTENCY : "clés de ses écritures (v2)"
  EMPLOYEE ||--o{ SHIFT_DRAFT : "travaille"
  EMPLOYEE ||--o{ SHIFT_PUBLISHED : "travaille"

  STORE {
    uuid id PK
    text name
    text time_zone "Europe/Paris"
  }
  DEPARTMENT {
    uuid id PK
    uuid store_id FK
    text name
    text palette_color "identifiant de palette"
    smallint sort_order
    boolean is_active
  }
  EMPLOYEE {
    uuid id PK
    uuid store_id FK
    uuid home_department_id FK "rayon habituel"
    text first_name
    text last_name
    boolean is_active
    timestamptz anonymized_at
  }
  APP_USER {
    uuid id PK
    uuid employee_id FK "UNIQUE, peut être NULL"
    text global_role "SUPER_ADMIN ou STANDARD"
    boolean is_active
    boolean must_change_password "v2"
    text password "empreinte Argon2id (Django)"
  }
  AUTH_BOITE_NOIRE {
    text tables "django_session, usersessions, mfa_authenticator…"
  }
  DEPARTMENT_PERMISSION {
    uuid user_id PK
    uuid department_id PK
    text level "READ ou EDIT"
  }
  EMPLOYMENT_CONTRACT {
    uuid id PK
    uuid employee_id FK
    integer weekly_minutes
    date valid_from
    date valid_to "NULL = sans fin"
  }
  DEPARTMENT_ASSIGNMENT {
    uuid id PK
    uuid employee_id FK
    uuid department_id FK
    date start_date
    date end_date
  }
  PLANNING_WEEK {
    uuid id PK
    uuid department_id FK
    date week_start "lundi de la semaine ISO"
    integer draft_version "verrouillage optimiste"
    integer notes_version "v2"
  }
  SHIFT_DRAFT {
    uuid id PK
    uuid planning_week_id FK
    uuid department_id "v3, imposé par la FK composée"
    uuid employee_id FK
    date work_date
    time start_time
    time end_time
    boolean ends_next_day
    tsrange local_range "générée"
  }
  PLANNING_PUBLICATION {
    uuid id PK
    uuid planning_week_id FK
    integer publication_number
    integer source_draft_version
    integer source_notes_version "v2"
    timestamptz published_at
    jsonb rules_snapshot
  }
  SHIFT_PUBLISHED {
    uuid id PK
    uuid publication_id FK
    uuid employee_id FK
    date work_date
    time start_time
    time end_time
    boolean ends_next_day
    integer worked_minutes
  }
  ABSENCE {
    uuid id PK
    uuid employee_id FK
    text kind "ABSENT ou LEAVE"
    date start_date
    date end_date
  }
  PUBLIC_HOLIDAY {
    uuid store_id PK
    date holiday_date PK
    text label
  }
  DAY_NOTE {
    uuid id PK
    uuid store_id FK
    uuid department_id FK "NULL = tout le magasin"
    date note_date
    text body "280 caractères max"
  }
  BUSINESS_SETTING {
    uuid store_id PK
    smallint break_minutes_per_hour
    smallint min_daily_rest_minutes
    smallint snap_minutes
    text break_rule "v2"
    smallint contract_tolerance_minutes "v2"
  }
  DAY_NOTE_PUBLISHED {
    uuid id PK
    uuid publication_id FK
    uuid source_note_id
    date note_date
    text body
  }
  API_IDEMPOTENCY {
    uuid user_id PK
    uuid idem_key PK
    text endpoint
    text request_hash
    jsonb response_body
  }
```

Deux tables techniques n'ont aucun lien et ne figurent pas dans le diagramme : **`audit_event`** (journal d'audit, §2.16) et **`deployment_marker`** (§2.17). Les éléments marqués « v2 » sont ajoutés par la version 2 (§11).

> **Boîte noire d'authentification.** Avec Django et allauth, les tables d'authentification sont **créées et gérées par ces bibliothèques**. Nous ne les concevons pas : nous ne décrivons que la jonction avec `app_user` (§2.5). Avec un autre framework, cette boîte serait remplacée par les tables d'une autre bibliothèque, et seule la jonction serait à refaire.

---

## 2. Les tables, une par une

### 2.0 Règles communes [Recommandation]

1. **Schéma dédié `raynox`** pour toutes les tables (métier et Django). Le schéma `public` n'est pas utilisé. Le schéma **`diag`** contient seulement les vues de diagnostic (§5.4). (v3) Le `search_path` est **fixé sur les rôles** par `ALTER ROLE … SET search_path` (§5.2), et non dans les options de connexion : ces options peuvent être ignorées par un pooler en mode transaction (`revues/architecte.md` A-05). **[Recommandation]** L'API utilise le point d'accès **direct** de Neon, et non le pooler : 2 connexions persistantes suffisent pour 3 utilisateurs, et cela évite les limites du pooler (`SET`, instantanés exportés, instructions préparées).
2. **Clés primaires en `uuid`** pour les entités exposées à l'API. Cela confirme la convention du cadrage §3. Un identifiant `uuid` est impossible à deviner, ce qui limite l'énumération (un UUID ne remplace pas pour autant le contrôle d'autorisation, T-02). La valeur est générée par la base avec `gen_random_uuid()` (fonction intégrée depuis PostgreSQL 13) ou par Python avec `uuid.uuid4()`, au choix de Backend. Exception : `audit_event` utilise un compteur `bigint`, car son identifiant n'est jamais exposé et l'ordre d'insertion y est utile.
3. **Texte** : `text` avec un `CHECK (char_length(...) BETWEEN 1 AND n)`. Django produira des `varchar(n)`, ce qui revient au même pour nous.
4. **Horodatages techniques** : `created_at timestamptz NOT NULL DEFAULT now()`, et `updated_at` là où la ligne change. Toujours en `timestamptz` (cadrage §3).
5. **`ON DELETE` : jamais `CASCADE` sur les données métier.** Règle unique, facile à retenir : **toute clé étrangère refuse la suppression de la ligne pointée** (`RESTRICT` / `NO ACTION`). On **désactive** (`is_active = false`) au lieu de supprimer. Les rares suppressions physiques (purge, §7) sont faites par des scripts relus, dans le bon ordre (les enfants d'abord), avec le rôle `raynox_owner`. Cela répond directement au scénario T-22 « suppression d'un rayon qui supprime en cascade tous ses plannings ».
   - [Vérifié] Django n'écrit pas de règle `ON DELETE` dans la base : son `on_delete` est **émulé en Python**, et la base garde le comportement par défaut, qui refuse (« `on_delete` doesn't create an SQL constraint in the database »), https://docs.djangoproject.com/en/5.2/ref/models/fields/ (consulté le 2026-10-22). **[Recommandation]** utiliser partout `on_delete=models.PROTECT` côté Django : le code Python et la base disent alors la même chose. `CASCADE` est interdit en revue de code.
6. **Un seul fuseau horaire par magasin** (`store.time_zone`), aucun fuseau par ligne.
7. **(v3) Valeurs par défaut écrites dans la base.** Le `default=` de Django est appliqué **en Python** : la colonne n'a alors **aucun** `DEFAULT` en base, et un `INSERT` écrit à la main (procédure SQL de L10, données de test, scripts) échoue sur `NOT NULL`. **[Recommandation]** Pour toute colonne `NOT NULL` qui a un défaut dans ce document, déclarer **`db_default=`**. Ce paramètre « sera utilisé pour les lignes insérées en dehors de l'ORM ou lors de l'ajout d'un champ dans une migration » [Vérifié : https://docs.djangoproject.com/en/5.2/ref/models/fields/, consulté le 2026-10-23]. Exemples : `db_default=Now()` pour `created_at`, `db_default=0` pour `draft_version` et `notes_version`, `db_default=RandomUUID()` (PostgreSQL) pour les `id`. Les colonnes `DEFAULT` de ce document correspondent alors exactement au SQL produit.

### 2.1 `store` — magasin

**Rôle.** Le supermarché. Une seule ligne pour l'instant. Elle est prévue dès maintenant parce qu'ajouter une colonne `store_id` partout plus tard serait une migration lourde (L01 §14).

| Colonne | Type | Null | Défaut | Commentaire |
|---|---|---|---|---|
| `id` | `uuid` | non | `gen_random_uuid()` | PK |
| `name` | `text` | non | | `CHECK (char_length(name) BETWEEN 1 AND 100)` |
| `time_zone` | `text` | non | `'Europe/Paris'` | `CHECK (time_zone = 'Europe/Paris')` au MVP : un seul fuseau est géré et testé. On élargira la règle le jour d'un magasin ailleurs. |
| `created_at` | `timestamptz` | non | `now()` | |

### 2.2 `department` — rayon

**Rôle.** Un secteur du magasin (Caisses, Fruits et légumes…), avec sa couleur.

| Colonne | Type | Null | Défaut | Commentaire |
|---|---|---|---|---|
| `id` | `uuid` | non | `gen_random_uuid()` | PK |
| `store_id` | `uuid` | non | | FK → `store`, refus de suppression |
| `name` | `text` | non | | 1 à 60 caractères |
| `palette_color` | `text` | non | | **Identifiant de palette** (`teal`, `plum`…), jamais un code couleur libre (L08 §7). `CHECK (palette_color ~ '^[a-z][a-z0-9-]{1,30}$')` : seulement des minuscules, des chiffres et des tirets. (v3) Et `CHECK (palette_color NOT IN ('amber','orange','red'))` : les teintes réservées aux alertes et aux erreurs (L08 §7) sont refusées même par une insertion SQL directe. |
| `sort_order` | `smallint` | non | `0` | Ordre d'affichage |
| `is_active` | `boolean` | non | `true` | On désactive un rayon, on ne le supprime pas |
| `created_at`, `updated_at` | `timestamptz` | non | `now()` | |

Contraintes :
- `UNIQUE (store_id, name)` : deux rayons ne peuvent pas porter le même nom.
- **Index partiel unique** `(store_id, palette_color) WHERE is_active` : deux rayons actifs ne peuvent pas avoir la même couleur. [Recommandation]
- La **liste des couleurs autorisées** est vérifiée par l'API, car c'est le frontend qui définit la palette. On n'en met pas la liste dans un `CHECK` : il faudrait une migration à chaque nouvelle teinte. [Recommandation] Alternative possible : une petite table de référence `palette_color`, si Frontend préfère que la base fasse foi.

### 2.3 `employee` — salarié

**Rôle.** Une personne planifiée. Elle **peut ne pas avoir de compte** (glossaire du cadrage). Données réduites au strict nécessaire : ni téléphone, ni adresse, ni date de naissance (L05 §1.1, minimisation).

| Colonne | Type | Null | Défaut | Commentaire |
|---|---|---|---|---|
| `id` | `uuid` | non | `gen_random_uuid()` | PK |
| `store_id` | `uuid` | non | | FK → `store` |
| `home_department_id` | `uuid` | non | | FK → `department` : **rayon habituel** |
| `first_name` | `text` | non | | 1 à 60 caractères |
| `last_name` | `text` | non | | 1 à 60 caractères |
| `is_active` | `boolean` | non | `true` | `false` après le départ |
| `deactivated_at` | `timestamptz` | oui | | |
| `anonymized_at` | `timestamptz` | oui | | Rempli par l'anonymisation (§7.3) |
| `created_at`, `updated_at` | `timestamptz` | non | `now()` | |

Contraintes et index :
- `CHECK (is_active OR deactivated_at IS NOT NULL)` : un salarié inactif a forcément une date de désactivation.
- `CHECK (anonymized_at IS NULL OR NOT is_active)` : on n'anonymise pas un salarié actif.
- Index sur `(home_department_id) WHERE is_active`.
- Un **changement définitif** de rayon habituel est un simple `UPDATE` de `home_department_id`, journalisé dans l'audit. Les plannings passés ne changent pas, car chaque créneau appartient au planning du rayon où il a été effectué (§4).

### 2.4 `app_user` — utilisateur de l'application

**Rôle.** Une personne qui se connecte. Le nom `user` est évité, car c'est un mot réservé de PostgreSQL.

**[Recommandation] Avec Django**, `app_user` **est le modèle utilisateur personnalisé** (`AUTH_USER_MODEL = "accounts.AppUser"`), et non la table `auth_user` par défaut. Django recommande un modèle personnalisé au démarrage d'un nouveau projet, et rappelle de configurer `AUTH_USER_MODEL` **avant la toute première migration** [Vérifié : https://docs.djangoproject.com/en/5.2/topics/auth/customizing/, consulté le 2026-10-22]. On évite ainsi deux tables pour une même personne, et la décision est quasi irréversible : à prendre **dès la phase 1**.

| Colonne | Type | Null | Défaut | Origine | Commentaire |
|---|---|---|---|---|---|
| `id` | `uuid` | non | | nous | PK |
| `username` | `text` | non | | Django | Identifiant de connexion, `UNIQUE`. (v3) [Recommandation] Unicité **sans tenir compte des majuscules** : `UniqueConstraint(Lower("username"), name="username_ci_unique")`, pour que `Testeur1` et `testeur1` ne puissent pas coexister. |
| `password` | `text` | non | | **Django** | **Empreinte** Argon2id, jamais le mot de passe (exigence n° 1). Gérée exclusivement par Django. |
| `last_login` | `timestamptz` | oui | | Django | |
| `employee_id` | `uuid` | **oui** | | nous | FK → `employee`, **`UNIQUE`**. `NULL` signifie que la personne n'est pas salariée planifiée (le propriétaire, par exemple). Un salarié a au plus un compte. |
| `global_role` | `text` | non | `'STANDARD'` | nous | `CHECK (global_role IN ('SUPER_ADMIN','STANDARD'))` |
| `is_active` | `boolean` | non | `true` | Django | Désactivation = refus de connexion. **Toutes les sessions sont aussi révoquées** par l'API (T-19). |
| `must_change_password` | `boolean` | non | `false` | nous (**v2**) | Mis à `true` quand le SUPER_ADMIN crée le compte ou réinitialise le mot de passe (mot de passe temporaire, D-019). Remis à `false` par le changement de mot de passe. Tant qu'il vaut `true`, l'API n'accepte que le changement de mot de passe et la déconnexion (contrôle côté serveur, `contrats-api.md` §3.9.3). |
| `temporary_password_expires_at` | `timestamptz` | oui | | nous (**v3**) | Fin de validité du mot de passe provisoire : **émission + 72 h** (L05 §4.8 bis). Passé cet instant, la connexion avec ce mot de passe est refusée et le SUPER_ADMIN en génère un autre. Remis à `NULL` dès que l'utilisateur choisit son mot de passe. On stocke l'**expiration** plutôt que l'émission : la vérification est une simple comparaison avec `now()`, et un changement futur de la durée ne prolonge pas en silence les mots de passe déjà émis. `CHECK (must_change_password = (temporary_password_expires_at IS NOT NULL))` : les deux colonnes ne peuvent pas se contredire. |
| `is_superuser`, `is_staff` | `boolean` | non | `false` | Django (si `PermissionsMixin` / `AbstractUser`) | **Non utilisés.** L'admin Django est désactivée en production (L01 §2.3). [Recommandation] `CHECK (NOT is_superuser AND NOT is_staff)` en production. Mieux encore : partir d'`AbstractBaseUser` pour ne pas avoir ces colonnes, choix final de Backend. |
| `display_name` | `text` | oui | | nous | Nom affiché si le compte n'est pas un salarié |
| `created_at`, `updated_at` | `timestamptz` | non | `now()` | nous | |

Contraintes :
- **Un seul SUPER_ADMIN** (D-015) : index partiel unique `UNIQUE (global_role) WHERE global_role = 'SUPER_ADMIN'`. Comme la valeur indexée est toujours la même, une seconde ligne SUPER_ADMIN est refusée. En Django : `UniqueConstraint(fields=["global_role"], condition=Q(global_role="SUPER_ADMIN"), name="one_super_admin")`. **[Décision à prendre par le propriétaire]** garder cette règle stricte (recommandé), ou prévoir un second compte de secours (DS-6), ce qui supprimerait l'index.
- Pas de colonne « rayon du manager » : les droits sont dans `department_permission` (§2.6).
- **[Hypothèse]** L'adresse e-mail n'est pas obligatoire : la réinitialisation se fait par l'administrateur (L01 §6, pas d'e-mail à 0 €). Si allauth en exige une, elle est stockée dans sa table `account_emailaddress`.

### 2.5 Boîte noire d'authentification (Django + allauth)

Ces tables **ne sont pas conçues par nous**. Elles sont créées par les migrations des bibliothèques. Liste indicative [Hypothèse, à confirmer par Backend après installation, avec `manage.py sqlmigrate`] :

| Table (indicative) | Contenu | Sensibilité | Jonction |
|---|---|---|---|
| `django_session` | Sessions serveur (cookie `HttpOnly` côté navigateur) | **S4** | Contient l'identifiant de `app_user` dans des données encodées, sans clé étrangère. **On ne peut donc pas y chercher « toutes les sessions de tel utilisateur ».** |
| `usersessions_usersession` (allauth, **v2**, nom indicatif) | Une ligne par session ouverte : utilisateur, clé de session, adresse IP, navigateur (*user agent*), dates | **S3** (IP) | **FK → `app_user`**, indexée. C'est l'**index des sessions par utilisateur** : il permet de révoquer toutes les sessions d'un compte (U-02, U-10, L05 §4.6). |
| `account_emailaddress` (allauth) | Adresses e-mail, vérification | S2 | FK → `app_user` |
| `mfa_authenticator` (allauth) | Secrets TOTP, clés WebAuthn, codes de récupération | **S4** | FK → `app_user` |
| `auth_group`, `auth_permission`, `*_groups`, `*_user_permissions`, `django_content_type` | Système de permissions de Django | Faible | **Non utilisé** pour nos droits (ils sont dans `department_permission`) |
| `django_migrations` | Liste des migrations appliquées | Faible | — |

Règles :
- `raynox_readonly` **n'a aucun accès** à ces tables (§5).
- `raynox_backup` les lit forcément : la sauvegarde contient donc les empreintes et les secrets MFA. C'est une raison de plus pour qu'elle soit **chiffrée** (L02 §5).
- **Index des sessions par utilisateur (v2).** [Recommandation] Utiliser l'application **`allauth.usersessions`** plutôt qu'une table maison `user_session_index` : c'est du code éprouvé, conforme à l'esprit de L05 §4 (« ne pas développer soi-même »), et elle fait partie de la bibliothèque déjà retenue. Elle « garde la trace des sessions authentifiées » pour qu'on puisse les voir et y mettre fin [Vérifié : https://docs.allauth.org/en/latest/usersessions/introduction.html, consulté le 2026-10-23]. Son réglage `USERSESSIONS_TRACK_ACTIVITY` vaut `False` par défaut. Passé à `True` (avec un middleware dédié), il tient à jour l'IP, le navigateur et l'heure de dernière activité [Vérifié : https://docs.allauth.org/en/latest/usersessions/configuration.html, consulté le 2026-10-23]. **[Recommandation] le laisser à `False`** (minimisation), sauf avis contraire de Cyber (§12.1). Les noms exacts de la table et de ses colonnes, ainsi que son fonctionnement en mode headless, sont à confirmer à l'installation [Hypothèse]. Repli, si elle ne convient pas : table `user_session_index(session_key text PK, user_id uuid FK → app_user, created_at timestamptz)`, index sur `user_id`, alimentée à la connexion par un signal Django.
- **Défense en profondeur [Hypothèse forte, à vérifier par Backend].** Avec le `ModelBackend` de Django, une session dont l'utilisateur est désactivé (`is_active = false`) n'authentifie plus. Une session ouverte avant un changement de mot de passe est invalidée, parce que Django y stocke une empreinte dérivée du mot de passe. La révocation explicite reste nécessaire, notamment pour un MFA réinitialisé.
- **Points qui dépendent du framework.** Les noms exacts, le stockage des sessions (base, cache ou cookie signé : à garder **en base** pour pouvoir les révoquer, L05 §4.6) et la présence d'`is_superuser` dépendent de Django et d'allauth. Avec FastAPI, toute cette boîte serait à remplacer.

### 2.6 `department_permission` — droits par rayon (D-015)

**Rôle.** Pour chaque personne et chaque rayon, son niveau : **Lecture** ou **Édition** (l'édition inclut la publication). « **Aucun** » = **absence de ligne**. Refuser par défaut est plus sûr que stocker une ligne « NONE ».

| Colonne | Type | Null | Défaut | Commentaire |
|---|---|---|---|---|
| `user_id` | `uuid` | non | | FK → `app_user`, PK (1/2) |
| `department_id` | `uuid` | non | | FK → `department`, PK (2/2) |
| `level` | `text` | non | | `CHECK (level IN ('READ','EDIT'))` |
| `granted_by` | `uuid` | non | | FK → `app_user` (le SUPER_ADMIN) |
| `granted_at` | `timestamptz` | non | `now()` | |

- **Clé primaire composée `(user_id, department_id)`** : une personne a au plus **un** niveau par rayon. Changer de niveau = `UPDATE` ; retirer le droit = `DELETE` de la ligne, journalisé. C'est la seule table métier où un `DELETE` courant est normal.
- Index sur `(department_id)` pour répondre à « qui a accès à ce rayon ? ».
- Le **SUPER_ADMIN n'a pas besoin de lignes** : son rôle global lui donne tout. L'API le traite à part.
- **Seul le SUPER_ADMIN attribue des droits** (D-015). La base ne peut pas le vérifier elle-même (elle ne sait pas qui appelle : un seul rôle `raynox_app`). C'est l'API qui contrôle, et l'audit qui trace. **(v3) Des déclencheurs d'audit sont obligatoires** sur les droits (exigence Cyber, `revues/cybersecurite.md` BDD-1). Ils sont décrits au §2.16.1 : toute modification est tracée en base, même faite hors de l'application (console Neon, script).
- **[Hypothèse, à confirmer dans L04]** « Lecture » = **version publiée seulement** ; « Édition » = brouillon + sauvegarde + publication. Un salarié voit **toujours ses propres créneaux publiés**, quel que soit le rayon (renfort), même sans ligne de droit.

Extrait illustratif :

```sql
CREATE TABLE raynox.department_permission (
  user_id        uuid        NOT NULL REFERENCES raynox.app_user(id),
  department_id  uuid        NOT NULL REFERENCES raynox.department(id),
  level          text        NOT NULL CHECK (level IN ('READ','EDIT')),
  granted_by     uuid        NOT NULL REFERENCES raynox.app_user(id),
  granted_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, department_id)
);
-- Sans clause ON DELETE : PostgreSQL refuse de supprimer un utilisateur ou un rayon référencé.
```

### 2.7 `employment_contract` — contrat

**Rôle.** Volume horaire hebdomadaire de référence, **en minutes entières**, avec ses dates de validité. Un contrat peut changer en cours d'année (passage de 24 h à 30 h) : on **ferme** l'ancien et on **ouvre** un nouveau, sans écraser l'historique.

| Colonne | Type | Null | Défaut | Commentaire |
|---|---|---|---|---|
| `id` | `uuid` | non | `gen_random_uuid()` | PK |
| `employee_id` | `uuid` | non | | FK → `employee` |
| `weekly_minutes` | `integer` | non | | `CHECK (weekly_minutes BETWEEN 60 AND 2880)`, de 1 h à 48 h. [Hypothèse] Bornes de saisie, pas une règle juridique. |
| `valid_from` | `date` | non | | Premier jour |
| `valid_to` | `date` | oui | | Dernier jour **inclus** ; `NULL` = sans date de fin |
| `created_at`, `updated_at` | `timestamptz` | non | `now()` | |

Contraintes :
- `CHECK (valid_to IS NULL OR valid_to >= valid_from)`.
- **Contrainte d'exclusion** : un salarié ne peut pas avoir **deux contrats valides le même jour**.

```sql
ALTER TABLE raynox.employment_contract
  ADD CONSTRAINT contract_no_overlap
  EXCLUDE USING gist (
    employee_id WITH =,
    daterange(valid_from, valid_to, '[]') WITH &&
  );
-- daterange(début, fin, '[]') : plage de jours, bornes incluses ; fin NULL = infinie.
-- Lecture : « refuser deux lignes où employee_id est égal ET où les périodes se chevauchent ».
-- Nécessite l'extension btree_gist (pour l'égalité sur uuid dans un index GiST).
```

- **Sensibilité S3** : le contrat n'est renvoyé par l'API qu'aux personnes autorisées (L08 §15.1). La vue de diagnostic ne l'expose pas (§5.4).
- Type de contrat (CDI, CDD…), salaire : **hors périmètre**. Rien de tel n'est stocké.

### 2.8 `department_assignment` — rattachement temporaire daté (D-011)

**Rôle.** « Du 2 au 15 novembre, Léa travaille au rayon Boucherie » sans changer son rayon habituel. Pendant cette période, elle apparaît dans la grille de la Boucherie. Ce n'est **pas** la même chose qu'un renfort ponctuel (D-010), qui est seulement un créneau placé dans le planning d'un autre rayon (§4).

| Colonne | Type | Null | Défaut | Commentaire |
|---|---|---|---|---|
| `id` | `uuid` | non | `gen_random_uuid()` | PK |
| `employee_id` | `uuid` | non | | FK → `employee` |
| `department_id` | `uuid` | non | | FK → `department` |
| `start_date` | `date` | non | | |
| `end_date` | `date` | non | | Inclus. **Toujours une fin** : c'est la définition de D-011. |
| `created_by` | `uuid` | non | | FK → `app_user` |
| `created_at` | `timestamptz` | non | `now()` | |

Contraintes :
- `CHECK (end_date >= start_date)`.
- Exclusion `(employee_id WITH =, daterange(start_date, end_date, '[]') WITH &&)` : un seul rattachement temporaire à la fois.
- Le rayon temporaire doit différer du rayon habituel. La base ne peut pas le vérifier avec un `CHECK`, qui ne voit qu'une ligne à la fois : c'est l'API qui contrôle.

**Rayon effectif d'un salarié à la date `d`** = le rattachement qui couvre `d` s'il existe, sinon le rayon habituel.

```sql
SELECT e.id,
       COALESCE(a.department_id, e.home_department_id) AS effective_department_id
FROM raynox.employee e
LEFT JOIN raynox.department_assignment a
       ON a.employee_id = e.id
      AND DATE '2026-11-04' BETWEEN a.start_date AND a.end_date;
-- COALESCE(x, y) : prend x s'il n'est pas NULL, sinon y.
```

[Décision à prendre par le propriétaire, avec L04] Le manager du rayon habituel garde-t-il la lecture sur ce salarié pendant le rattachement ?

### 2.9 `planning_week` — le planning d'un rayon pour une semaine ISO (D-014)

**Rôle.** L'« enveloppe » d'un planning : un rayon, une semaine. Elle porte le **numéro de version du brouillon** (verrouillage optimiste).

| Colonne | Type | Null | Défaut | Commentaire |
|---|---|---|---|---|
| `id` | `uuid` | non | `gen_random_uuid()` | PK |
| `department_id` | `uuid` | non | | FK → `department` |
| `week_start` | `date` | non | | **Lundi** de la semaine ISO. On stocke le lundi plutôt que « 2026-W44 » : une seule colonne, aucune incohérence possible entre année et numéro. L'API convertit `2026-W44` ↔ `2026-10-26`. |
| `draft_version` | `integer` | non | `0` | Augmente de 1 à **chaque sauvegarde réussie** |
| `draft_updated_at` | `timestamptz` | oui | | |
| `draft_updated_by` | `uuid` | oui | | FK → `app_user` |
| `last_save_key` | `uuid` | oui | | Clé d'idempotence de la dernière sauvegarde (§6.1) |
| `notes_version` | `integer` | non | `0` | **v2.** Augmente de 1 à chaque création, modification ou suppression d'une **note de ce rayon** pour cette semaine (§2.13). C'est un compteur **séparé** de `draft_version` : une note ajoutée ne provoque pas de 409 sur la grille d'un autre éditeur. `CHECK (notes_version >= 0)`. |
| `created_at` | `timestamptz` | non | `now()` | |

Contraintes :
- `UNIQUE (department_id, week_start)` : **un seul planning par rayon et par semaine**.
- `CHECK (EXTRACT(ISODOW FROM week_start) = 1)` : `week_start` est forcément un lundi (`ISODOW` vaut 1 pour lundi et 7 pour dimanche).
- `CHECK (draft_version >= 0)`.
- `UNIQUE (id, department_id, week_start)` : nécessaire pour la clé étrangère composée des créneaux (§2.10). (v3 : ajout de `department_id`.)

**Pas de colonne « état ».** L'état affiché (L08 §5.1) se **déduit** de la dernière publication, ce qui évite deux informations contradictoires :

| Situation | État affiché |
|---|---|
| Aucune ligne dans `planning_publication` | **BROUILLON** (jamais publié) |
| Dernière publication avec `source_draft_version = draft_version` **et** `source_notes_version = notes_version` | **PUBLIÉ** |
| Dernière publication avec `source_draft_version < draft_version` **ou** `source_notes_version < notes_version` | **PUBLIÉ + MODIFICATIONS NON PUBLIÉES** |

(v2) Sans le second compteur, une note modifiée après publication ne serait **jamais** republiée : la publication répondrait « déjà publié », car la version des créneaux n'aurait pas bougé.

La ligne `planning_week` est créée **à la première sauvegarde** (`INSERT … ON CONFLICT DO NOTHING`), pas à la simple consultation : un salarié qui consulte une semaine vide ne crée rien.

### 2.10 Brouillon et publié : comparaison des modèles, puis `shift_draft`

#### 2.10.1 Trois modèles comparés

| | **Modèle 1 — une table, une colonne `status`** | **Modèle 2 — versions copiées à chaque sauvegarde** (`planning_version` + `shift` par version) | **Modèle 3 [retenu] — brouillon modifiable + instantanés publiés** (`shift_draft` + `planning_publication` + `shift_published`) |
|---|---|---|---|
| Principe | `shift(status = 'DRAFT' / 'PUBLISHED')` | Chaque sauvegarde crée une nouvelle version complète ; « publié » = un pointeur vers une version | Une table de travail par planning ; chaque publication **copie** le brouillon dans une table qui n'est plus jamais modifiée |
| Fuite de brouillon (T-03) | **Risque élevé** : il suffit d'oublier un `WHERE status = 'PUBLISHED'` dans une requête | Faible si toutes les requêtes passent par le pointeur | **Très faible par construction** : les écrans des salariés ne lisent que `shift_published`. Une requête de salarié ne peut pas « tomber » sur un brouillon. |
| D-009 (modifications invisibles jusqu'à republication) | Délicat : il faut deux lignes pour un même créneau (l'ancienne publiée, la nouvelle en brouillon) | Naturel | **Naturel** : le brouillon change, l'instantané publié reste |
| Immutabilité du publié | Impossible à garantir par les droits (même table) | Possible | **Garantie par les droits** : `raynox_app` a seulement `SELECT, INSERT` sur `shift_published` (§5) |
| Volume | Minimal | Une copie de la semaine **à chaque sauvegarde** | Une copie **à chaque publication** seulement |
| Historique des publications (litige, T-26) | Non | Oui, et même chaque sauvegarde | **Oui**, chaque publication |
| Complexité des requêtes | Simple mais piégeuse | Plus élevée (versions, pointeurs, copie à chaque sauvegarde) | Simple : deux tables de même forme |
| Sauvegarde par lot (L08 §15.3) | Simple | Copie complète à chaque fois | Simple : `INSERT/UPDATE/DELETE` sur `shift_draft` |

**[Recommandation] Modèle 3.** C'est le seul qui sépare **physiquement** brouillon et publié (exigence de T-03), qui rend l'immutabilité vérifiable par les droits PostgreSQL et qui reste simple à lire pour un débutant en SQL. Le modèle 2 apporte un historique de chaque sauvegarde dont le MVP n'a pas besoin (« historique détaillé » est différé, cahier §4).

#### 2.10.2 `shift_draft` — créneaux du brouillon

**Rôle.** Les créneaux en cours de préparation d'un planning (rayon × semaine). Ils ne sont **jamais** lus pour un salarié.

| Colonne | Type | Null | Défaut | Commentaire |
|---|---|---|---|---|
| `id` | `uuid` | non | `gen_random_uuid()` | PK. Stable d'une sauvegarde à l'autre (le client garde un identifiant temporaire pour un créneau créé, remplacé par l'UUID dans la réponse, L08 §15.3). |
| `planning_week_id` | `uuid` | non | | FK → `planning_week`. **Le rayon du créneau est celui du planning** (§4). |
| `department_id` | `uuid` | non | | **v3.** Copie du rayon du planning, **imposée** par la FK composée ci-dessous : elle ne peut pas différer de `planning_week.department_id`. Elle sert à refuser un chevauchement **dans un même rayon d'une semaine à l'autre** (créneau du dimanche 22:00 → lundi 06:00). |
| `week_start` | `date` | non | | Copie du lundi du planning, imposée par la même FK composée |
| `employee_id` | `uuid` | non | | FK → `employee` |
| `work_date` | `date` | non | | **Jour de début** du créneau (heure locale) |
| `start_time` | `time` | non | | Heure locale de début, `HH:MM` |
| `end_time` | `time` | non | | Heure locale de fin |
| `ends_next_day` | `boolean` | non | `false` | `true` = le créneau finit le lendemain (passage de minuit, §3) |
| `local_range` | `tsrange` | non | **générée** | `tsrange(work_date + start_time, (work_date + ends_next_day::int) + end_time, '[)')`. Sert aux contraintes et aux recherches de chevauchement (§3, §4). |
| `created_at`, `updated_at` | `timestamptz` | non | `now()` | |
| `updated_by` | `uuid` | oui | | FK → `app_user` |

Contraintes :
- **Ordre des heures** :
  ```sql
  CHECK ( (NOT ends_next_day AND end_time > start_time)
       OR (ends_next_day AND end_time < start_time) )
  ```
  Un créneau dure plus de 0 minute et moins de 24 h, et `ends_next_day` est cohérent avec les heures : 22:00 → 06:00 exige `ends_next_day = true`.
- **Minutes entières** : `CHECK (EXTRACT(SECOND FROM start_time) = 0 AND EXTRACT(SECOND FROM end_time) = 0)`.
- **Le créneau est dans la semaine et dans le rayon du planning** : clé étrangère **composée** `(planning_week_id, department_id, week_start) → planning_week(id, department_id, week_start)` (v3 ; en v2 : sans `department_id`) et `CHECK (work_date BETWEEN week_start AND week_start + 6)`. La base garantit ainsi qu'un créneau du planning de la semaine 44 tombe bien entre le lundi 26 octobre et le dimanche 1er novembre 2026. [Recommandation] Django ne sait pas déclarer une FK composée : elle sera ajoutée par `RunSQL` (annexe B). Repli si Backend le refuse : contrôle dans l'API, plus un test.
- **Chevauchement dans un même rayon** (DM-6 ; L11 v2 Q1 recommande le refus) :
  ```sql
  ALTER TABLE raynox.shift_draft
    ADD CONSTRAINT draft_no_overlap_same_department
    EXCLUDE USING gist (
      department_id    WITH =,     -- v3 : rayon, et non plus planning (semaine)
      employee_id      WITH =,
      local_range      WITH &&
    ) DEFERRABLE INITIALLY DEFERRED;
  -- v3 : avec planning_week_id (v2), un créneau du dimanche 22:00 → lundi 06:00 de la semaine 44
  -- et un créneau du lundi 05:00 de la semaine 45, dans le MÊME rayon, n'étaient pas comparés.
  -- DEFERRABLE INITIALLY DEFERRED : la règle est vérifiée au COMMIT et non ligne par ligne.
  -- Un lot qui échange deux créneaux ne bute pas sur un état intermédiaire.
  ```
  - **Si DM-6 = « refusé »** (recommandation Frontend, que je partage pour un même planning) : on active la contrainte. L'API doit quand même vérifier **avant** d'écrire, pour renvoyer un `SHIFT_OVERLAP` clair (422) avec les identifiants en cause. La contrainte n'est qu'un **filet de sécurité**.
  - **Si DM-6 = « alerte seulement »** : on ne crée pas la contrainte, et la recherche du §4.3 sert d'alerte.
  - **Entre deux rayons différents**, la contrainte **ne s'applique pas** : le brouillon de l'autre rayon n'est peut-être pas visible pour ce manager et changera peut-être. Refuser la sauvegarde à cause de lui créerait un blocage et une fuite d'information. Le chevauchement entre rayons est donc une **alerte** (§4.3).
  - Deux créneaux qui se **touchent** (07:00–10:00 puis 10:00–14:00) ne se chevauchent pas : la plage `[)` exclut sa borne de fin.
- **Index** : `(employee_id, work_date)` pour les recherches par salarié (repos, « Mon planning », renforts) ; `(planning_week_id)`. L'index GiST de la contrainte d'exclusion sert aussi aux recherches de chevauchement.

#### 2.10.3 `planning_publication` — une publication

**Rôle.** Chaque clic réussi sur « Publier » crée **une ligne, jamais modifiée ensuite**. La publication en vigueur d'une semaine est celle qui a le plus grand numéro.

| Colonne | Type | Null | Défaut | Commentaire |
|---|---|---|---|---|
| `id` | `uuid` | non | `gen_random_uuid()` | PK |
| `planning_week_id` | `uuid` | non | | FK → `planning_week` |
| `publication_number` | `integer` | non | | 1, 2, 3… par planning |
| `source_draft_version` | `integer` | non | | Version du brouillon qui a été figée |
| `source_notes_version` | `integer` | non | `0` | **v2.** Valeur de `planning_week.notes_version` au moment de publier. Les notes figées sont dans `day_note_published` (§2.13.1). |
| `published_at` | `timestamptz` | non | `now()` | |
| `published_by` | `uuid` | non | | FK → `app_user` |
| `idempotency_key` | `uuid` | non | | Clé envoyée par le client : un double clic ne publie pas deux fois |
| `rules_snapshot` | `jsonb` | non | | Paramètres en vigueur au moment de publier (`{"break_minutes_per_hour":3,"break_rule":"PER_DAY_FLOOR","min_daily_rest_minutes":660,"contract_tolerance_minutes":0,"short_notice_days":7,"rules_version":1}`). Une publication reste ainsi explicable même si les paramètres changent ensuite. |
| `shift_count`, `total_worked_minutes` | `integer` | non | | Totaux figés, contrôlés au test de restauration (§8) |

Contraintes : `UNIQUE (planning_week_id, publication_number)` ; `UNIQUE (idempotency_key)` ; `CHECK (publication_number >= 1)`. Index `(planning_week_id, publication_number DESC)` pour trouver la dernière publication.

#### 2.10.4 `shift_published` — créneaux publiés (instantané immuable)

**Rôle.** La copie exacte des créneaux du brouillon au moment de la publication. **Seule source** des écrans des salariés (vue Jour, « Mon planning », vue semaine en lecture).

Mêmes colonnes horaires et mêmes `CHECK` que `shift_draft` (`employee_id`, `work_date`, `start_time`, `end_time`, `ends_next_day`, `local_range` générée), plus :

| Colonne | Type | Null | Commentaire |
|---|---|---|---|
| `id` | `uuid` | non | PK (nouvel identifiant) |
| `publication_id` | `uuid` | non | FK → `planning_publication` |
| `source_shift_id` | `uuid` | non | Identifiant du créneau de brouillon d'origine, **sans FK** (le brouillon peut ensuite être supprimé). Il permet d'afficher « 3 créneaux modifiés » entre deux publications (L08 §5.3). |
| `worked_minutes` | `integer` | non | Durée **réelle** en minutes calculée par Python au moment de publier (changement d'heure compris, §3). `CHECK (worked_minutes > 0)`. Le chiffre « payé » reste ainsi fixé. |

- Exclusion `(publication_id WITH =, employee_id WITH =, local_range WITH &&)` si DM-6 = refusé.
- Index `(employee_id, work_date)` ; `(publication_id)`.
- **Immuable** : aucun `UPDATE` ni `DELETE` pour `raynox_app` (§5). Seul `raynox_owner` peut purger (§7).

**Vue utile** (lecture des salariés) :

```sql
CREATE VIEW raynox.v_current_published_shift AS
SELECT s.*, pw.department_id, pw.week_start, p.publication_number, p.published_at
FROM raynox.shift_published s
JOIN raynox.planning_publication p ON p.id = s.publication_id
JOIN raynox.planning_week pw       ON pw.id = p.planning_week_id
WHERE p.publication_number = (
  SELECT max(p2.publication_number)
  FROM raynox.planning_publication p2
  WHERE p2.planning_week_id = p.planning_week_id
);
```

### 2.11 `absence` — « Absent » et « Congés » (D-012)

**Rôle.** Dire qu'un salarié n'est pas là, **sans jamais dire pourquoi** pour le cas « Absent ». **Aucun motif médical n'existe dans le schéma**, ni colonne, ni table, ni note libre attachée. Les menaces T-04 et l'essentiel du §1.2 de L05 disparaissent ainsi par construction.

| Colonne | Type | Null | Défaut | Commentaire |
|---|---|---|---|---|
| `id` | `uuid` | non | `gen_random_uuid()` | PK |
| `employee_id` | `uuid` | non | | FK → `employee` |
| `kind` | `text` | non | | `CHECK (kind IN ('ABSENT','LEAVE'))` : « Absent » ou « Congés » |
| `start_date` | `date` | non | | |
| `end_date` | `date` | non | | Inclus. `CHECK (end_date >= start_date)`. (v3) `CHECK (end_date - start_date < 366)` : 366 jours au plus, la même borne que l'API (`contrats-api.md` §3.7). Elle protège aussi contre une faute de frappe sur l'année (2062 au lieu de 2026) faite en SQL. |
| `created_by` | `uuid` | non | | FK → `app_user` |
| `created_at`, `updated_at` | `timestamptz` | non | `now()` | |

- **Pas de champ texte**, volontairement (L05 §1.2, garantie 2). Ajouter un commentaire libre demanderait une décision explicite et une revue Cyber.
- Exclusion `(employee_id WITH =, daterange(start_date, end_date, '[]') WITH &&)` : pas deux absences qui se chevauchent pour la même personne.
- Index `(employee_id, start_date)` ; index GiST sur `daterange(start_date, end_date, '[]')` pour la vue mensuelle (« qui est absent en novembre ? »). La contrainte d'exclusion en fournit déjà un.
- **Absence non versionnée** : elle n'est pas soumise à brouillon/publication. [Recommandation] Une absence déclarée est un **fait**, visible des personnes autorisées dès son enregistrement. [Décision à prendre par le propriétaire] (question de L08 §9.5).
- Un créneau existant pendant une absence **n'est pas supprimé** : il déclenche une alerte (L08 §6). Neutraliser le créneau pour le décompte relève de la règle métier (Python), pas d'une colonne.
- Demi-journées (L08 §9.1) : **hors MVP** (§9).

### 2.12 `public_holiday` — jours fériés

| Colonne | Type | Null | Commentaire |
|---|---|---|---|
| `store_id` | `uuid` | non | FK → `store`, PK (1/2) |
| `holiday_date` | `date` | non | PK (2/2) |
| `label` | `text` | non | « Toussaint », 1 à 60 caractères |

Liste nationale saisie (ou importée par un script relu) par le SUPER_ADMIN ; modifiable (L08 §10). Sensibilité S1. Pas de calcul automatique de Pâques en base : c'est le rôle d'un script.

### 2.13 `day_note` — notes sur une journée

**Rôle.** Note courte sur une journée, pour tout le magasin ou pour un rayon (« Livraison exceptionnelle à 6 h »).

| Colonne | Type | Null | Défaut | Commentaire |
|---|---|---|---|---|
| `id` | `uuid` | non | `gen_random_uuid()` | PK |
| `store_id` | `uuid` | non | | FK → `store` |
| `department_id` | `uuid` | oui | | FK → `department` ; `NULL` = tout le magasin |
| `note_date` | `date` | non | | |
| `body` | `text` | non | | **Texte brut**, `CHECK (char_length(body) BETWEEN 1 AND 280)` (L08 §10). Aucun HTML interprété à l'affichage (T-11, responsabilité Frontend). |
| ~~`audience`~~ | — | — | — | **Retirée en v3** (voir ci-dessous « Décision sur `audience` »). |
| `created_by` | `uuid` | non | | FK → `app_user` |
| `created_at`, `updated_at` | `timestamptz` | non | `now()` | |

Index `(store_id, note_date)`. Le contenu des notes n'est **jamais** copié dans l'audit (L05 §6.2). Notes sur un créneau précis : **hors MVP**.

**Notes et publication (v2).** En v1, les notes n'étaient pas versionnées : une note écrite pendant la préparation devenait visible tout de suite. Or L04 (N-02, N-03) distingue les notes du **brouillon** (éditeurs) et celles de la **version publiée** (lecteurs), ce qui est cohérent avec D-009. La v2 suit donc les règles suivantes :

| Note | Qui l'écrit | Versionnée ? | Ce que voient les lecteurs |
|---|---|---|---|
| **Note d'un rayon** (`department_id` renseigné) | Édition sur le rayon | **Oui.** Toute écriture augmente `planning_week.notes_version` de la semaine qui contient `note_date` (ligne `planning_week` créée au besoin, comme à la première sauvegarde). | Les notes figées dans `day_note_published` lors de la **dernière publication** de ce rayon et de cette semaine |
| **Note du magasin** (`department_id IS NULL`) | SUPER_ADMIN seul | **Oui (v3)**, pour suivre la recommandation L11 v2 Q14 (« visibles au prochain Publier, comme les horaires »). Toute écriture augmente `notes_version` de **toutes** les lignes `planning_week` existantes de la semaine (tous rayons). | Dans chaque rayon, la note telle qu'elle était à la dernière publication **de ce rayon**. Deux rayons peuvent donc montrer la note à des moments différents : c'est la conséquence logique de D-014. (En v2, elle était non versionnée.) |

- `day_note` reste la **table de travail**, éditée librement. Les éditeurs la lisent directement.
- Écrire une note de rayon verrouille la ligne `planning_week` le temps de la transaction (`UPDATE … SET notes_version = notes_version + 1`) : deux notes enregistrées en même temps ne se perdent pas. Il n'y a pas de vérification de version **des créneaux** : ajouter une note ne gêne pas un autre éditeur occupé sur la grille. Pour une note du magasin, les lignes `planning_week` de la semaine sont verrouillées **dans l'ordre de leurs identifiants** (même règle anti-interblocage que le transfert, §6.1). Un rayon qui n'a pas encore de ligne pour cette semaine la copiera à sa première publication.

**Décision sur `audience` (v3, demandée par QA, L09 DQ-6).** La base proposait `'EDITORS'` par défaut, alors que `contrats-api.md` §3.8b prévoyait `'ALL'`, sans même un champ `audience` dans le corps de `POST …/notes`. Résultat : une note créée par l'API aurait pris le défaut de la base, et aucun lecteur ne l'aurait jamais vue. **Je tranche en retirant la colonne du MVP.** Raisons :
1. L04 (N-02) a déjà décidé que les personnes qui ont Lecture voient les notes de la version publiée. Une note « réservée aux éditeurs » n'a donc pas de règle d'autorisation dans L04.
2. Aucun écran ni aucun contrat ne permet de choisir la valeur.
3. La règle « ne pas créer de colonne tant que la décision est ouverte » s'applique (L08 q. 18).
4. Une colonne absente ne peut pas avoir deux valeurs par défaut contradictoires.

Le jour où une note réservée aux éditeurs sera voulue, on ajoutera `audience` avec `db_default='ALL'` pour les notes existantes (§9).

#### 2.13.1 `day_note_published` — notes figées à la publication (v2)

**Rôle.** La copie des notes du rayon, pour la semaine, au moment de « Publier ». Même principe que `shift_published` : **immuable**, lue par les lecteurs.

| Colonne | Type | Null | Défaut | Commentaire |
|---|---|---|---|---|
| `id` | `uuid` | non | `gen_random_uuid()` | PK |
| `publication_id` | `uuid` | non | | FK → `planning_publication` |
| `source_note_id` | `uuid` | non | | Identifiant de la note d'origine, **sans FK** (la note peut être supprimée ensuite) |
| `department_id` | `uuid` | oui | | **v3.** Copie de `day_note.department_id` : renseigné = note du rayon, `NULL` = note du magasin. Sans FK : c'est une copie figée. |
| `note_date` | `date` | non | | |
| `body` | `text` | non | | Même `CHECK (char_length(body) BETWEEN 1 AND 280)` que `day_note` |

- (v3) On copie **toutes** les notes de la semaine du rayon **et** du magasin (la colonne `audience` a été retirée).
- Index `(publication_id)`. `UNIQUE (publication_id, source_note_id)`.
- `raynox_app` : `SELECT, INSERT` seulement. La purge (12 mois, §7.1) est faite par `raynox_owner`.

**Pourquoi une table plutôt que la colonne `notes_snapshot jsonb` proposée par le Backend ?** Les deux répondent au besoin, et le coût est comparable (une table de 5 colonnes contre une colonne). La table l'emporte sur quatre points :
1. **Contraintes** : la longueur maximale d'une note reste vérifiée par la base. Dans un document JSON, il faudrait une fonction de validation.
2. **Purge et anonymisation** : effacer les notes de plus de 12 mois est un simple `DELETE … WHERE note_date < …`. Dans un `jsonb` d'une ligne immuable, il faudrait réécrire chaque document.
3. **Même modèle que les créneaux** (`shift_published`) : une seule façon de penser « publié », plus facile à apprendre pour le propriétaire.
4. **Requêtes SQL lisibles** pour le diagnostic, sans opérateurs JSON.

### 2.14 `business_setting` — paramètres métier

**Rôle.** Les règles de calcul réglables. Une ligne par magasin, avec **une colonne typée par paramètre** plutôt qu'une table « clé / valeur » : chaque paramètre a ainsi son type et son `CHECK`.

| Colonne | Type | Null | Défaut | Commentaire |
|---|---|---|---|---|
| `store_id` | `uuid` | non | | PK et FK → `store` |
| `break_minutes_per_hour` | `smallint` | non | `3` | `CHECK (BETWEEN 0 AND 15)`. Cahier §3.3. |
| `min_daily_rest_minutes` | `smallint` | non | `660` | 11 h. `CHECK (BETWEEN 0 AND 1440)`. Seuil d'alerte, non bloquant. |
| `snap_minutes` | `smallint` | non | `15` | Pas du magnétisme. `CHECK (snap_minutes IN (5,10,15,30))`. DM-5. |
| `break_rule` | `text` | non | `'PER_DAY_FLOOR'` | **v2.** Méthode de calcul de la pause (`regles-metier.md` R-3.2). `CHECK (break_rule IN ('PER_DAY_FLOOR','PER_SHIFT_FLOOR','PER_DAY_ROUND','PER_FULL_HOUR'))`. La valeur par défaut est l'option A recommandée, **en attendant DM-7**. |
| `short_notice_days` | `smallint` | non | `7` | **v3.** Délai de l'alerte de modification à court terme (D-022, `regles-metier.md` R-10) : avertissement **non bloquant** quand on modifie un jour situé à moins de N jours. `CHECK (short_notice_days BETWEEN 0 AND 60)` ; 0 = alerte désactivée. Repris dans `rules_snapshot`. |
| `contract_tolerance_minutes` | `smallint` | non | `0` | **v2.** Tolérance de l'écart au contrat avant alerte (`regles-metier.md` R-4.3). `CHECK (contract_tolerance_minutes BETWEEN 0 AND 600)`. |
| `rules_version` | `integer` | non | `1` | Version des règles de calcul (L01 §8.2, cas de test communs) |
| `version` | `integer` | non | `0` | Verrouillage optimiste pour l'écran d'administration |
| `updated_at` | `timestamptz` | non | `now()` | |
| `updated_by` | `uuid` | oui | | FK → `app_user` |

Chaque modification est journalisée (L05 §6.1). (v2) Le `rules_snapshot` de chaque publication reprend **tous** ces paramètres, y compris `break_rule` et `contract_tolerance_minutes` : un changement ultérieur ne réécrit pas le passé. Si DM-7 retient une option absente de la liste, il suffira d'une migration qui élargit le `CHECK`.

### 2.15 Rappel : ce qui n'a **pas** de table

| Besoin | Où c'est |
|---|---|
| « Affectation temporaire » (renfort ponctuel, D-010) | Un **créneau** dans le planning d'un autre rayon (§4). Pas de table dédiée. |
| État brouillon / publié | Déduit (§2.9) |
| Rôle « Manager » | Une personne `STANDARD` avec `EDIT` sur un ou plusieurs rayons (D-015) |
| Motif d'absence | **N'existe pas** (D-012) |
| Totaux, pauses, alertes du brouillon | **Calculés** par Python à la demande ; seuls `worked_minutes` et les totaux d'une publication sont figés |

### 2.16 `audit_event` — journal d'audit (ajout seul)

**Rôle.** Trace des événements sensibles (L05 §6.1) : qui, quoi, sur quoi, quand, résultat. **On ajoute des lignes, on ne les modifie ni ne les supprime jamais** (sauf la purge automatique à 12 mois, faite par `raynox_owner`).

| Colonne | Type | Null | Défaut | Commentaire |
|---|---|---|---|---|
| `id` | `bigint` | non | `GENERATED ALWAYS AS IDENTITY` | PK, compteur automatique |
| `occurred_at` | `timestamptz` | non | `now()` | |
| `actor_user_id` | `uuid` | oui | | Qui (`NULL` pour un événement système ou une connexion échouée sans compte identifié). **Volontairement sans FK** : le journal ne doit ni bloquer ni être bloqué par une autre table. |
| `preview_target_user_id` | `uuid` | oui | | Cible du mode « Voir en tant que… » (T-05) |
| `event_type` | `text` | non | | `CHECK (event_type ~ '^[A-Z][A-Z0-9_.]{2,60}$')`, par exemple `PLANNING.PUBLISH`, `AUTH.LOGIN_FAILED`, `PERMISSION.GRANT` |
| `target_type` | `text` | oui | | `planning_week`, `employee`… |
| `target_id` | `uuid` | oui | | |
| `outcome` | `text` | non | | `CHECK (outcome IN ('SUCCESS','FAILURE','DENIED'))` |
| `details` | `jsonb` | non | `'{}'` | **Liste blanche** de champs non personnels (numéro de version, rayon, semaine). Jamais de mot de passe, jeton, contenu de note, corps de requête ni requête SQL (L05 §6.2). `CHECK (pg_column_size(details) < 4000)`. |
| `client_ip_prefix` | `inet` | oui | | Adresse IP **tronquée** (par exemple /24). [Décision à prendre par le propriétaire avec Cyber] (L05 §6.1) |

Index : `(occurred_at)` (purge, consultation récente) ; `(target_type, target_id)` ; `(actor_user_id, occurred_at)`.

**Ajout seul**, garanti à deux niveaux :
1. **Droits** : `raynox_app` a `INSERT` et `SELECT`, **ni `UPDATE`, ni `DELETE`, ni `TRUNCATE`** (§5.2).
2. [Recommandation] **Déclencheur de refus**, en défense en profondeur : il rejette tout `UPDATE`, et tout `DELETE` qui ne vient pas de `raynox_owner` sur des lignes de plus de 12 mois.

```sql
CREATE FUNCTION raynox.audit_event_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'audit_event est en ajout seul';
  END IF;
  IF TG_OP = 'DELETE' AND (current_user <> 'raynox_owner'
                           OR OLD.occurred_at > now() - interval '12 months') THEN
    RAISE EXCEPTION 'suppression interdite (purge > 12 mois par raynox_owner seulement)';
  END IF;
  RETURN OLD;
END $$;

CREATE TRIGGER audit_event_guard
BEFORE UPDATE OR DELETE ON raynox.audit_event
FOR EACH ROW EXECUTE FUNCTION raynox.audit_event_guard();
```

Limite honnête : `raynox_owner`, propriétaire de la table, peut désactiver ce déclencheur. Le journal protège contre l'application et contre les erreurs, pas contre le détenteur du compte propriétaire. C'est une raison de plus pour que ce compte soit rarement utilisé (L05 §5.2).

(v3) `client_ip_prefix` reste **`NULL`** tant que le prototype n'a pas identifié l'en-tête fiable qui porte l'IP du client. Ensuite : préfixe `/24` (IPv4) ou `/48` (IPv6), sur les événements d'authentification seulement (`revues/cybersecurite.md` BDD-3).

#### 2.16.1 Déclencheurs d'audit sur les droits (v3, **obligatoires**)

**Rôle.** Écrire automatiquement dans `audit_event` toute modification des droits, **quel que soit l'auteur** : l'API, un script, ou la console Neon. Ils complètent les événements écrits par l'API (`PERMISSION.GRANT`…) : l'API trace l'**intention métier**, la base trace le **fait**. Un bogue qui oublierait de journaliser, ou une modification faite à la main, laisse donc quand même une trace (T-06, T-22).

| Table | Opérations surveillées | `event_type` | `details` (liste blanche) |
|---|---|---|---|
| `department_permission` | `INSERT`, `UPDATE`, `DELETE` | `DB.PERMISSION_CHANGE` | `user_id`, `department_id`, ancien et nouveau `level`, `db_role` |
| `app_user` | `INSERT` ; `UPDATE` de `global_role` **ou** `is_active` uniquement | `DB.USER_ROLE_CHANGE` / `DB.USER_ACTIVE_CHANGE` | `user_id`, ancienne et nouvelle valeur, `db_role` |
| `department_assignment` | `INSERT`, `UPDATE`, `DELETE` | `DB.ASSIGNMENT_CHANGE` | `employee_id`, `department_id`, anciennes et nouvelles dates, `db_role` |

```sql
CREATE FUNCTION raynox.audit_rights_change() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER                    -- s'exécute avec les droits de raynox_owner :
SET search_path = raynox, pg_temp   -- l'insertion marche même depuis un rôle sans droit sur l'audit
AS $$
DECLARE
  v_actor uuid := nullif(current_setting('raynox.actor_user_id', true), '')::uuid;
  v_new jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  v_old jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
BEGIN
  INSERT INTO raynox.audit_event (actor_user_id, event_type, target_type, target_id, outcome, details)
  VALUES (v_actor, TG_ARGV[0], TG_TABLE_NAME,
          (COALESCE(v_new, v_old) ->> TG_ARGV[1])::uuid, 'SUCCESS',
          jsonb_build_object('op', TG_OP, 'db_role', current_user)
          || raynox.audit_whitelist(TG_TABLE_NAME, v_old, v_new));   -- ne garde que les champs du tableau
  RETURN NULL;
END $$;

CREATE TRIGGER department_permission_audit
AFTER INSERT OR UPDATE OR DELETE ON raynox.department_permission
FOR EACH ROW EXECUTE FUNCTION raynox.audit_rights_change('DB.PERMISSION_CHANGE', 'user_id');
-- même principe pour app_user (AFTER INSERT OR UPDATE OF global_role, is_active ; colonne cible 'id')
-- et pour department_assignment (colonne cible 'employee_id').
```

- **Qui a fait la modification ?** L'API exécute, au début de chaque transaction d'écriture, `SELECT set_config('raynox.actor_user_id', '<uuid de l'utilisateur>', true)`. Le troisième argument `true` limite la valeur à la transaction en cours, comme `SET LOCAL`. Hors de l'application, `actor_user_id` vaut `NULL` et `db_role` indique le rôle PostgreSQL (par exemple le rôle d'administration de la console Neon) : **une modification manuelle se voit**.
- **`SECURITY DEFINER`** (*la fonction s'exécute avec les droits de son propriétaire, et non de celui qui déclenche*) avec un `search_path` fixé, pour éviter qu'un objet homonyme placé ailleurs soit utilisé à sa place. La fonction `audit_whitelist` (quelques lignes) ne recopie que les colonnes du tableau : jamais `password`, `last_login` ni aucune colonne qu'on ajouterait plus tard.
- **`UPDATE OF global_role, is_active`** : un `UPDATE` de `last_login` à chaque connexion ne crée pas d'événement.
- **Tests obligatoires** (pour L09) : chaque opération du tableau crée exactement un événement `DB.*` ; une modification faite avec le rôle de la console (préproduction) crée un événement avec `actor_user_id = NULL` ; `details` ne contient aucune autre clé que la liste blanche ; BK-06 vérifie que les trois déclencheurs existent dans la base restaurée.
- Même limite que pour `audit_event_guard` : `raynox_owner` peut désactiver un déclencheur. La comparaison du schéma après chaque migration (`strategie-protection-donnees.md` §9.1) le détecterait.

### 2.17 `deployment_marker` — garde-fou d'environnement

**Rôle.** Une ligne qui dit « cette base est la `production` » ou « la `staging` ». L'API la lit au démarrage et **refuse de démarrer** si elle ne correspond pas à sa propre variable d'environnement (L01 annexe A §6.1, point 2). C'est une protection simple contre T-22 et RB-08 : l'API de préproduction branchée par erreur sur la base de production, ou une sauvegarde de production restaurée au mauvais endroit.

| Colonne | Type | Commentaire |
|---|---|---|
| `singleton` | `boolean` PK, `DEFAULT true`, `CHECK (singleton)` | Garantit une seule ligne |
| `environment` | `text`, `CHECK (environment IN ('local','staging','production'))` | |

`raynox_app` : `SELECT` seulement. [Recommandation, à valider par Backend]

### 2.17 bis `api_idempotency` — mémoire des écritures déjà faites (v2)

**Rôle.** Quand le navigateur renvoie une écriture (réseau coupé, réveil du serveur, coupure du proxy à 26 s), le serveur doit reconnaître qu'il l'a **déjà faite** et renvoyer la même réponse, au lieu de la refaire ou de répondre par une erreur incompréhensible. Exemple : la déclaration d'une absence rejouée donnerait sinon 422 `ABSENCE_OVERLAP` (`contrats-api.md` §4.3). Cette table sert aux **créations** : absence, note, salarié, compte, rattachement, contrat, rayon. La sauvegarde et la publication gardent leurs propres mécanismes (`planning_week.last_save_key`, `planning_publication.idempotency_key`), déjà liés à leurs verrous.

| Colonne | Type | Null | Défaut | Commentaire |
|---|---|---|---|---|
| `user_id` | `uuid` | non | | FK → `app_user`, PK (1/2). Une clé n'est valable que pour son auteur. |
| `idempotency_key` | `uuid` | non | | PK (2/2). Clé choisie par le navigateur (en-tête `Idempotency-Key`). Elle s'appelle `key` dans `contrats-api.md` ; je la renomme pour éviter un nom de colonne qui ressemble à un mot SQL. |
| `endpoint` | `text` | non | | `CHECK (char_length(endpoint) BETWEEN 1 AND 100)`, par exemple `POST /absences` |
| `request_hash` | `text` | non | | Empreinte SHA-256 du corps normalisé, en hexadécimal : `CHECK (request_hash ~ '^[0-9a-f]{64}$')`. Même clé + autre corps → 422 `IDEMPOTENCY_KEY_REUSED`. |
| `status_code` | `smallint` | non | | `CHECK (status_code BETWEEN 200 AND 299)` : on ne mémorise que les **succès**, puisque la ligne est écrite dans la même transaction que l'écriture métier |
| `response_body` | `jsonb` | non | | Réponse à renvoyer à l'identique. `CHECK (pg_column_size(response_body) <= 16384)`. **Jamais de secret** : pour une création de compte, `temporaryPassword` est remplacé par `null` avant l'enregistrement (`contrats-api.md` §4.3). |
| `created_at` | `timestamptz` | non | `now()` | |

- **Clé primaire `(user_id, idempotency_key)`**. Index `(created_at)` pour la purge.
- **Même transaction que l'écriture métier** : si l'écriture échoue, la clé n'est pas consommée et un nouvel essai est possible.
- **Deux envois simultanés de la même clé** : le second `INSERT` attend que le premier se termine (verrou sur la valeur de clé primaire). Si le premier a validé, le second échoue sur la clé primaire ; le serveur relit alors la ligne et renvoie la réponse mémorisée. [Recommandation] `SET LOCAL lock_timeout = '5s'` au début de ces transactions : au-delà, 409 `IDEMPOTENCY_IN_PROGRESS`.
- **Purge à 24 h**, sans tâche planifiée (Render Free n'en propose pas [Hypothèse]) : l'API exécute, au plus une fois par heure par exemple, `DELETE FROM raynox.api_idempotency WHERE created_at < now() - interval '24 hours'`. `raynox_app` a donc aussi `DELETE` sur **cette** table, qui est technique. Repli : un job GitHub Actions quotidien (§7.1).
- Sensibilité **S2 à S3** : `response_body` peut contenir des données personnelles (identité, dates d'absence) pendant 24 h au plus. Point signalé à Cyber (§12.1). Exclue des vues `diag`.

### 2.17 ter `django_cache` — compteurs de limitation de débit (v3)

**Rôle.** La limitation de débit (refuser les tentatives de connexion répétées, plafonner les écritures) compte les requêtes dans le **cache de Django**. Les deux processus Gunicorn doivent partager les mêmes compteurs, sinon chacun compterait la moitié des essais. À 0 €, sans Redis, ce cache est **une table de la base** (`DatabaseCache`, `contrats-api.md`, tableau des couches) [Hypothèse : allauth s'appuie sur le cache Django ; à confirmer par Backend]. Signalé par l'Architecte (`revues/architecte.md` A-04).

| Colonne | Type | Commentaire |
|---|---|---|
| `cache_key` | `varchar(255)` PK | Clé du compteur |
| `value` | `text` | Valeur sérialisée par Django |
| `expires` | `timestamptz` | Expiration, indexée |

(Structure créée par la commande Django `createcachetable` [Hypothèse : à vérifier avec `createcachetable --dry-run`, qui affiche le SQL sans l'exécuter].)

- **Création** : `createcachetable` n'est **pas** une migration et exige des droits DDL. On reprend son SQL dans une migration `RunSQL`, appliquée par `raynox_owner`. L'API ne la crée **jamais**, puisqu'elle n'a pas le droit (RB-10).
- **Droits** : `raynox_app` a `SELECT, INSERT, UPDATE, DELETE`. Exclue des vues `diag` et des comptages de la sauvegarde (BK-02) : son contenu change en permanence.
- **Coordination avec la limitation par compte (Cyber, `revues/cybersecurite.md` API-2)** : tant que l'IP réelle du client n'est pas connue de façon fiable, la limite de connexion se compte **par compte** (identifiant saisi), et non par IP : sinon, un attaquant bloquerait tout le monde. **[Recommandation]** Les clés de cache ne doivent pas contenir l'identifiant ni l'IP **en clair** : on stocke une empreinte (par exemple `login:` + HMAC-SHA-256 de l'identifiant en minuscules, avec la clé secrète de Django). Un `SELECT` sur la table ne révèle ainsi ni qui a essayé, ni d'où. À valider par Backend (selon ce que permet allauth) et par Cyber. Aucun autre stockage n'est créé : pas de table « tentatives de connexion » séparée.
- **Purge** : courte durée, faite par l'API (règle unique, §7.1).
- Sensibilité **S2** si les clés sont des empreintes ; S3 sinon.

### 2.18 Récapitulatif des tables du MVP

| # | Table | Écrite par `raynox_app` | Remarque |
|---|---|---|---|
| 1 | `store` | `SELECT` | Une ligne, créée par migration de données |
| 2 | `department` | `SELECT, INSERT, UPDATE` | Pas de `DELETE` (désactivation) |
| 3 | `employee` | `SELECT, INSERT, UPDATE` | Pas de `DELETE` (désactivation, anonymisation) |
| 4 | `app_user` (+ boîte noire auth) | `SELECT, INSERT, UPDATE` | Pas de `DELETE` |
| 5 | `department_permission` | `SELECT, INSERT, UPDATE, DELETE` | Retrait d'un droit = suppression de la ligne |
| 6 | `employment_contract` | `SELECT, INSERT, UPDATE` | |
| 7 | `department_assignment` | `SELECT, INSERT, UPDATE, DELETE` | Un rattachement saisi par erreur peut être retiré (audité) |
| 8 | `planning_week` | `SELECT, INSERT, UPDATE` | |
| 9 | `shift_draft` | `SELECT, INSERT, UPDATE, DELETE` | Copie de travail |
| 10 | `planning_publication` | `SELECT, INSERT` | **Immuable** |
| 11 | `shift_published` | `SELECT, INSERT` | **Immuable** |
| 12 | `absence` | `SELECT, INSERT, UPDATE, DELETE` | Annulation d'une absence (« Annuler », L08 §9.5), auditée |
| 13 | `public_holiday` | `SELECT, INSERT, UPDATE, DELETE` | Données de référence |
| 14 | `day_note` | `SELECT, INSERT, UPDATE, DELETE` | |
| 15 | `business_setting` | `SELECT, UPDATE` | |
| 16 | `audit_event` | `SELECT, INSERT` | **Ajout seul** |
| 17 | `deployment_marker` | `SELECT` | |
| 18 | `day_note_published` (**v2**) | `SELECT, INSERT` | **Immuable** |
| 19 | `api_idempotency` (**v2**) | `SELECT, INSERT, DELETE` | `DELETE` pour la purge à 24 h ; pas d'`UPDATE` |
| 20 | `django_cache` (**v3**) | `SELECT, INSERT, UPDATE, DELETE` | Cache de Django (limitation de débit), créé par `RunSQL` |
| — | `planning_week` (**v2**) | — | Nouvelle colonne `notes_version` |
| — | Boîte noire allauth (**v2**) | DML | Ajout de `allauth.usersessions` (index des sessions) |

---

## 3. Représentation du temps

### 3.1 Les deux options

| | **(a) Date locale + heures locales** (« heure murale ») | **(b) Instants `timestamptz`** |
|---|---|---|
| Ce qu'on stocke | `work_date = 2026-10-24`, `start_time = 22:00`, `end_time = 06:00`, `ends_next_day = true` | `starts_at = 2026-10-24 20:00:00+00`, `ends_at = 2026-10-25 05:00:00+00` |
| Ce que lit le propriétaire dans la console SQL | **Exactement ce qui a été saisi** : 22:00 → 06:00 | Des heures en UTC (ou dans le fuseau de la session) : 20:00 → 05:00. **Source d'erreurs** pour un débutant (T-22). [Hypothèse : fuseau de session UTC par défaut chez Neon, non vérifié] |
| Regrouper par jour et par semaine (grille, publication par semaine) | Direct (`work_date`) | Conversion à chaque requête (`AT TIME ZONE 'Europe/Paris'`) |
| Durée réelle et repos lors d'un changement d'heure | **À calculer en Python** avec le fuseau (`zoneinfo`) | Simple soustraction |
| Changement futur des règles d'heure d'été (l'UE en débat) | **Insensible** : « 09:00 » reste 09:00 | Les instants déjà stockés afficheraient une heure de décalage |
| Dupliquer une semaine qui traverse un changement d'heure | Correct : on ajoute 7 jours à la date, l'heure reste 09:00 | Piège : ajouter « 7 × 24 h » décale d'une heure |
| Créneau passant minuit | `ends_next_day = true` | Naturel |
| Chevauchement en base | `tsrange` en heure murale (colonne générée) | `tstzrange` |
| Correspondance avec Django | `DateField` + `TimeField` + `BooleanField` : types natifs, aucune conversion implicite | `DateTimeField` avec `USE_TZ=True` : Django convertit en UTC à l'écriture, ce qui ajoute une couche implicite |

### 3.2 Recommandation

**[Recommandation] Option (a) : jour local + heures locales + indicateur « finit le lendemain ».** Le fuseau est porté **une seule fois** par `store.time_zone`. Les **horodatages techniques** (`created_at`, `published_at`, audit) restent en `timestamptz`, conformément au cadrage.

Justification :
1. Un planning est un **document d'heures murales** : le manager écrit « 22:00 → 06:00 », le salarié lit « 22:00 → 06:00 », le droit du travail raisonne en heures locales. La base stocke ce qui a été décidé, sans transformation.
2. Le propriétaire lira la base en apprenant le SQL : ce qu'il voit doit être ce qu'il a saisi.
3. La duplication de semaine (cahier §3.4) devient sûre par construction.
4. Le calcul des durées réelles doit de toute façon être fait par Python, **seul juge** du changement d'heure (L08 §15.2 ; L01 §8.2). L'option (b) ne supprime pas ce besoin pour l'affichage et la saisie.

**Désaccord signalé avec L01 v1** (annexe A §4, point 2), qui proposait de manipuler les créneaux en instants UTC. Ce choix n'était pas tranché (« format de stockage à décider par BDD + Backend »). Je propose l'inverse pour le **stockage**. Les **calculs** de durée et de repos se font bien en instants, mais en Python, après conversion.

### 3.3 Règles de calcul (à mettre dans `backend/planning/rules/` et dans les cas de test communs)

1. **Instant d'un horaire** = `datetime.combine(jour, heure, tzinfo=ZoneInfo("Europe/Paris"))`, avec `jour = work_date` pour le début et `work_date + ends_next_day` pour la fin.
2. **Durée réelle** = différence des deux instants **convertis en UTC**, en minutes entières.
   - **Piège Python [Vérifié]** : soustraire deux `datetime` qui ont **le même** `tzinfo` ignore les décalages horaires (« the tzinfo attributes are ignored… No time zone adjustments are done in this case »), https://docs.python.org/3/library/datetime.html (consulté le 2026-10-22). Il faut donc convertir avec `.astimezone(timezone.utc)` **avant** de soustraire. Ce piège donnerait 8 h au lieu de 9 h dans l'exemple ci-dessous : cas de test obligatoire.
3. **Heures qui n'existent pas ou qui existent deux fois.** La nuit du passage à l'heure d'été, 02:00–02:59 n'existe pas ; la nuit du passage à l'heure d'hiver, 02:00–02:59 existe deux fois. **[Recommandation]** l'API **refuse** (422, `TIME_NOT_UNIQUE_DST`) un début ou une fin dans cette heure-là, ces deux nuits seulement, avec un message clair. Pour un supermarché, c'est rarissime, et cela supprime toute ambiguïté. **[Décision à prendre par le propriétaire]** (sinon, il faut une règle d'interprétation par défaut).
4. **Durée maximale** : un créneau ne dure pas plus de 24 h (garanti par le `CHECK`). Toute limite plus fine (par exemple 10 h) est une **alerte** métier, pas une contrainte.

### 3.4 Exemples concrets

| Cas | Données stockées | Calcul Python | Résultat |
|---|---|---|---|
| **Créneau ordinaire** | `2026-10-27`, `09:00`, `12:30`, `false` | 12:30 − 09:00 | **210 min** |
| **Passe minuit** (inventaire) | `2026-11-05`, `22:00`, `02:00`, `true` | jeu. 22:00 → ven. 02:00 | **240 min**, affiché sur le jeudi avec « → 02:00 le lendemain » (L08 §16 q. 19) |
| **Nuit de 25 h** (heure d'hiver, dimanche 25 octobre 2026 : 03:00 → 02:00) | `2026-10-24` (samedi), `22:00`, `06:00`, `true` | 22:00 CEST (UTC+2) = 20:00 UTC ; 06:00 CET (UTC+1) = 05:00 UTC | **540 min = 9 h** réelles (8 h à l'horloge). `worked_minutes = 540` dans la publication. |
| **Nuit de 23 h** (heure d'été, dimanche 28 mars 2027 : 02:00 → 03:00) | `2027-03-27`, `22:00`, `06:00`, `true` | 22:00 CET = 21:00 UTC ; 06:00 CEST = 04:00 UTC | **420 min = 7 h** réelles |
| **Heure inexistante** | début `02:30` le 28 mars 2027 | — | Refus 422 (règle 3) |
| **Repos entre deux semaines** | Dim. `2026-11-01` 13:00–21:00 (planning W44) ; lun. `2026-11-02` 06:00–12:00 (planning W45) | 21:00 → 06:00 | **540 min = 9 h** < 660 → alerte « Repos 9 h avant lun. 2 » (L08 §6) |
| **Repos qui traverse le changement d'heure** | Sam. `2026-10-24` fin 21:00 ; dim. `2026-10-25` début 07:00 | 21:00 CEST = 19:00 UTC ; 07:00 CET = 06:00 UTC | **660 min = 11 h** réelles (10 h à l'horloge) → **pas d'alerte**. Un calcul à l'horloge aurait donné une fausse alerte. |
| **Pause** | Journée de 7 h (420 min) | 420 × 3 / 60 | 21 min (arrondi DM-7 non décidé) |

Vérifications de calendrier [Vérifié par calcul] : le 26 octobre 2026 est un lundi (semaine ISO 2026-W44, L08) ; le 25 octobre 2026 et le 28 mars 2027 sont les derniers dimanches de leur mois.

### 3.5 Côté base : la colonne générée `local_range`

```sql
local_range tsrange GENERATED ALWAYS AS (
  tsrange(work_date + start_time,
          (work_date + ends_next_day::int) + end_time,
          '[)')
) STORED
```

- `date + time` donne un `timestamp` (sans fuseau) ; `date + entier` ajoute des jours.
- Cette plage est en **heure murale**. Elle suffit pour **détecter un chevauchement**, mais **ne sert jamais à calculer une durée** (elle donnerait 8 h pour la nuit de 25 h). Les durées viennent de Python.
- PostgreSQL exige des fonctions `IMMUTABLE` (*qui donnent toujours le même résultat pour les mêmes entrées*) dans une colonne générée [Vérifié : documentation Django `GeneratedField`, https://docs.djangoproject.com/en/5.2/ref/models/fields/, consulté le 2026-10-22]. Les opérateurs utilisés ici le sont [Hypothèse forte, à confirmer par le premier `migrate` en local]. En Django : `GeneratedField(..., db_persist=True)` (PostgreSQL ne gère que les colonnes générées stockées dans cette version de Django [Vérifié, même page]).

---

## 4. Où un créneau « appartient »

### 4.1 La règle

**Un créneau appartient au planning du rayon où il est effectué**, renfort compris. Le renfort de Yasmine (Caisses) au rayon Fruits et légumes, jeudi 07:00–10:00, est une ligne de `shift_draft` dans le planning **F&L / W44**. Il est publié quand F&L publie, et il est modifiable par ceux qui ont `EDIT` sur F&L. Conformément à l'hypothèse de D-015, une personne qui a `EDIT` sur F&L peut y placer un salarié de n'importe quel rayon.

Conséquence : **le rayon d'un créneau est celui de son planning**, `planning_week.department_id`. (v3) `shift_draft.department_id` en est une copie **imposée par une clé étrangère composée** (§2.10.2) : la base refuse toute valeur différente, donc aucun désaccord n'est possible. L'API ne l'accepte jamais du client et la recopie depuis le planning (`contrats-api.md` §3.4.1 : « le rayon vient toujours de la base »).

### 4.2 Qui retrouve le créneau, et comment

**Le salarié** (« Mon planning »), toujours sur la **version publiée** de chaque rayon :

```sql
SELECT s.work_date, s.start_time, s.end_time, s.ends_next_day,
       s.department_id                    -- rayon où il travaille (F&L pour un renfort)
FROM raynox.v_current_published_shift s
WHERE s.employee_id = :moi
  AND s.work_date BETWEEN :lundi AND :lundi + 6
ORDER BY s.work_date, s.start_time;
```

**Son manager habituel** (personne qui a `READ` ou `EDIT` sur Caisses). La grille Caisses / W44 affiche :
1. les créneaux du planning Caisses (brouillon s'il a `EDIT`, publié sinon) ;
2. les **renforts sortants** : les créneaux, dans **d'autres** plannings, des salariés dont le rayon effectif est Caisses. Ils sont affichés en lecture seule, avec la mention « Renfort F&L ». **[Recommandation]** Pour un rayon sur lequel l'utilisateur n'a pas de droit, on ne lit que la **version publiée** : un brouillon d'un autre rayon reste invisible (T-03). Ce point est à confirmer dans L04.

```sql
-- Renforts sortants publiés des salariés « de » Caisses pour la semaine
SELECT s.*
FROM raynox.v_current_published_shift s
JOIN raynox.employee e ON e.id = s.employee_id
LEFT JOIN raynox.department_assignment a
       ON a.employee_id = e.id AND s.work_date BETWEEN a.start_date AND a.end_date
WHERE COALESCE(a.department_id, e.home_department_id) = :caisses
  AND s.department_id <> :caisses
  AND s.work_date BETWEEN :lundi AND :lundi + 6;
```

**Le manager du rayon d'accueil** (F&L) voit le renfort entrant **dans son propre planning**, puisque c'est son créneau.

**Les salariés affichés dans la grille d'un rayon R pour une semaine** = les salariés dont le rayon effectif est R au moins un jour de la semaine, plus ceux qui ont un créneau dans le planning de R (renforts entrants).

### 4.3 Détecter un salarié prévu à la même heure dans deux rayons

À chaque sauvegarde du planning P, l'API cherche les chevauchements entre les créneaux sauvegardés et **tous les autres plannings** (brouillons et dernières publications) :

```sql
SELECT mine.id AS my_shift_id, other.id AS other_shift_id,
       other_pw.department_id AS other_department_id
FROM raynox.shift_draft mine
JOIN raynox.shift_draft other
  ON other.employee_id = mine.employee_id
 AND other.planning_week_id <> mine.planning_week_id
 AND other.local_range && mine.local_range        -- utilise l'index GiST
JOIN raynox.planning_week other_pw ON other_pw.id = other.planning_week_id
WHERE mine.planning_week_id = :p;
-- Même requête contre v_current_published_shift pour les autres rayons déjà publiés.
```

Le résultat est une **alerte non bloquante** (`SHIFT_OVERLAP_OTHER_DEPARTMENT`), affichée aussi au moment de publier. **[À trancher avec Cyber, L04]** Que montre-t-on quand l'utilisateur n'a aucun droit sur l'autre rayon ? Proposition : « Déjà prévu dans un autre rayon de 07:00 à 10:00 », sans le nom du rayon s'il s'agit d'un brouillon.

Les plannings de la semaine précédente et de la semaine suivante (repos de 11 h entre semaines, L08 §15.1) se lisent par salarié avec l'index `(employee_id, work_date)`, indépendamment du rayon.

---

## 5. Rôles PostgreSQL et droits

Reprise de L05 §5.2, validée et précisée. Le principe : **être SUPER_ADMIN dans l'application ne donne aucun droit particulier dans la base**. L'application utilise toujours `raynox_app`.

### 5.1 Les rôles

| Rôle | Connexion | Usage | Droits |
|---|---|---|---|
| `raynox_owner` | `LOGIN`, mot de passe long, détenu **seulement** par le job de migration GitHub Actions (L01 §5.2) et par le propriétaire en urgence | Migrations, purge, anonymisation | Propriétaire du schéma `raynox`, des tables et des vues. **Pas** superutilisateur, **pas** `CREATEROLE`. |
| `raynox_app` | `LOGIN`, utilisé par l'API (Render) | Fonctionnement normal | DML limité table par table (§2.18). **Aucun DDL**, aucun `TRUNCATE`, aucune propriété d'objet. |
| `raynox_readonly` | `LOGIN`, utilisé par le propriétaire au quotidien | Diagnostics | `SELECT` sur les **vues** du schéma `diag` uniquement. Aucune table directe. |
| `raynox_backup` | `LOGIN`, utilisé par le job de sauvegarde | `pg_dump` | `SELECT` sur toutes les tables et séquences (y compris l'authentification). Aucune écriture. |
| Rôle d'administration du fournisseur (créé par Neon à la création du projet, membre de `neon_superuser`) | Console Neon | **Uniquement** l'amorçage : créer les quatre rôles, le schéma, l'extension `btree_gist` | Ne doit jamais aller dans une variable d'environnement de l'API. |

### 5.2 Script d'amorçage illustratif

À exécuter **une fois par projet Neon** (production, préproduction) avec le rôle d'administration. Il sera rangé dans `backend/db/roles/` (L01 §5.2). Les mots de passe ne sont **jamais** écrits dans le fichier : ils sont générés et saisis au moment de l'exécution.

```sql
-- 1. Rôles (mots de passe définis ensuite avec \password, jamais dans le fichier)
CREATE ROLE raynox_owner    LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE raynox_app      LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS CONNECTION LIMIT 10;
CREATE ROLE raynox_readonly LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS CONNECTION LIMIT 3;
CREATE ROLE raynox_backup   LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS CONNECTION LIMIT 2;

-- Garde-fous de durée pour l'API : une requête bloquée échoue au lieu de tout figer
ALTER ROLE raynox_app SET statement_timeout = '10s';
ALTER ROLE raynox_app SET idle_in_transaction_session_timeout = '30s';

-- v3 : schéma par défaut fixé sur les rôles (et non dans la chaîne de connexion)
ALTER ROLE raynox_owner    SET search_path = raynox;
ALTER ROLE raynox_app      SET search_path = raynox;
ALTER ROLE raynox_backup   SET search_path = raynox;
ALTER ROLE raynox_readonly SET search_path = diag;

-- 2. Personne n'utilise le schéma public
REVOKE ALL ON SCHEMA public FROM PUBLIC;

-- 3. Schémas
CREATE SCHEMA raynox AUTHORIZATION raynox_owner;
CREATE SCHEMA diag   AUTHORIZATION raynox_owner;
REVOKE ALL ON SCHEMA raynox, diag FROM PUBLIC;
GRANT USAGE ON SCHEMA raynox TO raynox_app, raynox_backup;
GRANT USAGE ON SCHEMA diag   TO raynox_readonly, raynox_backup;

-- 4. Extension nécessaire aux contraintes d'exclusion (une fois, rôle d'administration)
CREATE EXTENSION IF NOT EXISTS btree_gist SCHEMA raynox;

-- 5. Sauvegarde : lecture de tout ce que raynox_owner créera à l'avenir
ALTER DEFAULT PRIVILEGES FOR ROLE raynox_owner IN SCHEMA raynox, diag
  GRANT SELECT ON TABLES TO raynox_backup;
ALTER DEFAULT PRIVILEGES FOR ROLE raynox_owner IN SCHEMA raynox
  GRANT SELECT ON SEQUENCES TO raynox_backup;
```

**Droits de `raynox_app`, table par table**, accordés dans la migration qui crée chaque table (`RunSQL`). [Recommandation] On **n'utilise pas** de droits par défaut pour `raynox_app` : sinon, une nouvelle table immuable recevrait `UPDATE`/`DELETE` sans que personne s'en aperçoive.

```sql
GRANT SELECT, INSERT, UPDATE         ON raynox.planning_week        TO raynox_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON raynox.shift_draft          TO raynox_app;
GRANT SELECT, INSERT                 ON raynox.planning_publication TO raynox_app;
GRANT SELECT, INSERT                 ON raynox.shift_published      TO raynox_app;
GRANT SELECT, INSERT                 ON raynox.audit_event          TO raynox_app;
GRANT USAGE                          ON SEQUENCE raynox.audit_event_id_seq TO raynox_app;
GRANT SELECT, INSERT                 ON raynox.day_note_published   TO raynox_app;   -- v2, immuable
GRANT SELECT, INSERT, DELETE         ON raynox.api_idempotency      TO raynox_app;   -- v2, DELETE = purge 24 h
GRANT SELECT, INSERT, UPDATE, DELETE ON raynox.django_cache         TO raynox_app;   -- v3, limitation de débit
-- v3 : DELETE explicite pour la purge de famille A par l'API (§7.1)
GRANT SELECT, INSERT, UPDATE, DELETE ON raynox.django_session       TO raynox_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON raynox.usersessions_usersession TO raynox_app;  -- nom indicatif
REVOKE UPDATE, DELETE, TRUNCATE      ON raynox.audit_event, raynox.shift_published,
                                        raynox.planning_publication, raynox.day_note_published FROM raynox_app;
-- Tables Django : sessions, usersessions (v2) et tables allauth en DML, django_migrations en lecture.
GRANT SELECT ON raynox.django_migrations TO raynox_app;
```

**[Recommandation] Test automatique des droits** (QA + BDD) : en CI, une requête sur `information_schema.role_table_grants` compare les droits réels de `raynox_app` au tableau du §2.18 et échoue au moindre écart. Un second test se connecte en `raynox_app` et vérifie qu'un `CREATE TABLE`, un `UPDATE raynox.audit_event` et un `DELETE FROM raynox.shift_published` sont **refusés** (prototype L01 §17, point 6).

### 5.3 RLS (filtrage par ligne) : position BDD

L11 §C note un désaccord entre l'Architecte (RLS seulement sur les tables sensibles) et Cyber (partout si possible). **[Recommandation BDD] Pas de RLS au MVP.** Raisons :
- un seul rôle applicatif, qui sert tous les utilisateurs : la RLS exigerait de transmettre l'identité de l'utilisateur à chaque transaction (`set_config('app.user_id', …, true)`) et de **réécrire en SQL** toute la matrice L04, déjà codée en Python. Ce serait deux implémentations à garder identiques ;
- les deux risques majeurs sont déjà traités **structurellement** : brouillon et publié dans des tables séparées (T-03) ; plus aucun motif médical (T-04, D-012) ;
- elle compliquerait fortement l'apprentissage du propriétaire, pour environ 3 utilisateurs.

**Désaccord assumé avec la position Cyber**, à trancher par Cyber puis par le propriétaire. Je propose de réévaluer la question avant tout élargissement au-delà de l'alpha. Si la RLS est retenue, la première table candidate serait `shift_draft` (les salariés n'y ont jamais accès).

### 5.4 Vues de diagnostic (`raynox_readonly`), sans données d'authentification

Le propriétaire consulte la base au quotidien **avec ce rôle**, jamais avec `raynox_owner` (T-22). Les vues appartiennent à `raynox_owner`. Une vue PostgreSQL s'exécute par défaut **avec les droits de son propriétaire**, ce qui permet de ne donner accès qu'à la vue, pas aux tables.

```sql
CREATE VIEW diag.v_planning_status AS
SELECT d.name AS department, pw.week_start, pw.draft_version, pw.notes_version, pw.draft_updated_at,
       p.publication_number AS last_publication, p.published_at,
       p.source_draft_version, p.source_notes_version, p.shift_count, p.total_worked_minutes
FROM raynox.planning_week pw
JOIN raynox.department d ON d.id = pw.department_id
LEFT JOIN LATERAL (
  SELECT * FROM raynox.planning_publication x
  WHERE x.planning_week_id = pw.id ORDER BY x.publication_number DESC LIMIT 1
) p ON true;

CREATE VIEW diag.v_accounts AS              -- AUCUNE empreinte, AUCUN e-mail, AUCUN secret MFA
SELECT u.id, u.global_role, u.is_active, u.last_login, u.employee_id,
       (SELECT count(*) FROM raynox.department_permission dp WHERE dp.user_id = u.id) AS permission_count
FROM raynox.app_user u;

CREATE VIEW diag.v_table_sizes AS
SELECT relname AS table_name, n_live_tup AS approx_rows
FROM pg_stat_user_tables WHERE schemaname = 'raynox';

CREATE VIEW diag.v_audit_recent AS          -- sans details ni IP
SELECT occurred_at, event_type, outcome, target_type
FROM raynox.audit_event WHERE occurred_at > now() - interval '30 days';

GRANT SELECT ON ALL TABLES IN SCHEMA diag TO raynox_readonly;
```

Volontairement absents : contrats, absences, notes, noms des salariés (le diagnostic travaille sur des identifiants et des comptes), toutes les tables d'authentification. [À valider par Cyber] Faut-il une vue `diag.v_employees` avec les noms, pour aider le propriétaire à diagnostiquer ?

### 5.5 Ce qu'un forfait gratuit peut empêcher

| Point | Neon Free | Supabase Free (secours) |
|---|---|---|
| Créer des rôles en SQL | **Oui** : un rôle créé en SQL n'est pas membre de `neon_superuser` et ne reçoit que les droits de base [Vérifié : https://neon.com/docs/manage/roles, 2026-10-22] | Oui [Vérifié par l'Architecte, L02 §2.2] |
| `btree_gist` | **Disponible** sur PostgreSQL 14 à 18 [Vérifié : https://neon.com/docs/extensions/pg-extensions, 2026-10-22]. C'est une extension « *trusted* », installable par un non-superutilisateur qui a le droit `CREATE` sur la base [Vérifié : https://www.postgresql.org/docs/current/btree-gist.html, 2026-10-22]. Rôle autorisé chez Neon : **non précisé** par la page → l'installer avec le rôle d'administration [Non vérifié] | [Non vérifié] |
| `CONNECTION LIMIT`, `ALTER ROLE … SET statement_timeout` | [Non vérifié] : test du prototype | [Non vérifié] |
| `ALTER DEFAULT PRIVILEGES FOR ROLE raynox_owner` exécuté par le rôle d'administration | Exige d'être membre de `raynox_owner` ou d'avoir `CREATEROLE` [Hypothèse] ; sinon, l'exécuter connecté en `raynox_owner` | Idem |
| Rôle prédéfini `pg_read_all_data` pour `raynox_backup` | Plus simple, mais l'attribution exige un rôle privilégié [Non vérifié] → `GRANT SELECT` explicites (ci-dessus) | Idem |
| Rôles inclus dans `pg_dump` | **Non** : les rôles appartiennent au serveur, pas à la base → ils sont recréés par le script d'amorçage avant une restauration | Idem |

---

## 6. Brouillon et publication : les transactions

Toutes les opérations ci-dessous se déroulent **dans une transaction** (`BEGIN` … `COMMIT`), en niveau d'isolation par défaut de PostgreSQL (`READ COMMITTED`). Le verrou de la ligne `planning_week` suffit à mettre en file les écritures concurrentes sur un même planning. En Django : `transaction.atomic()`.

### 6.1 « Sauvegarder » (un lot de modifications, L08 §15.3)

Entrée : `planning_week` (rayon + semaine), `expected_version`, `save_key` (clé d'idempotence), et la liste des créneaux créés, modifiés et supprimés.

```sql
BEGIN;

-- 0. Créer l'enveloppe si c'est la toute première sauvegarde de cette semaine
INSERT INTO raynox.planning_week (department_id, week_start)
VALUES (:rayon, :lundi)
ON CONFLICT (department_id, week_start) DO NOTHING;

-- 1. Prendre la version ET le verrou en une seule instruction
UPDATE raynox.planning_week
   SET draft_version = draft_version + 1,
       draft_updated_at = now(), draft_updated_by = :user, last_save_key = :save_key
 WHERE department_id = :rayon AND week_start = :lundi
   AND draft_version = :expected_version
RETURNING id, draft_version;
-- 0 ligne renvoyée → quelqu'un a sauvegardé entre-temps → ROLLBACK, réponse 409 VERSION_CONFLICT
-- (sauf si last_save_key = :save_key et draft_version = :expected_version + 1 :
--  c'est une répétition de la même sauvegarde → renvoyer l'état courant, statut 200)

-- 2. Appliquer le lot (suppressions, puis modifications, puis créations)
DELETE FROM raynox.shift_draft WHERE planning_week_id = :id AND id = ANY(:ids_supprimes);
UPDATE raynox.shift_draft SET ... WHERE planning_week_id = :id AND id = :shift_id;   -- pour chaque créneau modifié
INSERT INTO raynox.shift_draft (...) VALUES (...);                                    -- pour chaque créneau créé
-- Le filtre « planning_week_id = :id » empêche de toucher un créneau d'un autre planning (IDOR, T-02).

COMMIT;  -- les contraintes différées (chevauchement) sont vérifiées ici ; échec → tout est annulé
```

Après le `COMMIT`, l'API recalcule durées, pauses et alertes (y compris entre rayons, §4.3, et entre semaines), puis renvoie la nouvelle version, les UUID des créneaux créés et les alertes. Une sauvegarde **sans modification** ne doit pas augmenter la version : l'API répond directement.

**Conflit (409).** L'API renvoie la version actuelle et le brouillon actuel. Le **client** compare avec l'état qu'il avait chargé pour lister « les modifications de Marc touchent : Théo Bellanger (mar.) » (L08 §5.4). Cela ne demande aucune table d'historique. La politique « Écraser » (DM-10) n'a besoin d'aucun support particulier en base : ce serait une sauvegarde avec la version actuelle.

**Transfert vers un autre rayon (v2, `contrats-api.md` §3.4).** Un « transfert » supprime le créneau du brouillon de R et le **recrée** dans le brouillon de R2, même semaine, avec un **nouvel identifiant** (le rayon d'un créneau est celui de son planning, §4.1). Aucune modification du schéma n'est nécessaire. Les deux lignes `planning_week` sont verrouillées **dans l'ordre de leurs identifiants**, pour éviter un interblocage (*deadlock* : deux transactions qui s'attendent mutuellement), et les deux `draft_version` augmentent. Conséquence acceptée : dans R2, le créneau apparaît comme nouveau, sans lien avec son ancien `source_shift_id`.

**Écriture d'une note de rayon (v2).** Dans une transaction : `INSERT … ON CONFLICT DO NOTHING` sur `planning_week` (rayon, lundi de `note_date`), puis `UPDATE planning_week SET notes_version = notes_version + 1 WHERE …` (verrou), puis l'écriture dans `day_note`, puis l'audit. La réponse renvoie la nouvelle `notes_version`, pour que l'état affiché passe à « modifications non publiées ».

### 6.2 « Publier »

**(v2) La publication est une requête distincte de la sauvegarde** (`contrats-api.md` §3.5, condition C6 de L04). Elle publie **le dernier brouillon sauvegardé, et rien d'autre**. Pour l'utilisateur, il n'y a qu'un bouton : si l'écran contient des modifications non sauvegardées, l'interface appelle d'abord la sauvegarde (§6.1), affiche le récapitulatif à partir de la réponse recalculée par le serveur, puis publie. La v1 faisait les deux dans une seule transaction ; ce n'est plus le cas.

Pourquoi c'est mieux, aussi côté base : chaque transaction est plus courte (deux requêtes bien en dessous des 26 s du proxy) ; le récapitulatif porte sur une version **déjà enregistrée et recalculée** ; chaque étape a sa propre clé d'idempotence. On ne perd aucune garantie : la publication vérifie `expected_draft_version` sous verrou, donc si un autre éditeur a sauvegardé entre les deux requêtes, elle répond 409 et ne publie pas une version que l'utilisateur n'a pas vue.

Entrée : `planning_week` (rayon + semaine), `expected_draft_version`, `pub_key` (clé d'idempotence).

```sql
BEGIN;
-- 1. Idempotence : cette clé a-t-elle déjà publié ?
SELECT id, planning_week_id FROM raynox.planning_publication WHERE idempotency_key = :pub_key;
-- trouvée pour ce planning → ROLLBACK, renvoyer cette publication (200, "replayed")
-- trouvée pour un autre planning → 422 IDEMPOTENCY_KEY_REUSED

-- 2. Verrouiller et vérifier la version
SELECT id, draft_version, notes_version FROM raynox.planning_week
 WHERE department_id = :rayon AND week_start = :lundi
 FOR UPDATE;
-- aucune ligne → 422 NOTHING_TO_PUBLISH ; draft_version <> :expected_draft_version → 409 VERSION_CONFLICT

-- 3. Rien de nouveau ? (dernière publication : mêmes draft_version ET notes_version)
--    → renvoyer la publication existante (200, "alreadyPublished"), sans rien créer

-- 4. Figer
INSERT INTO raynox.planning_publication
  (planning_week_id, publication_number, source_draft_version, source_notes_version, published_by,
   idempotency_key, rules_snapshot, shift_count, total_worked_minutes)
SELECT :id, COALESCE(max(publication_number), 0) + 1, :draft_version, :notes_version, :user,
       :pub_key, :rules_json, :n, :total
FROM raynox.planning_publication WHERE planning_week_id = :id
RETURNING id;

INSERT INTO raynox.shift_published
  (publication_id, source_shift_id, employee_id, work_date,
   start_time, end_time, ends_next_day, worked_minutes)
SELECT :publication_id, d.id, d.employee_id, d.work_date,
       d.start_time, d.end_time, d.ends_next_day, :worked_minutes_calculees_par_python
FROM raynox.shift_draft d WHERE d.planning_week_id = :id;

INSERT INTO raynox.day_note_published (publication_id, source_note_id, department_id, note_date, body)
SELECT :publication_id, n.id, n.department_id, n.note_date, n.body
FROM raynox.day_note n
WHERE (n.department_id = :rayon OR n.department_id IS NULL)   -- v3 : notes du rayon + du magasin
  AND n.note_date BETWEEN :lundi AND :lundi + 6;

INSERT INTO raynox.audit_event (actor_user_id, event_type, target_type, target_id, outcome, details)
VALUES (:user, 'PLANNING.PUBLISH', 'planning_week', :id, 'SUCCESS',
        jsonb_build_object('publication_number', :n, 'draft_version', :draft_version,
                           'notes_version', :notes_version));
COMMIT;
```

- Une publication peut être déclenchée **seulement par un changement de notes** (même `draft_version`, `notes_version` plus grand) : c'est voulu.
- Les salariés voient la nouvelle version **à l'instant du `COMMIT`**, et jamais une version à moitié copiée.
- Le **brouillon reste en place** après publication : c'est lui qu'on continue de modifier (D-009).
- `worked_minutes` est calculé par Python **avant** l'insertion (une valeur par créneau). Le `SELECT … FROM shift_draft` ci-dessus est simplifié.
- Les verrous rendent le calcul `max + 1` sûr : deux publications du même planning ne peuvent pas s'exécuter en même temps, et la contrainte `UNIQUE (planning_week_id, publication_number)` sert de filet.

### 6.3 « Dupliquer une semaine »

Entrée : planning source (rayon R, semaine S), semaine cible C, `expected_version` de la cible si elle existe déjà.

```sql
BEGIN;
INSERT INTO raynox.planning_week (department_id, week_start) VALUES (:R, :C) ON CONFLICT DO NOTHING;
UPDATE raynox.planning_week SET draft_version = draft_version + 1, ...
 WHERE department_id = :R AND week_start = :C AND draft_version = :expected_version_cible
RETURNING id;                                         -- 0 ligne → 409

-- Cible non vide ? → refuser (422 TARGET_NOT_EMPTY), sauf option explicite « remplacer »
-- qui supprime d'abord les créneaux du brouillon cible.

INSERT INTO raynox.shift_draft
  (planning_week_id, department_id, week_start, employee_id, work_date, start_time, end_time, ends_next_day)
SELECT :cible_id, :R, :C, d.employee_id,
       d.work_date + (:C - :S),                       -- même jour de la semaine, 7 × n jours plus tard
       d.start_time, d.end_time, d.ends_next_day       -- mêmes heures murales, même si l'heure change
FROM raynox.shift_draft d
JOIN raynox.planning_week src ON src.id = d.planning_week_id
JOIN raynox.employee e ON e.id = d.employee_id
WHERE src.department_id = :R AND src.week_start = :S
  AND e.is_active;                                     -- pas de salarié parti
-- + audit PLANNING.DUPLICATE
COMMIT;
```

- La duplication copie le **brouillon** de la source [Recommandation, à confirmer] : c'est ce que voit le manager, qui a le droit d'édition.
- Les créneaux copiés un jour de **congé**, un **jour férié** ou à une **heure qui n'existe pas** (changement d'heure, §3.3) ne sont pas filtrés en silence : ils sont soit refusés en bloc avec la liste des cas, soit copiés avec des alertes. [Décision à prendre par le propriétaire] Je recommande de les copier avec des alertes, sauf l'heure inexistante, qui doit être refusée.
- La cible reste un **brouillon** : rien n'est publié.

---

## 7. Conservation, purge et anonymisation

> Les durées ci-dessous sont des **pistes**. Elles doivent être validées par un juriste ou un DPO (DJ-1, L05 §7). Le référentiel CNIL des durées de conservation RH (avril 2026) n'a pas encore été lu en détail [Non vérifié].

### 7.1 Durées proposées

| Données | Piste de durée | Justification provisoire | Mécanisme |
|---|---|---|---|
| `shift_draft` des semaines passées | Purge **8 semaines** après la fin de la semaine | Un brouillon n'a plus de valeur après la publication ; la publication fait foi | Script mensuel `raynox_owner` |
| `planning_publication` + `shift_published` | **Toutes** les publications pendant 3 mois ; ensuite **la dernière** de chaque semaine, pendant la durée légale de preuve du temps de travail | Litiges sur un changement (T-26) ; obligation de tenir à disposition les documents de décompte du temps de travail [Non vérifié : une durée d'un an est souvent citée, Code du travail art. D3171-16, à confirmer par le juriste] | Script |
| `absence` | Même durée que les plannings publiés [Hypothèse] | Liée à la paie et au décompte | Script |
| `employment_contract` | Durée du contrat + délai à fixer [Juriste] | | Anonymisation |
| `audit_event` | **12 mois** glissants | L05 §6.3 (recommandation CNIL : 6 mois à 1 an) | Script quotidien ou mensuel |
| `day_note` | 12 mois [Hypothèse] | Contexte opérationnel seulement | Script |
| `day_note_published` (v2) | Même durée que `day_note` (12 mois) [Hypothèse] | Une note publiée ne doit pas survivre à sa source | Même script de purge, avec `raynox_owner` |
| `api_idempotency` (v2) | **24 h** | Ne sert qu'aux réessais immédiats | Purge par l'API (`DELETE` sur les lignes de plus de 24 h, §2.17 bis) |
| Sessions (`django_session`, `usersessions`) | Expiration de la session | Ne servent plus une fois expirées | **Purge par l'API** (v3, règle unique ci-dessous) |
| `django_cache` (v3) | Expiration de chaque entrée | Compteurs de limitation de débit | **Purge par l'API** (règle unique) ; Django supprime aussi des entrées expirées quand la table grossit [Hypothèse] |
| Sauvegardes | 30 jours (L02 §5.2) | Une donnée purgée subsiste dans les sauvegardes jusqu'à leur expiration (à inscrire au registre) | Rétention GitHub |

**Règle unique de purge (v3, `revues/architecte.md` A-06).** Il y a deux familles, et deux seulement :

| Famille | Tables | Qui purge | Quand | Rôle |
|---|---|---|---|---|
| **A. Données techniques de courte durée** | `api_idempotency` (> 24 h), sessions expirées (`django_session` + `usersessions`), entrées expirées de `django_cache` | **L'API elle-même** : une seule fonction de purge, avec des requêtes écrites en dur et sans paramètre venant de l'utilisateur | **Au plus une fois par heure**, déclenchée par une requête ordinaire (pas de tâche planifiée : Render Free n'en a pas [Hypothèse]) | `raynox_app` (`DELETE` déjà accordé sur ces tables techniques) |
| **B. Données de rétention longue** | `audit_event` (12 mois), `shift_draft` (8 semaines), anciennes publications (`shift_published`, `day_note_published`, puis `planning_publication`), `absence`, `day_note`, anonymisations | **Job GitHub Actions mensuel** | Après la sauvegarde du jour | `raynox_owner` |

- Famille A : aucun secret de plus confié à GitHub, et aucun événement d'audit, car ce ne sont pas des données métier. Si l'API dort longtemps, ces lignes attendent simplement son réveil, sans enjeu.
- Famille B : des **scripts SQL relus**, testés d'abord en préproduction, lancés **après** une sauvegarde. Ils suppriment les enfants avant les parents (pas de `CASCADE`, §2.0). Chaque purge écrit un événement d'audit (nombre de lignes, jamais leur contenu).
- `contrats-api.md` §4.3, qui parle encore d'une « tâche planifiée », est à aligner sur cette règle (Backend).

### 7.2 Départ d'un salarié

1. Fin du contrat : `valid_to` renseigné.
2. **Désactivation** : `employee.is_active = false`, `app_user.is_active = false`, **toutes les sessions révoquées** (T-19).
3. Les données restent intactes pendant les durées du §7.1. Elles restent visibles dans les plannings passés.
4. [Recommandation] Vue de contrôle `diag.v_active_accounts_without_contract` (comptes actifs dont le salarié n'a plus de contrat en cours), revue chaque trimestre (T-19).

### 7.3 Anonymisation (à l'échéance, ou sur demande légitime)

Le salarié n'est **pas supprimé** : ses heures restent dans les publications pour les totaux historiques, si c'est légitime. On efface ce qui l'identifie.

```sql
BEGIN;
UPDATE raynox.employee
   SET first_name = 'Salarié', last_name = 'anonymisé n° ' || left(id::text, 8),
       anonymized_at = now()
 WHERE id = :e AND NOT is_active;
DELETE FROM raynox.employment_contract WHERE employee_id = :e;     -- si la durée est échue
-- Compte : rompre le lien puis neutraliser (identifiant aléatoire, mot de passe inutilisable,
-- suppression de ses e-mails et facteurs MFA dans les tables allauth, via le code Django).
-- v3 (revue Cyber BDD-2) : supprimer ses sessions AVANT de rompre le lien (noms de tables indicatifs, §2.5).
DELETE FROM raynox.django_session
 WHERE session_key IN (SELECT us.session_key FROM raynox.usersessions_usersession us
                       JOIN raynox.app_user u ON u.id = us.user_id WHERE u.employee_id = :e);
DELETE FROM raynox.usersessions_usersession
 WHERE user_id IN (SELECT id FROM raynox.app_user WHERE employee_id = :e);
UPDATE raynox.app_user SET employee_id = NULL, is_active = false WHERE employee_id = :e;
-- v3 : les réponses mémorisées peuvent citer ce salarié ; on ne sait pas les cibler (jsonb),
-- donc on vide la table entière : elle ne sert qu'aux réessais des dernières 24 h (§2.17 bis).
DELETE FROM raynox.api_idempotency;
INSERT INTO raynox.audit_event (event_type, target_type, target_id, outcome)
VALUES ('EMPLOYEE.ANONYMIZE', 'employee', :e, 'SUCCESS');
COMMIT;
```

- L'audit ne contient que des UUID : il n'y a rien à y réécrire.
- **Limite** : un planning publié reste lisible par jour et par rayon. Dans un très petit rayon, un salarié anonymisé peut rester reconnaissable. À signaler au juriste.
- Le droit d'accès (export des données d'un salarié, L05 §7) est une requête de lecture, sans table supplémentaire.

---

## 8. Sauvegarde et restauration (principes côté base)

La stratégie complète sera rédigée avec Cyber (`strategie-protection-donnees.md`). Le montage GitHub Actions est décrit dans L02 §5. Côté base :

1. **`pg_dump -Fc`** (format « custom », compressé, restaurable table par table) avec `raynox_backup`, en TLS. La sauvegarde contient **tout**, y compris les empreintes de mots de passe et les secrets MFA : **chiffrement obligatoire**.
   - **(v3, réponse à L09 BK-02) Comptages dans le même instantané que la sauvegarde.** Une première connexion ouvre `BEGIN ISOLATION LEVEL REPEATABLE READ;`, puis `SELECT pg_export_snapshot();`, compte les lignes de chaque table, **et reste ouverte** pendant que `pg_dump --snapshot=<identifiant>` s'exécute. Les comptages et la sauvegarde voient alors exactement les mêmes données, même si l'API écrit pendant ce temps. Les deux opérations doivent passer par la connexion **directe**, pas par un pooler [Hypothèse : à tester au prototype sur Neon].
   - **(v3, réponse à L09 BK-08) Seuils de taille.** Minimum = taille d'une sauvegarde de la base **vide après migrations** (mesurée une fois, notée dans le script) ; échec si la sauvegarde pèse moins de 50 % de la précédente **et** si les comptages ont aussi baissé. Une purge mensuelle légitime fait baisser la taille, mais pas de moitié à l'échelle de l'alpha [Hypothèse].
2. **Les rôles ne sont pas dans la sauvegarde** (§5.5). La restauration commence par le script d'amorçage (§5.2), puis lance `pg_restore --no-owner --role=raynox_owner`, puis rejoue les `GRANT`.
3. **Même version majeure de PostgreSQL** partout : local, préproduction, production et conteneur de test de restauration (L02 §5.4). [Recommandation] Fixer PostgreSQL **17 ou 18** dès la phase 1, selon ce que Neon propose par défaut, et ne plus en changer sans migration planifiée. Neon propose les versions 14 à 18 [Vérifié : page des extensions Neon, 2026-10-22].
4. **Test de restauration automatique** à chaque sauvegarde, dans une base jetable, avec contrôles **sans afficher de données** :
   - nombre de lignes par table (comparé au comptage pris pendant la sauvegarde) ;
   - pour chaque `planning_publication` récente : `count(*)` et `sum(worked_minutes)` de `shift_published` égaux à `shift_count` et `total_worked_minutes` (c'est pourquoi ces totaux sont figés) ;
   - dernière migration appliquée (`django_migrations`) ;
   - `deployment_marker` = `production`, et **l'API ne doit jamais démarrer sur une copie restaurée en local** avec ce marqueur.
5. **Avant chaque migration** : sauvegarde manuelle + instantané Neon (L02 §5.4, point 7).
6. **Jamais de restauration de la production vers la préproduction ou le poste local** sans anonymisation (exigence n° 8).

---

## 9. Hors MVP : ce qu'on ne crée pas tout de suite

| Ne pas créer maintenant | Pourquoi | Ce qui garde la porte ouverte |
|---|---|---|
| Historique fin « qui a déplacé quel créneau » (`shift_change_log`) | Différé (cahier §4) | Les publications successives et l'audit |
| Notes sur un créneau précis | Décision ouverte (L08 q. 18) | `day_note` peut recevoir une colonne `shift_id` plus tard |
| Absences en demi-journée | Non décidé | Ajout de colonnes `start_half` / `end_half` |
| Types d'absence configurables (table `absence_type`) | D-012 fixe deux catégories | `CHECK` élargissable |
| Type de contrat, contrats modulés | Non demandé ; minimisation | Colonne à ajouter |
| Exceptions au repos de 11 h | Cahier §3.9 non décidé | Nouvelles colonnes dans `business_setting` + `rules_version`. (v2) La règle de pause (`break_rule`) et la tolérance d'écart au contrat sont maintenant **dans** le MVP, avec des valeurs par défaut (§2.14). |
| Historique des paramètres (`business_setting_history`) | `rules_snapshot` de chaque publication suffit au MVP | — |
| Modèles de journées, charge selon livraisons, import Excel | Différés (cahier §4) | — |
| File d'envoi de notifications (`outbox`) | Pas d'e-mail à 0 € (L01 §14) | — |
| Tâches d'export PDF/Excel (`export_job`) | Différé | Un export lit `v_current_published_shift` |
| Colonne `day_note.audience` (note réservée aux éditeurs) | (v3) Retirée : aucune règle dans L04, aucun écran (§2.13) | Ajout d'une colonne avec `db_default='ALL'` |
| ~~Table générique d'idempotence~~ | **(v2) Retirée de cette liste** : `api_idempotency` entre dans le MVP (§2.17 bis, §11) | — |
| Copie des absences dans la publication (`absence_published`) | Utile seulement si le propriétaire veut que les absences suivent strictement D-009 (L04 Q-09, §10.1) | Même modèle que `day_note_published` |
| Dépublication | Non demandée | Une colonne `withdrawn_at` sur `planning_publication` |
| RLS | §5.3 | — |
| Second SUPER_ADMIN / compte de secours | DS-6 ouvert | Suppression de l'index unique |
| Plusieurs magasins (interface) | Évolution | `store_id` est déjà là |

---

## 10. Questions ouvertes

### 10.1 Pour le propriétaire

1. **DM-6 (chevauchement)** : refuser à la sauvegarde **dans un même rayon** (recommandé), avec une simple alerte entre deux rayons ?
2. **Changement d'heure** : refuser un début ou une fin entre 02:00 et 02:59 les deux nuits concernées (recommandé) ?
3. **Créneaux passant minuit** : les autoriser (le schéma le permet) ?
4. **Un seul SUPER_ADMIN** garanti par la base, ou prévoir un compte de secours (DS-6) ?
5. **Absences** : visibles dès leur enregistrement (recommandé), ou seulement à la publication ?
6. **Lecture** sur un rayon : la version publiée seulement (hypothèse), ou aussi le brouillon ?
7. Pendant un **rattachement temporaire**, le manager du rayon habituel garde-t-il la lecture sur ce salarié ?
8. **Duplication** : copier le brouillon de la semaine source (recommandé) ? Que faire si la semaine cible n'est pas vide ?
9. ~~**Notes** : visibles des seuls éditeurs, ou de tous ceux qui ont accès au rayon ?~~ (v3) Tranché par L04 N-02 : visibles des lecteurs dans la version publiée ; colonne `audience` retirée (§2.13).
10. **Durées de conservation** (§7.1) : à faire valider par un juriste ou un DPO avant toute donnée réelle.
11. (v2) **Notes du magasin** (écrites par le SUPER_ADMIN pour tous les rayons) : visibles tout de suite, ou seulement quand chaque rayon republie ? (v3) Aligné sur la recommandation **L11 v2 Q14** : à la publication de chaque rayon (§2.13). Si tu préfères « tout de suite », il suffit de ne pas les versionner.
12. (v2) **Absences et D-009** (L04 Q-09) : L04 propose qu'une absence ne devienne visible des lecteurs qu'à la publication de la semaine, mais le schéma ne versionne pas les absences. Avec le schéma actuel, le filtre « semaines publiées » de `contrats-api.md` rend visible tout de suite une absence ajoutée **après** la publication. Si tu veux une application stricte de D-009, il faut ajouter `absence_published` (§9) : c'est faisable, mais cela ajoute une table.

### 10.2 Pour Backend (Agent 3)

1. Confirmer le **modèle utilisateur personnalisé** `app_user` dès la première migration (point quasi irréversible), et le choix `AbstractBaseUser` ou `AbstractUser`.
2. Accepter les **`RunSQL`** de l'annexe B (FK composée, contraintes d'exclusion si Django ne les exprime pas comme voulu, `GRANT`, déclencheur d'audit).
3. Génération des UUID par la base ou par Python ; schéma `raynox` via `search_path`.
4. Ordre des opérations dans un lot ; contrôle préalable des chevauchements pour renvoyer `SHIFT_OVERLAP` avant la contrainte ; codes `VERSION_CONFLICT`, `TARGET_NOT_EMPTY`, `TIME_NOT_UNIQUE_DST`.
5. Calcul de `worked_minutes` à la publication (conversion en UTC avant soustraction) et cas de test communs du §3.4.
6. Vérifier avec `sqlmigrate` que les FK générées par Django n'ont pas de `ON DELETE CASCADE` [Hypothèse : Django les crée en `DEFERRABLE INITIALLY DEFERRED`, sans clause `ON DELETE`].

### 10.3 Pour Cybersécurité (Agent 5)

1. **RLS** : accepter « pas de RLS au MVP » (§5.3), ou exiger une première table ?
2. Contenu des **vues `diag`** : noms des salariés visibles ou non ?
3. ~~**Déclencheurs** d'audit sur `department_permission` et `app_user.global_role` : obligatoires ?~~ (v3) **Tranché par Cyber : obligatoires**, étendus à `app_user.is_active` et à `department_assignment` (§2.16.1).
4. IP tronquée dans l'audit : oui ou non, et quel préfixe ?
5. Information montrée lors d'un chevauchement avec un rayon sur lequel l'utilisateur n'a aucun droit (§4.3).
6. Rétention des sauvegardes et place des empreintes de mots de passe dans les sauvegardes chiffrées.

---

## Annexe A — Neon Free : ce qui touche le schéma

| Limite (Neon Free) | Effet sur le schéma | Statut |
|---|---|---|
| 1 Go de stockage par projet | Volume estimé : quelques Mo par an (environ 30 salariés × 10 créneaux par semaine × 52 semaines ≈ 15 600 lignes, plus les publications). Marge très large. Au plafond, les écritures qui l'augmentent échouent, sans perte de données. | [Vérifié par l'Architecte, L02 §2.1] ; estimation [Hypothèse] |
| Rôles en SQL sans `neon_superuser` | Les quatre rôles du §5 sont possibles | [Vérifié] |
| `btree_gist` | Disponible (PostgreSQL 14 à 18) | [Vérifié] |
| Versions de PostgreSQL | 14 à 18 | [Vérifié] |
| Mise en veille après 5 min | Aucun effet sur le schéma. Les transactions sont courtes, donc rien n'est « en cours » quand la base s'endort. | [Vérifié par l'Architecte] |
| Historique de restauration de 6 h + 1 instantané | Filet de sécurité après une fausse manipulation, **pas** une sauvegarde | [Vérifié par l'Architecte] |
| Fuseau de session par défaut | Influence l'affichage des `timestamptz` dans la console | [Non vérifié] |

## Annexe B — Ce qui passe par Django et ce qui reste en SQL brut

| Élément | Django (modèles, `Meta.constraints`) | `RunSQL` (SQL relu dans la PR) |
|---|---|---|
| Tables, colonnes, PK, FK simples, `UNIQUE`, index | Oui | — |
| `CHECK` | `CheckConstraint` | — |
| Index unique partiel (un seul SUPER_ADMIN, couleur unique) | `UniqueConstraint(condition=…)` | — |
| Contraintes d'exclusion | `ExclusionConstraint` (GiST, option `deferrable`) + `BtreeGistExtension` [Vérifié : https://docs.djangoproject.com/en/5.2/ref/contrib/postgres/constraints/, 2026-10-22] | Si l'expression `daterange(…)` est difficile à écrire en Django, ou si l'extension doit être installée par le rôle d'administration (§5.5) |
| Colonne générée `local_range` | `GeneratedField(db_persist=True)` | Repli possible |
| **FK composée** `(planning_week_id, department_id, week_start)` (v3) | **Non** : Django ne sait pas la déclarer | **Oui** |
| Rôles, schémas, `REVOKE` sur `public`, droits par défaut | Non | **Script d'amorçage** hors migrations (§5.2) |
| `GRANT` par table pour `raynox_app` | Non | **Oui**, dans la migration qui crée la table |
| Déclencheur d'ajout seul sur l'audit ; (v3) déclencheurs d'audit des droits, fonctions `audit_rights_change` et `audit_whitelist` | Non | **Oui** |
| (v3) Table du cache `django_cache` | Non : `createcachetable` n'est pas une migration | **Oui** (structure identique à celle de `createcachetable`, relue avec `createcachetable --dry-run`) |
| Vues `v_current_published_shift` et `diag.*` | Modèles `managed = False` pour la lecture | **Oui** (création) |
| Données initiales (le magasin, les paramètres) | Migration de données | — |
| (v2) `api_idempotency`, `day_note_published`, `notes_version`, `must_change_password`, `break_rule`, `contract_tolerance_minutes` | Oui (modèles et `CheckConstraint`) | `GRANT` seulement |
| (v2) `allauth.usersessions` | Application à ajouter à `INSTALLED_APPS` ; ses migrations créent sa table | `GRANT` DML pour `raynox_app` |

Règle : chaque migration est relue en SQL (`sqlmigrate`) et appliquée par `raynox_owner` (L01 §5.2).

## Annexe C — Sources

Toutes consultées le **2026-10-22** :
- PostgreSQL 18, contraintes (dont l'exclusion) : https://www.postgresql.org/docs/current/ddl-constraints.html
- PostgreSQL, `btree_gist` (« trusted ») : https://www.postgresql.org/docs/current/btree-gist.html
- Neon, extensions (`btree_gist`, versions 14 à 18) : https://neon.com/docs/extensions/pg-extensions
- Neon, rôles : https://neon.com/docs/manage/roles
- Django 5.2, modèle utilisateur personnalisé : https://docs.djangoproject.com/en/5.2/topics/auth/customizing/
- Django 5.2, champs (`on_delete` émulé, `GeneratedField`) : https://docs.djangoproject.com/en/5.2/ref/models/fields/
- Django 5.2, `ExclusionConstraint` : https://docs.djangoproject.com/en/5.2/ref/contrib/postgres/constraints/
- Python, `datetime` (soustraction de datetimes avec fuseau) : https://docs.python.org/3/library/datetime.html

Ajoutées en v2, consultées le **2026-10-23** :
- allauth, User Sessions (introduction) : https://docs.allauth.org/en/latest/usersessions/introduction.html
- allauth, User Sessions (configuration, `USERSESSIONS_TRACK_ACTIVITY`) : https://docs.allauth.org/en/latest/usersessions/configuration.html

---

## 11. v2 : décisions sur les écarts relevés par le Backend

Sources : `contrats-api.md` §2.2, §3.5, §3.8b, §4.3, §7.1 ; `regles-metier.md` R-3.2, R-4.3 ; `rapports/etape2b-backend.md` §7.

| # | Point relevé | Décision | Justification | Où |
|---|---|---|---|---|
| E-1 | Table **`api_idempotency`** nécessaire (le §9 de la v1 l'écartait) | **Acceptée** | Mon argument de la v1 ne valait que pour la sauvegarde et la publication, qui ont leurs propres clés. Pour les **créations** (absence surtout), un réessai après une coupure du proxy donnerait 422 `ABSENCE_OVERLAP` : l'utilisateur croirait à un échec alors que l'écriture a réussi. Le besoin est réel, et le coût est d'une petite table purgée à 24 h. Précisions BDD : PK `(user_id, idempotency_key)` ; seuls les succès sont mémorisés ; taille de réponse plafonnée ; `DELETE` limité à cette table ; pas d'`UPDATE`. | §2.17 bis, §5.2, §7.1 |
| E-2 | Colonne **`app_user.must_change_password`** | **Acceptée** | C'est une conséquence directe de D-019 : la réinitialisation se fait par le SUPER_ADMIN avec un mot de passe temporaire, qu'il faut forcer à changer. Un booléen suffit. | §2.4 |
| E-3 | Colonne **`planning_publication.notes_snapshot jsonb`** | **Besoin accepté, forme refusée** : table `day_note_published` + compteur `planning_week.notes_version` | La copie des notes à la publication est nécessaire (L04 N-02 / N-03, D-009). Une table immuable garde la contrainte de longueur, rend la purge et l'anonymisation simples, et suit le modèle de `shift_published`. **Le compteur `notes_version` comble un trou** que la proposition du Backend laissait ouvert : sans lui, une note modifiée après publication ne pouvait jamais être republiée (« déjà publié », puisque `draft_version` n'avait pas changé). | §2.9, §2.10.3, §2.13, §6.1, §6.2 |
| E-4 | **Index des sessions par utilisateur** | **Accepté**, via **`allauth.usersessions`** (repli : `user_session_index`) | `django_session` ne permet pas de retrouver les sessions d'un utilisateur. Or il faut pouvoir **toutes** les révoquer (désactivation, réinitialisation, MFA ; T-19, L05 §4.6). La bibliothèque déjà retenue le fait, sans code de sécurité maison. Je recommande de laisser `USERSESSIONS_TRACK_ACTIVITY` à `False` (moins d'IP stockées). | §2.5 |
| E-5 | Les notes « publiées » ne sont **pas versionnées** | **Accepté** (c'était un défaut de la v1) | Traité par E-3 pour les notes de rayon. **Exception proposée** : les notes du magasin (SUPER_ADMIN) restent non versionnées, à confirmer par le propriétaire (§10.1, q. 11). | §2.13 |
| E-6 | **Publication = requête distincte** de la sauvegarde | **Accepté** ; le §6.2 est réécrit | C'est conforme à L04 C6 (« publie la dernière version sauvegardée »). Les transactions sont plus courtes face à la limite de 26 s, et le récapitulatif porte sur une version enregistrée. La vérification de `expected_draft_version` sous verrou empêche de publier une version que l'utilisateur n'a pas vue. Ma v1 suivait L08 §15.3 (une seule transaction) : ce changement est un **écart assumé avec L08**, sans effet visible pour l'utilisateur (un seul bouton). | §6.2 |
| E-7 | `business_setting.break_rule` et `contract_tolerance_minutes` (facultatif selon DM-7 / DM-8) | **Accepté** | Le coût est de deux colonnes avec `CHECK`. Les valeurs par défaut reprennent les recommandations de `regles-metier.md`. Elles entrent dans `rules_snapshot`, ce qui protège les publications passées d'un changement ultérieur. DM-7 reste une décision du propriétaire. | §2.14 |
| E-8 | Opération **`transfer`** (changer le rayon d'un créneau) | **Aucun changement de schéma** | Un transfert = une suppression + une création dans l'autre planning. Seul l'ordre des verrous est à respecter (Backend). | §6.1 |
| E-9 | Absences visibles en Lecture « pour les semaines publiées » (L04 C10 / Q-09) | **Non tranché ; question transmise au propriétaire** | Le schéma ne versionne pas les absences. Une version stricte demanderait `absence_published`, que je ne crée pas tant que la décision n'est pas prise (règle « ne pas créer de table si une décision reste ouverte »). | §9, §10.1 q. 12 |

Bilan : **19 tables** métier et techniques (17 + `day_note_published` + `api_idempotency`), plus la table de `allauth.usersessions` dans la boîte noire.

---

## 12. v2 : points à signaler à la Cybersécurité et au Backend

### 12.1 Pour la Cybersécurité (Agent 5)

1. **`api_idempotency.response_body`** conserve, pendant 24 h, des réponses qui peuvent contenir des données personnelles (identité, dates d'absence). Elle ne doit **jamais** contenir de secret : le mot de passe temporaire est remplacé par `null`. À valider : la durée de 24 h, l'exclusion de toute vue `diag`, et un test qui vérifie qu'aucun `temporaryPassword` n'est jamais stocké.
2. **`allauth.usersessions`** stocke l'**adresse IP** et le **navigateur** de chaque session (donnée S3). Je recommande `USERSESSIONS_TRACK_ACTIVITY = False`. Sa durée de conservation doit suivre celle des sessions. Ce point est à rapprocher de la décision sur l'IP tronquée dans l'audit (§10.3 q. 4).
3. **`must_change_password`** : le blocage de toutes les routes, sauf le changement de mot de passe et la déconnexion, doit être fait **côté serveur** et testé (L04, T-07 / T-24).
4. **`day_note_published`** : il y a désormais deux copies du texte des notes. La purge à 12 mois et l'anonymisation doivent traiter les deux tables. Toujours en texte brut (T-11).
5. **`raynox_app` reçoit `DELETE` sur `api_idempotency`** : c'est un nouvel écart à la règle « pas de suppression par l'application », limité à une table technique. Il faut l'ajouter au test CI des droits (§5.2).
6. RLS : non exigée au MVP par Cyber (réexamen avant de vraies données). (v3) Déclencheurs d'audit sur les droits : **obligatoires**, intégrés au §2.16.1.

### 12.2 Pour le Backend (Agent 3)

0. **(v3)** `shift_draft.department_id` : à recopier depuis le planning à chaque création, modification ou transfert ; R-8 doit aussi comparer les créneaux voisins **du même rayon** de la semaine précédente et de la suivante, pour renvoyer `SHIFT_OVERLAP` avant que la contrainte ne le fasse. Déclarer `db_default` pour les défauts (§2.0, règle 7).

1. **Nom de colonne** : `idempotency_key` au lieu de `key` dans `api_idempotency` ; `status_code` limité aux succès (2xx). Ajuster `contrats-api.md` §4.3.
2. **`notes_version`** :
   - toute écriture d'une note de rayon augmente ce compteur, sous verrou de la ligne `planning_week` (§6.1). (v3) Une note du magasin l'augmente sur toutes les lignes `planning_week` de la semaine, verrouillées dans l'ordre de leurs identifiants ;
   - la réponse renvoie la nouvelle valeur ;
   - « déjà publié » exige l'égalité **des deux** versions (§6.2, étape 3) ;
   - l'état `PUBLISHED_WITH_CHANGES` de `contrats-api.md` §3.3.2 doit aussi tenir compte des notes.
3. **Notes publiées** : remplacer `notes_snapshot` par la lecture de `day_note_published` dans `contrats-api.md` §3.5 (étape 5) et §3.8b. Pour les lecteurs, lire `day_note_published` de la dernière publication ; pour les éditeurs, lire `day_note`.
4. **`audience`** : (v3) **colonne retirée** (§2.13). Toutes les notes du rayon et du magasin sont copiées à la publication. Retirer la phrase sur `audience` de `contrats-api.md` §3.8b.
5. **`api_idempotency`** :
   - l'insérer dans la **même** transaction que l'écriture métier ;
   - `SET LOCAL lock_timeout = '5s'` → 409 `IDEMPOTENCY_IN_PROGRESS` ;
   - en cas de violation de clé primaire, relire la ligne et renvoyer la réponse mémorisée ;
   - purger sans tâche planifiée Render (§2.17 bis).
6. **Sessions** : confirmer à l'installation que `allauth.usersessions` fonctionne en mode headless. Sinon, appliquer le repli `user_session_index`. Vérifier aussi l'invalidation automatique des sessions après désactivation ou changement de mot de passe (§2.5, défense en profondeur).
7. **Publication en deux requêtes** : le §6.2 reprend l'ordre de `contrats-api.md` §3.5 ; seule l'insertion dans `day_note_published` est nouvelle.
8. **`break_rule`** : valeurs autorisées par le `CHECK` (`PER_DAY_FLOOR`, `PER_SHIFT_FLOOR`, `PER_DAY_ROUND`, `PER_FULL_HOUR`), à aligner sur les options A à D de `regles-metier.md` R-3.2. L'option E (par semaine) est écartée par la règle elle-même. Inclure `break_rule` et `contract_tolerance_minutes` dans `rules_snapshot`.
