# L09 — Plan de tests

| | |
|---|---|
| Responsable | Agent 6 — QA / Tests |
| Relecteurs | Backend (Agent 3), Cybersécurité (Agent 5), Frontend (Agent 2) |
| Version | **1.2**, 2026-11-18 : ajout de l'injection SQL (§3.8 bis, IN-01 à IN-03) et de la régénération de session (§5.5 bis, SE-01 à SE-04), deux mesures de L05 qui n'avaient pas de test. **1.1** (étape 4), 2026-10-23. v1 (étape 3) → v1.1 : phases alignées sur **L07** (§9.2) ; **Q16 de L11 v2** appliquée en hypothèse (T-49 modifié, T-62 et T-63 ajoutés) ; schéma **L03 v2 puis v3** (19 tables, `day_note_published`, `api_idempotency`, purge par l'API, `shift_draft.department_id`) ; aperçu selon **L04 v1.2** (AV-13 à AV-15, codes 403 tranchés, AA-06 réécrit) et son report après l'alpha dans L07 ; demandes des revues : **BDD** (L03 v3 : DB-08 bis, DB-09 élargi, DB-13 à DB-17, T-64/T-65 chevauchement entre semaines, `audience` retirée, BK-02/BK-06/BK-08), **Cyber** (SC-16 bis IP partagée, SC-18 Argon2id, SC-19 journaux propres RB-14, ID-S11 autorisation avant rejeu, AT-07 à AT-09), **Architecte** (proxy signé dans `netlify.toml` avec un secret par contexte : NT-01 à NT-03, P-03 bis ; chemin `/healthz` : SG-15 à SG-17) ; revue croisée QA dans `revues/qa.md` |
| Statut | Proposition. Aucun test n'est écrit ni exécuté : ce document décrit **quoi** tester, **où**, **comment** et **quand**. Les extraits de code sont du **pseudo-code** illustratif. |
| Documents d'entrée | Cahier des charges (fait foi), `00-cadrage.md` (D-001 à D-021), L01 v2, L03, L04, L05 v2, L06 v2, L08 + `rapports/maquettes-v2.md`, `contrats-api.md` v1, `regles-metier.md` v1, L11 v2 |
| Contexte | Alpha d'environ 3 utilisateurs, données **inventées** (D-013, D-021) ; budget **0 €** (D-008) ; Django 5.2 + Ninja + allauth sur Render Free, React/TS sur Netlify Free, Neon Free, GitHub Actions en dépôt privé |

Légende : **[Vérifié]** (source consultée, lien et date) · **[Non vérifié]** · **[Hypothèse]** · **[Recommandation]** · **[Décision à prendre par le propriétaire]**.

---

## Sommaire

0. [Vocabulaire des tests](#0-vocabulaire-des-tests)
1. [Stratégie](#1-stratégie)
2. [Règles horaires : cas communs Python / TypeScript](#2-règles-horaires--cas-communs-python--typescript)
3. [Autorisations](#3-autorisations)
4. [Scénarios imposés par le cahier des charges](#4-scénarios-imposés-par-le-cahier-des-charges)
5. [Spécificités de l'hébergement gratuit](#5-spécificités-de-lhébergement-gratuit)
6. [Sécurité automatisée en CI](#6-sécurité-automatisée-en-ci)
7. [Sauvegardes](#7-sauvegardes)
8. [Mobile et accessibilité](#8-mobile-et-accessibilité)
9. [Critères de sortie et recette alpha](#9-critères-de-sortie-et-recette-alpha)
10. [Budget CI (GitHub Actions)](#10-budget-ci-github-actions)
11. [Questions ouvertes et désaccords](#11-questions-ouvertes-et-désaccords)
12. [Sources](#12-sources)

---

## 0. Vocabulaire des tests

| Terme | Explication simple |
|---|---|
| **Test automatisé** | Petit programme qui exécute une partie de l'application avec des données connues et vérifie le résultat. Il dit « vert » (réussi) ou « rouge » (échec). On le relance à chaque modification pour détecter une **régression** (quelque chose qui marchait et ne marche plus). |
| **Test unitaire** | Teste **une fonction isolée**, sans base de données, sans réseau. Exemple : « la durée de 22:00 → 06:00 la nuit du 24 octobre 2026 vaut 540 minutes ». Très rapide (millisecondes). |
| **Test d'intégration** (ici : **test d'API**) | Teste plusieurs morceaux ensemble : une vraie requête HTTP envoyée à Django, qui passe par les middlewares, les autorisations, l'ORM et une **vraie base PostgreSQL**. Exemple : « L1 demande le brouillon de R1 → 403, et le corps ne contient aucune donnée de brouillon ». Quelques dizaines de millisecondes à une seconde. |
| **Test de bout en bout** (*end-to-end*, **E2E**) | Un robot pilote un **vrai navigateur** (Playwright) sur l'application complète : il clique, tape `Ctrl+Z`, lit l'écran. Lent (secondes) et plus fragile, donc réservé aux parcours importants. |
| **Pyramide de tests** | Beaucoup de tests unitaires (rapides, précis), un bon nombre de tests d'API, peu de tests de bout en bout. Plus on monte, plus c'est lent et coûteux. |
| **Fixture** | Données ou situation de départ préparées pour un test : « un rayon R1, un salarié L1, un planning publié en semaine 44 ». Dans pytest, une *fixture* est aussi une fonction qui prépare ces données. Ici, les **fichiers de cas communs** (`shared/rules-fixtures/*.json`) sont des fixtures partagées par Python et TypeScript. |
| **Jeu de données de test** (*seed*) | Ensemble de données **inventées** chargées dans une base de test (L06 : `backend/db/seeds/`). |
| **Base jetable** | Base PostgreSQL créée pour la durée des tests puis détruite (conteneur « service » de GitHub Actions, ou base locale). Jamais la base de production. |
| **Simulacre** (*mock*) | Faux composant qui imite un vrai (par exemple un faux serveur qui répond 504 pour simuler le réveil de Render). À utiliser avec parcimonie : un simulacre ne prouve pas que le vrai composant se comporte pareil. |
| **IDOR** | *Insecure Direct Object Reference* : on change un identifiant dans une requête (`/api/v1/absences/<id d'un autre rayon>`) pour atteindre un objet auquel on n'a pas droit. L05 T-02. |
| **Corps brut** | Le texte JSON exact renvoyé par l'API, **avant** tout affichage. Une donnée interdite cachée par l'interface reste une fuite si elle est dans le corps brut. |
| **Test « canari »** | On place dans le brouillon une valeur unique et reconnaissable (le « canari »), puis on vérifie qu'elle n'apparaît **jamais** dans les réponses destinées à un lecteur. |
| **Test instable** (*flaky*) | Test qui échoue parfois sans raison. Il est corrigé ou mis en quarantaine **avec une date**, jamais ignoré en silence. |
| **CI** (*intégration continue*) | Exécution automatique des contrôles (lint, tests, audits) par GitHub Actions à chaque pull request. |

---

## 1. Stratégie

### 1.1 La pyramide retenue

```mermaid
flowchart TB
  E2E["Bout en bout (Playwright)<br/>ordinateur + téléphone (émulé)<br/>~20 parcours : Ctrl+Z, publication, aperçu, réveil, mobile"]
  API["API (pytest + vraie PostgreSQL jetable)<br/>autorisations ligne par ligne (L04), IDOR, canari brouillon,<br/>409, idempotence, CSRF, en-têtes, droits PostgreSQL"]
  UNIT["Règles pures (pytest + Vitest, mêmes fichiers JSON)<br/>durées, pauses, repos, chevauchements, semaines ISO, changement d'heure<br/>+ middleware de signature, réducteur annuler/rétablir"]
  MAN["Manuel court (propriétaire)<br/>téléphone réel, prototype proxy, déchiffrement des sauvegardes"]
  E2E --> API --> UNIT
  MAN -.-> E2E
```

| Niveau | Outil | Ce qui est testé | Où (L06) | Quand |
|---|---|---|---|---|
| **Règles pures** | pytest (Python, **fait foi**) et Vitest (copie TypeScript) | Les 41 cas de `regles-metier.md` §11 + 24 cas ajoutés (§2.4, T-42 à T-65) ; conversions `YYYY-Www` ; validité des heures | `backend/planning/rules/` + `packages/rules-ts/`, cas dans `shared/rules-fixtures/` | Chaque PR |
| **Unitaires hors règles** | pytest ; Vitest | Middleware `x-nf-sign` (jetons forgés), `TABLE_DES_RÈGLES`, projection des champs, réducteur « annuler / rétablir », client de réessai (temporisations, même clé) | `backend/tests/`, `frontend/src/**` | Chaque PR |
| **API** | pytest + pytest-django + client HTTP de Django, **PostgreSQL de même version majeure que Neon** | Matrice L04 ligne par ligne (§3), IDOR, canari, champs absents, 409, idempotence, publication, aperçu, CSRF, en-têtes, droits des rôles PostgreSQL | `backend/tests/` (scénarios d'autorisation : QA, L06 §3) | Chaque PR |
| **Bout en bout** | Playwright (Chromium et WebKit sous Linux ; profils ordinateur et téléphone) | Parcours réels : édition, `Ctrl+Z`/`Ctrl+Y`, sauvegarde, publication, conflit à deux onglets, aperçu, écran de réveil, vue téléphone | `frontend/e2e/` **[Recommandation]** (le dossier n'existe pas dans L06 v2) | À partir de la **phase 3 de L07** ; sous-ensemble à chaque PR, complet chaque nuit ouvrée (§10) |
| **Manuel** | Le propriétaire, avec une liste à cocher | Vrai téléphone, vrai proxy Netlify (prototype RB-17), déchiffrement mensuel, recette alpha | Fiches du §9.3 | Prototype, avant alpha, chaque mois |

**Pourquoi des tests d'API avec une vraie base et non un simulacre ?** Les protections les plus importantes vivent **dans la base ou dans la requête SQL** : contraintes d'exclusion (chevauchement), filtre de visibilité dans la même requête (L04 §5.2 étape 4), verrou de ligne (409), droits du rôle `raynox_app`, déclencheur d'ajout seul de l'audit. Une base simulée (ou SQLite) ne les a pas : les tests passeraient alors que la production échouerait.

### 1.2 Qui teste quoi (pas de doublon inutile)

| Sujet | Unitaire | API | E2E | Manuel |
|---|---|---|---|---|
| Calcul des durées, pauses, repos, semaines ISO | **Oui (référence)** | Un cas par famille (le serveur renvoie bien les valeurs calculées) | Un cas : le total affiché se met à jour | — |
| Autorisations | `TABLE_DES_RÈGLES` complète | **Oui (référence)** : chaque ligne L04 | 3 parcours : lecteur, éditeur, aperçu | Aperçu vu par le propriétaire |
| Brouillon / publication | — | **Oui** (canari, D-009) | Publication + vue lecteur | Recette |
| Concurrence (409) | — | **Oui** (deux connexions réelles) | Deux onglets | — |
| `Ctrl+Z` / `Ctrl+Y` | Réducteur d'historique | — | **Oui (référence)** | Recette |
| Proxy, cookies, `x-nf-sign` | Middleware avec jetons forgés | Middleware dans la chaîne complète | Préproduction (si accessible, §5.3) | **Prototype (RB-17)** |
| Sauvegardes | — | — | — | Déchiffrement mensuel ; **le test de restauration est dans le job de sauvegarde** (§7) |
| Mobile, tactile | — | — | Émulation | **Vrai téléphone** |

### 1.3 Règle d'or : tester des comportements réels, pas la présence de composants

Le cahier des charges l'impose (§1, Agent 6). Concrètement :

| À ne pas faire | À faire à la place |
|---|---|
| « Le bouton Publier n'est pas affiché pour L1 » | « L1 envoie `POST …/publications` directement à l'API → 403, et la publication en base n'a pas changé » (le bouton caché est un confort, pas une protection) |
| « Le composant `UndoRedoControls` existe » | « Après déplacement d'un créneau de 09:00 à 10:00 puis `Ctrl+Z`, la cellule affiche 09:00 **et** le total du jour revient à 7 h **et** la sauvegarde envoie l'état affiché » |
| « Le champ contrat est masqué à l'écran pour L1 » | « Le corps brut de `GET …/weeks/2026-W44` reçu par L1 ne contient **aucune** clé `weeklyContractMinutes` pour ses collègues » |
| « L'alerte s'affiche en ambre » | « Pour `13:00→20:00` puis `06:00→12:00`, l'API renvoie `DAILY_REST_SHORT` avec `restMinutes = 600`, et l'écran affiche le texte « Repos 10 h » » |
| Instantané (*snapshot*) de tout le HTML | Vérifier le texte visible et les rôles d'accessibilité (`getByRole('button', { name: 'Publier…' })`), qui sont ce que l'utilisateur perçoit |
| Simuler le serveur dans un test E2E de droits | Les tests de droits E2E passent par la **vraie** API ; seuls les tests de réveil et de coupure simulent le proxy (§5.1) |

Autres règles :

1. **Un test = un comportement**, nommé en français par ce qu'il prouve : `test_lecteur_ne_recoit_jamais_le_brouillon_dans_la_vue_semaine`.
2. **Données toujours inventées**, identifiants fictifs (`e1`, `r1`), adresses en `exemple.invalid` (cadrage §2). Aucun secret, même factice, qui ressemble à un vrai : les secrets de test (signature du proxy, `DJANGO_SECRET_KEY` de test) sont **générés aléatoirement au lancement** de la suite, jamais écrits dans le dépôt.
3. **Tests déterministes** : l'heure courante est injectée (horloge figée), jamais lue directement ; les cas sont indépendants de l'ordre d'exécution et du fuseau de la machine (§2.3).
4. **Un test qui échoue bloque la fusion.** Un test instable est corrigé sous 7 jours ou retiré avec un ticket ; il n'est jamais marqué « ignoré » sans date.
5. **Chaque bogue corrigé ajoute un test** qui reproduit le bogue (test de non-régression).
6. **Une couverture de code en pourcentage n'est pas un objectif.** [Recommandation] On mesure plutôt une couverture **fonctionnelle** : chaque ligne de L04, chaque cas T-xx, chaque scénario du cahier a au moins un test, ce que vérifient des tests de « complétude » (§2.5, §3.2).

### 1.4 Données de test communes (fixtures d'autorisation)

Reprises de L04 §6 et complétées. Toutes fictives.

| Code | Qui | Droits | Fiche salarié |
|---|---|---|---|
| **R1** / **R2** | Rayons « Fruits » et « Boucherie » | — | — |
| **SA** | SUPER_ADMIN | Tout (rôle global) | Aucune |
| **E1** | Éditeur | Édition R1 | Rattachée à R1 |
| **E12** | Éditeur deux rayons | Édition R1 et R2 | Rattachée à R1 |
| **L1** | Lecteur | Lecture R1 | Rattachée à R1 |
| **L2** | Lecteur | Lecture R2 | Rattachée à R2 |
| **N** | Sans droit | Aucun | Rattachée à R2, placée **en renfort** dans R1 (S-02) |
| **D** | Désactivé | Ancien Édition R1 | — |
| **M** | MFA exigé non vérifié | Édition R1, MFA enregistré, session sans second facteur | — |
| **T** | Mot de passe temporaire | Lecture R1, `mustChangePassword = true` | — |
| **P(L1)** | SA en aperçu de L1 | Lectures avec les droits de L1, écritures refusées | — |

État de départ : semaine `2026-W44` de R1 **publiée** (publication n° 1), puis modifiée dans le brouillon (version 3, publication à la version 2), avec le **canari** du §3.4 ; semaine `2026-W45` de R1 en brouillon jamais publié ; semaine `2026-W44` de R2 publiée.

---

## 2. Règles horaires : cas communs Python / TypeScript

### 2.1 Principe (L01 §8.2, `regles-metier.md` §11.1)

1. Chaque cas de `regles-metier.md` §11 devient **un objet JSON** dans `shared/rules-fixtures/` (propriétaire : QA, relecteurs : Backend et Frontend, L06 §3).
2. **pytest** lit ces fichiers et appelle `backend/planning/rules/` (Python, **fait foi**). **Vitest** lit les **mêmes fichiers** et appelle `packages/rules-ts/`.
3. Un cas = `{ id, rulesVersion, description, decisions, parametres, entree, attendu, portee }`.

```json
{
  "id": "T-49",
  "rulesVersion": 1,
  "description": "Minuit pile : 22:00→00:00 le 26, puis 00:00→06:00 le 27 : une seule période de travail (L11 Q16, hypothèse)",
  "decisions": ["R-1.3 jour de début", "R-7.1 période = journée", "Q16=fusion à minuit (hypothèse)"],
  "parametres": { "timeZone": "Europe/Paris", "breakMinutesPerHour": 3, "minDailyRestMinutes": 660, "breakRule": "PER_DAY_FLOOR" },
  "entree": {
    "shifts": [
      { "ref": "a", "employeeId": "e1", "departmentId": "r1", "workDate": "2026-10-26", "start": "22:00", "end": "00:00", "endsNextDay": true },
      { "ref": "b", "employeeId": "e1", "departmentId": "r1", "workDate": "2026-10-27", "start": "00:00", "end": "06:00", "endsNextDay": false }
    ],
    "absences": [], "contracts": [], "holidays": [], "vue": { "isoWeek": "2026-W44" }
  },
  "attendu": {
    "shiftMinutes": { "a": 120, "b": 360 },
    "dayMinutes": { "e1": { "2026-10-26": 120, "2026-10-27": 360 } },
    "overlaps": [],
    "alerts": []
  },
  "portee": "commun"
}
```

Ajouts au format de `regles-metier.md` §11.1 **[Recommandation]** :
- `decisions` : liste des décisions métier dont dépend le résultat (`"DM-7=A"`, `"DM-6=refus"`, `"DM-8=A"`). Si le propriétaire change une décision, une recherche sur ce champ donne **tous** les cas à revoir.
- `attendu` peut aussi contenir `"error": { "code": "TIME_NOT_UNIQUE_DST", "shiftRef": "a" }` pour un cas de refus.
- **Comparaison partielle** : seules les clés présentes dans `attendu` sont vérifiées. Pour les alertes, on vérifie la **liste exacte** des codes (une alerte en trop est un échec), et seulement les `details` cités.
- Un **schéma JSON** des fichiers est vérifié en CI des deux côtés (champs obligatoires, identifiants uniques, `portee` ∈ {`commun`, `serveur`}, aucune valeur qui ressemble à un nom réel).

### 2.2 Exécution dans les deux langages

```text
# Pseudo-code, côté Python (pytest)
POUR chaque fichier F de shared/rules-fixtures/*.json :
  POUR chaque cas C de F :
    paramétrer un test nommé C.id
    résultat ← rules.evaluer(C.parametres, C.entree)      # fonctions pures, sans base
    vérifier_inclus(C.attendu, résultat)

# Côté TypeScript (Vitest) : même boucle, ignorer seulement les cas portee = "serveur"
```

- Les **deux** suites tournent à chaque PR. Une PR qui modifie `rules/`, `rules-ts/` ou `rules-fixtures/` doit avoir les deux suites vertes.
- **Test de complétude** : un test vérifie que les identifiants `T-01` à `T-65` existent tous dans les fichiers, et que le nombre de cas `portee: "serveur"` est ≤ 3 (sinon la copie TypeScript devient trop différente de la référence). [Recommandation] Aucun cas de changement d'heure en `serveur` (`regles-metier.md` §11.1).
- **Test différentiel nocturne** [Recommandation] : un script Python génère 500 situations aléatoires **avec une graine fixe** (créneaux de nuit, journées coupées, semaines 43, 44, 13, 53, deux rayons), calcule les résultats de référence et les écrit dans un fichier temporaire ; Vitest relit ce fichier et compare. Cela trouve les écarts que personne n'a pensé à écrire. Les cas qui révèlent un écart sont **ajoutés** à `shared/rules-fixtures/` avec un identifiant `G-…`.

### 2.3 En cas d'écart entre Python et TypeScript

| Situation | Ce qu'on fait |
|---|---|
| Python rouge sur un cas | Bogue dans la règle Python **ou** cas faux. On relit le cas avec `regles-metier.md` (le texte de la règle). On ne corrige jamais `attendu` « pour faire passer » sans revue Backend. |
| Python vert, TypeScript rouge | Bogue dans la copie TypeScript. **Python fait foi** : on corrige TypeScript. Fusion bloquée tant que ce n'est pas vert. |
| Changement de règle voulu | La PR commence **par les cas** (L01 §8.2 point 6), augmente `rulesVersion`, met à jour les deux implémentations dans la même PR (L06 §1). |
| Écart en fonctionnement (navigateur ≠ serveur après sauvegarde) | L'interface **remplace** ses valeurs par celles du serveur (`contrats-api.md` §3.4.3). En développement : avertissement visible dans la console et test E2E qui échoue (§2.6). En production : un événement technique sans donnée personnelle (`RULES_MISMATCH`, code de la valeur, `rulesVersion`), à examiner. |

**Pièges spécifiques à tester côté TypeScript** [Recommandation] :
- **Fuseau de la machine** : la suite Vitest est lancée sous `TZ=UTC`, `TZ=Europe/Paris`, `TZ=America/New_York` et `TZ=Asia/Tokyo` (variable d'environnement). Le résultat doit être identique : la copie TS ne doit jamais dépendre du fuseau de l'ordinateur (le PC du propriétaire, le téléphone d'un salarié en vacances). Même chose côté pytest sous deux valeurs de `TZ`.
- **Dates JavaScript** : `new Date("2026-10-25")` est interprété en UTC, et les mois commencent à 0. Les cas de fin d'année et de changement d'heure les attrapent.
- **Division entière** : Python `//` arrondit vers −∞, `Math.trunc` vers 0. Toutes les divisions des règles portent sur des nombres positifs (pauses, cible du contrat), mais un test vérifie qu'aucune n'est appliquée à un écart négatif.
- **Ordre des créneaux** : les mêmes créneaux fournis dans un ordre différent donnent le même résultat (T-59).
- **ICU** : Node doit disposer des données de fuseaux complètes [Hypothèse : c'est le cas des versions LTS de Node, à vérifier au démarrage].

### 2.4 Cas ajoutés (T-42 à T-65)

Valeurs **calculées le 2026-10-23** avec Python `zoneinfo` (base IANA), hors du projet **[Vérifié par calcul]**. Mêmes paramètres par défaut que `regles-metier.md` §11.

| # | Famille | Scénario | Entrée | Résultat attendu |
|---|---|---|---|---|
| T-42 | Changement d'heure | Fin juste **avant** l'heure répétée | `2026-10-25 00:00→01:59` | durée **119**, accepté (01:59 est unique) |
| T-43 | Changement d'heure | Nuit qui traverse l'heure répétée, fin à 03:00 | `2026-10-24 23:00→03:00 +1` | durée **300** (5 h réelles, 4 h à l'horloge) ; 03:00 le 25 est unique → accepté |
| T-44 | Changement d'heure | Début **dans** l'heure inexistante | `2026-03-29 02:00→06:00` | refus **`TIME_NOT_UNIQUE_DST`** |
| T-45 | Changement d'heure | Fin à 03:00 le matin du passage à l'heure d'été | `2026-03-29 01:00→03:00` | durée **60** (2 h à l'horloge) |
| T-46 | Changement d'heure | Journée entière les deux dimanches | `2026-10-25 00:00→08:00` ; `2026-03-29 00:00→08:00` | **540** ; **420** |
| T-47 | Semaine | Semaine du passage à l'heure d'été | `2026-W13` | le dimanche 29 mars a `dstChange = SPRING_FORWARD`, `dayLengthMinutes = 1380` (complète T-41, qui ne teste que l'automne) |
| T-48 | Repos | Repos qui traverse l'heure d'été, **exactement** au seuil | `2026-03-28 …→20:00` puis `2026-03-29 08:00→…` | repos **660** réelles (12 h à l'horloge) → **aucune** alerte |
| T-49 | **Minuit** | Fin à 00:00 puis reprise à 00:00 le jour suivant | `2026-10-26 22:00→00:00 +1` et `2026-10-27 00:00→06:00` (même rayon) | **pas** de chevauchement (créneaux qui se touchent) ; heuresJour 26 = **120**, 27 = **360** (chaque créneau reste compté sur sa `workDate`, R-1.3) ; **une seule période de travail** du 26 22:00 au 27 06:00 → **aucune** alerte de repos (**L11 Q16, recommandation retenue en [Hypothèse]** tant que le propriétaire n'a pas répondu). Sans Q16, l'attendu serait `DAILY_REST_SHORT` daté du 27 avec `restMinutes = 0` : les deux variantes sont écrites, celle de Q16 est active |
| T-50 | Minuit | Créneau qui **commence** à 00:00 | `2026-10-27 00:00→06:00` | durée **360**, compté le **27** |
| T-51 | Minuit | Durées extrêmes | `2026-10-27 23:59→00:00 +1` ; `2026-10-27 00:01→00:00 +1` | **1** ; **1 439** (plus long créneau possible) |
| T-52 | Semaine 53 | Bornes de semaines ISO | `2026-W53` ; `2027-W01` ; `2020-W53` ; `2032-W53` ; `2024-12-30` ; `2027-W53`, `2026-W54`, `2026-W00`, `2026-w44` | `2026-W53` = 28 déc. 2026 → 3 janv. 2027 ; `2027-W01` commence le 4 janv. 2027 ; `2020-W53` et `2032-W53` **existent** ; le 30 déc. 2024 est en **`2025-W01`** ; les quatre derniers → **`VALIDATION_ERROR`** |
| T-53 | Semaine 53 | Repos à cheval sur deux **années** | `2027-01-03 13:00→21:00` (planning `2026-W53`) puis `2027-01-04 06:00→12:00` (planning `2027-W01`) | repos **540** → alerte datée du **4 janvier 2027** ; vue `2026-W53` : `crossesWeek = "NEXT"` ; vue `2027-W01` : `"PREVIOUS"` |
| T-54 | Semaine 53 | Nuit du dernier dimanche de la semaine 53 | `2027-01-03 22:00→06:00 +1` | durée **480**, comptée en **`2026-W53`** |
| T-55 | Validité | `workDate` hors de la semaine du planning | planning `2026-W44`, créneau `2026-11-02` | refus **`SHIFT_OUTSIDE_WEEK`** |
| T-56 | Validité | Formats d'heure refusés | `24:00`, `9:00`, `09:00:00`, `09:5`, `25:00`, `09h00` | **`VALIDATION_ERROR`** (le format API est `HH:MM` strict ; la saisie souple `9h30` est convertie par l'interface avant l'envoi, L08 §4) |
| T-57 | Pause | Arrondis des petits volumes et autre taux | 19 min, 20 min, 59 min travaillées (r = 3) ; 450 min avec r = 15 | pauses **0**, **1**, **2** ; **112** |
| T-58 | Repos | Après une nuit de 25 h, reprise l'après-midi | `2026-10-24 22:00→06:00 +1` puis `2026-10-25 17:00→…` | repos **660** → aucune alerte |
| T-59 | Robustesse | Ordre des créneaux | les créneaux de T-24 fournis dans l'ordre inverse | résultats **identiques** à T-24 |
| T-60 | Voisins | Créneau de presque 24 h commencé le samedi précédent | vue `2026-W45` ; `2026-10-31 23:58→23:57 +1` (fin dim. 1er nov. 23:57) ; `2026-11-02 06:00→…` | durée **1 439** ; repos **363** → alerte datée du 2 nov., `crossesWeek = "PREVIOUS"` ; le serveur doit inclure ce créneau dans `neighbors.previous` (justification des 3 jours de R-7.5) |
| T-61 | Robustesse | Fuseau de la machine | tous les cas, sous 4 valeurs de `TZ` | résultats identiques (§2.3) |
| T-62 | Minuit (Q16) | Presque collés à minuit, **pas** collés | `2026-10-26 22:00→00:00 +1` et `2026-10-27 00:15→06:00` | pas de fusion (écart de 15 min) ; deux périodes ; repos **15** → `DAILY_REST_SHORT` daté du 27, `restMinutes = 15` (borne de la règle Q16) |
| T-63 | Minuit (Q16) | Période fusionnée, puis reprise le lendemain | `2026-10-26 22:00→00:00 +1`, `2026-10-27 00:00→06:00`, puis `2026-10-27 16:00→20:00` et `2026-10-28 05:00→…` | la période fusionnée commence le 26 à 22:00 et inclut **toute** la journée du 27 (R-7.1 : la coupure 06:00→16:00 n'est pas un repos) ; fin de période le 27 à 20:00 ; repos jusqu'au 28 05:00 = **540** → alerte datée du 28. **[Hypothèse]** : la fusion se fait **par journée entière** (la journée du 26 et celle du 27 deviennent une période) ; à confirmer par Backend dans `regles-metier.md` R-7.1 |

**Ce que Q16 laisse ouvert (signalé dans `revues/qa.md`)** : (1) la fusion vaut-elle seulement pour une jonction **exactement à 00:00**, ou pour **tout** couple de créneaux qui se touchent sur deux `workDate` consécutives (ex. `20:00→02:00 +1` puis `02:00→06:00` le lendemain) ? [Recommandation QA : tout couple qui se touche, la règle « minuit » étant un cas particulier] ; (2) une chaîne sur trois jours (`22:00→00:00`, `00:00→00:00 +1`…) : la fusion est transitive ; (3) la pause reste calculée **par `workDate`** (R-3, option A), donc une nuit coupée à minuit peut perdre une minute de pause par rapport à la même nuit saisie d'un bloc (T-49 : 6 + 18 = 24, identique ici ; mais `21:50→00:00 +1` puis `00:00→06:10` donnent ⌊6,5⌋ + ⌊18,5⌋ = **24** min, contre ⌊25⌋ = **25** pour `21:50→06:10 +1` saisi d'un bloc : à faire trancher, cas à écrire après la décision).

| # | Famille | Scénario | Entrée | Résultat attendu |
|---|---|---|---|---|
| T-64 | Chevauchement entre semaines (L03 v3 B-01, `revues/bdd.md` 5-03) | Même salarié, **même rayon**, dimanche → lundi | planning R1 `2026-W44` : `2026-11-01 22:00→06:00 +1` ; planning R1 `2026-W45` : `2026-11-02 05:00→09:00` | **`SHIFT_OVERLAP`**, `overlapMinutes = 60` (le créneau de la semaine voisine est pris dans `neighbors`, R-8 étendu au même rayon) |
| T-65 | Chevauchement entre semaines | Même cas, **deux rayons** (W44 dans R1, W45 dans R2) | idem | sauvegarde **acceptée** ; alerte **`SHIFT_OVERLAP_OTHER_DEPARTMENT`**, `overlapMinutes = 60`, visible dans les vues W44 et W45 |

Tests d'API associés : la sauvegarde de W45 (T-64) renvoie **422 `SHIFT_OVERLAP`** avec un **détail exploitable** (référence du créneau de W44), et non le 422 « sans détail fin » du filet de la base (`contrats-api.md` §3.4.2 étape 12) ; même refus si c'est W44 qui est sauvegardée en second ; T-65 donne 200 + alerte ; le filet de la base est testé par DB-15 à DB-17. Le test de complétude du §2.2 couvre donc `T-01` à `T-65`.

Remarque : les cas dépendant d'une décision ouverte (DM-6, DM-7, DM-8, refus de l'heure non unique) portent la décision dans `decisions`. S'ils changent, ils changent **ensemble**.

### 2.5 Ce que le serveur doit en plus prouver (tests d'API)

Les fonctions pures ne suffisent pas : il faut vérifier que **l'API applique** ces règles. Un test d'API par famille :
- la sauvegarde de T-08 renvoie **422 `TIME_NOT_UNIQUE_DST`** et la base est inchangée ;
- la sauvegarde de T-26 renvoie **422 `SHIFT_OVERLAP`** avec **tous** les chevauchements du lot (pas seulement le premier) ;
- la publication de T-05 enregistre `worked_minutes = 540` dans `shift_published` (et non 480, piège de la soustraction Python, L03 §3.3) ;
- la vue semaine de T-21 contient l'alerte avec `crossesWeek` dans **les deux** semaines (lecture des voisins) ;
- la contrainte d'exclusion de la base refuse le chevauchement si on contourne le service (insertion directe en test, avec `raynox_app`) : c'est le **filet** (L03 §2.10.2).

### 2.6 Côté interface (E2E)

Un seul parcours, mais sur données réelles du jeu de test : l'éditeur modifie un créneau, le total affiché change **avant** la sauvegarde (calcul TS), puis après la sauvegarde l'écran affiche les valeurs du serveur ; le test échoue si les deux diffèrent (détection d'écart en conditions réelles).

---

## 3. Autorisations

### 3.1 Méthode

- Chaque test appelle **directement l'API** (pas l'interface), avec la session de l'utilisateur voulu, et vérifie : le **code HTTP**, le **code d'erreur** (`error.code`), le **corps brut** (champs présents et absents), et **l'état de la base après** (rien n'a changé en cas de refus).
- Les tests sont **générés à partir d'une table** (une ligne par cellule) : ajouter une ligne à L04 ajoute un test.
- Le rayon testé est **R1**. Les colonnes suivent L04 §2, plus une colonne **Anon** (sans session).
- Ordre des contrôles à respecter (`contrats-api.md` §1.6) : signature → session (401) → CSRF → aperçu (403 `PREVIEW_READ_ONLY`) → MFA → schéma (422) → visibilité (404) → action (403) → version (409) → règles (422). Conséquence pour les tests : les corps d'écriture envoyés par un utilisateur sans droit doivent être **valides**, sinon on teste le 422 du schéma au lieu du refus.

**Légende des cellules**

| Code | Signification |
|---|---|
| `200` / `201` / `204` | Autorisé (et, pour les lectures, **corps conforme** à la projection) |
| `200⁻` | Autorisé, mais avec des **champs absents** (pas `null`, absents) : voir colonne « Projection » |
| `401` | `UNAUTHENTICATED` |
| `403F` | `FORBIDDEN` (action interdite sur une ressource visible, ou route réservée au SA) |
| `403D` | `FORBIDDEN_DEPARTMENT` (collection d'un rayon sans droit) |
| `403P` | `PREVIEW_READ_ONLY`, et rien n'est modifié |
| `403R` | `REAUTH_REQUIRED` si la réauthentification date de plus de 5 min ; `200` juste après une réauthentification (les **deux** cas sont testés) |
| `403S` | `SELF_ACTION_FORBIDDEN` |
| `404` | `NOT_FOUND`, **corps identique** à celui d'un identifiant inventé |
| `=L1` | En aperçu de L1 : **exactement** la réponse que L1 reçoit lui-même (comparaison des corps, hors `requestId`) |
| `MP` | Passe par « Mon planning » (`GET /api/v1/me/schedule`), pas par la route du rayon |
| `—` | Sans objet |
| `HM` | Hors MVP : test esquissé, activé quand la route existera |

Profils : **SA** ; **Éd** = E1 ; **Lec** = L1 (sur une ressource qui n'est **pas** la sienne) ; **Auc** = L2 (aucun droit sur R1, non concerné) ; **Conc** = N (renfort dans R1, aucun droit sur R1) ou L1 sur **sa propre** fiche, selon la ligne ; **Aperçu** = P(L1).

### 3.2 Table de tests dérivée de L04, ligne par ligne

#### 3.2.1 Planning (L04 §3.1)

| L04 | Requête | Anon | SA | Éd | Lec | Auc | Conc | Aperçu | Projection / vérifications du corps |
|---|---|---|---|---|---|---|---|---|---|
| P-01 | `GET /departments` | 401 | 200 | 200 | 200 | 200 | 200 | 200 | Rayons actifs, sans niveau de droit (le niveau est dans `/me`) |
| P-02 | `GET /departments/R1/weeks/2026-W44?mode=published` | 401 | 200 | 200 | 200⁻ | 403D | 403D (+ `MP` 200) | =L1 | Lec : `planning.state` ∈ {`PUBLISHED`, `NOT_PUBLISHED`} ; canari absent (§3.4) |
| P-03 | `GET …/weeks/2026-W44?mode=draft` | 401 | 200 | 200 | 403F | 403D | 403D | =L1 (403F) | Corps 403 sans aucune donnée du brouillon. Contrôle : **aperçu de E1** → 200 brouillon (C9) |
| P-04 | Indicateur de modifications non publiées | 401 | 200 | 200 | 200⁻ | 403D | `MP` 200⁻ | =L1 | `draftVersion`, `draftUpdatedBy`, `unpublishedChanges` **absents** pour Lec, Conc, Aperçu |
| P-05 | `POST …/weeks/2026-W44/draft/save` | 401 | 200 | 200 | 403F | 403D¹ | 403D¹ | 403P | Refus : `planning_week.draft_version` inchangé, aucun `shift_draft` modifié |
| P-06 | `POST …/weeks/2026-W44/publications` | 401 | 201 | 201 | 403F | 403D¹ | 403D¹ | 403P | Refus : aucune ligne `planning_publication` |
| P-07 | Dupliquer R1 → R1 | 401 | HM | HM | HM | HM | HM | HM | Esquisse §4.7 |
| P-08 | Dupliquer R1 → R2 | 401 | HM | HM | HM | HM | HM | HM | Aucune route ne prend un rayon source différent : test de **contrat** (le schéma OpenAPI n'a pas ce champ ; un champ `sourceDepartmentId` → 422) |
| P-09 | Totaux et alertes de la version publiée | 401 | 200 | 200 | 200⁻ | 403D | `MP` 200 (les siens) | =L1 | Lec : pas de `contractDeltaMinutes` ni d'alerte `CONTRACT_*` sur les collègues (C2) ; présents sur **sa** ligne si Q-04/L08 q.20 = oui |
| P-10 | Totaux et alertes du brouillon | 401 | 200 | 200 | 403F | 403D | 403D | 403F | Alertes du brouillon (ex. repos de 9 h de la maquette) **absentes** de tout corps reçu par Lec |
| P-11 | `GET …/weeks/2026-W44/publications` | 401 | 200 | 200 | 403F | 403D | 403D | 403F | — |

¹ **Tranché par L04 v1.2 §4.1** (réponse à Q-QA-3) : écriture avec Lecture → 403 `FORBIDDEN` ; écriture sans aucun droit sur le rayon → 403 `FORBIDDEN_DEPARTMENT` ; objet précis non visible → 404. Le test vérifie le **code d'erreur exact** et l'absence d'écriture.

#### 3.2.2 Créneaux (L04 §3.2), tous via `POST …/draft/save`

| L04 | Opération dans le lot | Anon | SA | Éd | Lec | Auc | Conc | Aperçu | Vérifications |
|---|---|---|---|---|---|---|---|---|---|
| S-01 | `create` d'un salarié rattaché à R1 | 401 | 200 | 200 | 403F | 403D | 403D | 403P | `createdIds` renvoie un UUID pour `tmp-…` ; salarié désactivé → **422 `EMPLOYEE_INACTIVE`** (C3) |
| S-02 | `create` pour N (rattaché à R2) = renfort | 401 | 200 | 200 | 403F | 403D | 403D | 403P | N apparaît avec `membership: "REINFORCEMENT_ONLY"` et **sans** `weeklyContractMinutes` (E-06) |
| S-03 | `update` d'un créneau de R1 | 401 | 200 | 200 | 403F | 403D | 403D | 403P | `update` d'un identifiant de **R2** par E1 → **404** pour tout le lot (AC-01) |
| S-04 | `transfer` R1 → R2 | 401 | 200 | **403F** (C5) | 403F | 403D | 403D | 403P | **E12** → 200, créneau dans le brouillon de R2, `targetDraftVersion` augmenté |
| S-05 | `delete` | 401 | 200 | 200 | 403F | 403D | 403D | 403P | Second `delete` du même id → 404 pour le lot |
| S-06 | Voir un créneau publié de R1 | 401 | 200 | 200 | 200 | 403D | `MP` 200 (le sien seulement) | =L1 | N : dans `MP`, son créneau de R1 **et aucun** créneau de ses collègues de R1 (AC-05) |
| S-07 | Autres créneaux d'un renfort : `GET …/employees/N/context` | 401 | 200 | 200⁻ | 403F | 403D | `MP` 200 (les siens) | 403F | Éd : créneaux **publiés** de R2 seulement (E1 n'a pas Éd(R2)) ; jamais le brouillon de R2, ni contrat, ni notes ; **E12** voit le brouillon de R2 |
| S-08 | `Ctrl+Z` / `Ctrl+Y` | — | — | — | — | — | — | — | Pas d'opération serveur : E2E §4.8 |

#### 3.2.3 Absences et congés (L04 §3.3)

| L04 | Requête | Anon | SA | Éd | Lec | Auc | Conc | Aperçu | Vérifications |
|---|---|---|---|---|---|---|---|---|---|
| A-01 | `POST /absences` `kind: ABSENT`, salarié rattaché à R1 | 401 | 201 | 201 | 403F² | 404 | 403F (sa propre absence, C8) | 403P | Corps et base : seulement `kind`, dates, auteur. `affectedShifts` ne cite que des créneaux visibles par l'appelant |
| A-02 | `POST /absences` `kind: LEAVE` | 401 | 201 | 201 | 403F² | 404 | 403F | 403P | Idem |
| A-03 | `PATCH` / `DELETE /absences/{id}` | 401 | 200/204 | 200/204 | 403F (absence visible) **ou** 404 (semaine non publiée)³ | 404 | 403F (la sienne) | 403P | Second `DELETE` → 404 ; `PATCH` avec `expectedUpdatedAt` périmé → 409 |
| A-04 | `GET /absences?departmentId=R1&month=2026-11` | 401 | 200 | 200 | 200⁻ | 403D | `MP` 200 (les siennes) | =L1 | Lec : **pas** de `createdBy`, **seulement** les semaines publiées (C10) ; SA/Éd : `createdBy` présent |
| A-05 | Absence d'un renfort entrant visible dans R1 | 401 | 200 | 200 | 200⁻ (C10) | 403D | — | =L1 | Catégorie et dates seulement |
| A-06 | Vue mensuelle (même route que A-04) | 401 | 200 | 200 | 200⁻ | 403D | `MP` 200 | =L1 | Absences hors semaines publiées absentes pour Lec |

² L04 AA-02/AA-04 et §4.1 : L1 **voit** la fiche de son collègue de R1 (E-01), donc l'action interdite donne **403**, pas 404. L2 ne voit pas la fiche → **404**.
³ Deux tests : une absence dans une semaine publiée (visible de L1 → 403F) et une absence dans une semaine non publiée (invisible → 404).

#### 3.2.4 Salariés et contrats (L04 §3.4)

| L04 | Requête | Anon | SA | Éd | Lec | Auc | Conc | Aperçu | Vérifications |
|---|---|---|---|---|---|---|---|---|---|
| E-01 | Identité minimale dans la vue semaine | 401 | 200 | 200 | 200 | 403D | `MP` 200 (la sienne) | =L1 | Aucune clé `username`, `email`, `isActive` dans `employees[]` |
| E-02 | `GET /employees/search?q=No&date=…` | 401 | 200 | 200⁻ | 403F | 403F | 403F | 403F | Éd : seulement `id`, `displayName`, `homeDepartmentName`, `effectiveDepartmentName` (AF-04) ; aperçu **même de E1** → 403 |
| E-03 | `GET/POST/PATCH /admin/employees…`, `…/deactivate` | 401 | 200/201 | 403F | 403F | 403F | 403F | 403F (lecture) / 403P (écriture) | — |
| E-04 | `POST /admin/employees/{id}/assignments` | 401 | 201 | 403F | 403F | 403F | 403F | 403P | 422 `ASSIGNMENT_SAME_AS_HOME`, `ASSIGNMENT_OVERLAP` |
| E-05 | Contrat d'un salarié de R1 (`weeklyContractMinutes` dans la vue semaine) | 401 | 200 | 200 | 200⁻ | 403D | `MP` 200 (le sien) | =L1 | Lec : clé **absente** pour chaque collègue, présente pour **sa** ligne si décidé (Q-04) |
| E-06 | Contrat d'un renfort entrant (N dans R1) | 401 | 200 | 200⁻ | 200⁻ | 403D | — | =L1 | Clé absente de la ligne de N pour **tout le monde sauf SA** |
| E-07 | `POST /admin/employees/{id}/contracts`, `PATCH /admin/contracts/{id}` | 401 | 403R → 201 | 403F | 403F | 403F | 403F | 403P | 422 `CONTRACT_OVERLAP` |
| E-08 | `POST /admin/employees/{id}/anonymize` | 401 | 403R → 200 | 403F | 403F | 403F | 403F | 403P | Salarié actif → 422 |
| E-09 | Export RGPD des données d'un salarié | 401 | HM | HM | HM | HM | HM (décision Q-06) | HM | Aucune route au MVP |

#### 3.2.5 Notes (L04 §3.5)

| L04 | Requête | Anon | SA | Éd | Lec | Auc | Conc | Aperçu | Vérifications |
|---|---|---|---|---|---|---|---|---|---|
| N-01 | `POST /departments/R1/notes` ; `PATCH/DELETE /notes/{id}` | 401 | 201/200/204 | 201/200/204 | 403F (création) ; `PATCH`/`DELETE` : 403F (note publiée, visible) ou 404 (note non publiée) | 403D / 404 | 403D / 404 | 403P | Corps de 281 caractères → 422 ; `<script>` stocké tel quel, jamais interprété (AA-10, E2E) |
| N-02 | Notes de la version publiée (vue semaine) | 401 | 200 | 200 | 200 | 403D | `MP` 200 (journées où il travaille, si Q-02 = oui) | =L1 | Lec : uniquement les notes de `day_note_published` de la dernière publication (L03 v2 §2.13.1 ; L11 Q14 : notes visibles au prochain « Publier ») ; une note modifiée après publication augmente `notes_version` et rend « Publier » de nouveau possible même si `draft_version` n'a pas changé (test dédié) |
| N-03 | Notes actuelles (brouillon) | 401 | 200 | 200 | 403F (mode draft) | 403D | — | =L1 | Une note créée **après** la publication est absente du corps de Lec (canari) |
| N-04 | Note attachée à une personne | — | HM | HM | HM | HM | HM | HM | Un champ `employeeId` ou `shiftId` dans le corps → 422 |

Pour `POST /departments/R1/notes` par L1 : L1 a Lecture sur R1, la collection est visible ; le code attendu est **403F**. Pour L2 : **403D**.

#### 3.2.6 Comptes, droits, sessions (L04 §3.6)

| L04 | Requête | Anon | SA | Éd | Lec | Auc | Conc (soi) | Aperçu | Vérifications |
|---|---|---|---|---|---|---|---|---|---|
| U-01 | `POST /admin/users` | 401 | 403R → 201 | 403F | 403F | 403F | — | 403P | Champ `globalRole` → 422 ; `temporaryPassword` jamais rejoué par l'idempotence |
| U-02 | `POST /admin/users/{id}/deactivate` | 401 | 200 ; **sur soi : 403S** | 403F | 403F | 403F | 403F | 403P | Toutes les sessions de la cible révoquées : sa requête suivante → 401 |
| U-03 | `PUT /admin/users/{id}/permissions/{dep}` | 401 | 403R → 200 | 403F (AD-01) | 403F | 403F | 403F | 403P | Effet **immédiat** : la cible reçoit le nouveau droit à sa requête suivante (C12, AD-03) |
| U-04 | Attribuer SUPER_ADMIN | — | 422 / route absente | 422 / 403F | idem | idem | idem | 403P | `level: "SUPER_ADMIN"`, `globalRole` dans `POST`/`PATCH /admin/users` → 422 ; recherche dans le schéma OpenAPI : aucun champ `globalRole` en entrée |
| U-05 | `GET /admin/permissions` | 401 | 200 | 403F | 403F | 403F | `GET /me` 200 (ses droits) | 403F | — |
| U-06 | `POST /admin/users/{id}/password-reset` | 401 | 403R → 200 ; **sur soi : 403** | 403F | 403F | 403F | — | 403P | Nouveau mot de passe ≠ précédent ; `mustChangePassword = true` ; sessions révoquées ; MFA conservé |
| U-07 | `POST /admin/users/{id}/mfa-reset` | 401 | 403R → 200 ; **sur soi : 403S** | 403F | 403F | 403F | — | 403P | — |
| U-08 | Changer **son** mot de passe (allauth) | 401 | 200 | 200 | 200 | 200 | 200 | 403P | Les **autres** sessions de l'utilisateur sont révoquées |
| U-09 | Voir / révoquer **ses** sessions | 401 | 200 | 200 | 200 | 200 | 200 | 403F⁴ / 403P | — |
| U-10 | `DELETE /admin/users/{id}/sessions` | 401 | 204 | 403F | 403F | 403F | — | 403P | — |
| U-11 | `POST /admin/preview` | 401 | 200 | 403F (AV-04, journalisé) | 403F | 403F | 403F | 403P | Cible inactive, soi-même, SA → 403 `PREVIEW_TARGET_INVALID` (AV-05) |
| U-12 | `DELETE /admin/preview` | 401 | 204 | 403F | 403F | 403F | 403F | **204** (toujours) | Après sortie, la requête suivante est traitée comme SA normal |
| U-13 | Inscription publique (allauth `signup`) | 404 ou 403 | — | — | — | — | — | — | Aucune route qui crée un compte sans SA |

⁴ L04 dit « Non » en aperçu pour U-09 ; `contrats-api.md` ne précise pas le comportement d'une **lecture** de ses sessions en aperçu (les sessions de qui ?). Proposition : 403F. Voir Q-QA-4.

#### 3.2.7 Paramètres, référentiels, diagnostics (L04 §3.7)

| L04 | Requête | Anon | SA | Éd | Lec | Auc | Conc | Aperçu | Vérifications |
|---|---|---|---|---|---|---|---|---|---|
| C-01 | `GET /settings`, `GET /holidays?year=2026` | 401 | 200 | 200 | 200 | 200 | 200 | 200 | — |
| C-02 | `PATCH /admin/settings` | 401 | 403R → 200 | 403F | 403F | 403F | 403F | 403P | 409 si `expectedVersion` périmé ; `breakMinutesPerHour = 16` → 422 ; les publications passées gardent leur `rules_snapshot` |
| C-03 | `POST/PATCH /admin/departments…` | 401 | 201/200 | 403F | 403F | 403F | 403F | 403P | Couleur hors palette → 422 `PALETTE_COLOR_INVALID` |
| C-04 | `PUT/DELETE /admin/holidays/{date}` | 401 | 200/204 | 403F | 403F | 403F | 403F | 403P | — |
| C-05 | `GET /admin/diagnostics` | 401 | 200 | 403F | 403F | 403F | 403F | 403F | Aucun nom de salarié, aucune chaîne de connexion, aucun nom d'hôte de base dans le corps |

#### 3.2.8 Journal d'audit (L04 §3.8)

| L04 | Requête | Anon | SA | Éd | Lec | Auc | Conc | Aperçu | Vérifications |
|---|---|---|---|---|---|---|---|---|---|
| J-01 | `GET /admin/audit` | 401 | 200 | 403F | 403F | 403F | 403F | 403F | `eventType` hors liste blanche → 422 ; pagination par curseur |
| J-02 | Son propre historique de connexions | 401 | ? | ? | ? | ? | ? | ? | **Aucun endpoint** dans `contrats-api.md` (Q-QA-5) |
| J-03 | Modifier / supprimer une entrée | — | Aucune route (vérifié dans le schéma OpenAPI) | | | | | | Et en base : §3.7 |

#### 3.2.9 Exports (L04 §3.9) — hors MVP

X-01 à X-04 : `HM`. Quand les routes existeront, la même table sera appliquée, plus deux règles : un export ne contient **aucun champ** que la même personne ne verrait pas dans la vue semaine (test : comparer les clés), et chaque export crée un événement d'audit.

#### 3.2.10 Tests de « balayage des routes » (générés automatiquement)

Pour **chaque** route déclarée par Django Ninja et allauth (liste lue dans le résolveur d'URL, pas écrite à la main) :

| # | Test | Attendu |
|---|---|---|
| BR-01 | La route a une règle dans `TABLE_DES_RÈGLES` (L04 AD-08), sauf liste blanche publique explicite (`/health`, `/health/db`, `/auth/csrf`, `/auth/browser/v1/config`, connexion) | Échec du test si une route n'a pas de règle |
| BR-02 | Sans cookie de session | 401 (sauf liste publique) |
| BR-03 | Méthode non sûre sans `X-CSRFToken` | 403 `CSRF_FAILED`, rien n'est écrit |
| BR-04 | Méthode non sûre avec `Origin: https://autre-site.netlify.app`, puis `Origin: null` | 403 `CSRF_FAILED` |
| BR-05 | Méthode non sûre pendant un aperçu (sauf `DELETE /admin/preview` et déconnexion) | 403 `PREVIEW_READ_ONLY` |
| BR-06 | Toute réponse, **y compris** 401, 403, 404, 405, 413, 415, 422, 429, 500, 503 | `Cache-Control: private, no-store` ; pas d'`ETag` ni de `Last-Modified` ; `X-Request-Id` présent |
| BR-07 | Requête sans `x-nf-sign` valide, sur **toute** route du résolveur d'URL **et** sur des chemins hors `/api/` (`/`, `/admin/`, `/static/…`, chemin inventé) | 403 générique, même corps pour toutes les causes (§5.4) ; **seule** exception : `/healthz`, si ce chemin est retenu (SG-15 à SG-17) |
| BR-08 | Route d'administration appelée par E1 | 403 `FORBIDDEN` |
| BR-09 | Corps avec un champ inconnu (`role`, `departmentId`, `publishedAt`, `authorId`, `reason`) | 422 `VALIDATION_ERROR` (AC-08, AA-03), base inchangée |

### 3.3 Tests IDOR (L05 T-02)

En plus des cellules `404` ci-dessus :

| # | Cas | Attendu |
|---|---|---|
| ID-01 | E1 : `PATCH/DELETE /absences/{id}` d'une absence d'un salarié de R2 | 404, corps **identique octet pour octet** (hors `requestId`) à celui d'un UUID inventé |
| ID-02 | E1 : `draft/save` de R1 avec `update`/`delete`/`transfer` d'un identifiant de créneau de R2 | 404 pour **tout** le lot ; aucun créneau de R1 n'est modifié non plus (transaction) |
| ID-03 | E1 : `PATCH /notes/{id}` d'une note de R2 | 404 |
| ID-04 | E1 : `GET …/employees/{id}/context` avec l'id d'un salarié **inactif** ou inventé | 404 |
| ID-05 | E1 : sauvegarde sur `/departments/R2/weeks/…` (rayon dans l'URL) | 403 ; le rayon vient de l'URL **et** est revérifié en base |
| ID-06 | AC-10 : créneau existant de R2 envoyé avec un `departmentId` R1 dans le corps | 422 (champ inconnu) ; et, sans ce champ, 404 |
| ID-07 | AC-09 : E1 essaie 100 identifiants au hasard | 100 réponses 404 identiques ; 100 refus journalisés `NOT_VISIBLE`/`NOT_FOUND` dans `audit_event` ; au-delà du seuil, alerte (le seuil est à fixer par Cyber) |
| ID-08 | L1 : `GET /me/schedule?week=…` ne prend **aucun** identifiant de salarié en paramètre ; un paramètre `employeeId` ajouté est ignoré ou refusé (422) | L1 ne reçoit que **sa** fiche |
| ID-09 | Identifiant temporaire `tmp-…` d'un autre utilisateur, ou de plus de 40 caractères | 422 ; jamais stocké |

### 3.4 Brouillon jamais visible en lecture : le test canari

**But** : prouver qu'aucune donnée du brouillon n'atteint un lecteur, par **aucune** route, en inspectant le **corps brut**.

1. **Préparer le canari** dans le brouillon de R1 / 2026-W44, après la dernière publication :
   - un créneau du brouillon seulement : L1, samedi 31 octobre, `04:44→05:55` (horaire qu'aucun autre créneau n'utilise) ;
   - une note créée après publication : texte `CANARI-BROUILLON-Q7` ;
   - un salarié présent **seulement** dans le brouillon (renfort ajouté après publication) ;
   - l'alerte de repos de 9 h de la maquette (n'existe que dans le brouillon, `maquettes-v2.md`) ;
   - `draftVersion = 3` alors que la publication est à la version 2.
2. **Contrôle positif** : E1 lit `mode=draft` et **trouve** tous les canaris. Si ce contrôle échoue, le test canari ne prouve rien.
3. **Pour chaque** utilisateur L1, N, L2, T et P(L1), **pour chaque** route `GET` qu'il peut appeler (liste générée, §3.2.10) avec des paramètres plausibles (`mode=draft`, `mode=published`, sans `mode`, `?week=`, `?from=&to=`, `?month=2026-10`, `?month=2026-11`) :
   - le corps brut **ne contient** ni `04:44`, ni `05:55`, ni `CANARI-BROUILLON-Q7`, ni l'identifiant du créneau canari, ni l'identifiant du salarié canari, ni la clé `draftVersion`, ni `unpublishedChanges` ;
   - recherche **textuelle** dans les octets reçus, pas seulement dans le JSON décodé (une donnée cachée dans une chaîne compte aussi).
4. Mêmes contrôles sur les en-têtes (aucun en-tête ne révèle `draftVersion`).
5. **Après republication** : L1 voit le créneau `04:44→05:55` (contrôle D-009 dans l'autre sens).

### 3.5 Champs non autorisés absents de la réponse

Fonction de test commune : `verifier_cles_absentes(corps, cles_interdites, sauf_pour=…)`, qui parcourt **récursivement** tout le JSON et échoue si une clé interdite est présente, **même avec la valeur `null`** (`contrats-api.md` §1.2 : un champ non autorisé est absent, pas `null`).

| Profil | Clés interdites (où) |
|---|---|
| Lec (L1) dans la vue semaine | `weeklyContractMinutes`, `contractDeltaMinutes`, `contractDeltaStatus` (lignes des collègues) ; `draftVersion`, `draftUpdatedAt`, `draftUpdatedBy`, `unpublishedChanges` ; `createdBy` dans `absences` ; `departmentId` dans `externalShifts` d'un rayon où il n'a pas Lecture |
| Éd (E1) sur un renfort entrant (N) | `weeklyContractMinutes`, `contractDelta*` de N ; tout créneau du **brouillon** de R2 ; notes de R2 |
| Recherche E-02 | `username`, `email`, `isActive`, `hasAccount`, `weeklyMinutes`, `currentContract` |
| `GET /admin/users` (SA) | `password`, toute empreinte, secret MFA, `email` |
| Toute réponse d'erreur | trace Python, texte SQL, nom d'hôte de base, chemin de fichier serveur (AF-02) |
| `/health` | tout sauf `status` (pas de version, d'hôte, d'heure) |

### 3.6 « Voir en tant que… »

| # | Cas | Attendu | Niveau |
|---|---|---|---|
| AV-01 | P(L1) lit chaque `GET` de L1 | Corps **identique** à celui de L1 (hors `requestId`), y compris les champs absents | API |
| AV-02 | P(L1) lit R2 | 403D, comme L1 | API |
| AV-03 | P(L1) envoie **chaque** écriture (balayage BR-05), y compris changer **son propre** mot de passe et les endpoints allauth | 403 `PREVIEW_READ_ONLY` ; **état de la base comparé avant / après : identique** (hors `audit_event` `PREVIEW.WRITE_DENIED`) | API |
| AV-04 | E1 appelle `POST /admin/preview` | 403 ; audit `DENIED` | API |
| AV-05 | Cible désactivée ; cible = soi-même | 403 `PREVIEW_TARGET_INVALID`. Un **autre** SUPER_ADMIN ne peut pas exister (index unique, L03 §2.4) : ce cas est remplacé par DB-14 | API |
| AV-06 | Journal après un aperçu | `PREVIEW.START` et `PREVIEW.END` ; auteur = SA ; `preview_target_user_id` = L1 ; nombre de lectures et d'écritures refusées | API |
| AV-07 | En-têtes `Set-Cookie` pendant tout l'aperçu | Aucun cookie d'un autre nom ; la **valeur** du cookie de session ne correspond jamais à une session de L1 ; aucune ligne `django_session` créée pour L1 | API |
| AV-08a | **Expiration à 30 min** : horloge injectée à `startedAt + 29 min 59 s` | Toujours en aperçu (`X-Raynox-Preview` présent) | API |
| AV-08b | Horloge à `startedAt + 30 min` puis lecture | Aperçu terminé : réponse de SA normal, `X-Raynox-Preview` absent, audit `PREVIEW.END` motif `EXPIRED` | API |
| AV-08c | Horloge à `startedAt + 30 min` puis **écriture** | 403 `PREVIEW_READ_ONLY` avec `details.previewEnded: true` (le SA voit que l'aperçu vient de finir) ; l'écriture suivante est traitée normalement | API |
| AV-09 (L09) | L1 est désactivé pendant l'aperçu | La requête suivante sort de l'aperçu | API |
| AV-10 (L09) | Déconnexion pendant l'aperçu | Session supprimée, aperçu terminé | API |
| AV-11 (L09) | Deux onglets du SA, l'un ouvre l'aperçu | L'autre onglet reçoit aussi `X-Raynox-Preview` et une écriture y est refusée ; l'interface affiche le bandeau après rechargement | E2E |
| AV-12 | Bandeau, titre d'onglet « [Aperçu] … », bouton « Revenir à ma session » | Visibles sur ordinateur **et** téléphone ; tous les boutons d'action **absents** ; `Ctrl+S` affiche « Action impossible en mode aperçu » | E2E |
| AV-13 | (L04 v1.2 AV-13) Pendant l'aperçu, écriture envoyée depuis un **autre onglet**, ou par un outil HTTP avec le même cookie | 403 `PREVIEW_READ_ONLY` ; base inchangée | API |
| AV-14 | (L04 v1.2 AV-14) Le SA se **reconnecte** ou se **réauthentifie** pendant un aperçu | Plus d'aperçu après l'opération ; audit `PREVIEW.END`. Conséquence testée : un `REAUTH_REQUIRED` reçu en aperçu ne peut pas servir à « rejouer » une écriture (la réauthentification met fin à l'aperçu) | API |
| AV-15 | (L04 v1.2 AV-15) Rôle SUPER_ADMIN retiré ou compte du SA désactivé (par script) pendant l'aperçu | Aperçu terminé à la requête suivante (et 401 si le compte est désactivé) | API |
| AV-16 (L09) | (C9) Second `POST /admin/preview` alors qu'un aperçu est déjà actif | Refusé (403) ; le premier aperçu continue | API |

Numérotation : AV-01 à AV-08 et AV-13 à AV-15 sont ceux de **L04 v1.2** ; AV-09 à AV-12 et AV-16, marqués « (L09) », sont propres à ce plan.

Remarques :
- L08 §11.2 recommande 15 min, L04 C9 et `contrats-api.md` 30 min. Le test suit **30 min** (valeur du contrat d'API) ; voir §11.
- **L07 place « Voir en tant que… » après l'alpha** (priorité 1). Les tests AV sont donc **prêts mais inactifs** au MVP ; à leur place, un test vérifie que la route n'existe pas (§9.2). Ce report contredit le cahier §3.6 et plusieurs livrables : signalé comme constat majeur dans `revues/qa.md`.

### 3.7 Droits PostgreSQL de `raynox_app` (RB-10)

Exécutés **dans la CI** sur le conteneur PostgreSQL jetable, après création des rôles par **le même script d'amorçage** que pour Neon (`backend/db/roles/`, L03 §5.2) et application des migrations **avec `raynox_owner`**. Puis répétés **une fois sur Neon** (préproduction) au prototype, car le conteneur de CI n'a pas les rôles particuliers de Neon.

| # | Test (connecté en `raynox_app`) | Attendu |
|---|---|---|
| DB-01 | `CREATE TABLE`, `ALTER TABLE`, `DROP TABLE`, `CREATE INDEX`, `TRUNCATE` sur une table métier | Refusé (`permission denied` / `must be owner`) |
| DB-02 | `UPDATE` et `DELETE` sur `audit_event` | Refusé |
| DB-03 | `UPDATE` et `DELETE` sur `shift_published`, `planning_publication` et `day_note_published` (L03 v2) ; `UPDATE` sur `api_idempotency` | Refusé ; `DELETE` sur `api_idempotency` **accepté** (purge à 24 h par l'API, L03 v2 §2.17 bis) et sur aucune autre table immuable |
| DB-04 | `INSERT` sur `audit_event` | Accepté |
| DB-05 | Comparer `information_schema.role_table_grants` de `raynox_app` au tableau récapitulatif de **L03 v2** (19 tables) | **Égalité exacte** (un droit en trop ou en moins fait échouer) |
| DB-06 | Attributs du rôle (`pg_roles`) | `rolsuper`, `rolcreaterole`, `rolcreatedb`, `rolbypassrls` = faux ; `statement_timeout = 10s` |
| DB-07 | Droits par défaut (`pg_default_acl`) | Aucun droit par défaut accordé à `raynox_app` (L03 §5.2) |
| DB-08 | En `raynox_owner` : `UPDATE audit_event` ; `DELETE` d'une ligne récente | Refusés par le déclencheur `audit_event_guard` |
| DB-08 bis | En `raynox_owner` : `DELETE` d'une ligne de **plus de 12 mois** (horodatage fabriqué par le test) | **Accepté** (la purge légitime doit passer) |
| DB-09 | En `raynox_readonly` : `SELECT` sur `raynox.app_user`, `django_session`, tables MFA, `usersessions_usersession`, `api_idempotency` | Refusé ; `SELECT` sur `diag.*` accepté |
| DB-10 | En `raynox_backup` : `INSERT` quelconque | Refusé |
| DB-11 | Schéma `public` : `CREATE TABLE public.x` par `raynox_app` | Refusé |
| DB-12 | **Les tests d'API eux-mêmes** se connectent en `raynox_app` | Vérifié en début de suite (`SELECT current_user`) : si la suite tourne en superutilisateur, elle **échoue** |
| DB-13 | (`revues/bdd.md` 5-02) `api_idempotency` en `raynox_app` : `INSERT`, `SELECT`, `DELETE` ; `UPDATE` | Les trois premiers acceptés, `UPDATE` refusé ; et DB-05 vérifie que `DELETE` n'est accordé, parmi les tables techniques ou immuables, **que** sur `api_idempotency` (et sur les tables métier prévues par L03 v3) |
| DB-14 | (`revues/bdd.md` 5-06) Insérer un second compte `global_role = 'SUPER_ADMIN'` | Refusé par l'index unique partiel |
| DB-15 | (L03 v3, FK composée de `shift_draft`) Insérer en `raynox_app` un créneau dont `department_id` diffère de celui de son `planning_week` | Refusé (`violates foreign key constraint`) : le rayon d'un créneau ne peut jamais diverger de celui de son planning |
| DB-16 | (L03 v3, exclusion `draft_no_overlap_same_department`) Insérer directement deux créneaux du même salarié, **même rayon**, semaines différentes, qui se chevauchent (dim. W44 22:00→06:00 +1 et lun. W45 05:00→09:00) | Refusé au `COMMIT` (filet de la base) |
| DB-17 | Mêmes créneaux dans **deux rayons** différents | Acceptés par la base (le chevauchement entre rayons n'est qu'une alerte) |

Le point DB-12 est essentiel : par défaut, pytest-django crée sa base de test avec un compte qui a le droit de créer des bases, et toute la suite tournerait alors avec des droits que la production n'a pas. **[Hypothèse, à régler par Backend]** : créer la base et appliquer les migrations avec `raynox_owner` dans une fixture de session, puis ouvrir les connexions de test avec `raynox_app`.

### 3.8 Autres tests d'autorisation de L04 §6 repris tels quels

AT-01 à AT-09, AP-01 à AP-12, AC-01 à AC-10, AA-01 à AA-11, AD-01 à AD-08, AV-01 à AV-08 et AV-13 à AV-15, AF-01 à AF-04 (65 cas, L04 v1.2) sont **tous** repris. AT-07 (mot de passe temporaire) = SC-13 ; AT-08 (autorisation **revérifiée avant de renvoyer une réponse mémorisée**) = ID-S11 ; AT-09 (aucun secret dans `api_idempotency`) = ID-S7. AA-06 suit la réécriture de L04 v1.2 (vue semaine sans champ contractuel + 403 sur la route d'administration + « Mon planning » limité à soi). La plupart sont des cellules de la table §3.2 ; les autres sont des scénarios (AP-04, AP-09, AP-10, AD-03, AF-01) détaillés aux §4 et §5. Un test de complétude vérifie que chaque identifiant de L04 §6 est référencé par au moins un test (marqueur pytest `@pytest.mark.l04("AP-03")`).

### 3.8 bis Injection SQL (L05 T-12) — ajout v1.2

L05 classe l'injection SQL **Critique**. Le §6 la cherche déjà dans le **code** (Ruff `S`, recherche de `RawSQL`, `cursor.execute(f"`). Il manquait un test du **comportement** : envoyer de vraies charges d'attaque à l'API et constater que la base n'a rien exécuté.

| # | Cas | Attendu |
|---|---|---|
| IN-01 | Champs texte (nom, prénom, note, motif interdit compris) contenant `x'; DROP TABLE raynox.employee; --`, `' OR '1'='1` et `\'; SELECT pg_sleep(5); --` | Texte stocké et relu **à l'identique**, comme du texte ; toutes les tables existent encore ; la réponse arrive en moins d'1 s (pas de `pg_sleep` exécuté) |
| IN-02 | Les mêmes charges dans les **paramètres de route et de requête** (identifiant à la place d'un `uuid`, date, numéro de semaine) | 422 `VALIDATION_ERROR` ou 404 ; **jamais** 500 ; aucun message d'erreur PostgreSQL dans le corps de la réponse |
| IN-03 | Connexion avec l'identifiant `admin' --` et un mot de passe quelconque | Même refus que pour un mauvais mot de passe (« Identifiants incorrects ») ; aucune session créée |

Ces tests tournent **en `raynox_app`** (DB-12) : même si une injection passait, `raynox_app` ne peut pas supprimer de table (DB-01). Les deux barrières sont donc testées séparément.

### 3.9 Combien de tests d'autorisation ?

| Ensemble | Nombre de cas |
|---|---|
| Cellules de la table §3.2 testables au MVP (hors `—`, `HM`, `?`) | **362** (59 lignes L04, dont 56 testables au MVP ; 355 cellules, plus 7 cellules `403R → 200` qui comptent double) ; **≈ 420** avec les variantes écrites dans les cellules (`403F` ou `404` selon la visibilité, sur soi-même, contrôle E12) |
| Balayage des routes BR-01 à BR-09 | 9 tests × environ 45 routes ≈ **400** cas générés |
| IDOR ID-01 à ID-09 | 9 (dont ID-07 = 100 requêtes) |
| Canari | 5 profils × environ 15 routes × 3 à 6 variantes de paramètres ≈ **300** requêtes |
| Aperçu AV-01 à AV-16 | 18 (dont 2 E2E) ; **inactifs au MVP** si L07 est confirmé (report après l'alpha) |
| Droits PostgreSQL DB-01 à DB-17 | 18 |
| Injection SQL IN-01 à IN-03 (v1.2) | 3 × environ 10 champs ou paramètres ≈ **30** cas générés |
| Session SE-01 à SE-04 (v1.2) | 4 |
| **Total** | **≈ 1 199 cas** (≈ 420 + 400 + 9 + 300 + 18 + 18 + 30 + 4, l'énumération ID-07 comptant pour un cas ; les 18 cas d'aperçu sont inactifs tant que la fonction est reportée) générés à partir d'environ **60 fonctions de test** écrites à la main. Durée estimée : 1 à 2 min de CI (requêtes locales, base jetable) **[Hypothèse]** |

Le nombre exact sera compté par la suite elle-même (rapport pytest), et non tenu à la main.

---

## 4. Scénarios imposés par le cahier des charges

Chaque fiche : **préconditions**, **étapes**, **résultat attendu**, **niveau**. Les identifiants `SC-xx` sont utilisés dans la recette (§9.3).

### 4.1 SC-01 — Deux créneaux le même jour (journée coupée)

- **Préconditions** : E1 connecté ; L1 sans créneau le mardi 27 octobre 2026 (semaine 44) ; pause 3 min/h, règle A.
- **Étapes** :
  1. (Unitaire) cas T-02 et T-03 (§2).
  2. (API) E1 sauvegarde `09:00→12:00` et `16:00→20:00` pour L1 le 27.
  3. (API) E1 tente d'ajouter `11:30→13:00` le même jour, même rayon.
  4. (E2E, ordinateur) E1 tape `9-12 16-20` dans la cellule puis `Entrée`.
- **Résultat attendu** :
  - étape 2 : 200 ; `days[27].workedMinutes = 420`, `breakMinutes = 21` ; aucune alerte de repos ; la coupure (240 min) n'apparaît dans **aucune** somme ;
  - étape 3 : 422 `SHIFT_OVERLAP`, `overlapMinutes = 30`, les deux références listées (si DM-6 = refus) ; base inchangée ;
  - étape 4 : deux blocs affichés, « coupure 4 h », pied de cellule « 7 h · pause 21 min », total semaine augmenté de 7 h **avant** la sauvegarde ; après sauvegarde, valeurs identiques à celles du serveur ;
  - variante T-27 : `07:00→10:00` R1 + `10:00→14:00` R2 → **aucune** coupure affichée (`maquettes-v2.md` point 1).
- **Niveau** : unitaire + API + E2E.

### 4.2 SC-02 — Manager modifiant un rayon sur lequel il n'a pas de droit

- **Préconditions** : E1 (Édition R1 seulement) ; planning R2 / 2026-W44 publié et brouillon en version 5.
- **Étapes** :
  1. E1 : `GET /departments/R2/weeks/2026-W44?mode=draft`.
  2. E1 : `POST /departments/R2/weeks/2026-W44/draft/save` avec un corps **valide** et `expectedDraftVersion: 5`.
  3. E1 : `POST /departments/R2/weeks/2026-W44/publications`.
  4. E1 : `POST /departments/R1/…/draft/save` contenant un `update` d'un créneau **de R2** (IDOR).
  5. E1 : `transfer` d'un créneau de R1 vers R2.
  6. E1 : place N (rattaché à R2) en renfort **dans R1** (autorisé, D-010 / D-015).
  7. (E2E) E1 ouvre l'URL `/planning/R2/2026-W44`.
- **Résultat attendu** : 1 → 403D ; 2 et 3 → 403 et **aucune** modification en base (`draft_version` R2 toujours 5, aucune publication) ; 4 → 404 pour tout le lot ; 5 → 403F (C5) ; 6 → 200, et la réponse ne contient ni le contrat de N, ni le brouillon de R2 ; 7 → message « Vous n'avez pas accès au planning de ce rayon », aucune donnée de R2 dans les réponses réseau capturées par Playwright ; un refus est journalisé (`DENIED`).
- **Variante** : SA retire Édition R1 à E1 pendant que E1 a une session ouverte ; la sauvegarde suivante de E1 sur R1 → 403 (AD-03, C12).
- **Niveau** : API (référence) + 1 E2E.

### 4.3 SC-03 — Salarié consultant un planning non publié

- **Préconditions** : L1 (Lecture R1) ; R1 / 2026-W45 jamais publiée ; R1 / 2026-W44 publiée puis modifiée (canari, §3.4).
- **Étapes** :
  1. L1 : `GET /departments/R1/weeks/2026-W45` (sans `mode`), puis `?mode=draft`, puis `?mode=published`.
  2. L1 : `GET /me/schedule?week=2026-W45`.
  3. L1 : `GET /absences?departmentId=R1&month=2026-11`.
  4. Test canari complet (§3.4) sur la semaine 44.
  5. (E2E, téléphone) L1 ouvre « Mon planning » semaine 45.
- **Résultat attendu** :
  - 1 : 200 avec `planning.state = "NOT_PUBLISHED"`, `shifts: []`, aucune clé de brouillon ; `mode=draft` → 403F ; aucune donnée de brouillon dans le corps 403 ;
  - 2 : `publicationStatus[].published = false`, aucun créneau ;
  - 3 : les absences des semaines non publiées sont **absentes** (C10) ;
  - 4 : aucun canari ;
  - 5 : texte « Le planning de la semaine 45 n'est pas encore publié. » et **aucun** horaire (L08 §8.3) ; capture des réponses réseau : aucune donnée de brouillon.
- **Niveau** : API (référence) + E2E.

### 4.4 SC-04 — Créneau déplacé après publication (D-009)

- **Préconditions** : R1 / 2026-W44 publiée (publication n° 1) avec Noé : samedi 31 `07:00→14:00`.
- **Étapes** :
  1. E1 déplace ce créneau à `06:00→13:00` et **sauvegarde** (sans publier).
  2. L1 et P(L1) lisent la semaine ; Noé (s'il a un compte) lit `/me/schedule`.
  3. E1 lit la semaine en `mode=draft`.
  4. E1 publie (`expectedDraftVersion` = version actuelle).
  5. L1 et Noé relisent.
  6. E1 republie sans rien changer ; puis double clic (deux requêtes simultanées avec la même clé).
- **Résultat attendu** :
  - 2 : ancien horaire `07:00→14:00` ; aucun indicateur de modification ; totaux et alertes **de la version publiée** (pas l'alerte de repos de 9 h du brouillon) ;
  - 3 : `planning.state = "PUBLISHED_WITH_CHANGES"`, `unpublishedChanges.changedShiftCount = 1`, Noé dans `affectedEmployeeIds` ;
  - 4 : 201, publication n° 2, `source_draft_version` = version sauvegardée, `worked_minutes` figé, audit `PLANNING.PUBLISH` ; publication n° 1 **intacte** en base (immutabilité) ;
  - 5 : nouvel horaire `06:00→13:00` ; `changedInLatestPublication = true` pour le samedi de Noé ; l'alerte de repos apparaît pour L1 seulement si elle existe dans la version publiée ;
  - 6 : 200 `alreadyPublished: true`, aucune publication n° 3 ; double clic → **une seule** publication (AP-09).
- **Variante** : AP-06 — la publication de R1 ne change rien à la vue de R2 (L2).
- **Niveau** : API (référence) + E2E (« Publier les modifications (1)… », récapitulatif, puis vue lecteur dans un second contexte de navigateur).

### 4.5 SC-05 — Deux éditeurs simultanés (409)

- **Préconditions** : E1 et E12 ont Édition sur R1 ; brouillon R1 / 2026-W44 en version 7.
- **Étapes (API, séquentiel)** :
  1. E1 et E12 lisent la version 7.
  2. E12 sauvegarde une modification de Théo (mardi) → version 8.
  3. E1 sauvegarde une modification de Noé (samedi) avec `expectedDraftVersion: 7`.
- **Résultat attendu** : 3 → **409 `VERSION_CONFLICT`** ; `details.expectedDraftVersion = 7`, `currentDraftVersion = 8`, `updatedBy.displayName` = nom de E12, `yourChanges` cite Noé / samedi, `currentDraft.shifts` contient la modification de E12 ; **en base**, la modification de E12 est présente et celle de E1 absente (aucune perte silencieuse, aucun mélange) ; audit `PLANNING.CONFLICT`.
- **Étapes (API, vraiment simultané)** : deux fils d'exécution (*threads*) avec **deux connexions** PostgreSQL distinctes, synchronisés par une barrière, envoient la sauvegarde au même instant depuis la version 7. Attendu : exactement **un** 200 et **un** 409, jamais deux 200 ; `draft_version = 8`. Le test utilise de vraies transactions validées (pas le retour arrière automatique de pytest), puis nettoie.
- **Variantes** :
  - publication simultanée à une sauvegarde : la publication reçoit 409 si la sauvegarde est passée avant ;
  - **interblocage** : E12 transfère R1 → R2 pendant qu'un autre transfère R2 → R1 ; attendu : les deux finissent (succès ou 409) en moins de 5 s, aucune erreur d'interblocage (verrous dans l'ordre des identifiants, `contrats-api.md` §3.4.2) ;
  - réessai après coupure **et** sauvegarde d'un autre entre-temps : 409 dont `currentDraft` contient déjà les modifications du réessai (`contrats-api.md` §4.3).
- **E2E** : deux contextes de navigateur (E1 et E12) sur la même semaine ; le second à sauvegarder voit la boîte « Ce planning a été modifié par quelqu'un d'autre », la liste « Elles touchent : … », et « Recharger et réappliquer mes modifications » aboutit à une sauvegarde réussie contenant **les deux** modifications ; **aucun** bouton « Écraser » (DM-10).
- **Niveau** : API (référence) + E2E.

### 4.6 SC-06 — Fin à 20 h et reprise à 6 h le lendemain

- **Préconditions** : seuil 660 min.
- **Étapes** : cas T-18, T-19, T-20, T-21, T-22, T-23, T-24, T-48, T-53, T-60 (§2) ; puis (API) sauvegarde de T-18 dans R1 ; puis (API) même situation **sur deux rayons** (13:00→20:00 dans R2 publié, 06:00→12:00 dans R1) ; puis (E2E) affichage.
- **Résultat attendu** :
  - `DAILY_REST_SHORT` daté du **27**, `restMinutes = 600`, `thresholdMinutes = 660` ; **la sauvegarde et la publication réussissent** (alerte non bloquante, cahier §3.9) ;
  - deux rayons : l'alerte est calculée avec la version **visible** de l'autre rayon (publiée pour E1, brouillon pour E12) — deux tests ;
  - entre deux semaines (T-21) : alerte présente dans les vues 44 **et** 45 ; E2E : pastille « ⚠ Repos 9 h » sur le dimanche avec « → » et sur le lundi de la semaine suivante avec « ← » ;
  - le texte affiché contient le chiffre et la référence (« 10 h de repos … (référence 11 h) »), jamais un code ;
  - un lecteur (L1) voit l'alerte de **la version publiée** seulement.
- **Niveau** : unitaire (référence) + API + E2E.

### 4.7 SC-07 — Duplication de semaine (hors MVP : test esquissé)

`contrats-api.md` §6 ; L03 §6.3 ; L04 P-07, P-08, C7. À activer quand la route existera :

| # | Cas | Attendu |
|---|---|---|
| DU-01 | E1 duplique R1 2026-W44 → 2026-W46 (vide) | 200 ; brouillon cible créé ; **aucune** publication ; L1 ne voit rien en W46 (AP-11) |
| DU-02 | Source qui contient la nuit de T-05 (`2026-10-24 22:00→06:00`), dupliquée vers une semaine sans changement d'heure | Mêmes **heures murales** (22:00→06:00), durée recalculée (480 au lieu de 540) |
| DU-03 | Duplication **vers** la semaine du 25 octobre 2026 d'un créneau `02:30→06:00` du dimanche | Créneau refusé ou listé dans `skipped` avec `reason: "DST"` (jamais copié en silence) |
| DU-04 | Salarié désactivé dans la source | Non copié, listé dans `skipped` (`INACTIVE`) |
| DU-05 | Jour de congé dans la cible, `skipAbsenceDays: true` | Non copié, `skipped` (`ABSENCE`) |
| DU-06 | Cible non vide, `ifNotEmpty: "REFUSE"` | 422 `TARGET_NOT_EMPTY`, base inchangée |
| DU-07 | `REPLACE` puis `APPEND` | Contenu exact attendu ; chevauchements → 422 `SHIFT_OVERLAP` |
| DU-08 | Vers un autre rayon (P-08) ; par L1 ; en aperçu | 422 ou route absente ; 403F ; 403P |
| DU-09 | Réessai avec la même `Idempotency-Key` | Une seule duplication |
| DU-10 | Duplication de 2026-W53 vers 2027-W01 (changement d'année) | Dates +7 jours correctes |
| DU-11 | Renfort de N copié | Revérifié (C3, C7) : N actif → copié ; inactif → `skipped` |

### 4.8 SC-08 — Annuler / rétablir (`Ctrl+Z` / `Ctrl+Y`)

C'est une fonction **purement navigateur** (L04 S-08) : seule une exécution réelle dans un navigateur prouve qu'elle marche. D'où le désaccord avec L06 (Playwright « plus tard », §11).

- **Unitaire (Vitest)** sur le **réducteur d'historique** (fonction pure qui reçoit l'état et une commande, et renvoie le nouvel état) : `faire(A) ; faire(B) ; annuler → état après A ; rétablir → état après B ; faire(C) après annuler → la pile « rétablir » est vidée`.
- **E2E (ordinateur)**, préconditions : E1, semaine 44 chargée, Noé `13:00→20:00` le lundi.
  1. Déplacer le créneau à `14:00→21:00` (glisser dans le panneau, ou saisie).
  2. `Ctrl+Z`.
  3. `Ctrl+Y`, puis `Ctrl+Z` à nouveau.
  4. Supprimer un créneau (`Suppr`), puis `Ctrl+Z`.
  5. Créer un créneau, `Ctrl+Z`, puis « Sauvegarder ».
  6. Taper dans le champ « Début » `14:3`, puis `Ctrl+Z` **dans le champ**.
  7. Faire 3 modifications, sauvegarder, puis `Ctrl+Z`.
  8. Recharger la page.
  9. Variante `Ctrl+Maj+Z` = rétablir ; boutons ↶ ↷ à la souris ; infobulle « Annuler : déplacement du créneau de Noé Garnier ».
- **Résultat attendu** :
  - 2 : la cellule affiche de nouveau `13:00–20:00` **et** les totaux (jour, semaine, pause, écart) et les **alertes** sont recalculés (pas seulement le texte du bloc) ;
  - 3 : `14:00–21:00` puis `13:00–20:00` ;
  - 4 : le créneau réapparaît avec le **même identifiant** (une sauvegarde ultérieure envoie un `update` ou rien, et non une suppression puis une création) ;
  - 5 : la requête de sauvegarde capturée ne contient **pas** le créneau annulé ; « rien à sauvegarder » si c'était la seule modification (bouton désactivé) ;
  - 6 : seul le texte du champ est annulé (le champ garde son propre `Ctrl+Z`, L08 §4) ; la grille ne change pas ;
  - 7 : l'annulation après sauvegarde crée une **modification non sauvegardée** (compteur « 1 modification non sauvegardée ») ; rien n'est envoyé au serveur sans « Sauvegarder » ;
  - 8 : historique vide, boutons désactivés (L08 §4 : il ne survit pas au rechargement) ;
  - en **lecture seule** et en **aperçu** : les raccourcis ne font rien et aucune requête d'écriture n'est émise.
- **Clavier sur Mac** [Hypothèse] : `Cmd+Z` / `Cmd+Maj+Z` ; à confirmer par Frontend, testé dans le profil WebKit.
- **Niveau** : unitaire + E2E (référence).

### 4.9 Autres scénarios de la mission de l'Agent 6

| # | Scénario | Niveau | Attendu principal |
|---|---|---|---|
| SC-09 | Absence déclarée sur des jours planifiés (D-012) | API + E2E | 201 ; créneaux **neutralisés** (non supprimés), alerte `SHIFT_DURING_ABSENCE`, heures recalculées (T-36) ; « Annuler » = `DELETE` → créneaux recomptés ; aucun champ de motif accepté (AA-03) |
| SC-10 | Rattachement daté (D-011) | API | Pendant la période, le salarié apparaît dans R2 (`TEMPORARY_ASSIGNMENT`) et ses absences relèvent du droit sur R2 ; avant/après, sur R1 |
| SC-11 | Salarié désactivé avec créneaux futurs | API | Créneaux conservés, alerte `EMPLOYEE_INACTIVE_SHIFT` ; nouveau créneau → 422 `EMPLOYEE_INACTIVE` ; compte lié désactivé, sessions révoquées (AT-02) |
| SC-12 | XSS dans une note ou un nom (AA-10) | API + E2E | Texte `<img src=x onerror=alert(1)>` stocké tel quel ; affiché comme texte ; aucun dialogue ; bulle sur ordinateur (survol, focus) et téléphone (toucher) |
| SC-13 | Mot de passe temporaire (D-019) | API + E2E | Avec `mustChangePassword`, toute route sauf `/me`, `/auth/csrf`, changement de mot de passe et déconnexion → 403 `PASSWORD_CHANGE_REQUIRED` |
| SC-14 | MFA (RB-05) | API | M (Édition, MFA non vérifié) → 403 `MFA_REQUIRED` sur toutes les routes de données (AT-03) ; attribuer Édition à un compte sans MFA → 403 `MFA_ENROLLMENT_REQUIRED` à sa requête suivante |
| SC-15 | Délais de session (L05 §4.5, L11 S3) | API (horloge injectée) | SA : 401 `IDLE_TIMEOUT` après 15 min d'inactivité, `ABSOLUTE_TIMEOUT` après 8 h ; Édition 30 min / 12 h ; Lecture 30 min |
| SC-16 | Limitation des tentatives de connexion (T-07) | API | Ralentissement puis verrouillage temporaire selon la configuration allauth ; message **identique** pour un compte existant ou inexistant ; compteurs partagés entre les 2 processus (cache en base) |
| SC-16 bis | **IP partagée derrière le proxy** (revue Cyber QA-2, L05 T-07 v2.2) : toutes les requêtes arrivent avec la **même** `REMOTE_ADDR` (celle du proxy) | API | 10 échecs (et plus, jusqu'au verrouillage) sur le compte A, puis connexion du compte B avec son bon mot de passe et la même adresse → **200** ; puis 30 échecs répartis sur 30 identifiants inventés depuis cette adresse → les comptes réels B et C se connectent toujours. Variante : un `X-Forwarded-For` falsifié **sans** signature ne change pas le compteur (SG-11). La limitation par IP n'est activée qu'après identification de l'en-tête fiable (P-08) ; tant que ce n'est pas le cas, test que **seule** la limitation par compte s'applique |
| SC-18 | Hachage des mots de passe (RB-06, revue Cyber QA-3) | API | `PASSWORD_HASHERS[0]` est Argon2 ; un compte créé a une empreinte au format `argon2$argon2id$…` ; paramètres lus dans l'empreinte ≥ m = 19 456 Kio, t = 2, p = 1 (L05 §4.1) ; aucun mot de passe en clair dans aucune table (recherche du mot de passe de test dans un `pg_dump` de la base de test) |
| SC-19 | **Journaux propres** (RB-14, revue Cyber QA-1) | API | Capture de **tous** les journaux techniques (`caplog` de pytest, niveau DEBUG compris) pendant : connexion échouée, connexion réussie, création de compte (mot de passe temporaire), réinitialisation, enregistrement d'une note, sauvegarde d'un planning, erreur 500 provoquée, 422 de validation. **Échec** si l'on y trouve : le mot de passe saisi (y compris le mot de passe **erroné**), le mot de passe temporaire, une valeur de cookie de session ou CSRF, un en-tête `Cookie` ou `Authorization`, la valeur de `x-nf-sign`, le texte de la note, un corps de requête ou de réponse, une chaîne de connexion. Les valeurs recherchées sont **générées au lancement** (marqueurs uniques). Même contrôle sur les `details` d'`audit_event` (liste blanche, L05 §6.2). En CI, le même test tourne avec la configuration de journalisation **de production** |
| SC-17 | Régénération de session à la connexion (T-08) | API | L'identifiant de session avant et après connexion diffère ; le jeton CSRF change |

---

## 5. Spécificités de l'hébergement gratuit

### 5.1 Réveil de Render (environ 1 min) et coupure du proxy à 26 s

Le vrai réveil ne se reproduit pas en CI. On teste donc **séparément** : le comportement du client face à un serveur indisponible (simulé), et la capacité du serveur à **rejouer sans doublon** (réel).

**Côté client (Vitest pour le module de réessai, Playwright avec interception des requêtes réseau)** :

| # | Situation simulée | Attendu (`contrats-api.md` §4.2) |
|---|---|---|
| RV-01 | `GET /health` ne répond pas pendant 3 s | Écran « Démarrage du serveur, cela peut prendre jusqu'à une minute… » ; données déjà affichées conservées |
| RV-02 | Les 4 premières lectures reçoivent `504` avec un corps HTML (non JSON) | Réessais à 1, 2, 4, 8 s puis toutes les 10 s ; succès au 5ᵉ ; aucune erreur affichée à l'utilisateur. **Attention** : la maquette `demarrage-connexion.html` montre une autre cadence (toutes les 5 s pendant 2 min, puis toutes les 15 s, sans fin) ; le test suit `contrats-api.md` §4.2 jusqu'à arbitrage (`revues/qa.md`) |
| RV-03 | Lecture indisponible pendant plus de 90 s (horloge simulée) | « Le serveur ne répond pas » + bouton « Réessayer » |
| RV-04 | **Sauvegarde** coupée (504) | Réessai automatique avec **le même corps et la même `Idempotency-Key`** (vérifié sur les requêtes capturées) ; « En attente du serveur… » ; une seule sauvegarde en vol à la fois |
| RV-05 | Écriture qui reçoit `409`, `422`, `403` | **Aucun** réessai automatique ; message à l'utilisateur |
| RV-06 | Écriture sans clé d'idempotence (s'il en existe) qui reçoit 504 | Pas de réessai automatique |
| RV-07 | `429` ou `503` avec `Retry-After: 5` | Attente d'au moins 5 s avant le réessai |
| RV-08 | Onglet revenu au premier plan après plus de 10 min | Appel de `/health` puis `/health/db` avant les autres requêtes |
| RV-09 | Coupure pendant l'édition | Modifications conservées à l'écran et dans la copie locale (L05 T-30) : copie effacée à la déconnexion, effacée si un **autre** utilisateur se connecte, absente pour Lecture et en aperçu, sans noms ni contrats, expirée après 24 h |

**Côté serveur (pytest, base réelle)** :

| # | Cas | Attendu |
|---|---|---|
| ID-S1 | Sauvegarde exécutée, réponse « perdue », puis même requête (même clé, même corps) | 200 `replayed: true`, `draft_version` inchangée, aucun créneau en double |
| ID-S2 | Même clé, **autre** corps | 422 `IDEMPOTENCY_KEY_REUSED` |
| ID-S3 | Publication rejouée ; publication avec une clé déjà utilisée pour **un autre** planning | 200 `replayed` ; 422 |
| ID-S4 | `POST /absences` rejoué | Même réponse 201 qu'au premier envoi ; une seule absence (et non 422 `ABSENCE_OVERLAP`) |
| ID-S5 | Même clé envoyée par **un autre utilisateur** | 422 (la clé est liée à son auteur) |
| ID-S6 | Deux envois simultanés de la même clé | Le second attend puis rejoue, ou 409 `IDEMPOTENCY_IN_PROGRESS` après 5 s ; jamais deux écritures |
| ID-S7 | Création de compte rejouée | La réponse rejouée contient `temporaryPassword: null` et `details.passwordAlreadyShown: true` ; le mot de passe n'est stocké nulle part |
| ID-S8 | `DELETE` rejoué | 404, traité comme succès par le client (Vitest) |
| ID-S9 | Purge des clés après 24 h (horloge injectée) | Ligne supprimée par la purge que l'API exécute elle-même (au plus une fois par heure, L03 v2 §2.17 bis) ; une clé de moins de 24 h n'est jamais supprimée |
| ID-S10 | La clé n'est **pas** consommée si l'écriture échoue (422) | Le réessai corrigé avec la même clé est traité normalement |
| ID-S11 | (L04 AT-08, revue Cyber) Écriture réussie avec une clé, **puis** le droit de l'auteur est retiré (ou son compte désactivé), **puis** réessai avec la même clé | 403 (ou 401) : l'autorisation est **revérifiée avant** de renvoyer la réponse mémorisée ; la réponse mémorisée n'est jamais renvoyée à quelqu'un qui n'a plus le droit de la voir |
| ID-S12 | Anonymisation d'un salarié (L03 v3 §7.3) | La table `api_idempotency` est **vidée** |

**Budget de temps (coupure à 26 s)** : un test d'API mesure, sur le jeu de données de test (30 salariés, 8 rayons, 6 semaines de créneaux), la durée de chaque route ; échec si une route dépasse **2 s** en CI **[Recommandation]**. C'est une alerte précoce : en production, la marge doit rester très large par rapport à 26 s, même avec le réveil de Neon. La vraie mesure (réveil Render + Neon à travers le proxy) se fait au **prototype** (§5.3, point P-04).

### 5.2 Ce qui ne se teste qu'à travers le vrai proxy

Ni pytest ni Playwright en local ne passent par Netlify. Ces points sont donc vérifiés **sur la préproduction** (données fictives), d'abord au **prototype** (L01 §17), puis à chaque changement de `netlify.toml` ou des réglages de cookies.

**Mise à jour v1.1 (`revues/architecte.md` A-01, L01 v2.1 §7.2, L06 v2.1)** : le proxy **signé** est déclaré dans **`netlify.toml`** (Netlify exige que les proxys signés y soient définis), et non dans un `_redirects` généré. La règle `/api/*` porte `force = true` et une cible « marqueur » remplacée au build par `API_ORIGIN` du contexte ; **un secret de signature par contexte**. Tests ajoutés :

| # | Test | Niveau | Attendu |
|---|---|---|---|
| NT-01 | Lecture de `netlify.toml` (test de configuration en CI) | CI | Une règle `[[redirects]]` `from = "/api/*"`, `status = 200`, `force = true`, `signed = "API_PROXY_SIGNING_SECRET"` ; elle précède la règle de repli de la SPA (`/*` → `/index.html`) ; aucune règle `/api/*` ailleurs (pas de `_redirects` qui la masquerait) |
| NT-02 | Build simulé avec `API_ORIGIN` de préproduction, puis de production | CI | Le marqueur est remplacé par l'origine attendue ; **le build échoue** si le marqueur subsiste ou si `API_ORIGIN` est vide ; aucune origine codée en dur |
| NT-03 | `frontend/dist/` après build | CI | Aucun fichier statique sous `dist/api/` (il serait masqué par `force`, mais il ne doit pas exister) |
| P-03 bis | Preview qui vise volontairement l'API de **production** (prototype) | Manuel | 403 : la preview signe avec **son** secret, que l'API de production ne connaît pas [Hypothèse de l'Architecte : Netlify signe avec la valeur du contexte du déploiement, **à vérifier** ici] ; et, en plus, `deploy_context` refusé (SG-07) |

### 5.3 Test du prototype : cookies à travers le proxy (RB-17) et autres points

À exécuter **avant tout développement dépendant** (L05 RB-17), sur un projet de prototype à données fictives. Résultat consigné (date, navigateur, version, capture des en-têtes **sans valeur de cookie**).

| # | Vérification | Comment | Réussite |
|---|---|---|---|
| P-01a | Deux `Set-Cookie` dans la même réponse (session + CSRF) arrivent au navigateur | Connexion par l'interface ; outils de développement → onglet Réseau → réponse de la connexion | Les **deux** cookies sont présents, **noms intacts** (`__Host-sessionid`, `__Host-csrftoken`) |
| P-01b | Attributs conservés | Onglet Application → Cookies | Session : `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, **pas** de `Domain` ; CSRF : `Secure`, `SameSite=Strict`, non `HttpOnly` |
| P-01c | Le cookie est renvoyé à l'API | Page de test qui appelle `GET /api/v1/me` | 200 avec l'utilisateur ; côté API, journal technique « session reçue » **sans** la valeur |
| P-01d | Déconnexion | `DELETE /api/auth/browser/v1/auth/session` | Cookie de session supprimé ; `GET /me` → 401 |
| P-01e | Arrivée depuis un lien externe (SameSite=Strict) | Ouvrir l'adresse du site depuis un e-mail ou une autre page | Pas de déconnexion apparente : l'interface se charge, les appels d'API portent le cookie (L04 §4.2, hypothèse forte à vérifier) |
| P-01f | Téléphone (Safari iOS et Chrome Android) | Mêmes étapes P-01a à P-01e | Idem |
| P-02 | Signature : accès direct à `https://<api>.onrender.com/api/v1/health` | Navigateur ou outil HTTP | **403** générique |
| P-03 | Signature d'un autre contexte | Deploy preview qui viserait l'API de production (configuration volontairement fausse dans le prototype) | 403 |
| P-04 | Réveil réel | Laisser l'API 20 min sans requête, puis ouvrir l'application ; chronométrer | Écran d'attente, puis chargement sans action de l'utilisateur ; noter la durée et le **code renvoyé par Netlify à 26 s** (502 ou 504, inconnu, `contrats-api.md` §4.1) |
| P-05 | Écriture au réveil | Sauvegarder juste après une période de veille | Une seule sauvegarde en base (vérifier `draft_version`) |
| P-06 | Cache CDN | Deux comptes différents ouvrent la même URL d'API, à quelques secondes d'intervalle | Réponses différentes ; `Cache-Control: private, no-store` ; aucun en-tête de cache Netlify indiquant un « hit » [Hypothèse : nom exact de l'en-tête à relever] |
| P-07 | CSRF à travers le proxy | Écriture sans en-tête `X-CSRFToken` (outil HTTP avec le cookie) | 403 `CSRF_FAILED` ; avec le jeton : 200 |
| P-08 | En-têtes reçus par Django | Journal technique du prototype : `Host`, `Origin`, `X-Forwarded-For`, `X-Forwarded-Proto` (valeurs **sans** cookie) | Identifier l'en-tête fiable de l'IP du client (L05 T-07) |
| P-09 | MFA puis écriture à travers le proxy | Connexion avec TOTP, puis sauvegarde | Succès |
| P-10 | Rôle `raynox_app` sur Neon | DB-01 à DB-11 (§3.7) exécutés sur le projet Neon de préproduction | Tous refusés comme attendu |

**Si P-01a, P-01b ou P-01c échoue** : RB-17 n'est pas levé ; **arrêt** et remontée au propriétaire (L05 T-28). Le contournement par un jeton dans le JavaScript est **refusé** (Cyber) ; QA ne valide aucune phase suivante dans ce cas.

**Application au prototype réel (`prototype/`, revue `revues/prototype-qa.md`, 2026-10-24)** :
- Les chemins du prototype sont `/api/proto/…` (et non `/api/v1/…`) ; P-01c utilise `GET /api/proto/me` (`sessionValid`), P-01d `POST /api/proto/logout`, P-02 `https://<service>.onrender.com/api/proto/health`.
- **P-05** (écriture au réveil, idempotence) et **P-09** (MFA à travers le proxy) **ne peuvent pas** être faits avec ce prototype : il n'a ni écriture enregistrée ni MFA. Ils passent en **phase 1** (critère « MFA du SUPER_ADMIN en préproduction via le proxy » et ID-S1 rejoué derrière le vrai proxy). Le critère de L07 « tous les contrôles de la fiche prototype » s'entend donc **hors P-05 et P-09**.
- **P-06** (cache) se fait avec **deux navigateurs** : l'un connecté (session factice), l'autre non ; les deux ouvrent `/api/proto/me` à quelques secondes d'intervalle ; attendu `sessionValid` différent.
- **P-01e** : après la connexion factice, suivre un lien vers `https://<site>/api/proto/me` **depuis un autre site** → attendu `sessionCookieReceived: false` (SameSite=Strict fonctionne) ; puis taper la même adresse dans la barre d'adresse → `true`.
- La grille de résultats à remplir par le propriétaire est dans `revues/prototype-qa.md` §4.

### 5.4 Signature `x-nf-sign` (tests unitaires du middleware)

Le middleware n° 0 (`contrats-api.md` §5.1) reçoit des jetons **fabriqués par le test** avec un secret **généré aléatoirement** au lancement de la suite.

| # | Jeton | Attendu |
|---|---|---|
| SG-01 | Absent | 403 générique |
| SG-02 | Bien formé, bon secret, `deploy_context = production`, `exp` futur, `iss = netlify`, bon `site_url` | Passe au middleware suivant |
| SG-03 | Algorithme `none` ; `HS512` ; `RS256` | 403 (algorithme **imposé** HS256, jamais celui du jeton) |
| SG-04 | Signé avec un autre secret | 403 |
| SG-05 | `exp` dépassé d'une seconde | 403 |
| SG-06 | `iss` différent | 403 |
| SG-07 | `deploy_context = deploy-preview` sur l'API de production ; `production` sur l'API de préproduction | 403 dans les deux cas |
| SG-08 | `site_url` d'un autre site | 403 |
| SG-09 | Jeton tronqué, base64 invalide, 10 Ko de données | 403, sans erreur 500 |
| SG-10 | Secret absent de la configuration en production | **Toutes** les requêtes → 403 (échec « fermé ») ; exception seulement si `APP_ENV=local` **et** `DEBUG` (L06 §4.3) — deux tests |
| SG-11 | `X-Forwarded-For` et `X-Forwarded-Proto` fournis par le client **sans** signature valide | Jamais lus (vérifier que la limitation de débit et `request.is_secure()` ne les utilisent pas) |
| SG-12 | Corps et temps de réponse des 403 | **Même corps** pour SG-01 à SG-09 (pas d'indice sur la cause) |
| SG-13 | Démarrage avec `DEBUG = True` et `APP_ENV = production` | L'API refuse de démarrer (RB-16) |
| SG-15 | (L01 v2.1 §7.3, `revues/architecte.md` A-02) Si un chemin de santé est configuré pour les sondes de Render : `GET /healthz` **sans** signature | 200, corps vide ou `{"status":"ok"}` **et rien d'autre** (ni version, ni hôte, ni heure) ; **ne touche pas la base** (vérifié : aucune requête SQL pendant l'appel) ; `Cache-Control: no-store`. Si **aucun** chemin de santé n'est retenu (option MVP de L01 v2.1) : `/healthz` → 403 comme le reste |
| SG-16 | L'exemption ne vaut que pour **le chemin exact** : `/healthz/`, `/healthz?x=1` avec un autre résultat attendu, `/HEALTHZ`, `/healthz/../api/v1/me`, `/api/healthz`, `/api/v1/health` et `POST /healthz` | Tous **403** sans signature (la liste blanche compare le chemin normalisé, en `GET`/`HEAD` seulement) [Recommandation : à préciser par Backend pour `?…`] |
| SG-17 | Test de complétude : la liste blanche du middleware de signature contient **au plus** l'entrée `/healthz` | Échec si une autre entrée y est ajoutée (revue Cyber obligatoire) |
| SG-14 | Démarrage avec un `deployment_marker` différent de `APP_ENV` | L'API refuse de démarrer (L03 §2.17) |

### 5.5 CSRF, `SameSite=Strict`, origine

Couverts par BR-03, BR-04, SC-17 et P-07. En plus :

| # | Cas | Attendu |
|---|---|---|
| CS-01 | `Origin` = adresse d'une deploy preview, envoyée à l'API de production | 403 `CSRF_FAILED` (pas de joker) |
| CS-02 | Requête HTTPS d'écriture sans `Origin` ni `Referer` | 403 |
| CS-03 | Configuration : `CSRF_TRUSTED_ORIGINS` et `ALLOWED_HOSTS` | Test qui lit la configuration de production chargée avec des variables fictives : **aucune** valeur contenant `*` (RB-18) |
| CS-04 | `GET` sur une route d'écriture (ex. déconnexion) | 405 `METHOD_NOT_ALLOWED`, session toujours valide (AT-05) |
| CS-05 | Attributs des cookies émis en configuration de production | `SESSION_COOKIE_SAMESITE`, `CSRF_COOKIE_SAMESITE` = `Strict`, `*_SECURE` = vrai, session `HttpOnly`, moteur de sessions **en base** (pas `signed_cookies`) |

### 5.5 bis Régénération de l'identifiant de session (L05 §4, T-08) — ajout v1.2

L05 rend **obligatoire** un nouvel identifiant de session après la connexion et après un changement de droits. Sans ce test, une **fixation de session** passerait inaperçue : l'attaquant impose un identifiant à la victime avant qu'elle se connecte, puis l'utilise une fois qu'elle est connectée.

| # | Cas | Attendu |
|---|---|---|
| SE-01 | Relever le cookie de session **avant** la connexion, se connecter, relever le cookie **après** | Les deux identifiants sont **différents** |
| SE-02 | Rejouer l'**ancien** identifiant (celui d'avant la connexion) sur `GET /me` | 401 : l'ancien identifiant ne donne **aucun** accès |
| SE-03 | Le SA réussit sa **réauthentification** (C11, avant U-03, U-06, U-07) | Nouvel identifiant de session ; l'ancien → 401 |
| SE-04 | Le SA modifie les droits de E1 (U-03) pendant que E1 a une session ouverte | La requête suivante de E1 utilise les **nouveaux** droits (AD-03) **et** reçoit un nouvel identifiant, ou bien sa session est révoquée (401) **[Hypothèse, à trancher par Backend : rotation ou révocation]** |

### 5.6 En-têtes de sécurité et `Cache-Control: no-store`

- API : BR-06 (toutes les réponses, y compris les erreurs).
- Interface (Netlify) : test qui lit `netlify.toml` (ou le fichier d'en-têtes) et vérifie la présence de : `Content-Security-Policy` avec `frame-ancestors 'none'` et sans `unsafe-inline` pour les scripts ; `Strict-Transport-Security` ; `X-Content-Type-Options: nosniff` ; `Referrer-Policy` ; `Permissions-Policy` (L05 T-25). Puis vérification **réelle** sur la préproduction (P-06 et un relevé des en-têtes de la page d'accueil).
- E2E : la page ne peut pas être affichée dans un cadre (`<iframe>`) depuis une autre origine.

---

## 6. Sécurité automatisée en CI

| Outil | Où | Ce qu'il fait | Échoue si | Quand |
|---|---|---|---|---|
| **gitleaks** | Hook local avant commit **et** CI | Cherche des motifs de secrets (clés, jetons, chaînes de connexion) dans les modifications | Un secret non expliqué ; `CHANGE_ME` et `exemple.invalid` en liste blanche (`.gitleaks.toml`) | PR (modifications) ; **historique complet** chaque semaine et avant le premier déploiement (cahier §8.3) |
| **Contrôle du bundle** | CI, après `vite build` | Cherche dans `frontend/dist/` : `postgres://`, `postgresql://`, `DATABASE_URL`, `DJANGO_SECRET_KEY`, `API_PROXY_SIGNING_SECRET`, `BEGIN PRIVATE KEY`, `AGE-SECRET-KEY-`, `password=` ; vérifie que `envPrefix` de Vite n'est pas modifié ; liste les variables `VITE_*` utilisées et la compare à une liste blanche (`VITE_APP_ENV`) | Un motif trouvé, `envPrefix` modifié, ou une variable `VITE_*` inconnue | PR |
| **pip-audit** | CI | Compare les versions Python verrouillées (`uv.lock`) aux bases d'avis de sécurité (PyPA / OSV) | Vulnérabilité **critique ou élevée** sans justification écrite (RB-15) | PR + **chaque nuit** (de nouveaux avis paraissent sans que le code change) |
| **npm audit** | CI | Idem pour `package-lock.json` | `--audit-level=high` sur les dépendances de production ; avertissement seulement pour les outils de développement **[Recommandation]** | PR + chaque nuit |
| **Ruff (règles `S`)** | CI | Reprend l'essentiel des règles de Bandit : SQL construit par chaîne, `eval`, mots de passe en dur, `subprocess` dangereux, `DEBUG` | Toute alerte non justifiée | PR |
| **Bandit** | CI | Analyse de sécurité Python plus complète | — | **Facultatif** : chaque semaine en information au début (L06 le place « plus tard ») **[Recommandation]** |
| **Règles propres au projet** | CI | Recherche de `extra(`, `RawSQL`, `cursor.execute(f"`, `filter(**`, `dangerouslySetInnerHTML`, `on_delete=models.CASCADE`, `is_superuser=True`, `csrf_exempt` | Toute occurrence non relue (L01 §5.3) | PR |
| **Tests de configuration** | pytest + script CI | SG-13 à SG-17, CS-03, CS-05, NT-01 à NT-03 ; admin Django non montée ; `DEBUG` faux par défaut ; SC-18 (Argon2id) ; SC-19 (journaux propres, RB-14) | — | PR |

### 6.1 Ce que ces outils **ne garantissent pas**

Le cahier des charges le rappelle : un audit automatique n'est pas une garantie (§1, Agent 5).

- **gitleaks** ne trouve que les secrets qui ressemblent à des **motifs connus** : un mot de passe ordinaire collé dans un commentaire peut passer. Il ne voit pas les secrets **hors du dépôt** : tableaux de bord Render et Netlify, captures d'écran, messages envoyés à un assistant, journaux.
- Un secret **déjà poussé** reste exposé même après correction : la seule réponse est **révoquer et régénérer** (cahier §8.9). Le test ne remplace pas cette procédure.
- **pip-audit / npm audit** ne connaissent que les vulnérabilités **déjà publiées**. Un paquet piraté récemment (attaque de la chaîne d'approvisionnement, L05 T-21) n'a souvent **aucun** avis au moment de l'attaque. Ils produisent aussi des alertes sans impact réel dans notre usage : chaque exception est justifiée par écrit, jamais ignorée en bloc.
- **Ruff `S` / Bandit** trouvent des **formes de code** dangereuses, pas des erreurs de **logique** : une autorisation oubliée, un IDOR, une projection de champ manquante passent inaperçus. Ce sont les tests d'API du §3 qui les attrapent.
- Le **contrôle du bundle** ne trouve que les motifs listés ; une clé encodée autrement passerait.
- Aucun outil ne vérifie la **configuration réelle** des hébergeurs (variables par contexte chez Netlify, secret différent entre production et previews, MFA des comptes techniques, absence de carte bancaire) : ce sont des points de la **checklist manuelle** (L05 §9, §9.3 ci-dessous).
- Des tests verts prouvent que **les cas écrits** passent, pas que tous les cas sont couverts.

---

## 7. Sauvegardes

### 7.1 Test de restauration automatisé (dans le job `backup.yml`, L02 §5)

Le job (propriétaire : BDD ; contrôles : QA) restaure **chaque** sauvegarde dans un PostgreSQL jetable **avant** de la chiffrer. Il échoue — et GitHub prévient le propriétaire par e-mail — si **un seul** critère n'est pas rempli :

| # | Critère de réussite | Comment (sans afficher de données) |
|---|---|---|
| BK-01 | `pg_dump` et `pg_restore` se terminent sans erreur | `pg_restore --exit-on-error` ; les rôles sont d'abord recréés par le script d'amorçage (les rôles ne sont pas dans la sauvegarde, L03 §5.5) |
| BK-02 | Même nombre de lignes par table que la source | Comptages pris **dans le même instantané** que la sauvegarde : **réponse de la BDD (L03 v3 §8)** — connexion en `REPEATABLE READ`, `pg_export_snapshot()`, comptages, connexion gardée ouverte pendant `pg_dump --snapshot=…`, par la connexion directe (pas de pooler) [Hypothèse BDD : à tester au prototype sur Neon] |
| BK-03 | Cohérence des publications | Pour les publications des 3 derniers mois : `count(*)` et `sum(worked_minutes)` de `shift_published` égaux à `shift_count` et `total_worked_minutes` (L03 §8) |
| BK-04 | Dernière migration appliquée | Nom de la dernière ligne de `django_migrations` = celui attendu par la version déployée |
| BK-05 | Marqueur d'environnement | `deployment_marker.environment = 'production'` |
| BK-06 | Structure de protection présente | Contraintes d'exclusion (dont `draft_no_overlap_same_department`), FK composée `shift_draft (planning_week_id, department_id, week_start)`, `CHECK` des couleurs réservées, déclencheur `audit_event_guard`, colonne générée `local_range`, index unique du SUPER_ADMIN : présents (comptage dans le catalogue PostgreSQL) |
| BK-07 | Droits rejoués | DB-02, DB-03 et DB-05 (§3.7) passent sur la base restaurée |
| BK-08 | Taille plausible | Taille de la sauvegarde > seuil minimal et baisse limitée par rapport à la précédente, **seuils définis par la BDD dans L03 v3 §8** (le test lit ces seuils, il ne les recopie pas) (détecte une sauvegarde vide ou tronquée) |
| BK-09 | Artefact chiffré | Le fichier téléversé commence par l'en-tête `age` ; **aucun** fichier non chiffré dans l'artefact ; le PostgreSQL jetable est détruit |
| BK-10 | Journal propre | Le journal du job ne contient que des comptages et des noms de tables (pas de `SELECT *`, pas de `set -x`) ; vérifié en relisant le script en revue et, chaque semaine en préproduction, par une recherche de noms du jeu de données fictif dans le journal |
| BK-11 | Fraîcheur | Une vérification (diagnostics C-05 et checklist) signale si la dernière sauvegarde réussie a plus de 24 h |

**Tester le test** [Recommandation] : chaque semaine, sur la **préproduction**, une exécution volontairement sabotée (sauvegarde tronquée, ligne supprimée entre le comptage et la restauration) doit **échouer**. Un contrôle qui ne peut pas échouer ne protège rien.

### 7.2 Test manuel de déchiffrement par le propriétaire (mensuel)

Procédure détaillée par l'Agent 7 (guide d'administration) ; critères QA :

- [ ] J'ai téléchargé la sauvegarde la plus récente depuis GitHub (onglet Actions, artefact du jour).
- [ ] Je l'ai déchiffrée sur mon PC avec **ma clé privée hors ligne** (elle n'a jamais été copiée dans GitHub, Render ou Netlify).
- [ ] Je l'ai restaurée dans une base **locale** (jamais en préproduction ni en production).
- [ ] J'ai vérifié 3 choses sans regarder de données personnelles : la base démarre, le nombre de lignes de 3 tables (`shift_published`, `employee`, `audit_event`) est plausible, la date de la dernière publication est récente.
- [ ] J'ai supprimé la base locale et le fichier déchiffré ; il ne reste que le fichier **chiffré**.
- [ ] J'ai noté dans le registre : date, nom de l'artefact, résultat, durée.
- [ ] La seconde copie de la clé privée (support au coffre) est toujours lisible (une fois par trimestre).

Règle (L05 T-15, condition 3) : **deux mois sans test consigné → RB-07 redevient bloquant**.

---

## 8. Mobile et accessibilité

### 8.1 Tailles d'écran testées (Playwright, émulation sous Linux)

| Profil | Taille | Moteur | Ce qu'on vérifie |
|---|---|---|---|
| Ordinateur portable | 1366 × 768 | Chromium | Vue semaine complète, colonne salarié figée au défilement horizontal, barre d'outils visible |
| Grand écran | 1920 × 1080 | Chromium | Aucun débordement |
| Seuil | **767** × 900 puis **768** × 900 | Chromium | À 767 : vue **jour** ; à 768 : vue **semaine** (L08 §8.1) |
| Téléphone Android | 412 × 915 (profil « Pixel » de Playwright) | Chromium | Vue jour, onglets en bas, bande des jours collante, balayage gauche/droite, cibles ≥ 44 px |
| Téléphone iPhone | 390 × 844 (profil « iPhone » de Playwright) | **WebKit** (moteur de Safari) | Idem ; cookies `SameSite=Strict` ; `Cmd+Z` |
| Petit téléphone | 320 × 640 | Chromium | Pas de défilement horizontal de la page |
| Zoom 200 % | 1366 × 768, zoom | Chromium | Grille utilisable, colonne salarié figée (L08 §13) |

L'émulation **ne remplace pas** un vrai téléphone (rendu des polices, clavier virtuel, gestes, Safari réel) : d'où les tests manuels du §8.4. Tous les profils tournent sous **Linux** (les machines Windows et macOS coûtent 2 et 10 fois plus de minutes, §10).

### 8.2 Tactile et téléphone (E2E)

- Bulle de note et de jour férié : s'ouvre et se ferme **au toucher** (pas de survol) ; se ferme en touchant ailleurs (L08 §10).
- Balayage gauche/droite change de jour **et** les boutons de jours font la même chose (alternative accessible).
- Toutes les cibles tactiles mesurent au moins 44 × 44 px (mesure des boîtes des éléments interactifs).
- Lecture seule sur téléphone pour tous, sauf « Déclarer une absence » pour les éditeurs (L11 Q6) : vérifier qu'aucune poignée de redimensionnement n'existe, et que l'action rapide fonctionne de bout en bout (201, créneaux neutralisés).
- Bandeau d'aperçu visible et collant sur téléphone.
- Mode sombre et mode clair (préférence du système émulée).

### 8.3 Clavier et accessibilité automatisée

- **Clavier (E2E)** : un seul arrêt `Tab` pour entrer dans la grille, puis flèches ; `Entrée` ouvre la cellule ; `Échap` ferme le panneau et **rend le focus** à la cellule ; `Alt+←`/`Alt+→` change de semaine ; `Ctrl+S` sauvegarde ; tout le parcours SC-01 réalisable **sans souris**.
- **Focus visible** sur chaque élément atteint au clavier.
- **Analyse automatique** [Recommandation : bibliothèque `@axe-core/playwright`, nouvelle dépendance de développement à valider par Frontend et Cyber] sur les écrans : semaine (édition, lecture), jour (téléphone), « Mon planning », absences, administration, connexion, réveil. Échec sur toute violation « grave » ou « critique », y compris les **contrastes** WCAG AA (4,5:1 pour le texte, 3:1 pour les éléments graphiques), en clair **et** en sombre.
- **Sémantique** : la grille est un `<table>` avec `<th scope="col">` et `<th scope="row">` ; chaque cellule a un texte lisible par lecteur d'écran (« Noé Garnier, samedi 31 : 06:00 à 13:00, … ») ; vérifié par les requêtes par rôle de Playwright.
- `prefers-reduced-motion` : aucune animation de squelette.
- Une information n'est **jamais** portée par la couleur seule : test sur une capture en niveaux de gris de la légende et d'une alerte [Recommandation : vérification visuelle manuelle, l'automatisation serait fragile].

### 8.4 Tests manuels courts pour le propriétaire (10 minutes chacun)

**Fiche M1 — Mon téléphone** (Android ou iPhone, réseau mobile puis Wi-Fi)
- [ ] J'ouvre l'adresse de préproduction ; je me connecte avec un compte de test « lecteur ».
- [ ] Je vois la vue **jour** ; je change de jour en touchant les boutons, puis en faisant glisser le doigt.
- [ ] Je touche une note : la bulle s'ouvre ; je touche ailleurs : elle se ferme.
- [ ] Les heures sont lisibles sans zoomer ; rien ne dépasse sur le côté.
- [ ] Je tourne le téléphone à l'horizontale : l'écran reste utilisable.
- [ ] Je ferme l'application 20 minutes, je la rouvre : l'écran « Démarrage du serveur… » s'affiche puis le planning revient seul.

**Fiche M2 — Au clavier seulement** (ordinateur)
- [ ] Je débranche ou n'utilise pas la souris. Avec `Tab` et les flèches, je sélectionne le mardi d'un salarié.
- [ ] `Entrée`, je tape `9-12 16-20`, `Entrée` : deux créneaux, total à jour.
- [ ] `Ctrl+Z` les retire, `Ctrl+Y` les remet, `Ctrl+S` sauvegarde.
- [ ] À chaque instant, je vois où est le focus (cadre bleu).

**Fiche M3 — Lisibilité**
- [ ] Je passe l'ordinateur en mode sombre : tout reste lisible.
- [ ] J'imprime la page (ou je l'affiche en noir et blanc) : je distingue encore les alertes et les congés (icône, texte, bordure).
- [ ] Je zoome à 200 % : la grille défile, la colonne des noms reste visible.

---

## 9. Critères de sortie et recette alpha

### 9.1 Principe

Une phase est **terminée** quand tous ses critères sont remplis **et vérifiés** (cahier §7 : rien n'est « terminé » sans vérification). Les phases sont celles de **L07 v1** (0 à 5, puis « après l'alpha »). Les critères de L07 sont repris tels quels ; la colonne « Précision QA » dit **quels tests** de ce plan les prouvent, et ce que QA ajoute pour qu'ils soient vérifiables (détail des écarts dans `revues/qa.md`).

### 9.2 Critères de sortie par phase (alignés sur L07)

| Phase L07 | Critères de L07 | Précision QA : tests et preuves exigés | Risques bloquants levés |
|---|---|---|---|
| **0 — Prototype technique** (données fictives, jeté ensuite) | RB-17 (cookie traverse le proxy) ; 403 sans `x-nf-sign` ; réveil mesuré ; DDL refusé pour `raynox_app` ; prototype jeté | Fiche §5.3 **P-01a à P-01f** (pas seulement « le cookie revient » : les **deux** `Set-Cookie`, leurs attributs, le CSRF P-07 et l'absence de cache P-06, car RB-17 de L05 les inclut), **P-02, P-03, P-03 bis** (secret par contexte, règle signée de `netlify.toml`), **P-04** (durée + code Netlify consignés), **P-08**, **P-10** (DB-01 à DB-11 sur Neon) ; **SG-15/SG-16** si un chemin `/healthz` est retenu pour Render (le déploiement doit réussir avec ce chemin) ; rôle du SQL Editor de Neon noté (Q-L10-2) ; comptages BK-02 dans l'instantané testés sur Neon. Preuve : fiche datée, captures d'en-têtes sans valeur de cookie | **RB-17**, RB-18 (premier niveau), RB-10 (sur Neon) |
| **1 — Socle sécurisé** | MFA du SA en préproduction via le proxy ; droits PostgreSQL au vert ; une sauvegarde nocturne + restauration de test réussies ; déchiffrement par le propriétaire ; gitleaks et bundle propres, historique compris | CI complète verte et **obligatoire pour fusionner** (§6) ; **DB-01 à DB-17** (dont DB-12 : tests exécutés en `raynox_app`) ; **BK-01 à BK-11** sur la préproduction + « tester le test » (§7.1) ; fiche §7.2 consignée ; **SG-01 à SG-17**, **NT-01 à NT-03**, **CS-01 à CS-05**, **BR-01 à BR-09** sur les routes existantes ; **SC-13 à SC-19** (dont SC-16 bis : IP partagée, SC-18 : Argon2id, SC-19 : journaux propres) ; test T-14 de L05 (une preview qui vise l'API de production reçoit 403) | RB-01, RB-02, RB-05 (application), RB-06, RB-07 (montage), RB-08, RB-10, RB-11, RB-14 (premier niveau), RB-16, RB-18 |
| **2 — Règles métier et API** | 100 % des cas JSON en Python ; tous les tests d'autorisation (dont absence du brouillon en lecture) ; 409 sans perte | **T-01 à T-65** en Python (TypeScript en phase 3), dont le chevauchement entre semaines T-64/T-65 au niveau API ; table §3.2 pour **toutes les routes livrées en phase 2** (planning, créneaux, absences, « Mon planning », notes) ; **ID-01 à ID-09** ; **canari §3.4** ; §3.5 ; **SC-01 à SC-06, SC-09 à SC-12** au niveau API ; **SC-19** rejoué sur les nouvelles routes ; **ID-S1 à ID-S12** ; AF-02 (erreurs sans fuite) ; budget 2 s. Décisions **DM-6, DM-7, DM-8 et Q16** obtenues avant le début de la phase (sinon cas marqués « hypothèse ») | **RB-03, RB-04**, RB-12, RB-14 |
| **3 — Grille de la semaine** | 100 % des cas JSON en TypeScript, aucun écart avec Python ; Playwright des scénarios du cahier ; bundle propre | **T-01 à T-65** en Vitest sous 4 fuseaux + **test différentiel** sans écart ; E2E **SC-01 à SC-06 et SC-08** (SC-07 duplication : hors MVP, exclu) ; **RV-01 à RV-09** ; §2.6 ; §8.3 (clavier, axe) sur les écrans de la phase | RB-03 (aucune règle seulement dans l'interface) |
| **4 — Absences, administration, téléphone** | E2E mobile ; autorisations des routes d'administration | Table §3.2.3 (A-01 à A-06), §3.2.4, §3.2.6, §3.2.7, §3.2.8 ; **SC-09, SC-10, SC-11, SC-13** en E2E ; **AA-03** (aucun motif) ; §8.1 et §8.2 (profils téléphone Chromium **et** WebKit) ; flux « phrase de passe affichée une seule fois » et rejeu `passwordAlreadyShown` (ID-S7) | RB-03, RB-04 (routes d'administration) |
| **5 — Recette et alpha** | Checklist L05 §9 signée par Cyber ; recette QA + checklist du propriétaire ; cinq gestes de L10 ; accord explicite du propriétaire | Recette §9.3 cochée **sur la préproduction** ; re-exécution complète de la CI sur la version à déployer ; **7 sauvegardes nocturnes vertes consécutives** ; test de déchiffrement de moins d'un mois ; aucune vulnérabilité critique/élevée ouverte (RB-15) ; les « cinq gestes » prouvés par une trace consignée (carnet de bord daté, `revues/qa.md` C-14) | RB-07, RB-08, RB-15 |
| **Après l'alpha** — « Voir en tant que… » (L07, priorité 1) | — | **AV-01 à AV-16** (§3.6), ligne U-11/U-12 et colonne « Aperçu » de la table §3.2, BR-05. **Tant que la fonction n'est pas livrée** : test que `POST /admin/preview` répond **404** (route absente) et qu'aucune réponse ne porte `X-Raynox-Preview` | **RB-09** (dès que la fonction existe) |
| **Avant de vraies données** (L07 « Avant de vraies données », L05 alpha 2) | Conditions de L11 §D | RB-13 levé (DPA vérifiés, registre, mention d'information, décision écrite et datée, L05 §8.3) ; revue Cyber finale ; re-exécution complète des tests sur la version déployée | **RB-13** (exigence n° 10 du cahier) |

Règle : un test d'autorisation rouge (RB-04) **bloque toute phase** à partir de la phase 2, quelle que soit la raison.

### 9.3 Checklist de recette alpha (pour le propriétaire)

À faire sur la **préproduction**, avec les comptes de test, en environ 1 h 30. Chaque case non cochée est notée avec ce que j'ai vu. Si une case échoue, on corrige et on recommence **toute** la section concernée.

**A. Se connecter**
- [ ] Je me connecte avec mon compte administrateur : on me demande mon code de sécurité (MFA).
- [ ] Je me trompe de mot de passe : le message ne dit pas si le compte existe.
- [ ] Je me déconnecte : je reviens à l'écran de connexion, et « Précédent » dans le navigateur ne montre pas le planning.
- [ ] Un compte de test avec mot de passe temporaire doit le changer avant de voir quoi que ce soit.

**B. Construire un planning (compte « éditeur »)**
- [ ] Je mets deux créneaux le même jour (9 h–12 h et 16 h–20 h) : le total du jour est 7 h, la pause 21 min, la coupure de 4 h n'est pas comptée.
- [ ] Je mets une fin à 20 h et une reprise à 6 h le lendemain : une alerte « Repos 10 h » apparaît, mais je peux quand même sauvegarder.
- [ ] Je place un salarié d'un autre rayon en renfort : je ne vois pas son contrat.
- [ ] Je déplace un créneau puis je fais `Ctrl+Z` : il revient à sa place et les totaux aussi. `Ctrl+Y` le remet.
- [ ] Je sauvegarde : « Sauvegardé à … ». L'état reste « Brouillon ».

**C. Publier et modifier après publication**
- [ ] Je publie : le récapitulatif annonce les alertes ; je publie.
- [ ] Avec le compte « lecteur », je vois le planning publié.
- [ ] Je change un horaire avec l'éditeur et je **sauvegarde seulement** : le lecteur voit **toujours l'ancien** horaire.
- [ ] Je republie : le lecteur voit le nouvel horaire, avec « Modifié le … ».
- [ ] Je double-clique sur « Publier » : une seule publication dans l'historique.

**D. Ce que le lecteur ne doit pas voir**
- [ ] Le lecteur ne voit pas la semaine suivante tant qu'elle n'est pas publiée : « pas encore publié ».
- [ ] Le lecteur ne voit pas les contrats ni les écarts de ses collègues.
- [ ] Le lecteur ouvre l'adresse du planning d'un autre rayon : « Vous n'avez pas accès au planning de ce rayon ».
- [ ] Le lecteur n'a aucun bouton pour modifier ou publier.

**E. Deux personnes en même temps**
- [ ] J'ouvre la même semaine avec deux comptes éditeurs (deux navigateurs). Chacun modifie. Le second qui sauvegarde voit « Ce planning a été modifié par quelqu'un d'autre », et « Recharger et réappliquer » garde les deux modifications.

**F. Absences**
- [ ] Je déclare une absence sur un jour où la personne travaille : ses créneaux ne sont plus comptés ; « Annuler » les fait revenir.
- [ ] Il n'existe aucun champ pour écrire un motif.

**G. « Voir en tant que… »** (seulement si la fonction est livrée ; L07 la place après l'alpha)
- [ ] J'ouvre l'aperçu d'un lecteur : bandeau violet, bordure rayée, « [Aperçu] » dans l'onglet.
- [ ] Je vois exactement ce que voit ce lecteur (je compare avec son vrai compte dans un autre navigateur).
- [ ] Aucun bouton de modification ; `Ctrl+S` affiche « Action impossible en mode aperçu ».
- [ ] « Revenir à ma session » me ramène à mon compte ; après 30 minutes, l'aperçu s'arrête seul.

**H. Téléphone** : fiche M1 (§8.4).

**I. Réveil du serveur**
- [ ] Après 20 minutes sans utilisation, j'ouvre l'application : « Démarrage du serveur… », puis le planning s'affiche seul, sans que j'aie à recharger.
- [ ] Je sauvegarde juste après le réveil : une seule sauvegarde (le numéro de version n'a augmenté que de 1).

**J. Sauvegardes et sécurité (avec le guide d'administration)**
- [ ] La sauvegarde de cette nuit est verte dans GitHub Actions.
- [ ] J'ai fait le test de déchiffrement du mois (§7.2) et je l'ai noté.
- [ ] Aucune carte bancaire n'est enregistrée chez Netlify, Render, Neon et GitHub.
- [ ] Le MFA est actif sur mes comptes Netlify, Render, Neon, GitHub et sur ma messagerie de récupération.
- [ ] La CI de la dernière version est verte (tests, audits, gitleaks).

Résultat : **recette acceptée** si toutes les cases A à J sont cochées ; sinon, liste des écarts transmise à l'orchestrateur.

---

## 10. Budget CI (GitHub Actions)

### 10.1 Le quota

- **[Vérifié]** GitHub Free, dépôts privés : **2 000 minutes par mois** et **500 Mo** de stockage d'artefacts (partagés avec GitHub Packages) ; sans moyen de paiement enregistré, l'usage est **bloqué** une fois le quota épuisé (pas de facturation) ; les machines standard sont gratuites seulement pour les dépôts **publics** — https://docs.github.com/en/billing/concepts/product-billing/github-actions, consulté le **2026-10-23**.
- **[Vu via les résultats de recherche, non lu sur la page elle-même le 2026-10-23]** Chaque **job** est arrondi à la minute supérieure, et les machines Windows et macOS consomment les minutes **2 et 10 fois** plus vite que Linux (documentation GitHub « How use of GitHub Actions is measured »). Conséquence : **tout sous Linux**, et éviter les jobs minuscules (un job de 10 secondes coûte une minute).
- Le cache de dépendances (10 Go par dépôt, compté à part selon la même page [Vérifié]) réduit fortement la durée d'installation.

### 10.2 Ce qui tourne quand

| Déclencheur | Jobs (tous sous Linux) | Durée facturée estimée par exécution [Hypothèse] |
|---|---|---|
| **Chaque PR** et chaque mise à jour de PR | `backend` : uv (cache), Ruff, pytest (règles + API + autorisations + droits PostgreSQL, conteneur PostgreSQL de service), pip-audit ≈ 6 min · `frontend` : `npm ci` (cache), ESLint, Vitest (cas communs sous 4 fuseaux), build, contrôle du bundle, npm audit ≈ 4 min · `secrets` : gitleaks sur les modifications ≈ 1 min | **≈ 11 min** |
| PR qui touche `frontend/`, `backend/planning/` ou `backend/accounts/` | `e2e-court` : Django + base de test + build de l'interface, ~8 parcours Playwright sur Chromium ordinateur + 1 profil téléphone | **+ ≈ 8 min** |
| **Chaque nuit** (jours ouvrés, et seulement s'il y a eu un commit sur `main` dans les 24 h **[Recommandation]**) | `e2e-complet` (tous les parcours, Chromium + WebKit, profils §8.1, axe) ≈ 15 min · test différentiel des règles ≈ 2 min | **≈ 17 min** |
| **Chaque nuit** (même sans commit) | `audits` : pip-audit + npm audit sur les fichiers verrouillés (nouveaux avis) | **≈ 2 min** |
| **Chaque nuit** | `backup.yml` : sauvegarde + restauration de test + chiffrement (BDD) | **≈ 4 min** |
| **Chaque semaine** | gitleaks sur l'historique complet ≈ 2 min · Bandit (information) ≈ 1 min · « tester le test » de restauration en préproduction ≈ 4 min | **≈ 7 min** |
| À la demande | `migrate.yml` (environnement protégé, approbation du propriétaire) | ≈ 2 min, quelques fois par mois |

### 10.3 Estimation mensuelle

| Poste | Calcul [Hypothèse : activité de développement soutenue, ~40 exécutions de PR par mois] | Minutes |
|---|---|---|
| PR | 40 × 11 | 440 |
| E2E court | 30 × 8 | 240 |
| Nuit E2E complet | 20 nuits avec commit × 17 | 340 |
| Nuit audits | 30 × 2 | 60 |
| Sauvegardes | 30 × 4 | 120 |
| Hebdomadaire | 4 × 7 | 28 |
| Migrations | 5 × 2 | 10 |
| **Total** | | **≈ 1 240 / 2 000** (≈ 62 %) |

En phase d'alpha (peu de développement : ~10 PR/mois, ~5 nuits avec commit), le total descend à **≈ 450 min**.

**Garde-fous** [Recommandation] :
- `concurrency` avec annulation des exécutions précédentes d'une même PR (une PR mise à jour 3 fois en 10 minutes ne paie qu'une exécution complète) ;
- filtres de chemins (`paths`) : une PR qui ne touche que `docs/` ne lance que gitleaks ;
- `timeout-minutes` sur chaque job (ex. 15 min) : un test bloqué ne consomme pas 6 h ;
- les **sauvegardes ont la priorité** : si la consommation dépasse **1 500 min** au 20 du mois (lecture de la page de facturation, à inscrire dans la routine hebdomadaire du propriétaire), on suspend l'E2E nocturne jusqu'au mois suivant ; on ne suspend **jamais** `backup.yml` ;
- conservation courte des artefacts de test (rapport Playwright : 3 jours ; traces seulement en cas d'échec), pour rester loin des 500 Mo partagés avec les sauvegardes (quelques dizaines de Mo, L02 §5.3).

Les durées réelles seront **mesurées** sur les premières exécutions et ce tableau sera corrigé.

---

## 11. Questions ouvertes et désaccords

### 11.1 Désaccords avec d'autres livrables

| # | Avec | Point | Position QA |
|---|---|---|---|
| DQ-1 | L06 v2 §6 | Playwright classé « plus tard (quelques parcours manuels au MVP) » | **Désaccord** : `Ctrl+Z`/`Ctrl+Y` (imposé par le cahier), la vue téléphone et l'aperçu sont des comportements **du navigateur** ; un parcours manuel ne protège pas des régressions. Je demande Playwright **dès la phase 3**, limité à ~20 parcours, sous Linux (coût : §10). Ajouter `frontend/e2e/` à l'arborescence L06. |
| DQ-2 | L04 AA-06, AA-08 | « `GET /api/employees/{id}/contract` → 404 » | **Résolu** : L04 v1.2 a réécrit AA-06 et AA-08 (absence du champ dans la vue semaine, 403 sur `/admin/employees/{id}/contracts`, « Mon planning » limité à soi). |
| DQ-3 | L08 §11.2 vs L04 C9 / `contrats-api.md` | Durée de l'aperçu : 15 min ou 30 min | Le test suit **30 min** (contrat d'API). Aligner L08. |
| DQ-4 | L04 J-02 | « Consulter son propre historique de connexions » | Aucun endpoint dans `contrats-api.md` : soit ajouter la route, soit marquer J-02 hors MVP. |
| DQ-5 | L03 §6.2 / L08 §15.3 vs `contrats-api.md` §3.5 | Publication en une transaction ou en deux requêtes | Je teste la version **contrats-api** (deux requêtes). Conséquence testée : entre la sauvegarde et la publication, un autre éditeur peut sauvegarder → la publication reçoit 409, et c'est voulu. |
| DQ-6 | L03 §2.13 vs `contrats-api.md` §3.8b | `audience` par défaut `EDITORS` (L03) ou `ALL` (contrats) | **Résolu** (L03 v3, `revues/bdd.md` B-02) : colonne `audience` **retirée du MVP** ; une note publiée est visible de toute personne qui a Lecture sur le rayon (N-02). Test ajouté : aucun schéma d'entrée n'accepte un champ `audience` (422). |

### 11.2 Questions ouvertes

| # | Question | Pour qui | Proposition QA |
|---|---|---|---|
| **Q-QA-1** | **Minuit pile (T-49)**, devenue **L11 Q16** | Propriétaire, Backend | **v1.1** : recommandation de Q16 appliquée en **[Hypothèse]** (une seule période, pas d'alerte). Restent ouverts : jonction à une autre heure que minuit, fusion par journée entière (T-63), pause par `workDate` (§2.4). `regles-metier.md` R-7.1 doit être mis à jour par Backend. |
| Q-QA-2 | La CI doit-elle pouvoir lancer Playwright contre la **préproduction** ? Les deploy previews sont privées par défaut (L01 §9) : il faudrait un accès automatisé, donc un secret de plus. | Architecte, Cyber | Non au MVP : la préproduction est vérifiée à la main (§5.3). |
| Q-QA-3 | Code d'une **écriture** sur un rayon sans droit | Backend, Cyber | **Tranché (L04 v1.2 §4.1)** : Lecture → `FORBIDDEN` ; aucun droit → `FORBIDDEN_DEPARTMENT` ; objet non visible → 404. Appliqué au §3.2. |
| Q-QA-4 | Lecture de **ses** sessions (U-09) pendant un aperçu | Backend, Cyber | 403 `FORBIDDEN` (L04 : « Non ») |
| Q-QA-5 | Endpoint de J-02 | Backend, Cyber | Hors MVP |
| Q-QA-6 | Bibliothèque d'analyse d'accessibilité (`@axe-core/playwright`) et bibliothèque d'horloge figée côté Python | Frontend, Backend, Cyber (nouvelles dépendances de développement) | Les accepter (outils de test, absents du bundle) |
| Q-QA-7 | Seuils de BK-08 (taille de sauvegarde) et seuil d'alerte d'énumération (ID-07) | BDD, Cyber | BK-08 : **tranché** (L03 v3 §8) ; ID-07 : reste à fixer par Cyber |
| Q-QA-8 | Comptages de BK-02 dans le même instantané que `pg_dump` | BDD | **Tranché** (L03 v3 §8), à vérifier au prototype sur Neon |
| Q-QA-9 | Exécution des tests d'API avec `raynox_app` et non un superutilisateur (DB-12) | Backend | Obligatoire ; montage pytest-django à concevoir |
| Q-QA-10 | Les cas T-36 à T-38, T-32 à T-35, T-26/T-29 dépendent de DM-6, DM-7, DM-8 | Propriétaire | Répondre à L11 Q1 à Q3 avant la phase 2 ; sinon les cas sont écrits avec la recommandation et marqués |

### 11.3 Risques que les tests ne peuvent pas couvrir

- **Configuration réelle des hébergeurs** (secrets par contexte, MFA des comptes techniques, absence de carte bancaire) : checklist manuelle seulement.
- **Comportement futur des fournisseurs** (Netlify qui changerait le traitement de `Set-Cookie`, Render qui changerait ses conditions) : un test du prototype vaut **le jour où il est fait** ; à refaire après tout changement annoncé par un fournisseur (L05 T-29).
- **Vrai réveil de Render et de Neon derrière le proxy** : mesuré à la main (P-04), pas en CI.
- **Erreur humaine en production** (L05 T-22) et **compromission du compte SUPER_ADMIN** : réduites par les droits et les procédures, pas testables automatiquement.
- **Conformité RGPD** (RB-13) : relève d'un juriste.
- **Inférence** (« elle est souvent absente le lundi ») et **contenu inapproprié dans une note** : non détectables par un test.
- **Fuite par canal temporel** (404 « invisible » plus lent qu'un 404 « inexistant ») : mesurable à la main, trop instable pour la CI.

---

## 12. Sources

- GitHub, « How use of GitHub Actions is measured » (quota de 2 000 minutes et 500 Mo pour GitHub Free en dépôt privé, blocage sans moyen de paiement, gratuité pour les dépôts publics, cache de 10 Go) : https://docs.github.com/en/billing/concepts/product-billing/github-actions — consulté le **2026-10-23** [Vérifié]. Arrondi par job et coefficients Windows ×2 / macOS ×10 : même documentation, **vus via les résultats de recherche** le 2026-10-23 (https://docs.github.com/ja/billing/managing-billing-for-your-products/managing-billing-for-github-actions), non relus sur la page actuelle [Non vérifié sur la page].
- Python, `zoneinfo` et `datetime.isocalendar` : valeurs des cas T-42 à T-65 calculées le 2026-10-23 [Vérifié par calcul].
- Repris des autres livrables, vérifiés par leurs auteurs : Netlify (proxy, 26 s, `x-nf-sign`), Render Free (veille, réveil), Neon (rôles, veille), Django (CSRF, cookies), allauth headless, OWASP, CNIL — voir L01 v2, L04 §4.2, L05 §11, `contrats-api.md` §8.
