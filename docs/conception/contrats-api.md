# Contrats d'API — RaynoxPlanning (MVP)

| | |
|---|---|
| Responsable | Agent 3 — Backend / API |
| Relecteurs | Architecte (Agent 1), Cybersécurité (Agent 5), Frontend (Agent 2), BDD (Agent 4) |
| Version | **1.1** (étape 4, revue croisée), 2026-10-24. Version 1 : étape 2b. Changements de la v1.1 : §0 bis. |
| Statut | Proposition à valider. Aucun code applicatif. Les extraits Python et JSON sont **illustratifs**. |
| Pile | Django 5.2 LTS + Django Ninja + django-allauth (mode « headless », client « browser ») + Argon2id, servie par Gunicorn sur Render Free, derrière le proxy Netlify `/api/*` signé (`x-nf-sign`), base Neon Free (D-016, D-017) |
| Décisions appliquées | D-009 (invisible jusqu'à republication), D-010 (renforts libres), D-011 (rattachement daté), D-012 (« Absent » / « Congés » sans motif), D-013 (alpha, MVP minimal), D-014 (publication par rayon), D-015 (Aucun / Lecture / Édition, attribués par le SUPER_ADMIN), D-018 (réveil d'environ 1 min), D-019 (pas d'e-mail) |
| Documents liés | `regles-metier.md` (calculs), L03 (schéma), L04 (matrice : les codes P-xx, S-xx… y renvoient), L05 (menaces), L08 (interface) |

Légende : **[Vérifié]** (source consultée, lien et date) · **[Non vérifié]** · **[Hypothèse]** · **[Recommandation]** · **[Décision à prendre par le propriétaire]** · **[Hors MVP]**.

---

## Sommaire

0. [Vocabulaire](#0-vocabulaire)
1. [Conventions](#1-conventions)
2. [Authentification et session](#2-authentification-et-session)
3. [Endpoints du MVP](#3-endpoints-du-mvp)
4. [Réveil de Render et coupure du proxy à 26 s](#4-réveil-de-render-et-coupure-du-proxy-à-26-s)
5. [Couches serveur et transactions](#5-couches-serveur-et-transactions)
6. [Hors MVP : contrats esquissés](#6-hors-mvp--contrats-esquissés)
7. [Écarts avec les autres livrables et questions](#7-écarts-avec-les-autres-livrables-et-questions)
8. [Sources](#8-sources)

---

## 0. Vocabulaire

| Terme | Explication simple |
|---|---|
| **API** | L'ensemble des « guichets » que le serveur ouvre à l'interface. L'interface (React) ne parle jamais à la base : elle envoie des requêtes HTTP à l'API, qui vérifie tout puis répond en JSON. |
| **Endpoint** | Un guichet précis : une **méthode** HTTP + un **chemin**. Exemple : `GET /api/v1/me`. `GET` lit, `POST` crée ou déclenche une action, `PATCH` modifie en partie, `PUT` remplace, `DELETE` supprime. |
| **JSON** | Format texte des données échangées : `{"nom": "valeur"}`. |
| **Code HTTP** | Nombre qui résume le résultat : 2xx réussi, 4xx erreur de la requête (droits, données), 5xx erreur du serveur. |
| **Transaction** | Groupe d'écritures en base qui réussissent **toutes** ou **aucune**. Une sauvegarde de planning n'est jamais « à moitié faite ». |
| **Verrouillage optimiste** | On ne bloque rien pendant que le manager travaille. À l'enregistrement, il envoie le numéro de version qu'il avait chargé ; si quelqu'un a enregistré entre-temps, le serveur refuse (409) au lieu d'écraser silencieusement. |
| **Idempotence** | Une opération est **idempotente** si la rejouer donne le même résultat que la faire une fois. Exemple : un double clic sur « Publier », ou un réessai après une coupure réseau, ne crée **qu'une** publication. On l'obtient avec une **clé d'idempotence** : un identifiant unique (UUID) choisi par le navigateur pour **une** opération, renvoyé à l'identique à chaque réessai, et que le serveur mémorise. |
| **CSRF** | Attaque où un site piégé fait envoyer une requête par ton navigateur, avec ton cookie. Parade : un **jeton CSRF** que seule notre page connaît, renvoyé dans un en-tête, plus la vérification de l'origine (L04 §4.2). |
| **Session** | Après la connexion, le serveur crée une session (stockée en base) et donne au navigateur un **cookie** `HttpOnly` qui la désigne. Le JavaScript ne peut pas lire ce cookie. |
| **Schéma (Pydantic / Ninja)** | Description en Python de la forme attendue d'une requête ou d'une réponse. Ninja refuse automatiquement une requête qui ne la respecte pas, et en tire une documentation OpenAPI. |
| **OpenAPI** | Description standard et lisible par une machine de tous les endpoints. Elle sert à **générer les types TypeScript** du frontend : les deux côtés ne peuvent pas diverger sans que la compilation le signale. |

---

## 0 bis. Changements de la v1.1 (étape 4)

| # | Changement | Origine | Où |
|---|---|---|---|
| C-1 | Colonne `key` renommée **`idempotency_key`** ; seuls les succès sont mémorisés ; **`authorize` est rejouée avant de renvoyer une réponse mémorisée** | L03 v2 §2.17 bis et §12.2 ; condition de Cyber (`strategie-protection-donnees.md` §11 ter.1) | §4.3 |
| C-2 | Les notes publiées sont lues dans la table **`day_note_published`** (et non dans une colonne `notes_snapshot`) ; nouveau compteur **`notesVersion`** ; « déjà publié » seulement si `draftVersion` **et** `notesVersion` sont inchangés ; l'état « modifications non publiées » tient compte des notes | L03 v2 §2.9, §2.13.1, §6.2 | §3.3.2, §3.5, §3.8b |
| C-3 | Colonne `audience` des notes **retirée** (L03 v3) : un lecteur voit toutes les notes publiées (L04 N-02) ; notes du magasin versionnées aussi ; `shift_draft.department_id` imposé par une FK composée : le refus des chevauchements dans un même rayon couvre deux semaines voisines | QA DQ-6, L03 v3 B-01 à B-03, revue BDD 2-01 à 2-04 | §3.4.2, §3.8b |
| C-4 | **Pas** de route « contrat » hors administration (L04 v1.2 AA-06) | QA DQ-2, Cyber | §3.8c |
| C-5 | Nouvelle route **`GET /api/v1/me/login-history`** (J-02) ; lecture de ses sessions refusée en aperçu | QA DQ-4, Q-QA-4, Q-QA-5 | §2.2, §3.6b |
| C-6 | Règle exacte entre `FORBIDDEN_DEPARTMENT` et `FORBIDDEN` pour une **écriture** | QA Q-QA-3 | §1.6 bis |
| C-7 | Aperçu : acteur relu à chaque requête, expiration **absolue**, refus d'un second aperçu (`PREVIEW_ALREADY_ACTIVE`), aperçu effacé à la connexion et à la réauthentification | Cyber §11 bis.1, L04 v1.1 C9, AV-09 à AV-11 | §3.10 |
| C-8 | Absences : visibles en Lecture **dès leur enregistrement** pour les semaines déjà publiées (C10 confirmée) | L04 v1.1, L11 Q4 et Q7 | §3.7 |
| C-9 | Cas de test T-42 à T-63 (QA) et T-64 à T-75 (Backend) ; hypothèse **H-Q16** précisée : deux créneaux qui se touchent exactement, à minuit ou à une autre heure, forment une seule période | L09 §2.4, L11 Q16 | `regles-metier.md` |
| C-10 | Lecture : **rien** des autres rayons (ni `externalShifts`, ni `neighbors` des collègues), et seulement **ses propres** alertes | Cyber API-1, L04 v1.2 C2 | §3.3.2 |
| C-11 | Limitation de débit **par compte**, plus un plafond global ; pas de limite par IP tant que l'IP fiable n'est pas prouvée | Cyber API-2 | §5.2 bis |
| C-12 | `netlify.toml` (proxy signé, une cible et un secret par contexte) ; `GET /healthz` hors signature pour Render | Architecte A-01, A-02 | §1.1, §3.1 |
| C-13 | Purges techniques courtes (`api_idempotency`, sessions expirées) faites par l'API ; table de cache en base créée par migration | Architecte A-04, A-06 | §4.3, §5.2 bis |
| C-14 | Réessais : 90 s automatiques, puis toutes les 15 s avec « Réessayer maintenant » | QA C-04 | §4.2 |
| C-15 | Deux totaux distincts : heures **dans ce rayon** et heures de l'équipe **tous rayons** | QA C-05 | §3.3.2 |
| C-16 | Mot de passe provisoire : 4 mots en minuscules séparés par des tirets, liste d'au moins 7 776 mots, `secrets`, valable 72 h, affiché une fois (règle tranchée par Cyber, L05 §4.8 bis) ; enregistrement des droits **par lot** ; `unpublishedChanges.changedDays` et total publié dans la vue semaine | QA C-08, L11 Q13 / S4, revue UI/UX | §3.3.2, §3.9.3, §3.9.4 |
| C-17 | Paramètres `breakRule` et `contractToleranceMinutes` ; bornes de `weeklyMinutes` ; `updated_at` fiable pour le verrouillage optimiste | BDD 2-06 à 2-08 | §3.7, §3.9.2, §3.9.6 |
| C-18 | Si « Voir en tant que… » est reporté après l'alpha (L07), ses routes ne sont **pas montées** en production | Cyber API-6, QA C-01 | §3.10 |
| C-19 | Alerte **`SHORT_NOTICE_CHANGE`** (D-022) : modification d'un jour à moins de `shortNoticeDays` jours (7 par défaut), avertissement jamais bloquant, rappelé à la publication ; réauthentification explicite sur l'écran des droits | Décision D-022, QA C-07 | §3.3.3, §3.5, §3.9.4, §3.9.6 |

---

## 1. Conventions

### 1.1 Adresses et versions

- **Préfixe** : `/api/v1` pour nos endpoints. Le navigateur appelle `https://<site>.netlify.app/api/v1/...` ; le proxy Netlify relaie vers Render (L01 §7). Même origine : pas de CORS.
- **Proxy signé** (v1.1, revue Architecte A-01) : la règle `/api/*` est déclarée **dans `netlify.toml`** (Netlify n'accepte la signature `x-nf-sign` que là, pas dans `_redirects`), avec `force = true`. Sa cible est un marqueur remplacé **au build** par l'origine de l'API du contexte (production ou préproduction), et le build échoue si le marqueur subsiste. Il y a **un secret de signature par contexte**. L'API vérifie la signature **et** le `deploy_context` (§5.2). Détail : L01 v2.1 §7.2, L06 v2.1.
- **Seule exception à la signature** : `GET /healthz`, hors de `/api/`, pour les sondes de Render (§3.1).
- **Authentification allauth** : sous `/api/auth/browser/v1/...` (§2). Ce préfixe a sa propre version, celle d'allauth.
- **Version d'API** : un changement **incompatible** (champ retiré ou renommé, sens modifié) crée `/api/v2`. Un ajout de champ facultatif reste en v1. L'API reste compatible avec la version précédente de l'interface pendant au moins un déploiement (L01 §9).
- `GET /api/v1/...` ne modifie **jamais** rien (L04 §4.2, point 3).

### 1.2 Format des données

| Sujet | Règle | Exemple |
|---|---|---|
| Encodage | JSON UTF-8, `Content-Type: application/json` exigé pour un corps. Sinon : 415. | |
| Noms des champs | `camelCase` en JSON (cadrage §3). Côté Python, `snake_case`, converti par un générateur d'alias Ninja unique. | `workDate`, `endsNextDay` |
| Identifiants | **UUID** en chaîne (L03 §2.0). Identifiant temporaire d'un créneau créé dans le navigateur : chaîne libre `tmp-…` (au plus 40 caractères), jamais stockée. | `"7f0c…-…"`, `"tmp-12"` |
| Date | `YYYY-MM-DD` | `"2026-10-26"` |
| Semaine ISO | `YYYY-Www`, lundi → dimanche. Le serveur la convertit en lundi (`week_start`). Une semaine inexistante (`2027-W53`) → 422. | `"2026-W44"` ; `"2026-W53"` existe |
| Heure locale | `HH:MM`, 24 h, minutes entières, fuseau du magasin (Europe/Paris). `24:00` est refusé : écrire `00:00` avec `endsNextDay: true`. | `"06:00"` |
| Créneau passant minuit | `endsNextDay: true`, `end` < `start` (L03 §2.10.2) | `22:00` → `02:00` |
| Horodatage technique | ISO 8601 en **UTC** avec `Z` ; l'interface l'affiche en heure de Paris | `"2026-10-23T15:05:00Z"` |
| Durée | **Minutes entières**, champ suffixé `Minutes`. Jamais de décimales. | `"workedMinutes": 450` |
| Mois | `YYYY-MM` | `"2026-11"` |
| Énumérations | Majuscules, stables | `"READ"`, `"EDIT"`, `"ABSENT"`, `"LEAVE"` |
| Champ absent / `null` | Un champ **non autorisé** pour l'utilisateur est **absent** de la réponse, pas `null` ni vide (L04 §5.3, projection). `null` veut dire « autorisé mais inconnu ». | `weeklyContractMinutes` absent pour Lecture |
| Champs inconnus en entrée | **Refusés** (422 `VALIDATION_ERROR`, `extra="forbid"` des schémas). Cela couvre AC-08 et AA-03 de L04 (`role`, `reason`…). | |

### 1.3 Pagination et plafonds

- Le MVP n'a que de **petites** listes : environ 30 salariés, 8 rayons. Pas de pagination, sauf pour le **journal d'audit** (§3.9.9) : pagination par **curseur** (`?cursor=…&limit=50`, au plus 200). La réponse porte `nextCursor` (`null` à la fin).
- **Plafonds** contre l'épuisement des quotas (L05 T-18) : au plus 6 semaines ou 62 jours par lecture ; au plus **500 opérations** par lot de sauvegarde ; corps de requête de 256 Kio au plus (`DATA_UPLOAD_MAX_MEMORY_SIZE` ; la valeur par défaut de Django, 2,5 Mo [Vérifié, settings Django 5.2, 2026-10-22], est abaissée). Au-delà : 422 `PERIOD_TOO_LONG`, `BATCH_TOO_LARGE` ou 413.

### 1.4 En-têtes

| En-tête | Sens | Où |
|---|---|---|
| `X-CSRFToken` | Jeton CSRF (§2.4). Nom par défaut de Django (`CSRF_HEADER_NAME = "HTTP_X_CSRFTOKEN"`) [Vérifié, settings Django 5.2, 2026-10-22] | Toute requête `POST`, `PUT`, `PATCH`, `DELETE` |
| `Idempotency-Key` | UUID v4 choisi par le navigateur pour **une** opération d'écriture, identique à chaque réessai (§4.3) | Endpoints marqués « Idempotence : clé exigée » |
| `X-Request-Id` (réponse) | Identifiant court de la requête, repris dans les journaux techniques. Affiché comme « code d'incident » (L08 §12). Ne contient aucune donnée. | Toutes les réponses |
| `X-Raynox-Preview` (réponse) | Identifiant de l'utilisateur observé, présent **seulement** en mode aperçu (§3.10) | Toutes les réponses pendant l'aperçu |
| `Cache-Control: private, no-store` (réponse) | Interdit toute mise en cache par Netlify ou le navigateur (L05 T-23, RB-12). Pas d'`ETag` ni de `Last-Modified`. | **Toutes** les réponses de `/api/*`, y compris les erreurs |
| `Retry-After` (réponse) | Secondes avant de réessayer | 429, 503 |

### 1.5 Format d'erreur unique

Toutes les erreurs de `/api/v1` ont **le même corps** (cadrage §3) :

```json
{
  "error": {
    "code": "SHIFT_OVERLAP",
    "message": "Deux créneaux de Noé Garnier se chevauchent le samedi 31 octobre.",
    "details": { "conflicts": [ { "employeeId": "…", "shiftRefs": ["…", "tmp-3"], "overlapMinutes": 30 } ] },
    "requestId": "r-8f3a2c"
  }
}
```

- `code` : stable, en majuscules ; c'est **lui** que l'interface teste, jamais le texte.
- `message` : français lisible, **sans** trace technique, SQL, nom d'hôte ni secret (L04 AF-02). Il peut nommer une personne seulement si l'utilisateur a le droit de la voir.
- `details` : objet propre à chaque code (catalogue ci-dessous), `{}` par défaut.
- Les erreurs de **validation** produites par Ninja (Pydantic) sont converties dans ce format par un gestionnaire d'exceptions unique : `details.fields = [{ "path": "changes.create[2].end", "code": "INVALID_TIME", "message": "…" }]`.
- **404** : un seul corps, que l'objet n'existe pas ou qu'il soit invisible (L04 §4.1, point 4). Le journal technique, lui, distingue `NOT_FOUND` et `NOT_VISIBLE`.
- Les réponses du **proxy Netlify** (502, 504 en cas de coupure) ne suivent **pas** ce format : ce n'est pas notre code. L'interface traite tout corps non JSON comme « serveur indisponible » (§4).
- Les endpoints **allauth** (`/api/auth/...`) gardent le format d'allauth (§2.2).

### 1.6 Catalogue des codes d'erreur

| Code | HTTP | Quand | `details` |
|---|---|---|---|
| `BAD_REQUEST` | 400 | JSON illisible | `{}` |
| `UNAUTHENTICATED` | 401 | Pas de session, session expirée ou révoquée, compte désactivé (L04 AT-01, AT-02) | `{ "reason": "NO_SESSION" \| "IDLE_TIMEOUT" \| "ABSOLUTE_TIMEOUT" \| "REVOKED" }` |
| `FORBIDDEN` | 403 | Refus générique : action interdite sur une ressource visible, route réservée au SUPER_ADMIN, requête non signée par le proxy (403 **générique**, sans cause, L05 T-28) | `{}` |
| `FORBIDDEN_DEPARTMENT` | 403 | Requête (lecture **ou écriture**) qui désigne un rayon par son identifiant alors que l'utilisateur n'a **aucun** droit sur ce rayon (L04 §4.1) : « Vous n'avez pas accès au planning de ce rayon ». Règle exacte : §1.6 bis. | `{ "departmentId" }` |
| `CSRF_FAILED` | 403 | Jeton CSRF absent ou faux, `Origin` étranger ou `null` (L04 AT-04) | `{}` |
| `MFA_REQUIRED` | 403 | MFA exigé et non vérifié dans cette session | `{ "enrolled": true }` |
| `MFA_ENROLLMENT_REQUIRED` | 403 | MFA exigé mais aucun facteur enregistré : seuls l'enrôlement, `/me` et la déconnexion sont permis | `{}` |
| `PASSWORD_CHANGE_REQUIRED` | 403 | Mot de passe temporaire (réinitialisation par l'admin, D-019) pas encore changé | `{}` |
| `REAUTH_REQUIRED` | 403 | Action sensible sans réauthentification récente (L04 U-03, C-02…) | `{ "methods": ["password", "mfa"] }` |
| `PREVIEW_READ_ONLY` | 403 | Toute écriture pendant « Voir en tant que… » (L04 C9) | `{}` |
| `PREVIEW_TARGET_INVALID` | 403 | Cible d'aperçu inactive, soi-même ou SUPER_ADMIN | `{}` |
| `PREVIEW_ALREADY_ACTIVE` | 409 | `POST /admin/preview` alors qu'un aperçu est déjà actif : il faut d'abord le quitter (Cyber §11 bis.1, L04 C9) | `{ "targetUserId" }` |
| `SELF_ACTION_FORBIDDEN` | 403 | Le SUPER_ADMIN se désactive ou réinitialise son propre MFA (L04 C11) | `{}` |
| `NOT_FOUND` | 404 | Objet inexistant **ou** invisible ; route inconnue | `{}` |
| `METHOD_NOT_ALLOWED` | 405 | Ex. déconnexion en `GET` (L04 AT-05) | `{}` |
| `VERSION_CONFLICT` | 409 | Version attendue ≠ version en base (brouillon, paramètres, absence) | Voir §3.4.4 |
| `IDEMPOTENCY_IN_PROGRESS` | 409 | La même clé est en cours de traitement dans une autre requête (rare, §4.3) | `{ "retryAfterSeconds": 2 }` |
| `PAYLOAD_TOO_LARGE` | 413 | Corps trop gros | `{ "maxBytes" }` |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | Corps non JSON | `{}` |
| `VALIDATION_ERROR` | 422 | Schéma non respecté, champ inconnu, format de date ou d'heure faux, semaine ISO inexistante | `{ "fields": [...] }` |
| `SHIFT_INVALID_TIMES` | 422 | Fin ≤ début sans `endsNextDay`, ou `endsNextDay` incohérent, durée nulle | `{ "shiftRef" }` |
| `SHIFT_OUTSIDE_WEEK` | 422 | `workDate` hors de la semaine du planning | `{ "shiftRef", "workDate" }` |
| `SHIFT_OVERLAP` | 422 | Deux créneaux du même salarié se chevauchent **dans le même planning** (DM-6, recommandation, `regles-metier.md` R-8) | `{ "conflicts": [ { "employeeId", "shiftRefs": [a, b], "overlapMinutes" } ] }` |
| `TIME_NOT_UNIQUE_DST` | 422 | Début ou fin dans l'heure qui n'existe pas ou existe deux fois (nuits de changement d'heure, R-1.4) | `{ "shiftRef", "date", "time" }` |
| `EMPLOYEE_INACTIVE` | 422 | Salarié inexistant, désactivé, ou sans existence à cette date (L04 C3, AC-07) | `{ "employeeId" }` |
| `NOTHING_TO_PUBLISH` | 422 | Publication d'une semaine jamais sauvegardée | `{}` |
| `ABSENCE_OVERLAP` | 422 | Deux absences du même salarié se chevauchent | `{ "existingAbsenceId" }` si visible |
| `CONTRACT_OVERLAP` | 422 | Deux contrats valides le même jour | `{}` |
| `ASSIGNMENT_OVERLAP` | 422 | Deux rattachements datés qui se chevauchent | `{}` |
| `ASSIGNMENT_SAME_AS_HOME` | 422 | Rattachement daté vers le rayon habituel | `{}` |
| `PALETTE_COLOR_INVALID` | 422 | Couleur hors palette, ou déjà prise par un rayon actif | `{ "reason": "UNKNOWN" \| "IN_USE" }` |
| `NAME_TAKEN` | 422 | Nom de rayon ou identifiant de connexion déjà pris | `{ "field" }` |
| `EMPLOYEE_ALREADY_LINKED` | 422 | La fiche salarié a déjà un compte | `{}` |
| `PASSWORD_POLICY` | 422 | Mot de passe refusé par les validateurs (longueur, mots courants) | `{ "messages": [...] }` |
| `IDEMPOTENCY_KEY_REUSED` | 422 | Même clé envoyée avec un **autre** contenu ou vers un autre endpoint | `{}` |
| `PERIOD_TOO_LONG` | 422 | Période demandée trop longue (§1.3) | `{ "maxDays" }` |
| `BATCH_TOO_LARGE` | 422 | Lot de plus de 500 opérations | `{ "max": 500 }` |
| `TARGET_NOT_EMPTY` | 422 | [Hors MVP] Duplication vers une semaine non vide sans option | `{ "shiftCount" }` |
| `RATE_LIMITED` | 429 | Trop de requêtes (connexion, écritures) | `{ "retryAfterSeconds" }` + `Retry-After` |
| `INTERNAL_ERROR` | 500 | Erreur imprévue. Corps générique. | `{}` (seul `requestId` sert au support) |
| `DATABASE_UNAVAILABLE` | 503 | Neon ne répond pas (réveil, quota épuisé) | `{ "retryAfterSeconds": 5 }` + `Retry-After` |
| `MAINTENANCE` | 503 | Lecture seule volontaire (L05 T-18 : couper en cas d'abus) | `{}` |

**Ordre de priorité** quand plusieurs erreurs s'appliquent : signature du proxy (403) → session (401) → CSRF (403) → aperçu (403 `PREVIEW_READ_ONLY`) → MFA / mot de passe temporaire (403) → **schéma** (422 `VALIDATION_ERROR`) → visibilité (404) → droit d'action (403) → version (409) → règles métier (422). Remarque : Ninja valide le schéma avant d'entrer dans la vue. Un utilisateur sans droit peut donc recevoir un 422 sur un corps mal formé avant le 403. Cela ne révèle rien sur les données [Recommandation : acceptable].

**Alertes ≠ erreurs.** Les alertes non bloquantes (repos < 11 h, écart au contrat, chevauchement **entre deux rayons**, créneau pendant une absence, jour férié travaillé) ne sont **jamais** des erreurs : elles arrivent dans le champ `alerts` d'une réponse 200 (format au §3.3.3, codes dans `regles-metier.md` §10).

### 1.6 bis `FORBIDDEN_DEPARTMENT`, `FORBIDDEN` ou `NOT_FOUND` ? (réponse à Q-QA-3)

La règle est la même pour une lecture et pour une écriture. Elle dépend de **ce que l'URL désigne** et du **niveau** de l'utilisateur (le sujet, en aperçu) sur le rayon concerné, **lu en base** :

| L'URL ou le corps désigne… | Niveau sur ce rayon | Réponse |
|---|---|---|
| un **rayon** par son identifiant (`/departments/{id}/…` : vue semaine, sauvegarde, publication, historique, notes, absences d'un rayon), ou un rayon cible (`transfer.targetDepartmentId`) | **Aucun** | **403 `FORBIDDEN_DEPARTMENT`** (le rayon n'est pas secret, P-01) |
| idem | **Lecture**, et l'action exige Édition (P-05, P-06, P-07, P-11, N-01, A-01 à A-03, `mode=draft`, `context`) | **403 `FORBIDDEN`** (`details.requiredLevel = "EDIT"`) |
| un **objet** par son identifiant (créneau dans un lot, absence, note, salarié, contrat) | objet invisible pour le sujet | **404 `NOT_FOUND`** (indiscernable d'un objet inexistant, L04 §4.1) |
| un objet **visible** | action interdite (ex. lecteur qui modifie une note qu'il voit) | **403 `FORBIDDEN`** |
| une route `/admin/*` | pas SUPER_ADMIN | **403 `FORBIDDEN`** |

Exemples testables : L1 (Lecture R1) qui sauvegarde R1 → 403 `FORBIDDEN` ; L1 qui sauvegarde R2 → 403 `FORBIDDEN_DEPARTMENT` ; E1 qui supprime dans R1 un créneau de R2 → 404 ; E1 qui transfère vers R2 sans droit sur R2 → 403 `FORBIDDEN_DEPARTMENT` ; E1 avec Lecture seule sur R2 → 403 `FORBIDDEN` (C5).

---

## 2. Authentification et session

### 2.1 Choix : allauth « headless », client « browser »

**[Vérifié]** (documentation et spécification OpenAPI d'allauth, consultées le 2026-10-23) :
- allauth fournit une API pour les applications d'une seule page (SPA) : « *Support for single-page and mobile applications is offered by the allauth.headless app* » — https://docs.allauth.org/en/latest/headless/introduction.html ;
- deux types de clients, `browser` et `app`, sous `/_allauth/{client}/v1/...`. Le client **`browser`** utilise les sessions Django classiques avec un cookie de session, et la protection CSRF s'applique ; le client `app` n'utilise pas de cookie mais un en-tête `X-Session-Token` — https://codeberg.org/allauth/django-allauth/raw/branch/main/allauth/headless/spec/doc/description.md ;
- l'interface et l'API doivent partager le même domaine (routage par chemin) ou un domaine parent commun (« *must share common main domain* ») — même source. **Notre proxy le permet** : tout est sous `<site>.netlify.app` ;
- réglages : `HEADLESS_CLIENTS` (défaut `("app", "browser")`), `HEADLESS_ONLY` (défaut `False`), `HEADLESS_TOKEN_STRATEGY` (sessions par défaut), `HEADLESS_SERVE_SPECIFICATION` (défaut `False`) — https://docs.allauth.org/en/latest/headless/configuration.html ;
- endpoints utiles : `POST /auth/login` (200, 400, 401, 409) ; `GET`/`DELETE /auth/session` (`GET` : 200, 401, 410) ; `POST /auth/2fa/authenticate` ; `POST /auth/reauthenticate` ; `POST /auth/2fa/reauthenticate` ; `POST /account/password/change`. Une réponse **401** porte la liste des « flows » en attente (par exemple `mfa_authenticate`) ; **410** signifie « *The session is expired or invalid* » ; **409** sert par exemple à une connexion alors qu'on est déjà connecté — https://codeberg.org/allauth/django-allauth/raw/branch/main/allauth/headless/spec/doc/openapi.yaml.

**[Recommandation]** :
- `HEADLESS_CLIENTS = ("browser",)` : le client `app` (jeton dans un en-tête, lisible par le JavaScript) est **désactivé**. Il est contraire à L05 T-28 (pas de jeton en JavaScript).
- `HEADLESS_ONLY = True` : aucune page HTML d'allauth.
- Inscription publique fermée (L04 U-13) par l'adaptateur (`is_open_for_signup` → `False`).
- Connexion par **identifiant** (pas d'e-mail, D-019).
- Les endpoints allauth qui supposent un e-mail (réinitialisation par lien, code de connexion par e-mail, vérification d'adresse) sont **désactivés**. S'ils restent montés malgré la configuration, un petit middleware les **refuse en 404** [Hypothèse : liste exacte à établir à l'installation, avec `HEADLESS_SERVE_SPECIFICATION = True` en local seulement].
- **Montage** : `path("api/auth/", include("allauth.headless.urls"))` donne `/api/auth/browser/v1/...`, relayé par la même règle de proxy `/api/*` [Hypothèse : un `include` Django ordinaire accepte ce préfixe ; à confirmer au prototype, L01 §17 point 5].
- **Pourquoi ne pas réécrire ces endpoints dans Ninja ?** Connexion, MFA, réauthentification et limitation des tentatives sont du code de sécurité **éprouvé** (L05 §4). Les envelopper ajouterait notre propre code là où il faut le moins possible. Coût accepté : deux formats d'erreur. Le frontend a un petit module `authClient` dédié, distinct de `apiClient`.
- Alternative légère (django-otp pour le TOTP seul, L01 §3.4) : **écartée**. allauth gère aussi les passkeys et les codes de récupération (préférence de Cyber, L05 §4.10).

### 2.2 Endpoints d'authentification (allauth, client `browser`)

Chemins relatifs à `/api/auth/browser/v1`. Tous passent par la signature du proxy, et les écritures par le CSRF.

| Méthode et chemin | Rôle | Remarques |
|---|---|---|
| `GET /config` | Configuration publique d'allauth (méthodes de connexion, MFA disponibles) | Sans donnée personnelle [Vérifié : « *not user/authentication dependent* »] |
| `POST /auth/login` `{ "username", "password" }` | Connexion | 200 = connecté ; **401 avec le flow `mfa_authenticate`** = mot de passe correct, second facteur attendu ; 400 = identifiants faux (message identique que le compte existe ou non, L05 §4.7) ; 409 = déjà connecté. La limitation des tentatives d'allauth s'applique. |
| `POST /auth/2fa/authenticate` `{ "code" }` | Second facteur (TOTP ou code de récupération) | 200 = connecté |
| WebAuthn (passkeys) | Endpoints dédiés d'allauth | [Hypothèse] détail à lire dans la spécification au démarrage |
| `GET /auth/session` | État de la session allauth | 200, 401 (pas connecté ou flow en attente), 410 (session expirée) |
| `DELETE /auth/session` | **Déconnexion** côté serveur (L05 §4.6) | Méthode non sûre, donc CSRF exigé ; la déconnexion n'existe pas en `GET` (L04 AT-05). Elle termine aussi un aperçu en cours. |
| `POST /auth/reauthenticate` `{ "password" }` ; `POST /auth/2fa/reauthenticate` `{ "code" }` | Réauthentification avant une action sensible | Exigée quand notre API répond `REAUTH_REQUIRED` |
| `POST /account/password/change` `{ "current_password", "new_password" }` | Changer **son** mot de passe (U-08) | Lève le drapeau `mustChangePassword`. **Toutes les autres sessions** de l'utilisateur sont révoquées (L05 §4.6) [Hypothèse : comportement d'allauth à vérifier, sinon ajouté par un signal]. |
| `/account/authenticators/...` (TOTP, codes de récupération, WebAuthn) | Gérer **son** MFA (U-08) | Réauthentification exigée par allauth |

Gestion de **ses** sessions (U-09) : l'application `allauth.usersessions` garde la trace des sessions authentifiées d'un utilisateur [Vérifié par la BDD, L03 v2 §2.5 et rapport étape 3] ; son fonctionnement en mode headless reste à confirmer à l'installation [Hypothèse]. Repli : une petite table `user_session_index` (identifiant de session ↔ utilisateur), pour révoquer « toutes les sessions » d'un compte (U-02, U-10). Réglages et conditions de Cyber (`strategie-protection-donnees.md` §11 ter.2) : `USERSESSIONS_TRACK_ACTIVITY = False` ; ligne supprimée avec la session (à vérifier avec `clearsessions`) ; l'adresse IP enregistrée n'est **ni affichée** comme celle de l'utilisateur **ni utilisée** pour une décision tant que l'en-tête fiable du proxy n'est pas identifié, et elle n'est jamais copiée dans l'audit.

Pendant un **aperçu**, la lecture et la révocation de **ses** sessions sont refusées : **403 `FORBIDDEN`** (L04 U-09 « Non » en aperçu ; réponse à Q-QA-4). Les sessions de la cible ne sont jamais montrées.

### 2.3 Nos endpoints autour de la session

#### `GET /api/v1/auth/csrf` — obtenir le cookie CSRF

- **Rôle** : public (aucune session requise). Pas de ligne L04 : il ne lit aucune donnée.
- **Réponse** : `204 No Content` + `Set-Cookie: __Host-csrftoken=…; Secure; Path=/; SameSite=Strict`.
- Mise en œuvre : décorateur Django `ensure_csrf_cookie`. Django ne pose le cookie CSRF que si une page l'utilise ; pour une SPA, il faut le forcer [Vérifié : https://docs.djangoproject.com/en/5.2/howto/csrf/, 2026-10-23].
- **Idempotence** : naturelle (lecture).

#### `GET /api/v1/me` — qui suis-je, que puis-je faire ?

- **Rôle** : toute session valide, **y compris** pendant un flow MFA, un mot de passe temporaire ou un aperçu (c'est cet endpoint qui dit à l'interface quoi afficher).
- **Réponse 200** :

```json
{
  "user": {
    "id": "…", "username": "c.rolland", "displayName": "Camille Rolland",
    "globalRole": "STANDARD", "employeeId": "…", "mustChangePassword": false
  },
  "security": {
    "mfaRequired": true, "mfaEnrolled": true, "mfaVerified": true,
    "recentlyReauthenticatedUntil": "2026-10-23T15:10:00Z",
    "session": { "idleTimeoutSeconds": 1800, "absoluteExpiresAt": "2026-10-24T03:00:00Z" }
  },
  "departments": [
    { "id": "…", "name": "Caisses", "paletteColor": "teal", "sortOrder": 1,
      "level": "EDIT",
      "can": { "readPublished": true, "readDraft": true, "edit": true, "publish": true,
               "manageAbsences": true, "manageNotes": true, "seeContracts": true } },
    { "id": "…", "name": "Fruits et légumes", "paletteColor": "plum", "sortOrder": 2,
      "level": null, "can": { "readPublished": false } }
  ],
  "capabilities": { "isSuperAdmin": false, "searchEmployees": true, "administration": false, "preview": false },
  "preview": null
}
```

- `departments` contient **tous** les rayons actifs (la liste des rayons n'est pas secrète, L04 P-01) avec le niveau de l'utilisateur. `can.*` découle de la table des règles (L04 §5) ; l'interface s'en sert pour masquer des boutons, le serveur revérifie chaque action.
- En **aperçu**, `user`, `departments` et `capabilities` sont ceux de la **cible** ; `preview` = `{ "actorDisplayName", "targetUserId", "targetDisplayName", "startedAt", "expiresAt" }`.
- **Erreurs** : 401.
- Droits relus en base à **chaque** requête (L04 C12) : cet endpoint n'a pas de cache.

### 2.4 Jeton CSRF à travers le proxy

1. Au chargement, l'interface appelle `GET /api/v1/auth/csrf`.
2. Avant **chaque** requête non sûre, elle lit le cookie `__Host-csrftoken` dans `document.cookie` et l'envoie dans `X-CSRFToken` [Vérifié : méthode décrite par Django, https://docs.djangoproject.com/en/5.2/howto/csrf/]. Le cookie CSRF doit donc rester lisible par le JavaScript (`CSRF_COOKIE_HTTPONLY = False`, valeur par défaut [Vérifié, settings Django 5.2]). Ce n'est pas une faiblesse : le jeton ne sert qu'à prouver que la requête vient de notre page, et le cookie de **session** reste `HttpOnly`.
3. Django **change** le jeton à la connexion. Relire le cookie à chaque requête évite tout jeton périmé [Hypothèse forte : comportement de `rotate_token` à la connexion].
4. Django vérifie aussi `Origin` contre `CSRF_TRUSTED_ORIGINS` = **l'origine exacte** du site, sans joker (L04 §4.2, RB-18).
5. Django Ninja : la protection CSRF est désactivée par défaut, mais activée **automatiquement** pour l'authentification par cookie (`django_auth`, `APIKeyCookie`) [**Non vérifié en source primaire** : vu seulement via les résultats de recherche du 2026-10-23 citant https://django-ninja.dev/reference/csrf/, page renvoyant 404 à l'outil. La v1 disait à tort que l'Architecte l'avait lue : il l'avait lui aussi vue via des résultats de recherche (revue Architecte A-14, corrigé dans L01 v2.1 §3.1)]. **[Recommandation]** Ne pas dépendre de ce seul automatisme : le middleware `CsrfViewMiddleware` de Django reste actif sur tout `/api/`, et un test vérifie qu'une écriture sans jeton échoue sur **chaque** route (L04 AT-04).

### 2.5 Réglages de session et de cookies (rappel des exigences)

| Réglage | Valeur | Source |
|---|---|---|
| `SESSION_ENGINE` | Base de données (sessions révocables) | L05 §4.10 |
| `SESSION_COOKIE_NAME` / `CSRF_COOKIE_NAME` | `__Host-sessionid` / `__Host-csrftoken` (défauts Django : `sessionid`, `csrftoken`) | L04 §4.2. En local sur `http://localhost`, le préfixe `__Host-` exige `Secure` : noms sans préfixe en développement seulement [Hypothèse] |
| `SESSION_COOKIE_SAMESITE`, `CSRF_COOKIE_SAMESITE` | `"Strict"` (défaut Django : `"Lax"` [Vérifié pour le CSRF]) | L04 §4.2 |
| `SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE` | `True` | L05 §4.4 |
| `SESSION_COOKIE_AGE` | Durée **absolue** maximale du profil le plus long (et non 2 semaines). Le délai d'inactivité par profil est contrôlé par notre middleware (§5.2) : `auth_at` et `last_seen_at` dans la session, comparés aux durées de L05 §4.5. | L05 §4.5, DS-4 |
| `SESSION_SAVE_EVERY_REQUEST` | `False` ; `last_seen_at` mis à jour au plus une fois par minute (pour limiter les écritures en base) | [Recommandation] |
| `CSRF_TRUSTED_ORIGINS`, `ALLOWED_HOSTS` | Valeurs **exactes** par environnement, sans joker | RB-18 |
| `SECURE_PROXY_SSL_HEADER` | Réglé seulement **après** la vérification de `x-nf-sign` (le middleware de signature passe en premier) | L05 T-28 ; avertissement de Django [Vérifié] |

### 2.6 MFA, mot de passe temporaire, réauthentification : qui bloque quoi

Le middleware `ActorContext` (§5.2) calcule, à chaque requête, l'état de l'utilisateur relu **en base** :

| État | Endpoints encore permis | Sinon |
|---|---|---|
| Compte désactivé | aucun | 401 + session supprimée (L04 AT-02) |
| MFA exigé (SUPER_ADMIN, et toute personne qui a Édition, L05 §4.3) mais **non enregistré** | `GET /me`, `GET /auth/csrf`, enrôlement MFA (allauth), déconnexion | 403 `MFA_ENROLLMENT_REQUIRED` |
| MFA enregistré mais non vérifié dans la session | flow allauth `mfa_authenticate` | allauth répond 401 avec le flow ; nos routes 403 `MFA_REQUIRED` |
| Mot de passe temporaire | `GET /me`, `GET /auth/csrf`, changement de mot de passe, déconnexion | 403 `PASSWORD_CHANGE_REQUIRED` |
| Action sensible sans réauthentification récente | — | 403 `REAUTH_REQUIRED` ; l'interface ouvre la boîte « Confirmez votre mot de passe » puis rejoue la requête **avec la même clé d'idempotence** |

Réauthentification : nous lisons la date de dernière authentification qu'allauth enregistre dans la session [Hypothèse : fonction utilitaire d'allauth, du type `did_recently_authenticate`, à confirmer] ; durée de validité : 5 minutes [Recommandation].

### 2.7 Réinitialisation par l'admin (D-019)

`POST /api/v1/admin/users/{userId}/password-reset` (§3.9.3) : le SUPER_ADMIN obtient un mot de passe temporaire **affiché une seule fois** ; l'utilisateur doit le changer à la connexion suivante ; toutes ses sessions sont révoquées. Il n'existe **aucune** route de réinitialisation libre (« mot de passe oublié ») : sur l'écran de connexion, le lien « Mot de passe oublié ? » affiche seulement « Adressez-vous à l'administrateur ».

---

## 3. Endpoints du MVP

### 3.0 Lecture des fiches

Chaque endpoint est décrit avec : **Droit** (référence à la ligne de L04), **Paramètres**, **Corps**, **Réponse**, **Erreurs**, **Idempotence**. Les erreurs communes à tous (401, 403 `CSRF_FAILED`, 403 `PREVIEW_READ_ONLY` pour les écritures, 403 `MFA_*`, 422 `VALIDATION_ERROR`, 429, 500, 503) ne sont pas répétées.

Notation des droits : **SA** = SUPER_ADMIN ; **Éd(R)** / **Lec(R)** = Édition / Lecture sur le rayon R ; **Conc.** = salarié concerné (L04 §2).

Vue d'ensemble :

| # | Méthode et chemin | L04 |
|---|---|---|
| 3.1 | `GET /healthz` (sondes de Render, hors signature) ; `GET /api/v1/health`, `GET /api/v1/health/db` (réveil depuis l'interface) | — (public, sans donnée) |
| 3.2 | `GET /api/v1/departments` | P-01 |
| 3.3 | `GET /api/v1/departments/{departmentId}/weeks/{isoWeek}` | P-02, P-03, P-04, P-09, P-10, S-06, S-07, A-04, A-05, E-01, E-05, N-02, N-03 |
| 3.3.4 | `GET /api/v1/departments/{departmentId}/weeks/{isoWeek}/employees/{employeeId}/context` | S-07, A-05, E-02 (C4) |
| 3.4 | `POST /api/v1/departments/{departmentId}/weeks/{isoWeek}/draft/save` | P-05, S-01 à S-05 |
| 3.5 | `POST /api/v1/departments/{departmentId}/weeks/{isoWeek}/publications` ; `GET` (historique) | P-06, P-11 |
| 3.6 | `GET /api/v1/me/schedule` | S-06 Conc., A-04 Conc., E-05 Conc., N-02 (C1) |
| 3.6b | `GET /api/v1/me/login-history` (v1.1) | J-02 |
| 3.7 | `GET/POST /api/v1/absences`, `PATCH/DELETE /api/v1/absences/{id}` | A-01 à A-06 |
| 3.8 | `GET /api/v1/employees/search` | E-02 |
| 3.8b | Notes : `POST /api/v1/departments/{departmentId}/notes`, `PATCH/DELETE /api/v1/notes/{id}` | N-01 |
| 3.9 | `/api/v1/admin/...` | E-03 à E-08, U-01 à U-10, C-02 à C-05, J-01 |
| 3.10 | `POST/DELETE /api/v1/admin/preview` | U-11, U-12, C9 |

### 3.1 Santé (réveil)

#### `GET /healthz` — sonde de Render (v1.1, revue Architecte A-02)

- **Pourquoi** : si Render est configuré avec un chemin de santé, ses sondes arrivent **directement**, sans passer par Netlify, donc **sans** `x-nf-sign`. Sans exemption, le middleware n° 0 les refuserait en 403 et chaque déploiement échouerait.
- **Règle** : `GET /healthz` est le **seul** chemin exempté de la vérification de signature. Il est **hors** de `/api/`, et le proxy Netlify ne le relaie pas. L'exemption est une **liste blanche d'un chemin exact** (`/healthz`, méthode `GET` seulement, sans paramètre), et non un préfixe.
- **Réponse 200** : corps texte `ok`. Aucune session, aucune base, aucune version, aucun nom d'hôte, aucun en-tête de diagnostic. Toute autre méthode → 405.
- **Test** : un test parcourt **toutes** les routes montées et vérifie qu'aucune autre n'échappe à la signature (L09 §5.4).
- Au MVP, L01 v2.1 §7.3 recommande de **ne configurer aucun** chemin de santé sur Render. Cette route est prête pour le cas où le prototype montrerait qu'il en faut un.

#### `GET /api/v1/health`

- **Droit** : public (pas de session). Passe par le proxy et par la **vérification de la signature**, comme toute route de `/api/`. Il sert au **réveil** depuis l'interface (§4.2).
- **Réponse 200** : `{ "status": "ok" }`. **Rien d'autre** : ni version, ni nom d'hôte, ni horodatage du serveur, ni secret. La version déployée est réservée aux diagnostics du SUPER_ADMIN (C-05).
- **Ne touche pas la base** : il répond dès que le processus Django tourne, ce qui suffit à réveiller Render.
- **Pas de limite par client** (l'IP vue par l'API est commune à tous derrière le proxy, §5.2 bis), seulement un plafond **global** large (600 requêtes par minute) : il ne lit rien et ne coûte presque rien [Recommandation, Cyber API-2].

#### `GET /api/v1/health/db`

- Même chose, mais exécute `SELECT 1` pour réveiller Neon (veille après 5 min, L01 §5.4). Réponse 200 `{ "status": "ok" }` ou 503 `DATABASE_UNAVAILABLE`. Aucune donnée lue.

### 3.2 `GET /api/v1/departments` — liste des rayons

- **Droit** : P-01, tout utilisateur connecté.
- **Réponse 200** : `{ "departments": [ { "id", "name", "paletteColor", "sortOrder" } ] }` (rayons actifs). Le niveau de l'utilisateur est dans `/me`.
- **Idempotence** : lecture.

### 3.3 `GET /api/v1/departments/{departmentId}/weeks/{isoWeek}` — vue semaine d'un rayon

**Une seule requête par vue semaine** (L08 §15.1). Sert aussi la vue **jour** sur téléphone (l'interface filtre le jour dans la réponse) et la ligne « Voir ce que voient les salariés ».

#### 3.3.1 Droit et paramètres

| Paramètre | Valeurs | Défaut |
|---|---|---|
| `departmentId` (chemin) | UUID | — |
| `isoWeek` (chemin) | `YYYY-Www` | — |
| `mode` (requête) | `draft` \| `published` | `draft` si l'utilisateur a Éd(R) ou est SA ; `published` sinon |

| Qui | Résultat |
|---|---|
| SA, Éd(R) | `mode=draft` : brouillon (P-03, P-10). `mode=published` : version publiée, comme un lecteur. |
| Lec(R) | Version publiée seulement (P-02, P-09). `mode=draft` → **403 `FORBIDDEN`** (L04 AP-03) : aucune donnée de brouillon dans le corps. |
| Auc(R), y compris un salarié en renfort dans R | **403 `FORBIDDEN_DEPARTMENT`**. Il voit ses propres créneaux de R par « Mon planning » (C1). |
| Rayon inexistant ou inactif | 404 `NOT_FOUND` |
| Aperçu | Comme la cible (C9) |

Une semaine jamais sauvegardée renvoie **200** avec des listes vides et `planning.exists: false` : la consultation ne crée **rien** en base (L03 §2.9).

#### 3.3.2 Réponse 200

```json
{
  "mode": "DRAFT",
  "week": {
    "isoWeek": "2026-W44", "startDate": "2026-10-26", "endDate": "2026-11-01",
    "days": [
      { "date": "2026-10-26", "isoWeekday": 1, "holiday": null, "dstChange": null },
      { "date": "2026-11-01", "isoWeekday": 7, "holiday": { "label": "Toussaint" }, "dstChange": null }
    ]
  },
  "department": { "id": "…", "name": "Caisses", "paletteColor": "teal" },
  "planning": {
    "exists": true,
    "state": "PUBLISHED_WITH_CHANGES",
    "draftVersion": 7,
    "notesVersion": 2,
    "draftUpdatedAt": "2026-10-23T08:51:00Z",
    "draftUpdatedBy": { "displayName": "Marc Ferrandi" },
    "lastPublication": {
      "number": 2, "publishedAt": "2026-10-22T15:05:00Z",
      "publishedBy": { "displayName": "Camille Rolland" }, "sourceDraftVersion": 5, "sourceNotesVersion": 1
    },
    "unpublishedChanges": { "changedShiftCount": 3, "affectedEmployeeIds": ["…", "…"],
                            "changedDays": [ { "employeeId": "…", "date": "2026-10-30" }, { "employeeId": "…", "date": "2026-10-31" } ],
                            "notesChanged": true, "publishedWorkedMinutesInDepartment": 6360 }
  },
  "permissions": { "level": "EDIT", "canEdit": true, "canPublish": true,
                   "canManageAbsences": true, "canManageNotes": true, "canSeeContracts": true },
  "settings": { "timeZone": "Europe/Paris", "breakMinutesPerHour": 3, "breakRule": "PER_DAY_FLOOR",
                "minDailyRestMinutes": 660, "snapMinutes": 15, "contractToleranceMinutes": 0,
                "shortNoticeDays": 7, "today": "2026-10-24", "rulesVersion": 1 },
  "departmentTotals": { "workedMinutesInDepartment": 6420, "teamWorkedMinutesAllDepartments": 6600 },
  "employees": [
    {
      "id": "…", "firstName": "Noé", "lastName": "Garnier", "displayName": "Noé Garnier",
      "homeDepartmentId": "…",
      "membership": "MEMBER",
      "weeklyContractMinutes": 2100,
      "totals": { "workedMinutes": 2160, "breakMinutes": 105, "contractDeltaMinutes": 60,
                  "contractDeltaStatus": "COMPUTED",
                  "workedMinutesThisDepartment": 1980 },
      "days": [ { "date": "2026-10-26", "workedMinutes": 420, "breakMinutes": 21 } ]
    }
  ],
  "shifts": [
    { "id": "…", "employeeId": "…", "workDate": "2026-10-31", "start": "06:00", "end": "13:00",
      "endsNextDay": false, "workedMinutes": 420, "neutralized": false }
  ],
  "externalShifts": [
    { "employeeId": "…", "workDate": "2026-10-29", "start": "07:00", "end": "10:00",
      "endsNextDay": false, "departmentId": "…", "kind": "OUTGOING_REINFORCEMENT" }
  ],
  "neighbors": {
    "previous": [ { "employeeId": "…", "workDate": "2026-10-25", "start": "13:00", "end": "21:00", "endsNextDay": false, "departmentId": "…" } ],
    "next":     [ { "employeeId": "…", "workDate": "2026-11-02", "start": "06:00", "end": "12:00", "endsNextDay": false, "departmentId": "…" } ]
  },
  "absences": [ { "id": "…", "employeeId": "…", "kind": "LEAVE", "startDate": "2026-10-26", "endDate": "2026-10-31" } ],
  "notes": [ { "id": "…", "date": "2026-10-29", "scope": "DEPARTMENT", "body": "Livraison exceptionnelle à 6 h" } ],
  "alerts": [
    { "code": "DAILY_REST_SHORT", "severity": "WARNING", "employeeId": "…", "date": "2026-10-31",
      "details": { "restMinutes": 540, "thresholdMinutes": 660,
                   "fromShift": { "workDate": "2026-10-30", "end": "21:00" },
                   "toShift":   { "workDate": "2026-10-31", "start": "06:00" } } }
  ]
}
```

Règles de construction :

| Champ | Contenu exact | Projection selon les droits |
|---|---|---|
| `planning.unpublishedChanges` (v1.1, revue UI/UX) | Différence entre le brouillon et la **dernière publication**, calculée par le serveur en comparant `shift_draft.id` et `shift_published.source_shift_id` (créneau ajouté, supprimé ou dont un champ horaire ou le salarié a changé). `changedDays` = couples (salarié, jour) touchés, pour marquer les cellules « modifié » **sans seconde requête** ; `publishedWorkedMinutesInDepartment` = total du rayon dans la version publiée (« version publiée : 106 h », L08 §5.3). Absent si le planning n'a jamais été publié. | **Absent** pour Lec(R) (P-04) |
| `planning.state` | `NEVER_SAVED`, `DRAFT_ONLY`, `PUBLISHED`, `PUBLISHED_WITH_CHANGES` (déduit, L03 v2 §2.9). `PUBLISHED_WITH_CHANGES` si `draftVersion > sourceDraftVersion` **ou** `notesVersion > sourceNotesVersion` de la dernière publication. Pour un lecteur : `PUBLISHED` ou `NOT_PUBLISHED` seulement. | `draftVersion`, `notesVersion`, `draftUpdatedBy`, `unpublishedChanges`, `lastPublication.source*Version` : **absents** pour Lec(R) (P-04) |
| `employees` | Salariés dont le **rayon effectif** est R au moins un jour de la semaine (rattachement daté compris, D-011), **plus** ceux qui ont un créneau dans le planning de R (renfort entrant, `membership: "REINFORCEMENT_ONLY"`). `membership` : `MEMBER`, `TEMPORARY_ASSIGNMENT`, `REINFORCEMENT_ONLY`. Salariés actifs, plus les inactifs qui ont un créneau cette semaine. | `weeklyContractMinutes`, `contractDeltaMinutes`, `contractDeltaStatus` : seulement si E-05 l'autorise (SA, Éd(R), et **jamais** pour un renfort entrant, E-06) ; absents pour Lec(R) (C2), sauf pour la propre ligne du lecteur (Conc.) |
| `employees[].totals` | `workedMinutes` = tous rayons (R-2) ; `workedMinutesThisDepartment` = planning de R seulement | **Lec(R)** (v1.1, L04 v1.2 C2) : pour un **collègue**, seulement `workedMinutesThisDepartment`, `breakMinutes` et `days[]` calculés **sur R** ; `workedMinutes` tous rayons est **absent** (il révélerait ses heures ailleurs). Pour **sa propre** ligne : tout. |
| `departmentTotals` (v1.1, QA C-05) | `workedMinutesInDepartment` = Σ des créneaux comptés **du planning de R** (même nombre que `total_worked_minutes` de la publication, aux créneaux neutralisés près) ; `teamWorkedMinutesAllDepartments` = Σ des totaux tous rayons des salariés de la liste | Lec(R) : seulement `workedMinutesInDepartment`. Libellés d'interface distincts : « Heures planifiées dans ce rayon » et « Heures de l'équipe, tous rayons » (choix d'affichage : L08 §2.5). |
| `shifts` | Créneaux du planning de R dans la version demandée (`shift_draft` ou dernière `shift_published`). `workedMinutes` = durée réelle (R-1). `neutralized: true` = créneau pendant une absence (R-6), affiché mais non compté. | — |
| `externalShifts` | Créneaux des salariés de la liste dans **d'autres** rayons, cette semaine : renforts **sortants** (S-07, L03 §4.2) et autres engagements. Version utilisée pour chaque autre rayon R2 : le **brouillon** si l'utilisateur est SA ou a Éd(R2), sinon la **version publiée** (C4 : jamais le brouillon d'un rayon sans Édition). La même règle sert aux totaux tous rayons et aux alertes. | SA, Éd(R) : comme décrit. **Lec(R)** (v1.1, Cyber API-1, L04 v1.2 C2 et S-07) : **aucun** créneau d'un collègue dans un autre rayon, même anonymisé ; seulement **ses propres** créneaux ailleurs (il les voit de toute façon dans « Mon planning »). La proposition v1 « autre rayon, sans nom » est **retirée**. |
| `neighbors` | Pour chaque salarié de la liste : ses créneaux dont `workDate` tombe dans les **3 jours avant** `startDate` et les **2 jours après** `endDate` (justification : `regles-metier.md` R-7.5), tous rayons confondus (même règle de version que `externalShifts`). Sert au repos de 11 h entre deux semaines (R-7.5). | SA, Éd(R) : comme décrit. **Lec(R)** : seulement **ses propres** voisins. Un lecteur ne modifie rien : il n'a pas besoin de recalculer les alertes des autres dans le navigateur. |
| `absences` | Absences qui touchent la semaine, salariés de la liste | Lec(R) : catégorie et dates, seulement si la semaine a **au moins une publication**, et alors **dès leur enregistrement**, même ajoutées après la dernière publication (L04 v1.1 C10, L11 Q4 et Q7) ; jamais l'auteur. Semaine jamais publiée : `absences: []`. Renfort entrant : visible pour Éd(R) (A-05). |
| `notes` | Notes de rayon (R) et notes du magasin, pour la semaine. Chaque note : `{ id, date, scope: "DEPARTMENT" \| "STORE", body }` (plus de champ `audience` : colonne retirée par L03 v3 B-02) | Éd(R), SA : table de travail `day_note` (notes de R et du magasin, état actuel). Lec(R) : notes lues dans **`day_note_published`** de la **dernière publication de R**, qui contient les notes de R **et** celles du magasin telles qu'elles étaient à cette publication (`department_id` `NULL` = magasin, L03 v3 §2.13.1, B-03). Semaine jamais publiée : `notes: []`. |
| `alerts` | Calculées par le serveur (`regles-metier.md`), sur la vue demandée : brouillon de R + versions visibles des autres rayons | SA, Éd(R) : toutes. **Lec(R)** (v1.1, L04 v1.2 C2) : **seulement les alertes qui le concernent lui-même** ; aucune alerte sur un collègue (repos, chevauchement entre rayons, écart au contrat). |
| `week.days[].dstChange` | `null` ou `{ "type": "SPRING_FORWARD" \| "FALL_BACK", "dayLengthMinutes": 1380 \| 1500 }` | — |

**Erreurs** : 403 `FORBIDDEN_DEPARTMENT`, 403 `FORBIDDEN` (`mode=draft` sans Édition), 404, 422 (semaine invalide).
**Idempotence** : lecture.

#### 3.3.3 Format d'une alerte

`{ "code", "severity": "WARNING" | "INFO", "employeeId", "date", "shiftIds"?: [...], "details": {...} }`. Codes et détails : `regles-metier.md` §10. Le texte affiché est construit par l'interface à partir du code et des chiffres (« Repos 9 h », L08 §6), jamais renvoyé déjà rédigé, pour rester traduisible et testable.

**Alerte de délai court (décision D-022, v1.1)** : code **`SHORT_NOTICE_CHANGE`** (WARNING, **jamais bloquante**), règle exacte dans `regles-metier.md` R-10. Une alerte par couple (salarié, jour) dont les horaires diffèrent de la **dernière publication** (ou, si la semaine n'a jamais été publiée, par jour qui a au moins un créneau), quand ce jour est à **moins de `shortNoticeDays` jours** de la date du jour à Paris. `details = { "daysAhead": 2, "shortNoticeDays": 7, "change": "ADDED" | "REMOVED" | "MODIFIED" }`.
- Elle est renvoyée avec les autres alertes dans la réponse de **sauvegarde** (§3.4.3) et de la **vue semaine** en mode brouillon, et **rappelée** dans la réponse de **publication** (§3.5), pour le récapitulatif « Publier ».
- Visible des seuls SA et Éd(R) : un lecteur ne la reçoit jamais (elle porte sur la préparation).
- Libellé proposé à l'interface (au lieu de « attention vous êtes en train de modifier un jour inférieur à 1 semaine de délais ») : **« Modification à moins de 7 jours : samedi 31 octobre (dans 2 jours). Pensez à prévenir Noé Garnier. »** ; en titre de liste : **« Changements à court délai (moins de 7 jours) »**. Le chiffre 7 vient du paramètre.
- `settings.today` (date du jour à Paris, calculée par le serveur) est renvoyé pour que la copie TypeScript fasse le même calcul sans dépendre de l'horloge du poste.

#### 3.3.4 `GET …/weeks/{isoWeek}/employees/{employeeId}/context` — avant de placer un renfort

- **Droit** : SA, Éd(R) (C4, S-07, A-05). Lec(R) → 403.
- **Rôle** : quand le manager choisit un salarié **qui n'est pas encore dans la grille** (recherche E-02), l'interface a besoin de ses engagements pour les alertes immédiates.
- **Réponse 200** : `{ "employee": { "id", "displayName", "homeDepartmentName" }, "externalShifts": [...], "neighbors": {...}, "absences": [...] }` (mêmes formats et mêmes règles de version qu'au §3.3.2). **Jamais** le contrat (E-06), ni les brouillons d'un rayon sans Édition, ni les notes.
- **Erreurs** : 404 si le salarié est inexistant ou inactif.

### 3.4 Sauvegarde par lot du brouillon

#### `POST /api/v1/departments/{departmentId}/weeks/{isoWeek}/draft/save`

- **Droit** : P-05 et S-01 à S-05 : SA ou Éd(R). Pour un **transfert** vers un autre rayon R2 : Édition sur R **et** sur R2 (C5).
- **Idempotence** : **clé exigée** (`Idempotency-Key`), mémorisée dans `planning_week.last_save_key` (L03 §6.1).

##### 3.4.1 Corps

```json
{
  "expectedDraftVersion": 7,
  "changes": {
    "create": [ { "ref": "tmp-12", "employeeId": "…", "workDate": "2026-10-31",
                  "start": "16:00", "end": "20:00", "endsNextDay": false } ],
    "update": [ { "id": "…", "employeeId": "…", "workDate": "2026-10-28",
                  "start": "09:30", "end": "12:30", "endsNextDay": false } ],
    "delete": [ "…" ],
    "transfer": [ { "id": "…", "targetDepartmentId": "…" } ]
  }
}
```

- `expectedDraftVersion` : la version chargée (0 pour une semaine jamais sauvegardée).
- `update` remplace **tous** les champs horaires du créneau (pas de mise à jour partielle : plus simple à vérifier). Le rayon ne fait **pas** partie d'un créneau (L03 §4.1) : on change de rayon par `transfer`.
- `transfer` : retire le créneau du brouillon de R et le recrée dans le brouillon de R2, même semaine. Il augmente aussi la version du brouillon de R2 (l'éditeur de R2 recevra 409 s'il sauvegarde depuis une version plus ancienne, ce qui est le comportement voulu). [Recommandation] Cette opération est dans le MVP parce que L08 §4 propose « Changer le rayon d'un créneau » ; si elle paraît trop complexe, elle peut attendre, et un créneau se déplace alors en le supprimant dans R puis en le créant dans R2.
- Tout champ inconnu → 422 (dont `departmentId`, `publishedAt`… : le rayon vient **toujours** de la base, L04 AC-10).

##### 3.4.2 Traitement (dans cet ordre, une seule transaction)

1. Schéma, plafond de 500 opérations, formats.
2. `authorize(P-05, R)` ; pour chaque `transfer`, `authorize(P-05, R2)`.
3. Clé déjà vue ? Si `last_save_key = clé` **et** `draft_version = expectedDraftVersion + 1` : c'est un **réessai** de la même sauvegarde → réponse 200 avec l'état actuel, `"replayed": true`, sans rien réécrire.
4. Lot vide → 200 sans changer de version (L03 §6.1).
5. `INSERT … ON CONFLICT DO NOTHING` de `planning_week`, puis `UPDATE … SET draft_version = draft_version + 1 … WHERE draft_version = :expected RETURNING` : **verrou de ligne** et vérification de version en une instruction. 0 ligne → **409 `VERSION_CONFLICT`**. Pour les transferts, les lignes `planning_week` de R2 sont verrouillées **dans l'ordre de leurs identifiants** (pour éviter un interblocage entre deux transactions).
6. Chaque `id` de `update`, `delete` ou `transfer` doit appartenir au brouillon **de ce planning** ; sinon → **404 `NOT_FOUND`** pour tout le lot (L04 AC-01).
7. Chaque `employeeId` : existe, actif (L04 C3) ; n'importe quel rayon d'origine est permis (D-010, D-015) → sinon 422 `EMPLOYEE_INACTIVE`.
8. Horaires : R-1 de `regles-metier.md` (ordre, minutes entières, `workDate` dans la semaine, heure unique les nuits de changement d'heure) → 422 `SHIFT_INVALID_TIMES`, `SHIFT_OUTSIDE_WEEK`, `TIME_NOT_UNIQUE_DST`.
9. On calcule **en mémoire** le brouillon résultant, puis les chevauchements **dans le même rayon** (R-8) → 422 `SHIFT_OVERLAP` avec **tous** les cas d'un coup (pas seulement le premier). (v1.1, L03 v3 B-01, revue BDD 2-04) La comparaison inclut les créneaux **du brouillon du même rayon** des semaines **précédente et suivante** (ceux qui figurent dans `neighbors`), puisque la base refuse aussi ces chevauchements. Le détail cite alors l'autre créneau avec sa semaine (`details.conflicts[].otherWeek`). Pour un transfert, la même vérification porte sur le rayon cible R2.
10. Écritures : suppressions, puis modifications, puis créations, puis transferts. Chaque requête filtre par `planning_week_id` (L03 §6.1). La colonne `shift_draft.department_id` est **toujours** recopiée depuis le planning (R pour une création, R2 pour un transfert), **jamais** depuis le client ; la FK composée `(planning_week_id, department_id, week_start)` de L03 v3 §2.10.2 garantit la cohérence.
11. Audit `PLANNING.SAVE` (identifiants et version seulement, pas de contenu) si le planning a déjà été publié (L05 §6.1 : « modification d'un planning déjà publié »).
12. `COMMIT` : la contrainte d'exclusion différée sert de **filet** ; si elle échoue malgré l'étape 9, la réponse est 422 `SHIFT_OVERLAP` sans détail fin, et l'incident est journalisé.
13. **Après** le commit, calcul des totaux et des alertes (lecture seule).

##### 3.4.3 Réponse 200

```json
{
  "draftVersion": 8,
  "replayed": false,
  "createdIds": { "tmp-12": "9b1e…" },
  "transferred": [ { "id": "…", "newId": "…", "targetDepartmentId": "…", "targetDraftVersion": 4 } ],
  "week": { "...": "même objet que GET …/weeks/{isoWeek}?mode=draft (§3.3.2)" }
}
```

Le serveur renvoie la **vue complète recalculée** : l'interface remplace ses totaux et ses alertes par ceux du serveur, qui font foi (L01 §8.2 point 4). Pour environ 30 salariés, le poids reste faible (quelques dizaines de Kio).

##### 3.4.4 Conflit : 409 `VERSION_CONFLICT` détaillé

```json
{
  "error": {
    "code": "VERSION_CONFLICT",
    "message": "Ce planning a été modifié par quelqu'un d'autre. Vos modifications n'ont pas été enregistrées.",
    "details": {
      "expectedDraftVersion": 7,
      "currentDraftVersion": 9,
      "updatedAt": "2026-10-23T08:51:00Z",
      "updatedBy": { "displayName": "Marc Ferrandi" },
      "yourChanges": [ { "op": "update", "ref": "…", "employeeId": "…", "workDate": "2026-10-31" } ],
      "missingShiftIds": [ "…" ],
      "currentDraft": { "shifts": [ "…mêmes objets que shifts au §3.3.2…" ] }
    },
    "requestId": "r-…"
  }
}
```

- `yourChanges` : résumé des opérations **refusées** (salarié + jour), calculé à partir de la requête.
- `missingShiftIds` : créneaux que tu voulais modifier ou supprimer et qui n'existent plus dans le brouillon actuel.
- `currentDraft.shifts` : le brouillon **actuel** complet. L'interface le compare à la version qu'elle avait chargée pour lister « les modifications de Marc touchent : Théo Bellanger (mar.) » (L08 §5.4), puis propose « Recharger et réappliquer mes modifications ». Aucune table d'historique n'est nécessaire (L03 §6.1).
- `updatedBy` est affiché : la personne a forcément Édition sur ce rayon, donc elle est connue de l'utilisateur (L08 §5.4, dernier point).
- **Pas d'« Écraser »** dans le MVP, pour personne (DM-10). Un écrasement ne serait qu'une nouvelle sauvegarde avec `expectedDraftVersion = currentDraftVersion` après réapplication ; aucun endpoint spécial.
- Audit : `PLANNING.CONFLICT` (L05 §6.1).

**Autres erreurs** : 403, 404, 422 (catalogue §1.6).

### 3.5 Publication

#### `POST /api/v1/departments/{departmentId}/weeks/{isoWeek}/publications`

- **Droit** : P-06 : SA ou Éd(R), condition C6.
- **Idempotence** : **clé exigée** (`Idempotency-Key`), stockée dans `planning_publication.idempotency_key` (`UNIQUE`, L03 §2.10.3).
- **Corps** : `{ "expectedDraftVersion": 8, "expectedNotesVersion": 2 }`. `expectedNotesVersion` est **facultatif** [Recommandation] : s'il est fourni et diffère de `notes_version`, réponse 409 `VERSION_CONFLICT` (`details.currentNotesVersion`), pour ne pas publier une note que l'utilisateur n'a pas vue. L03 v2 §6.2 ne vérifie que `draft_version` : c'est compatible, la vérification s'ajoute.
- **Principe** : publie **le dernier brouillon sauvegardé**, et seulement lui. **[Recommandation]** Si l'écran contient des modifications non sauvegardées, l'interface appelle d'abord la sauvegarde (§3.4), montre le récapitulatif (L08 §5.3) à partir de la réponse, puis publie. Pour l'utilisateur, « Publier » sauvegarde aussi ; techniquement, ce sont deux requêtes courtes, chacune bien en dessous des 26 s, avec chacune sa clé.

Traitement (une transaction, L03 §6.2) :

1. `authorize(P-06, R)` (toujours **avant** le rejeu : un utilisateur qui a perdu Édition reçoit 403, pas la publication mémorisée).
2. Clé déjà utilisée **pour ce planning** → 200 avec la publication existante, `"replayed": true`. Clé utilisée pour un autre planning → 422 `IDEMPOTENCY_KEY_REUSED`.
3. `SELECT id, draft_version, notes_version … FOR UPDATE` ; planning inexistant → 422 `NOTHING_TO_PUBLISH` ; `draft_version ≠ expectedDraftVersion` (ou `notes_version ≠ expectedNotesVersion` s'il est fourni) → **409 `VERSION_CONFLICT`** (mêmes détails qu'au §3.4.4).
4. La dernière publication a déjà `source_draft_version = draft_version` **et** `source_notes_version = notes_version` → 200 avec cette publication, `"alreadyPublished": true` : rien de nouveau n'est créé. Si **seules les notes** ont changé, une nouvelle publication est créée (voulu, L03 v2 §6.2).
5. Calcul de `worked_minutes` de chaque créneau (R-1, en UTC) et des totaux ; `rules_snapshot` (paramètres en vigueur, dont `break_rule` et `contract_tolerance_minutes`).
6. Insertion de `planning_publication` (numéro = maximum + 1, `source_draft_version`, `source_notes_version`), puis de `shift_published`, puis de **`day_note_published`** (toutes les notes de R **et** du magasin pour la semaine, L03 v3 §6.2 ; plus de filtre `audience`, colonne retirée).
7. Audit `PLANNING.PUBLISH` (semaine, rayon, numéro, `draft_version`, `notes_version`).
8. `COMMIT` : les salariés voient la nouvelle version **à cet instant** (L03 §6.2).

**Réponse 201** (création) ou **200** (réessai ou déjà publié) :

```json
{
  "publication": { "number": 3, "publishedAt": "2026-10-23T09:02:00Z", "sourceDraftVersion": 8,
                   "sourceNotesVersion": 2, "shiftCount": 41, "totalWorkedMinutes": 6600 },
  "replayed": false,
  "alreadyPublished": false,
  "alerts": [ "…alertes non bloquantes de la version publiée…" ]
}
```

Les alertes **ne bloquent pas** la publication (cahier §3.9). Le récapitulatif « Publier malgré 2 alertes » est un garde-fou d'interface. Les alertes **`SHORT_NOTICE_CHANGE`** (D-022) y sont **rappelées** en tête, sous le titre « Changements à court délai (moins de 7 jours) », avec la liste des salariés à prévenir. Elles sont calculées **avant** l'insertion de la publication (par rapport à la publication précédente), puisqu'après publier, il n'y a plus de différence.

**Erreurs** : 403, 404, 409, 422 (`NOTHING_TO_PUBLISH`, `IDEMPOTENCY_KEY_REUSED`).

#### `GET /api/v1/departments/{departmentId}/weeks/{isoWeek}/publications`

- **Droit** : P-11 : SA, Éd(R). Lec(R) → 403.
- **Réponse** : `{ "publications": [ { "number", "publishedAt", "publishedBy": { "displayName" }, "sourceDraftVersion", "shiftCount", "totalWorkedMinutes" } ] }`, de la plus récente à la plus ancienne.
- Le **contenu** d'une ancienne publication (`GET …/publications/{number}`) est [Hors MVP] ; le MVP montre seulement la dernière (`GET …/weeks/{isoWeek}?mode=published`).

### 3.6 `GET /api/v1/me/schedule` — « Mon planning »

- **Droit** : salarié concerné (L04 §1.3), quel que soit son niveau sur les rayons ; **toujours** la version publiée (D-009) : jamais un brouillon, même pour un éditeur qui consulte son propre planning.
- **Paramètres** : `week=YYYY-Www` (défaut : semaine en cours, heure de Paris), ou `from=YYYY-MM-DD&to=YYYY-MM-DD` (6 semaines au plus).
- **Réponse 200** :

```json
{
  "hasEmployeeProfile": true,
  "employee": { "id": "…", "displayName": "Théo Bellanger", "homeDepartment": { "id": "…", "name": "Caisses", "paletteColor": "teal" } },
  "weeks": [
    {
      "isoWeek": "2026-W44", "startDate": "2026-10-26", "endDate": "2026-11-01",
      "days": [ { "date": "2026-11-01", "holiday": { "label": "Toussaint" }, "dstChange": null,
                  "workedMinutes": 240, "breakMinutes": 12, "changedInLatestPublication": false } ],
      "publicationStatus": [ { "departmentId": "…", "published": true, "publishedAt": "2026-10-22T15:05:00Z" } ],
      "shifts": [ { "id": "…", "workDate": "2026-10-29", "start": "07:00", "end": "10:00", "endsNextDay": false,
                    "workedMinutes": 180, "department": { "id": "…", "name": "Fruits et légumes", "paletteColor": "plum" },
                    "isReinforcement": true, "neutralized": false } ],
      "absences": [ { "id": "…", "kind": "LEAVE", "startDate": "2026-10-26", "endDate": "2026-10-27" } ],
      "notes": [ { "date": "2026-10-29", "scope": "DEPARTMENT", "departmentId": "…", "body": "…" } ],
      "totals": { "workedMinutes": 1440, "breakMinutes": 72, "weeklyContractMinutes": 1800,
                  "contractDeltaMinutes": -360, "contractDeltaStatus": "COMPUTED" },
      "alerts": [ ]
    }
  ]
}
```

- `shifts` : tous ses créneaux de la **dernière publication** de **chaque** rayon, renforts compris (L03 §4.2).
- `publicationStatus` : pour son rayon effectif et pour chaque rayon où il a un créneau publié. Si son rayon effectif n'a pas publié la semaine : `published: false`, et l'interface affiche « Le planning de la semaine 45 n'est pas encore publié » (L08 §8.3), sans aucun détail.
- `notes` : celles des journées où il travaille dans un rayon, s'il n'a pas Lecture sur ce rayon (C1, **[Décision à prendre par le propriétaire]** Q-02 de L04 : recommandé oui) ; les notes de son propre rayon s'il y a Lecture.
- `weeklyContractMinutes` et `contractDeltaMinutes` : les siens (E-05 Conc. ; L08 q. 20, **[Décision à prendre par le propriétaire]**, recommandé oui).
- `changedInLatestPublication` : vrai si un de ses créneaux de ce jour diffère de la publication précédente (comparaison par `source_shift_id`, L03 §2.10.4) → marqueur « Modifié le … » (L08 §8.3).
- `alerts` : ses propres alertes de repos sur la version publiée [Recommandation : utile au salarié ; peut être masqué si le propriétaire préfère].
- Compte sans fiche salarié (le propriétaire, par exemple) : 200 avec `hasEmployeeProfile: false` et `weeks: []`.
- **Idempotence** : lecture.

### 3.6b `GET /api/v1/me/login-history` — mon historique de connexions (J-02)

- **Droit** : J-02 : tout utilisateur connecté, **pour lui-même** ; **aperçu → 403 `FORBIDDEN`** (L04 J-02 « Non » en aperçu). Réponse à DQ-4 / Q-QA-5 : l'endpoint est **dans le MVP**, car il ne coûte qu'une requête sur `audit_event` (déjà alimentée par les événements `AUTH.*`, L05 §6.1). Il peut glisser hors MVP sans conséquence si le planning de développement l'exige.
- **Paramètres** : `limit` (défaut 20, au plus 50) ; 90 derniers jours seulement.
- **Réponse 200** : `{ "events": [ { "occurredAt", "eventType": "AUTH.LOGIN" | "AUTH.LOGIN_FAILED" | "AUTH.LOGOUT" | "AUTH.MFA_FAILED" | "AUTH.PASSWORD_CHANGED", "outcome" } ] }`. Filtre en dur : `actor_user_id = moi` **ou** (échec de connexion visant mon identifiant). **Pas** d'adresse IP tant que l'en-tête fiable du proxy n'est pas identifié (Cyber §11 ter.2, point 3) ; ensuite, seulement l'IP tronquée (L11 S6). Jamais le nom d'un autre utilisateur.
- **Idempotence** : lecture.

### 3.7 Absences et congés (D-012)

Une absence = `{ id, employeeId, kind: "ABSENT" | "LEAVE", startDate, endDate }`. **Aucun** motif, **aucun** champ texte (L04 §3.3). Une absence n'est pas versionnée : visible des éditeurs dès son enregistrement (L03 §2.11), et des lecteurs dès son enregistrement **pour les semaines qui ont au moins une publication** (L04 v1.1 C10, confirmée par Cyber ; recommandation L11 Q4 et Q7, non encore validée par le propriétaire). Rayon qui détermine le droit : le rayon **de rattachement** du salarié à la date de début (L04 §1.5).

#### `GET /api/v1/absences`

- **Paramètres** : `departmentId` (obligatoire), `month=YYYY-MM` **ou** `from`/`to` (62 jours au plus).
- **Droit** : A-04, A-06 : SA, Éd(R) : tout ; Lec(R) : catégorie et dates, pour les jours des semaines ISO qui ont **au moins une publication** de R (les parties d'une absence qui tombent dans une semaine jamais publiée sont **coupées**), sans auteur (C10) ; Auc(R) → 403 `FORBIDDEN_DEPARTMENT`. Ses propres absences : par « Mon planning ».
- **Réponse 200** : `{ "employees": [ { "id", "displayName" } ], "absences": [ … ], "holidays": [ { "date", "label" } ] }`. `createdBy` est présent seulement pour SA et Éd(R).

#### `POST /api/v1/absences` — déclarer

- **Droit** : A-01 / A-02 : SA, Éd(R) pour un salarié rattaché à R. Salarié non visible → **404** (L04 AA-02). Le salarié lui-même → 403 (C8, AA-04).
- **Corps** : `{ "employeeId", "kind", "startDate", "endDate" }`. Un champ `reason`, `motif` ou `comment` → **422** (`extra="forbid"`, AA-03 : jamais stocké).
- **Réponse 201** : `{ "absence": {…}, "affectedShifts": [ { "id", "departmentId", "workDate" } ] }` : la liste des créneaux, **visibles pour l'appelant**, qui tombent pendant l'absence. Ils sont **neutralisés** dans les calculs (R-6), jamais supprimés (L03 §2.11). L'interface affiche « Ses 2 créneaux ne sont plus comptés · [Annuler] » (L08 §9.5) ; « Annuler » = `DELETE`.
- **Erreurs** : 404, 422 `ABSENCE_OVERLAP`, `VALIDATION_ERROR` (fin avant début, plus de 366 jours).
- **Idempotence** : **clé exigée**, mémorisée dans la table `api_idempotency` (§4.3).
- Audit `ABSENCE.CREATE`.
- **Action rapide** « Déclarer une absence » (D-012) : c'est ce même endpoint, avec `kind: "ABSENT"` et les dates du jour préremplies par l'interface.

#### `PATCH /api/v1/absences/{absenceId}`

- **Droit** : A-03. **Corps** : `{ "kind"?, "startDate"?, "endDate"?, "expectedUpdatedAt" }`. `expectedUpdatedAt` ≠ valeur en base → 409 `VERSION_CONFLICT` (verrouillage optimiste sur l'horodatage, sans nouvelle colonne). Changer de salarié est interdit (supprimer puis recréer).
- **Condition de fiabilité** (v1.1, revue BDD 2-07) : `updated_at` est **écrit explicitement** par le repository à **chaque** modification, y compris par `QuerySet.update()` (`auto_now` de Django n'agit qu'avec `save()`), et il est renvoyé en JSON **avec ses microsecondes** (`2026-10-23T09:02:00.123456Z`). La comparaison se fait dans la requête : `UPDATE … WHERE id = :id AND updated_at = :expected` ; 0 ligne → 409. Un test vérifie que deux modifications à moins d'une seconde d'intervalle produisent bien deux valeurs différentes. Même règle pour les notes (§3.8b). Repli si le test échoue : une colonne `version` entière, comme `business_setting`.
- **Réponse 200** : comme `POST`. **Idempotence** : naturelle (rejouer le même `PATCH` donne le même état ; le second reçoit 409 si le premier a réussi, et l'interface relit alors l'absence).

#### `DELETE /api/v1/absences/{absenceId}`

- **Droit** : A-03. **Réponse** : 204. Un second `DELETE` répond **404** : après un réessai, l'interface traite 404 comme un succès. Audit `ABSENCE.DELETE`.

### 3.8 Recherche de salariés (renfort)

#### `GET /api/v1/employees/search?q=…&date=YYYY-MM-DD`

- **Droit** : E-02 : SA, ou utilisateur avec Édition sur **au moins un** rayon (C4). Sinon 403 (L04 AF-03). Aperçu : 403 (inutile en lecture seule, L04 E-02).
- **Paramètres** : `q` (2 à 60 caractères, recherche sur prénom et nom, sans opérateur SQL), `date` (pour le rayon effectif).
- **Réponse 200** : `{ "results": [ { "id", "displayName", "homeDepartmentName", "effectiveDepartmentName" } ] }`, 20 au plus, salariés actifs. **Identité minimale seulement** (L04 AF-04) : ni contrat, ni compte, ni identifiant de connexion.

### 3.8b Notes de journée

**Modèle (v1.1, aligné sur L03 v3 §2.9, §2.13, §2.13.1, §6.2)** :
- **Toutes les notes sont versionnées comme les horaires** (recommandation L11 Q14, L03 v3 B-03). Elles sont écrites dans la table de travail `day_note`, que lisent les éditeurs et le SA. À chaque publication d'un rayon R, les notes **de R et du magasin** de la semaine sont copiées dans **`day_note_published`** (`department_id` `NULL` = note du magasin), que lisent les lecteurs (L04 N-02).
- **Note d'un rayon** : chaque création, modification ou suppression augmente `planning_week.notes_version` de la semaine qui contient la date (ligne `planning_week` créée au besoin), sous verrou de cette ligne.
- **Note du magasin** (SA seul) : chaque écriture augmente `notes_version` de **toutes** les lignes `planning_week` existantes de la semaine, verrouillées dans l'ordre de leurs identifiants (même règle anti-interblocage que le transfert). Chaque rayon la montre telle qu'elle était à **sa** dernière publication (conséquence de D-014).
- Le compteur `notes_version` est **séparé** de `draftVersion` : ajouter une note ne provoque pas de 409 sur la grille d'un autre éditeur.
- **Plus de champ `audience`** : la colonne est retirée du MVP (L03 v3 B-02, réponse à DQ-6). Un champ `audience` envoyé est refusé (422 `VALIDATION_ERROR`, `extra="forbid"`). Toute note publiée est visible des personnes qui ont Lecture sur le rayon. Une note réservée aux éditeurs reviendra seulement sur décision du propriétaire (L08 q. 18), avec `db_default='ALL'`.

| Méthode et chemin | Droit | Corps / réponse |
|---|---|---|
| `POST /api/v1/departments/{departmentId}/notes` | N-01 : SA, Éd(R) ; sans droit → 403 `FORBIDDEN_DEPARTMENT` ; Lecture → 403 `FORBIDDEN` (§1.6 bis) | `{ "date", "body" }` (texte brut, 1 à 280 caractères, L03 §2.13) → 201 `{ "note": {…}, "notesVersion": 3 }`. Clé d'idempotence exigée. |
| `PATCH /api/v1/notes/{noteId}` | N-01 (rayon de la note, lu en base ; note invisible → 404) | `{ "body", "expectedUpdatedAt" }` → 200 `{ "note", "notesVersion" }` ; 409 si la note a changé |
| `DELETE /api/v1/notes/{noteId}` | N-01 | 200 `{ "notesVersion" }` ; 404 au second appel |
| `POST /api/v1/admin/store-notes`, `PATCH`/`DELETE /api/v1/admin/store-notes/{noteId}` | SA seulement | Même corps ; réponse `{ "note", "notesVersions": [ { "departmentId", "notesVersion" } ] }` |

Le contenu d'une note n'est jamais copié dans l'audit (L03 §2.13).

### 3.8c Lecture d'un contrat : pas de route dédiée (réponse à DQ-2)

**Décision (L04 v1.2 AA-06 à AA-08, Cyber)** : il n'existe **pas** de route « contrat » hors administration. Le volume contractuel n'est lisible que :
- dans la vue semaine (`weeklyContractMinutes`), pour SA et Éd(R) sur les salariés rattachés à R, **jamais** pour un renfort entrant (E-06) ni pour un lecteur sur un collègue (C2) ;
- dans « Mon planning », pour **soi-même** (AA-07) ;
- par `GET /api/v1/admin/employees/{id}/contracts` (SA seulement ; les autres reçoivent 403).

Une route `GET /employees/{id}/contract` a été envisagée pendant la révision v1.1, puis **écartée** : elle ajoutait une surface d'attaque sans rien montrer de plus que les écrans. Les tests AA-06 et AA-08 vérifient donc l'**absence des champs contractuels** dans les réponses et le 403 de la route d'administration.

### 3.9 Administration (SUPER_ADMIN)

Toutes ces routes sont sous `/api/v1/admin/` et exigent **SA** (hors aperçu). Un autre utilisateur reçoit **403 `FORBIDDEN`** (L04 §4.1 : la liste des routes n'est pas secrète, AD-02). « Réauth » = réauthentification récente exigée (`REAUTH_REQUIRED`). Toutes les écritures sont journalisées avec l'ancienne et la nouvelle valeur des champs **non personnels** (L05 §6). Les créations exigent une clé d'idempotence (`api_idempotency`).

#### 3.9.1 Salariés (E-03, E-08)

| Méthode et chemin | L04 | Corps → réponse |
|---|---|---|
| `GET /admin/employees?includeInactive=false` | E-03 | → `{ "employees": [ { "id", "firstName", "lastName", "homeDepartmentId", "isActive", "hasAccount", "currentContract": { "weeklyMinutes", "validFrom", "validTo" } } ] }` |
| `POST /admin/employees` | E-03 | `{ "firstName", "lastName", "homeDepartmentId" }` → 201 |
| `PATCH /admin/employees/{id}` | E-03 | `{ "firstName"?, "lastName"?, "homeDepartmentId"? }` → 200. Changer le rayon habituel : l'interface **propose** ensuite de revoir les droits, sans rien modifier en silence (L05 T-27). |
| `POST /admin/employees/{id}/deactivate` | E-03 | `{}` → 200. Désactive aussi le compte lié et révoque ses sessions (L03 §7.2). Les créneaux futurs ne sont pas supprimés : ils apparaissent en alerte `EMPLOYEE_INACTIVE_SHIFT` (`regles-metier.md` §10). |
| `POST /admin/employees/{id}/reactivate` | E-03 | → 200 |
| `POST /admin/employees/{id}/anonymize` | E-08, réauth | → 200 ; salarié inactif seulement (L03 §7.3) |

#### 3.9.2 Contrats et rattachements datés

| Méthode et chemin | L04 | Corps → réponse |
|---|---|---|
| `GET /admin/employees/{id}/contracts` | E-05 | → historique des contrats |
| `POST /admin/employees/{id}/contracts` | E-07, réauth | `{ "weeklyMinutes", "validFrom", "validTo"? }` → 201 ; `weeklyMinutes` entre **60 et 2 880** (bornes du `CHECK` de L03 §2.7, vérifiées par le schéma avant la base → 422 `VALIDATION_ERROR`) ; 422 `CONTRACT_OVERLAP`. Pour changer de volume : clore l'ancien (`PATCH`), puis créer le nouveau ; ou, en une requête, `{ ..., "closePreviousOn": "YYYY-MM-DD" }` dans une transaction [Recommandation]. |
| `PATCH /admin/contracts/{contractId}` | E-07, réauth | `{ "validTo", "expectedUpdatedAt" }` → 200. On **ne modifie pas** `weeklyMinutes` d'un contrat passé : on en crée un nouveau. |
| `GET /admin/employees/{id}/assignments` | E-04 | → rattachements datés (D-011) |
| `POST /admin/employees/{id}/assignments` | E-04 (SA seul dans le MVP, Q-01 de L04) | `{ "departmentId", "startDate", "endDate" }` → 201 ; 422 `ASSIGNMENT_OVERLAP`, `ASSIGNMENT_SAME_AS_HOME` |
| `DELETE /admin/assignments/{assignmentId}` | E-04 | → 204 (L03 §2.18 : retrait d'une saisie erronée, audité) |

#### 3.9.3 Comptes (U-01 à U-10)

| Méthode et chemin | L04 | Corps → réponse |
|---|---|---|
| `GET /admin/users` | U-05 | → `{ "users": [ { "id", "username", "displayName", "employeeId", "globalRole", "isActive", "mfaEnrolled", "lastLogin", "mustChangePassword" } ] }`. Jamais d'empreinte, de secret MFA ni d'e-mail. |
| `POST /admin/users` | U-01, réauth [Recommandation : la réponse contient un mot de passe] | `{ "username", "displayName"?, "employeeId"?, "permissions"?: [ { "departmentId", "level" } ] }` → 201 `{ "user": {…}, "temporaryPassword": "…" }`. Le mot de passe provisoire suit la règle de Cyber (L05 §4.8 bis, v1.1) : **4 mots en minuscules séparés par des tirets**, tirés par le serveur avec le module `secrets` de Python dans une liste d'**au moins 7 776 mots** (liste EFF), soit environ 51,7 bits ; **valable 72 h** ; **affiché une seule fois** ; changement obligatoire à la première connexion (`must_change_password`) ; jamais journalisé (L05 §4.10). La limitation des tentatives **par compte** s'applique (§5.2 bis). `globalRole` n'est **pas** accepté (U-04). |
| `PATCH /admin/users/{id}` | U-01 | `{ "displayName"?, "employeeId"? }` → 200 ; 422 `EMPLOYEE_ALREADY_LINKED` |
| `POST /admin/users/{id}/deactivate` | U-02 (C11) | → 200 ; révoque **toutes** ses sessions. Sur soi-même → 403 `SELF_ACTION_FORBIDDEN`. |
| `POST /admin/users/{id}/reactivate` | U-02 | → 200 |
| `POST /admin/users/{id}/password-reset` | U-06, réauth (D-019) | `{}` → 200 `{ "temporaryPassword": "…", "expiresAt": "…" }` (même règle de génération et même validité de 72 h qu'à la création) ; `mustChangePassword = true` ; sessions révoquées. Mot de passe provisoire expiré → la connexion échoue avec le message générique, et le SA doit en générer un nouveau. **Pas** de clé d'idempotence : le serveur ne garde jamais le mot de passe pour le renvoyer. Si la réponse se perd (coupure), le SUPER_ADMIN relance : un nouveau mot de passe remplace le précédent, sans danger. Le MFA de l'utilisateur n'est **pas** contourné (L05 §4.8). Sur soi-même → 403 (break-glass seulement). |
| `POST /admin/users/{id}/mfa-reset` | U-07, réauth (C11) | → 200 ; supprime ses facteurs MFA, sessions révoquées. Sur soi-même → 403 `SELF_ACTION_FORBIDDEN`. |
| `DELETE /admin/users/{id}/sessions` | U-10 | → 204 |
| — | U-04 | **Aucune** route n'attribue SUPER_ADMIN (L04 AD-04). |

Colonne `app_user.must_change_password` : présente dans L03 v2. **Nouveau besoin pour L03 (v1.1)** : la validité de **72 h** du mot de passe provisoire demande une date d'expiration, par exemple `app_user.temporary_password_expires_at timestamptz NULL` (remise à `NULL` au changement de mot de passe), sauf si la BDD préfère une autre forme (§7.1).

#### 3.9.4 Droits par rayon (D-015, U-03, U-05)

| Méthode et chemin | Corps → réponse |
|---|---|
| `GET /admin/permissions` | → tableau **personnes × rayons** (L05 T-27) : `{ "users": [ { "id", "displayName" } ], "departments": [ … ], "grants": [ { "userId", "departmentId", "level", "grantedAt" } ] }` |
| `PUT /admin/users/{userId}/permissions/{departmentId}` (réauth) | `{ "level": "READ" \| "EDIT" }` → 200. Idempotent par nature (même corps, même état). Effet **immédiat** : les droits sont relus à chaque requête (C12). Audit `PERMISSION.GRANT` avec l'ancien et le nouveau niveau. |
| `DELETE /admin/users/{userId}/permissions/{departmentId}` (réauth) | → 204 (niveau « Aucun » = absence de ligne, L03 §2.6). 204 aussi si la ligne n'existait pas (idempotent). |
| `PUT /admin/users/{userId}/permissions` (réauth) — **enregistrement par lot** (v1.1, revue UI/UX) | Corps : `{ "expectedGrants": [ { "departmentId", "level" } ], "grants": [ { "departmentId", "level": "READ" \| "EDIT" \| "NONE" } ] }` : **l'état complet voulu** pour cette personne, rayon par rayon (`NONE` = supprimer la ligne ; un rayon absent de `grants` n'est pas modifié). Une seule transaction : tout passe ou rien. `expectedGrants` = les droits que l'écran avait chargés ; s'ils ne correspondent plus à la base → 409 `VERSION_CONFLICT` avec `details.currentGrants` (un autre onglet a changé les droits entre-temps). Réponse 200 `{ "grants": [ … ] }`. Idempotent par nature (même corps, même état final). Audit : **une** entrée `PERMISSION.GRANT` ou `PERMISSION.REVOKE` **par rayon modifié**, avec l'ancien et le nouveau niveau (L04 C12). Rayon inexistant ou inactif → 422. Sur un compte SUPER_ADMIN → 422 (il n'a pas de lignes, L03 §2.6). |

Attribuer Édition rend le MFA obligatoire pour cette personne (L05 §4.3) : à sa prochaine requête, elle reçoit `MFA_ENROLLMENT_REQUIRED` si elle n'a pas de facteur.

**Réauthentification sur l'écran des droits** (v1.1, QA C-07, L04 U-03) : toute modification de droits (les trois routes ci-dessus) est une **action sensible**. Sans réauthentification récente (5 min), la réponse est **403 `REAUTH_REQUIRED`** (`details.methods`). L'interface ouvre alors la boîte « Confirmez votre identité » (mot de passe, puis second facteur ; allauth `POST /auth/reauthenticate` et `/auth/2fa/reauthenticate`), puis **rejoue** la même requête avec le même corps. Recommandé à l'interface : demander cette confirmation **avant** l'enregistrement, et afficher une confirmation explicite quand un rayon passe en Édition (« Cette personne pourra modifier et publier le planning de ce rayon », L05 T-27). La même règle s'applique à la création d'un compte, à la réinitialisation d'un mot de passe ou d'un MFA, et aux paramètres.

#### 3.9.5 Rayons (C-03)

| Méthode et chemin | Corps → réponse |
|---|---|
| `GET /admin/departments?includeInactive=true` | → rayons |
| `POST /admin/departments` | `{ "name", "paletteColor", "sortOrder"? }` → 201 ; 422 `NAME_TAKEN`, `PALETTE_COLOR_INVALID` (couleur hors de la liste fermée fournie par la configuration, L03 §2.2) |
| `PATCH /admin/departments/{id}` | `{ "name"?, "paletteColor"?, "sortOrder"? }` → 200 |
| `POST /admin/departments/{id}/deactivate` | → 200. Aucune suppression (L03 §2.0). Refus (422) si des salariés actifs l'ont encore comme rayon habituel. |

#### 3.9.6 Paramètres métier (C-01, C-02)

- `GET /api/v1/settings` (C-01, tout utilisateur connecté) → `{ "breakMinutesPerHour", "breakRule", "minDailyRestMinutes", "snapMinutes", "contractToleranceMinutes", "shortNoticeDays", "rulesVersion", "version" }`. Ils sont aussi inclus dans la vue semaine.
- `PATCH /api/v1/admin/settings` (C-02, réauth) → `{ "expectedVersion": 4, "breakMinutesPerHour"?: 3, "minDailyRestMinutes"?: 660, "snapMinutes"?: 15, "breakRule"?: "PER_DAY_FLOOR", "contractToleranceMinutes"?: 0, "shortNoticeDays"?: 7 }` → 200. `shortNoticeDays` : 0 à 31 jours calendaires, 0 désactive l'alerte (D-022 ; nouvelle colonne `business_setting.short_notice_days`, à ajouter par la BDD). Valeurs autorisées = `CHECK` de L03 §2.14 : `breakRule` ∈ {`PER_DAY_FLOOR`, `PER_SHIFT_FLOOR`, `PER_DAY_ROUND`, `PER_FULL_HOUR`} (options A à D de `regles-metier.md` R-3.2) ; tolérance bornée comme dans L03 ; sinon 422 `VALIDATION_ERROR` ; 409 `VERSION_CONFLICT` (colonne `version`, L03 §2.14). Les publications passées ne changent pas (`rules_snapshot`).

#### 3.9.7 Jours fériés (C-04)

- `GET /api/v1/holidays?year=2026` (C-01, tout utilisateur connecté).
- `PUT /api/v1/admin/holidays/{date}` `{ "label" }` → 200 (crée ou renomme, idempotent).
- `DELETE /api/v1/admin/holidays/{date}` → 204 (idempotent).
- `POST /api/v1/admin/holidays/import-france` `{ "year": 2027 }` → 200 `{ "added": 11 }` : liste nationale calculée par une fonction relue (Pâques comprise), sans écraser l'existant [Recommandation].

#### 3.9.8 Diagnostics (C-05)

`GET /api/v1/admin/diagnostics` → `{ "apiVersion", "commit", "environment", "databaseReachable", "lastBackupAt"?, "pendingMigrations": false }`. Aucune donnée personnelle, aucune chaîne de connexion.

#### 3.9.9 Journal d'audit (J-01)

`GET /api/v1/admin/audit?from=&to=&eventType=&cursor=&limit=` → `{ "events": [ { "occurredAt", "actor": { "id", "displayName" }, "previewTarget"?, "eventType", "targetType", "targetId", "outcome", "details" } ], "nextCursor" }`. Lecture seule ; **aucune** route ne modifie ni ne supprime une entrée (J-03). `eventType` est vérifié contre une liste blanche.

### 3.10 « Voir en tant que… » (U-11, U-12, C9)

#### 3.10.1 Mécanisme choisi : un état **dans la session du SUPER_ADMIN**

Trois mécanismes étaient possibles :

| | (a) Paramètre `?viewAs=<id>` sur chaque lecture | (b) En-tête `X-View-As: <id>` sur chaque requête | **(c) État d'aperçu stocké dans la session serveur du SUPER_ADMIN** |
|---|---|---|---|
| Qui décide qu'on est en aperçu | Chaque URL | Chaque requête de l'interface | **Le serveur**, pour toutes les requêtes de cette session |
| Oubli possible côté interface | Oui : une requête sans paramètre renvoie silencieusement les données complètes du SA dans un écran « aperçu » | Oui, même risque | **Non** : impossible de « sortir » de l'aperçu par une requête oubliée |
| Écriture pendant l'aperçu | Refusée seulement si le paramètre est présent : une écriture **sans** paramètre passe, au nom du SA (L05 T-05 d) | Idem | **Toujours refusée** tant que l'aperçu est actif, quel que soit l'onglet ou l'outil (curl compris) |
| Expiration à 30 min (C9) | À gérer par l'interface | Idem | **Serveur** |
| Plusieurs onglets | Indépendants | Indépendants | Tous les onglets du SA passent en aperçu. C'est une **sécurité** : un onglet resté « normal » ne peut pas écrire sans que le SA le sache (il reçoit `PREVIEW_READ_ONLY` et affiche le bandeau). |
| Lien partageable ou historique du navigateur | L'identifiant de la cible reste dans l'historique | Non | Non |

**[Recommandation] Mécanisme (c).** Il respecte les exigences de L05 T-05 : la session **reste celle du SUPER_ADMIN** ; aucun cookie ni jeton au nom de la cible n'est émis (AV-07) ; l'identifiant de la cible est une donnée de lecture traitée par le serveur. Il est plus sûr que le paramètre que L05 évoque au point 1, car c'est le serveur, et non chaque requête, qui porte l'état (précision signalée au §7).

**Calendrier (v1.1, Cyber API-6, QA C-01)** : L07 reporte cette fonction **après l'alpha**, ce qui contredit le cahier §3.6 ([Décision à prendre par le propriétaire], présentée par l'orchestrateur). Tant que la fonction n'est pas **entièrement** développée et testée (AV-01 à AV-15), **aucune** de ses routes n'est montée en production : `POST /admin/preview` répond 404 comme une route inconnue, et QA teste cette absence. Le middleware de refus des écritures et la lecture de `session["preview"]` ne sont activés qu'avec les routes. Le contrat ci-dessous reste la référence pour le jour où elle sera développée.

#### 3.10.2 Endpoints

**`POST /api/v1/admin/preview`** — démarrer
- **Droit** : U-11 : SA, hors aperçu. Un autre utilisateur → 403 `FORBIDDEN`, journalisé (AV-04).
- **Corps** : `{ "targetUserId": "…" }`.
- **Contrôles** : un aperçu est **déjà actif** → **409 `PREVIEW_ALREADY_ACTIVE`** (il faut d'abord le quitter, pour que l'audit reste lisible : Cyber §11 bis.1 condition 2, L04 v1.1 C9) ; cible existante, **active**, **différente** du SA, **non** SUPER_ADMIN → sinon 403 `PREVIEW_TARGET_INVALID` (AV-05). MFA vérifié dans la session (comme toute route de SA).
- **Effet** : `session["preview"] = { targetUserId, startedAt, expiresAt = startedAt + 30 min }`. L'expiration est **absolue** (calculée depuis `startedAt`, jamais prolongée par l'activité : Cyber §11 bis.1, ligne 6). Audit `PREVIEW.START` (auteur = SA, `preview_target_user_id` = cible). **Aucun** cookie nouveau, à part la mise à jour normale de la session existante.
- **Réponse 200** : `{ "preview": { "targetUserId", "targetDisplayName", "startedAt", "expiresAt" } }`.

**`DELETE /api/v1/admin/preview`** — quitter (U-12)
- **Toujours permis** pendant l'aperçu (seule écriture autorisée, avec la déconnexion). 204, idempotent (204 même s'il n'y avait pas d'aperçu). Audit `PREVIEW.END` (avec le nombre de requêtes lues et le nombre d'écritures refusées).

#### 3.10.3 Pendant l'aperçu

1. Le middleware `ActorContext` lit `session["preview"]` à **chaque** requête. Il relit en base **l'acteur** (toujours actif ? toujours SUPER_ADMIN ? MFA vérifié dans cette session ?) **et la cible** (toujours active ? toujours non SA ?), et vérifie l'expiration absolue (condition 2 de Cyber §11 bis.1, L04 AV-11). Acteur qui n'est plus SA ou plus actif → aperçu effacé, audit `PREVIEW.END` (motif `ACTOR_INVALID`) ; compte désactivé → 401 comme d'habitude. Expiré ou cible devenue invalide → l'aperçu est supprimé de la session, audit `PREVIEW.END` (motif `EXPIRED` ou `TARGET_INVALID`), et la requête est traitée **normalement**, sans aperçu. Seule exception : une **écriture** reçoit 403 `PREVIEW_READ_ONLY` avec `details.previewEnded: true`, pour que le SA voie que l'aperçu vient de finir avant d'écrire (AV-08).
2. **Toute** méthode autre que `GET` / `HEAD` → **403 `PREVIEW_READ_ONLY`**, sauf `DELETE /api/v1/admin/preview` et `DELETE /api/auth/browser/v1/auth/session` (déconnexion, qui termine l'aperçu). Ce refus est fait **avant** les routes, dans un middleware, pour couvrir aussi les endpoints allauth (changer **son** mot de passe pendant l'aperçu est refusé, AV-03). Audit `PREVIEW.WRITE_DENIED`.
3. Les lectures sont évaluées avec le **sujet = cible** : mêmes droits, mêmes projections, publié seulement si la cible n'a pas Édition (AV-01). `/me` renvoie la cible plus le bloc `preview`.
4. Les routes `/api/v1/admin/*` (sauf `DELETE /admin/preview`) répondent comme pour la cible : 403 (la cible n'est pas SA).
5. Chaque réponse porte l'en-tête `X-Raynox-Preview: <targetUserId>` : l'interface affiche le bandeau (L08 §11.2) même si elle avait « oublié » l'aperçu, par exemple après un rechargement de page.
6. Les lectures ne sont pas journalisées une par une (volume) ; le nombre en est résumé dans `PREVIEW.END`.
7. **Aperçu effacé à chaque nouvelle connexion, réauthentification ou changement d'identifiant de session** (Cyber §11 bis.1 condition 1, L04 AV-10). Django peut **conserver** les données de session quand il change l'identifiant de session (`cycle_key`) [Hypothèse, à vérifier à l'installation] : on ne s'y fie donc pas. Un récepteur du signal Django `user_logged_in`, et le point d'entrée de la réauthentification d'allauth, suppriment explicitement `session["preview"]` et journalisent `PREVIEW.END` (motif `RELOGIN`). Pendant l'aperçu, la réauthentification est de toute façon refusée (c'est une écriture) ; ce point couvre une **nouvelle connexion** faite depuis un autre onglet.
8. Lire ou révoquer **ses** sessions (U-09) et lire son historique de connexions (J-02) : 403 `FORBIDDEN` en aperçu (§2.2, §3.6b).

---

## 4. Réveil de Render et coupure du proxy à 26 s

### 4.1 Les faits

- Render Free s'endort après 15 min sans requête ; le réveil prend **environ 1 minute** [Vérifié par l'Architecte, https://render.com/docs/free, L01 §6] ; accepté par le propriétaire (D-018).
- Le proxy Netlify coupe une requête au bout de **26 s** [Vérifié par l'Architecte et par Cyber, https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/].
- Neon Free s'endort après 5 min ; son réveil est annoncé comme court [Vérifié par l'Architecte pour la veille ; durée Non vérifiée].
- **Conséquence** : la première requête après une pause peut échouer **côté navigateur** (réponse 502 ou 504 du proxy, ou erreur réseau) alors que le serveur, lui, se réveille et **peut terminer** la requête. Le code exact renvoyé par Netlify à la coupure est à mesurer au prototype [Hypothèse : 504 ou 502, corps non JSON] (L01 §17, point 4).

### 4.2 Comportement attendu du client (contrat Frontend)

1. **Préchauffage** : au chargement de l'application, et quand l'onglet revient au premier plan après plus de 10 minutes, l'interface appelle `GET /api/v1/health` puis `GET /api/v1/health/db` **avant** les autres requêtes.
2. **Écran d'attente** : si une requête n'a pas répondu au bout de 3 s, ou si elle échoue en « indisponible » (erreur réseau, 502, 503, 504, ou corps non JSON), l'interface affiche « Démarrage du serveur, cela peut prendre jusqu'à une minute… » (L01 §8.3) avec une barre d'attente, **sans** effacer les données déjà à l'écran.
3. **Lectures** (`GET`) : réessai automatique avec temporisation croissante : attentes de **1 s, 2 s, 4 s, 8 s**, puis **toutes les 10 s**, et **arrêt à 90 s** depuis le premier échec (soit environ 11 essais). Au-delà : message « Le serveur ne répond pas » + bouton [Réessayer], qui relance un nouveau cycle de 90 s ; aucun réessai automatique sans fin. **Cette section fait foi** (confirmation v1.1, QA C-04) : la maquette `demarrage-connexion.html` (toutes les 5 s puis toutes les 15 s sans fin) est à aligner. La durée de 90 s couvre le réveil de Render (environ 1 min, D-018) plus celui de Neon ; elle sera **revue après la mesure du prototype** (L09 P-04), sans changer la forme de la règle.
4. **Écritures** : réessai automatique **seulement** si l'erreur est « indisponible » (réseau, 502, 503, 504) **et** si la requête porte une clé d'idempotence (ou si elle est idempotente par nature : `PUT`, `DELETE`). Le réessai renvoie **exactement** le même corps et la **même** clé. Jamais de réessai automatique sur 4xx : 409, 422, 403 vont à l'utilisateur.
5. **429 et 503** : respecter `Retry-After`.
6. **Pendant l'attente**, les modifications restent à l'écran et dans la copie locale de secours (L05 T-30). « Sauvegarder » et « Publier » affichent « En attente du serveur… ».
7. Une seule écriture à la fois par planning : l'interface n'envoie pas une nouvelle sauvegarde tant que la précédente n'a pas eu de réponse définitive (succès, refus, ou abandon après 90 s).

### 4.3 Garantie « rejouer une écriture ne crée pas de doublon »

| Écriture | Mécanisme | Effet d'un réessai |
|---|---|---|
| Sauvegarde du brouillon | `Idempotency-Key` → `planning_week.last_save_key` + verrouillage optimiste (`expectedDraftVersion`) | Premier envoi réussi puis perdu → le réessai trouve `last_save_key = clé` et `draft_version = attendue + 1` → **200 `replayed`** avec l'état actuel. Si un **autre** éditeur a sauvegardé entre-temps, le réessai reçoit 409 ; ses propres modifications sont pourtant déjà dans `currentDraft`, et l'écran de conflit le montre (aucune perte). |
| Publication | `Idempotency-Key` → `planning_publication.idempotency_key UNIQUE` | Le réessai renvoie la publication existante (200 `replayed`). Un double clic ne publie qu'une fois (L04 AP-09). |
| Créations (absence, note, salarié, compte, rattachement, contrat, rayon) | `Idempotency-Key` → table `api_idempotency` (ci-dessous) | Le réessai renvoie la **même** réponse que le premier envoi. |
| `PUT`, `DELETE` (droits, fériés, absences, notes) | Idempotents par nature | Même état final (un `DELETE` rejoué donne 404, traité comme un succès) |
| `PATCH` | Verrouillage optimiste (`expectedUpdatedAt` / `expectedVersion`) | Le second envoi reçoit 409 si le premier a réussi ; l'interface relit et constate que sa modification est déjà là. |
| Réinitialisation de mot de passe | Volontairement **non** rejouable (on ne stocke pas le secret) | Relancer = nouveau mot de passe ; sans danger |

**Table `api_idempotency`** (acceptée par la BDD : L03 v2 §2.17 bis ; par Cyber : `strategie-protection-donnees.md` §11 ter.1) :

| Colonne | Type | Rôle |
|---|---|---|
| `user_id` | `uuid` | PK (1/2). Une clé n'est valable que pour son auteur. |
| `idempotency_key` | `uuid` | PK (2/2). Valeur de l'en-tête `Idempotency-Key` (nom de colonne v1.1 : `key` dans la v1) |
| `endpoint` | `text` | Ex. `POST /absences` |
| `request_hash` | `text` | Empreinte SHA-256 (hexadécimal) du corps normalisé : même clé + corps différent, ou autre endpoint → 422 `IDEMPOTENCY_KEY_REUSED` |
| `status_code`, `response_body` | `smallint` (2xx seulement), `jsonb` (16 Ko au plus) | Réponse à renvoyer. **Seuls les succès** sont mémorisés (la ligne est écrite dans la même transaction que l'écriture métier). **Jamais de secret** : à la création d'un compte, `temporaryPassword` est remplacé par `null` avant l'enregistrement, et la réponse rejouée porte `details.passwordAlreadyShown: true` ; le SA peut réinitialiser. Un test lit la table après une création de compte (L04 AT-09). |
| `created_at` | `timestamptz` | Purge après **24 h** |

**Déroulé d'une création avec clé** :
1. Middlewares (signature, session, CSRF, aperçu), puis schéma.
2. **`authorize` est exécutée d'abord, toujours, y compris pour un réessai** (condition 1 de Cyber §11 ter.1, L04 AT-08) : un utilisateur qui a perdu ses droits entre deux envois reçoit 403 ou 404, **jamais** la réponse mémorisée.
3. Transaction : `SET LOCAL lock_timeout = '5s'` ; écriture métier ; `INSERT` dans `api_idempotency`.
4. Si l'`INSERT` échoue sur la **clé primaire** (un premier envoi a déjà réussi) : `ROLLBACK` de l'écriture en double, relecture de la ligne mémorisée ; même `request_hash` et même `endpoint` → renvoi de `status_code` et `response_body` tels quels ; sinon 422 `IDEMPOTENCY_KEY_REUSED`. Au-delà de 5 s d'attente du verrou → 409 `IDEMPOTENCY_IN_PROGRESS`, le client réessaie.
5. Pour éviter de faire l'écriture puis de l'annuler, le service **lit d'abord** la ligne `(user_id, idempotency_key)` : trouvée → étape 4 directement. Le contrôle de l'étape 4 reste le filet en cas d'envois simultanés.

**Purge** (L03 v3 §7.1 « famille A », Cyber §11 ter.3, Architecte A-06) : faite **par l'API elle-même**, et **non par une tâche planifiée** (Render Free n'en a pas, et un job GitHub Actions demanderait de confier un secret de base de plus). Une seule fonction de purge, déclenchée **au plus une fois par heure** à l'occasion d'une requête ordinaire, exécute des requêtes **écrites en dur**, sans paramètre venant de l'utilisateur : `api_idempotency` de plus de 24 h, sessions expirées (`django_session` et lignes d'`allauth.usersessions`), entrées expirées de `django_cache` (§5.2 bis). L'anonymisation d'un salarié **vide** la table `api_idempotency` (L03 v3 B-09, Cyber §11 ter.1 condition 5). La table n'apparaît dans aucune vue `diag`, aucun audit, aucun journal.

### 4.4 Côté serveur

- Gunicorn : `timeout` de 30 s [Recommandation] ; `statement_timeout` de 10 s pour `raynox_app` (L03 §5.2). Aucune requête normale ne doit approcher 26 s. Une requête qui en approcherait (export) devient **asynchrone** (§6).
- Une requête coupée par le proxy n'est **pas** annulée côté serveur : elle va jusqu'au `COMMIT` ou au `ROLLBACK`. C'est précisément pourquoi la clé d'idempotence est obligatoire.
- La base injoignable → 503 `DATABASE_UNAVAILABLE` avec `Retry-After: 5`, jamais un 500.

---

## 5. Couches serveur et transactions

### 5.1 Les couches

```mermaid
flowchart TD
  MW["Middlewares (ordre fixe)<br/>0 signature x-nf-sign · 1 sécurité/en-têtes · 2 session · 3 CSRF + Origin<br/>4 authentification · 5 ActorContext (état relu en base, délais, MFA, aperçu)<br/>6 refus des écritures en aperçu · 7 Cache-Control no-store · 8 X-Request-Id"]
  R["routes/ (routeurs Ninja)<br/>schémas Pydantic, conversion des erreurs<br/>aucune requête ORM"]
  S["services/ (cas d'usage)<br/>transaction.atomic, ordre des étapes,<br/>idempotence, audit"]
  P["policies/ (authorize)<br/>TABLE_DES_RÈGLES, filtres de visibilité,<br/>projection des champs"]
  RU["rules/ (règles métier pures)<br/>durées, pauses, repos, chevauchement,<br/>semaines ISO, changement d'heure<br/>sans Django, sans base"]
  RE["repositories/ (accès aux données)<br/>QuerySets et SQL paramétré,<br/>toujours filtrés par la policy"]
  DB[("PostgreSQL (Neon)<br/>contraintes = filet de sécurité")]
  MW --> R --> S
  S --> P
  S --> RU
  S --> RE --> DB
  P --> RE
```

| Couche | Fait | Ne fait jamais |
|---|---|---|
| **routes** | Déclare méthode, chemin, schémas d'entrée et de sortie, et la **règle L04** de la route (`@rule("P-05")`) ; appelle **un** service ; convertit les exceptions métier en format d'erreur | Lire ou écrire la base ; décider d'un droit |
| **services** | Ouvre la transaction ; appelle `authorize` ; charge via les repositories ; appelle les règles ; écrit ; journalise ; gère l'idempotence | Construire du SQL ; faire confiance à un rayon ou à un rôle envoyé par le client |
| **policies** | `authorize(sujet, action, ressource)` → `Décision(autorisé, filtre, champs)` ; refus par défaut ; lit les droits frais en base ; gère sujet = cible en aperçu (L04 §5.2) | Écrire ; connaître HTTP |
| **rules** | Fonctions **pures** : mêmes entrées, même résultat ; testées par les cas JSON communs (`regles-metier.md` §11) | Accéder à la base, à l'heure courante ou à Django |
| **repositories** | Requêtes ORM avec les filtres fournis par la policy ; `select_for_update` ; SQL brut paramétré pour les chevauchements (`&&` sur `local_range`) | Décider d'un droit ; accepter un nom de champ venant de l'utilisateur (L01 §5.3) |

Organisation des fichiers : `backend/<app>/routes.py`, `services.py`, `policies.py`, `repositories.py`, et `backend/planning/rules/` (L01 §8.2). Détail du dépôt : L06.

### 5.2 Où se fait chaque contrôle

| Contrôle | Où | Remarque |
|---|---|---|
| Signature `x-nf-sign` (HS256, `exp`, `deploy_context` attendu, secret **propre au contexte**) | Middleware **n° 0**, avant toute lecture d'en-tête `X-Forwarded-*` | 403 générique ; refus du mauvais contexte (L01 §9, RB-08, RB-18). **Une seule exemption** : `GET /healthz` (chemin exact, §3.1, Architecte A-02), testée pour qu'aucun autre chemin n'y échappe. |
| En-têtes de sécurité (CSP `frame-ancestors 'none'`, HSTS, `nosniff`) | Middleware de sécurité Django + Netlify | L05 T-25 |
| Taille et type du corps | Django (`DATA_UPLOAD_MAX_MEMORY_SIZE`), middleware | 413 / 415 |
| Session, délais d'inactivité et absolu par profil | Session Django + `ActorContext` | 401 `UNAUTHENTICATED` |
| CSRF + `Origin` | `CsrfViewMiddleware` (+ automatisme de Ninja) | 403 `CSRF_FAILED` |
| Compte actif, MFA, mot de passe temporaire, aperçu | `ActorContext`, relu **en base** à chaque requête | §2.6, §3.10 |
| Refus des écritures en aperçu | Middleware dédié, **avant** les routes | Couvre aussi allauth |
| Limitation de débit | allauth (connexion) ; décorateur sur les écritures | Détail au **§5.2 bis** (v1.1) : par **compte**, plus un plafond **global** ; pas de limite par IP tant que l'IP fiable n'est pas prouvée |
| Schéma (types, formats, champs inconnus) | Routes (Ninja / Pydantic) | 422 |
| Droit (visibilité 404, action 403, projection) | **policies**, appelées par le service | Un test vérifie que chaque route a une règle (L04 AD-08) |
| Version (verrouillage optimiste), idempotence | services | 409 / rejeu |
| Règles métier (ordre des heures, changement d'heure, chevauchement, salarié actif) | services → rules | 422 |
| Intégrité finale | Contraintes PostgreSQL (`CHECK`, exclusion, FK) | Filet : si elles se déclenchent, c'est un **bogue** d'une couche supérieure, journalisé |

### 5.2 bis Limitation de débit, IP du client, purges techniques (v1.1)

**Le problème (Cyber API-2).** Derrière le proxy, l'adresse vue par Django (`REMOTE_ADDR`) est celle d'un serveur de Netlify ou de Render, **la même pour tout le monde**. Une limite « par IP » bloquerait alors **tous** les utilisateurs dès qu'un attaquant (ou un seul onglet en boucle) l'atteindrait.

**Règles [Recommandation, conforme à Cyber API-2 et L05 T-07 v2.2]** :

| Quoi | Limite | Effet au-delà |
|---|---|---|
| Connexion (`POST /auth/login`, second facteur, réauthentification) | **Par compte** (identifiant demandé, en minuscules) : ralentissement à partir du 3ᵉ échec, verrouillage temporaire de 15 min après 10 échecs (L05 §4.7). Les comptes inexistants ont leur propre compteur, pour garder le même temps de réponse. | 429 `RATE_LIMITED` (ou la réponse d'allauth), même message que le compte existe ou non |
| Connexion, tous comptes confondus | **Plafond global** : 300 tentatives par 10 min | 429 ; journal `SECURITY.LOGIN_FLOOD` ; c'est un signal d'attaque, pas une limite de confort |
| Écritures authentifiées | **Par utilisateur** : 120 par minute | 429 |
| Lectures authentifiées | **Par utilisateur** : 600 par minute | 429 |
| `/api/v1/health`, `/health/db` | **Global** seulement, large (600 par minute) | 429 |
| Par IP | **Désactivée** tant que le prototype (L09 P-08, L01 §17) n'a pas prouvé quel en-tête porte l'IP réelle et qu'il ne peut pas être imposé par le client | — |

Réglage d'allauth : vérifier à l'installation qu'aucune de ses limites ne compte **par IP** (sinon la désactiver ou la mettre très haut) [Non vérifié : allauth propose des limites par IP et par compte ; détail à lire dans sa documentation].

**Ce qu'on peut faire de l'IP transmise par Netlify, une fois `x-nf-sign` vérifié** :
1. Netlify transmet probablement l'IP du navigateur dans un en-tête dédié (`x-nf-client-connection-ip`) et dans `X-Forwarded-For` [Non vérifié : à mesurer au prototype]. La signature prouve que la requête **vient de Netlify**, mais **pas** que Netlify a **remplacé** une valeur que le navigateur aurait envoyée lui-même. Le prototype doit donc vérifier que l'en-tête est **réécrit** par Netlify (requête de test avec un faux en-tête : la valeur reçue par Django doit être l'IP réelle).
2. **Si c'est prouvé** : l'IP lue **seulement après** la vérification de la signature, jamais avant (RB-18), sert (a) à une limite **secondaire** par IP pour la connexion, haute (par exemple 50 échecs par 10 min), qui ne remplace pas la limite par compte ; (b) au journal d'audit, **tronquée** (`/24` en IPv4, `/48` en IPv6, L11 S6) ; (c) au diagnostic d'une attaque. Elle n'est **jamais** affichée comme preuve d'identité ni utilisée seule pour bloquer quelqu'un.
3. **Si ce n'est pas prouvé** : on n'utilise **aucune** IP. L'audit garde `client_ip_prefix = NULL` et `allauth.usersessions` n'en affiche pas (Cyber §11 ter.2).

**Compteurs** : ils doivent être **partagés** par les 2 processus Gunicorn, donc stockés en base (cache Django de type `DatabaseCache`), dans la table **`django_cache`** ajoutée par L03 v3 §2.17 ter (revue Architecte A-04) : `SELECT, INSERT, UPDATE, DELETE` pour `raynox_app`, exclue des vues `diag` et des comptages de sauvegarde, créée par une **migration** `RunSQL` appliquée par `raynox_owner`, **jamais** par l'API (pas de DDL pour `raynox_app`). **Clés en empreinte** (L03 v3) : une clé ne contient ni l'identifiant ni l'IP en clair, mais par exemple `login:` + HMAC-SHA-256 de l'identifiant en minuscules, calculé avec la clé secrète de Django ; un `SELECT` sur la table ne révèle donc ni qui a essayé, ni d'où [Recommandation BDD, acceptée ; à vérifier : la façon dont allauth construit ses propres clés de limitation, Hypothèse]. Le verrouillage temporaire des comptes reste, lui, dans les tables d'allauth (L05 §4.7 : compteurs en base).

**Purges techniques courtes** (revue Architecte A-06, L03 v2) : une seule règle. Les purges de courte durée (`api_idempotency` après 24 h, sessions expirées de `django_session` et lignes associées d'`allauth.usersessions`, entrées expirées du cache) sont faites **par l'API**, avec `raynox_app`, au plus une fois par heure, à l'occasion d'une requête, par des requêtes **écrites en dur** sans paramètre venant du client. Cela demande `DELETE` pour `raynox_app` sur `django_session` (à accorder par la BDD). Les purges de rétention longue (audit à 12 mois, brouillons à 8 semaines) restent dans le job mensuel lancé avec `raynox_owner` (L03 §7.1). Aucune purge n'est confiée à GitHub Actions avec `raynox_app` : un secret de moins.

### 5.3 Transactions

- Chaque **écriture** = une transaction `transaction.atomic()` ouverte par le service, niveau `READ COMMITTED` (défaut de PostgreSQL, L03 §6). `ATOMIC_REQUESTS` reste à `False` : les lectures n'ouvrent pas de transaction longue.
- Le verrou de la ligne `planning_week` sérialise les écritures concurrentes sur un même planning (sauvegarde, publication, transfert) : la seconde attend la fin de la première, puis voit la nouvelle version (409) ou sa propre clé (rejeu).
- Verrous multiples (transfert R → R2) : toujours dans l'ordre croissant des identifiants.
- L'audit est écrit **dans la même transaction** que l'action. Les refus (403, 404 non visibles), eux, sont journalisés dans une transaction **séparée**, pour ne pas disparaître avec le `ROLLBACK`.
- Les calculs (totaux, alertes) se font **après** le `COMMIT`, en lecture : une erreur de calcul ne peut pas annuler une sauvegarde réussie (elle produit un 500 journalisé ; le client relit la semaine).
- Aucune requête HTTP sortante pendant une transaction.

### 5.4 Esquisse illustrative (Ninja)

```python
# Illustratif : pas du code à copier.
class ShiftIn(Schema):
    model_config = ConfigDict(extra="forbid", alias_generator=to_camel, populate_by_name=True)
    employee_id: UUID
    work_date: date
    start: constr(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    end: constr(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    ends_next_day: bool = False

class ShiftCreate(ShiftIn):
    ref: constr(min_length=1, max_length=40)

class ShiftUpdate(ShiftIn):
    id: UUID

class Changes(Schema):
    model_config = ConfigDict(extra="forbid")
    create: list[ShiftCreate] = []
    update: list[ShiftUpdate] = []
    delete: list[UUID] = []
    transfer: list[TransferIn] = []

class SaveDraftIn(Schema):
    model_config = ConfigDict(extra="forbid", alias_generator=to_camel)
    expected_draft_version: conint(ge=0)
    changes: Changes

@router.post("/departments/{department_id}/weeks/{iso_week}/draft/save",
             response={200: SaveDraftOut}, auth=django_auth)
@rule("P-05")                                 # vérifié par le test AD-08
def save_draft(request, department_id: UUID, iso_week: IsoWeek, body: SaveDraftIn,
               idempotency_key: UUID = Header(..., alias="Idempotency-Key")):
    return planning_services.save_draft(
        actor=request.actor, department_id=department_id, week=iso_week,
        body=body, idempotency_key=idempotency_key)
```

---

## 6. Hors MVP : contrats esquissés

Ces contrats ne sont **pas** à développer maintenant (cahier §4, D-013). Ils sont esquissés pour vérifier que le MVP ne ferme aucune porte.

| Fonction | Esquisse | Ce qui est déjà prêt dans le MVP |
|---|---|---|
| **Duplication de semaine** (P-07, C7) | `POST /api/v1/departments/{id}/weeks/{targetWeek}/draft/duplicate` + `Idempotency-Key`, corps `{ "sourceWeek": "2026-W44", "expectedDraftVersion": 0, "ifNotEmpty": "REFUSE" \| "REPLACE" \| "APPEND", "employeeIds"?: [...], "skipAbsenceDays": true }` → 200, même réponse que la sauvegarde + `skipped: [ { "employeeId", "workDate", "reason": "ABSENCE" \| "INACTIVE" \| "DST" } ]`. 422 `TARGET_NOT_EMPTY` si `REFUSE`. Copie le **brouillon** source, mêmes heures murales, +7 × n jours (L03 §6.3) ; la cible reste un brouillon. Vers un autre rayon : interdit (P-08). | `planning_week`, verrouillage, idempotence, heures murales (sûres lors d'un changement d'heure) |
| **Vue mensuelle des plannings** | `GET /api/v1/departments/{id}/months/{YYYY-MM}` : par jour et par salarié, minutes travaillées et présence, **publié** seulement (sauf Édition) ; découpage en semaines ISO entières | La vue mensuelle **des absences** est déjà dans le MVP (`GET /absences?month=`) |
| **Exports PDF / Excel** (X-01 à X-04) | **Asynchrones** à cause des 26 s : `POST /api/v1/exports` `{ "type": "PLANNING_PUBLISHED", "departmentId", "isoWeek", "format": "PDF" \| "XLSX" }` + clé → 202 `{ "exportId" }` ; `GET /api/v1/exports/{id}` → `{ "status": "PENDING" \| "READY" \| "FAILED" }` ; `GET /api/v1/exports/{id}/file` → fichier, une seule fois, expiration en 15 min. Journalisé. Avec Lecture : non au début (C13). | Les exports lisent `v_current_published_shift` ; les droits passent par `authorize` |
| Contenu d'une ancienne publication | `GET …/publications/{number}` (P-11) | Les instantanés sont immuables |
| Demandes de congés par le salarié | `POST /api/v1/me/leave-requests` (revue Cyber exigée, C8) | — |
| Notes sur un créneau | `shiftId` facultatif sur la note | — |
| « Marc consulte aussi ce planning » | `GET …/weeks/{w}/presence` (sondage toutes les 60 s) | — |

---

## 7. Écarts avec les autres livrables et questions

### 7.1 Ajouts demandés à L03 (BDD) — état après L03 v2

| # | Demande de la v1 | Réponse de L03 v2 | État dans ce document (v1.1) |
|---|---|---|---|
| 1 | `app_user.must_change_password` | Acceptée | Appliqué (§2.6, §3.9.3) |
| 2 | Table `api_idempotency` | Acceptée, colonne renommée `idempotency_key`, succès seulement | Appliqué (§4.3) |
| 3 | `planning_publication.notes_snapshot jsonb` | Besoin accepté, **forme remplacée** par la table `day_note_published` + compteur `planning_week.notes_version` | Appliqué ; je **rejoins** la BDD : le compteur comble un vrai trou de ma proposition (§3.5, §3.8b) |
| 4 | Index des sessions par utilisateur | `allauth.usersessions` (repli `user_session_index`) | Appliqué (§2.2) |
| 5 | `break_rule`, `contract_tolerance_minutes` | Acceptées | Appliqué (`regles-metier.md` R-3.2, R-4.3) |
| 6 | Table de cache pour la limitation de débit (Architecte A-04) | `django_cache` ajoutée en v3, clés en empreinte | Appliqué (§5.2 bis) |

**Nouvelles demandes de la v1.1 à la BDD** (à traiter dans L03 v4) :
1. `business_setting.short_notice_days smallint NOT NULL`, `db_default` 7, `CHECK (short_notice_days BETWEEN 0 AND 31)` (D-022), et sa copie dans `rules_snapshot`.
2. `app_user.temporary_password_expires_at timestamptz NULL` (validité de 72 h du mot de passe provisoire, L05 §4.8 bis), ou une autre forme au choix de la BDD.
3. `DELETE` pour `raynox_app` sur `django_session` (et sur la table d'`allauth.usersessions` si elle n'est pas supprimée en cascade par Django), pour la purge des sessions expirées par l'API (§5.2 bis).

### 7.2 Précisions ou désaccords

| Avec | Point | Position Backend |
|---|---|---|
| L05 T-05 point 1 | « L'identifiant de la cible est un paramètre de lecture » | **Résolu** : l'état serveur dans la session du SA (§3.10.1) est validé par Cyber (`strategie-protection-donnees.md` §11 bis.1) et intégré à L04 v1.1 ; ses conditions sont appliquées (§3.10). |
| L03 §6.2 / L08 §15.3 | « Publier = sauvegarder le lot + figer, en une transaction » | Je sépare **deux requêtes** (sauvegarde, puis publication du dernier brouillon sauvegardé), comme le demande la mission et C6. L'utilisateur ne voit qu'un bouton. Avantage : le récapitulatif de publication porte sur une version sauvegardée et recalculée par le serveur. |
| L08 §15.3 | 409 « avec la liste des créneaux touchés de part et d'autre » | Le serveur renvoie le brouillon actuel complet + le résumé de **tes** opérations ; « les modifications de Marc » sont calculées par l'interface par comparaison avec ce qu'elle avait chargé. Il n'y a pas d'historique en base (L03 §6.1). |
| L08 §15.4 | Types d'absence avec niveau de sensibilité | Abandonné (D-012) ; déjà signalé par la BDD. |
| L04 §1.5 | Notes « rattachées au planning » | **Résolu** par L03 v2 et v3 (`day_note_published`, `notes_version`, notes du magasin versionnées aussi). |
| L04 C10 et Q-09 | Absences visibles en Lecture « pour les semaines publiées » | **Résolu** : C10 confirmée par Cyber en v1.1 (visibles dès l'enregistrement, pour les semaines déjà publiées) ; recommandation L11 Q4 / Q7 en attente du propriétaire. |
| L04 AA-06 à AA-08 | Route `GET /api/employees/{id}/contract` supposée | **Résolu par L04 v1.2** : pas de route « contrat » hors administration (§3.8c). |
| L04 J-02 | Aucun endpoint | **Ajouté** : `GET /api/v1/me/login-history` (§3.6b) |
| L03 v2 §2.13 | Défaut `audience = 'EDITORS'` en base | **Résolu par L03 v3** : colonne retirée du MVP (§3.8b) |
| L08 §11.2 | Aperçu de 15 min | Je garde **30 min** (L04 C9, Cyber) ; L08 est à aligner (QA DQ-3) |
| L01 §2.3 | Ordre « validation puis authentification » | Avec Ninja, la validation du schéma intervient après les middlewares (session, CSRF) mais avant `authorize`. Ordre exact au §1.6. Sans conséquence de sécurité. |

### 7.3 Questions pour le propriétaire

Elles sont regroupées dans L11 v2 (Q1, Q4, Q5, Q7, Q9, Q10, Q12, Q14, Q16). Restent propres à ce document : l'alerte de délai court D-022 (7 jours calendaires, ou 10 pour couvrir les 7 jours ouvrés légaux des temps partiels, `regles-metier.md` R-10.4) ; le report éventuel de « Voir en tant que… » après l'alpha (§3.10, contraire au cahier §3.6).

---

## 8. Sources

Consultées le **2026-10-23**, sauf mention contraire :
- django-allauth, introduction du mode headless : https://docs.allauth.org/en/latest/headless/introduction.html
- django-allauth, configuration headless (`HEADLESS_CLIENTS`, `HEADLESS_ONLY`, `HEADLESS_TOKEN_STRATEGY`, `HEADLESS_SERVE_SPECIFICATION`) : https://docs.allauth.org/en/latest/headless/configuration.html
- django-allauth, CORS (non nécessaire ici, même origine) : https://docs.allauth.org/en/latest/headless/cors.html
- django-allauth, spécification OpenAPI du mode headless (clients `browser` / `app`, codes 401 / 409 / 410, endpoints) : https://codeberg.org/allauth/django-allauth/raw/branch/main/allauth/headless/spec/doc/openapi.yaml et sa description : https://codeberg.org/allauth/django-allauth/raw/branch/main/allauth/headless/spec/doc/description.md
- Django 5.2, CSRF en JavaScript (`X-CSRFToken`, `ensure_csrf_cookie`) : https://docs.djangoproject.com/en/5.2/howto/csrf/
- Django 5.2, réglages (`CSRF_HEADER_NAME`, `CSRF_COOKIE_HTTPONLY`, `CSRF_COOKIE_SAMESITE`, `SECURE_PROXY_SSL_HEADER`, `DATA_UPLOAD_MAX_MEMORY_SIZE`) : https://docs.djangoproject.com/en/5.2/ref/settings/ (les valeurs par défaut `SESSION_COOKIE_*` n'ont pas été lues dans la partie consultée : [Non vérifié])
- Django Ninja, CSRF (« *automatically enable csrf for Cookie based authentication* ») : https://django-ninja.dev/reference/csrf/ — **vu via les résultats de recherche**, la page a renvoyé 404 à l'outil de lecture ; lue par l'Architecte le 2026-10-22 (L01 §3.1)
- Repris des autres livrables (vérifiés par leurs auteurs) : Netlify, proxy et 26 s (L01 §7, L05 T-28) ; Render Free, veille et réveil (L01 §6) ; Neon, veille (L01 §5.4) ; OWASP CSRF et sessions (L04 §4.2, L05 §4.4)
