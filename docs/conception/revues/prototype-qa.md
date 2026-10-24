# Revue QA du prototype de la phase 0

Auteur : Agent 6 (QA / Tests). Date : 2026-10-24.

Fichiers relus : `prototype/frontend/` (`netlify.toml`, `build.sh`, `public/index.html`, `public/app.js`, README), `prototype/backend/` (`proto/views.py`, `proto/middleware.py`, `proto/tests.py`, `proto_project/settings.py`, `proto_project/urls.py`, `render.yaml`, `requirements.txt`, `.env.example`, README), `prototype/db/` (scripts 01 à 04, README).
Références : L07 v1.1 (phase 0), L09 v1.1 §5.3 et §5.4, L05 RB-17.
Mise à jour : la grille du §4 suit l'ordre des étapes de `prototype/GUIDE-PHASE0.md` (lu le 2026-10-24), qui y renverra.

> Rien n'a été exécuté par QA : ni la page, ni Django, ni les scripts SQL. Cette revue lit le code et vérifie sa logique. Les résultats réels viendront de la **grille du §4**, que tu remplis et renvoies à l'orchestrateur, **sans aucun secret**.

Gravité : **Majeur** (le test peut donner une conclusion fausse, ou un critère de L07 ne peut pas être prouvé) · **Moyen** (le test est incomplet ou ambigu) · **Mineur**.

---

## 1. Chaque critère de L07 (phase 0) est-il prouvé ?

| Critère de L07 v1.1 | Preuve dans le prototype | Suffisant ? |
|---|---|---|
| **RB-17** : cookie `HttpOnly; Secure; SameSite=Strict` qui traverse le proxy sans altération et revient | Page, tests 2, 3, 4 ; contrôle manuel des attributs et des deux `Set-Cookie` (section « Vérifications à faire vous-même ») | **Presque**. Manquent : la déconnexion (P-01d, PQ-04), l'arrivée depuis un lien externe (P-01e), le téléphone (P-01f), et la règle de décision écrite (§3) |
| RB-17 : **CSRF** de Django à travers le proxy | Tests 5 et 6 | **Presque** : le test 6 ne distingue pas un 403 CSRF d'un 403 de signature (PQ-07) |
| RB-17 : **pas de cache CDN** sur `/api/*` | Test 9 (`no-store`, `Age`, `Cache-Status`) | **Partiel** : il faut aussi le test à deux navigateurs (P-06, §4) |
| 403 sans signature `x-nf-sign` valide | Manuel : accès direct à Render (P-02) ; test P-03 bis (preview) ; `tests.py` (SG-01 à SG-16) | **Oui pour P-02 et P-03 bis** ; `tests.py` n'a **jamais tourné** (PQ-10) |
| Réveil mesuré (durée, code Netlify après 26 s) | Test 1 : réessais 1, 2, 4, 8 s puis 10 s, délai de 30 s par essai (> 26 s), codes notés ; `coldStartLikely` | **Oui**, à condition d'attendre 20 min avant (P-04) |
| `raynox_app` ne peut pas créer de table | Scripts SQL V-03, V-04, V-05 (par `SET ROLE`) ; test 8 de la page (vraie connexion, facultatif) | **Oui par V-03 à V-05** ; le test 8 restera « À vérifier » sans la partie B facultative (PQ-06) |
| Proxy signé dans `netlify.toml`, `/healthz` exempté sans donnée | `netlify.toml` (règle signée, `force = true`, marqueur remplacé par `build.sh`, build en échec sinon) ; `/healthz` → `ok`, sans base, chemin exact | **Oui** (lecture du code). Preuve réelle : journal de build et déploiement Render réussi avec la sonde `/healthz` |
| Tous les contrôles de la fiche L09 §5.3 | — | **Non tel quel** : P-05 et P-09 sont **impossibles** avec ce prototype (pas d'écriture enregistrée, pas de MFA). L09 v1.1 les reporte en phase 1 (PQ-03) |
| Prototype jeté, secrets supprimés ou régénérés | README frontend étape 10, README backend étape 8, script `04-nettoyage.sql` | **Oui**, si la section E de la grille est cochée |

---

## 2. Constats

### 2.1 Majeurs

| # | Où | Constat | Correction proposée | Pour |
|---|---|---|---|---|
| **PQ-01** | `db/03-verifications.sql`, **V-02** | La vue `information_schema.role_table_grants` ne montre que les droits dont le donneur ou le bénéficiaire est un « rôle actuellement activé » [Vérifié : documentation PostgreSQL, pages `role_table_grants` et `enabled_roles`, consultées le 2026-10-24]. Or V-02 s'exécute avec le rôle du SQL Editor, qui reçoit nos rôles **sans héritage** (`WITH INHERIT FALSE`, script 01 bloc 3) : ni `raynox_app` ni `raynox_owner` ne sont « activés ». **V-02 renverra très probablement 0 ligne**, ce qui ressemblerait à un échec alors que les droits sont corrects. | Commencer V-02 par `SET ROLE raynox_app;` (et finir par `RESET ROLE;`) : `raynox_app` devient le rôle courant, ses droits apparaissent. Ou remplacer la requête par une grille `has_table_privilege('raynox_app', 'raynox_proto.proto_shift', 'UPDATE')`, qui ne dépend pas du rôle courant. | BDD |
| **PQ-02** | `db/03-verifications.sql`, **V-12** | **Risque de faux succès.** Si le SQL Editor ne garde pas la transaction (c'est justement la question), `SET LOCAL ROLE` est sans effet hors transaction : l'`INSERT` part avec le rôle du SQL Editor, peut-être **refusé** (droits sur le schéma `raynox_proto` retirés à `PUBLIC`), et le comptage de l'étape 2 donne **0**, qu'on lirait à tort comme « transaction respectée ». L'étape 2 elle-même peut être refusée pour le rôle du SQL Editor (pas d'`USAGE` sur `raynox_proto`, sauf si `neon_superuser` lit tout [Hypothèse]). Même risque à l'étape 3. | Étape 1 : ajouter, **avant** `ROLLBACK`, un `SELECT count(*) …` dans la transaction (attendu **1**, preuve que l'insertion a bien eu lieu). Étape 2 : faire le comptage après `SET ROLE raynox_backup;` (lecture permise). Étape 3 : vérifier que l'onglet du premier `INSERT` affiche « INSERT 0 1 » ; sinon le test est **non concluant**, pas réussi. | BDD |
| **PQ-03** | L07 « Tous les contrôles de la fiche prototype de L09 » | P-05 (écriture au réveil, idempotence) et P-09 (MFA à travers le proxy) ne peuvent pas être faits : le prototype n'enregistre rien et n'a pas de MFA. Le critère de L07 ne pourrait jamais être coché. | **Corrigé dans L09 v1.1 §5.3** : P-05 et P-09 passent en phase 1 (critère « MFA du SA en préproduction via le proxy », ID-S1 rejoué derrière le proxy). L07 doit écrire « hors P-05 et P-09 ». | Orchestrateur |

### 2.2 Moyens

| # | Où | Constat | Correction proposée | Pour |
|---|---|---|---|---|
| PQ-04 | `public/app.js`, `index.html` §4 | **P-01d (déconnexion) n'est pas testable** : la page n'appelle pas `POST /api/proto/logout`, et le faire à la main exige d'envoyer le jeton CSRF (console du navigateur), ce qu'on ne demande pas à un débutant. | Ajouter un test 10 « Déconnexion » : `POST /logout` avec `X-CSRFToken`, puis `GET /me` → `sessionCookieReceived: false` et `sessionValid: false`. | Architecte |
| PQ-05 | `README` backend, étape 5 ; `app.js` (`sanitizeValue`) | Le README demande de « noter le nom de l'en-tête qui porte l'IP réelle » (P-08), mais la page **masque toutes les adresses IP** (à juste titre). On ne peut donc pas savoir lequel de `x-nf-client-connection-ip`, `x-forwarded-for` ou `REMOTE_ADDR` porte l'adresse du navigateur. | Le Backend renvoie des **booléens de comparaison** au lieu de valeurs : « `x-nf-client-connection-ip` présent », « égal à la première valeur de `x-forwarded-for` », « égal à `REMOTE_ADDR` », « tous les appels de la session donnent la même valeur ». Aucune adresse ne quitte le serveur. | Backend |
| PQ-06 | Test 8 (`/db-check`) vs `db/README` partie B | Le test 8 exige un `DATABASE_URL` du rôle `raynox_app`, donc un **mot de passe**, alors que les scripts créent les rôles **sans mot de passe** et que la partie B est « facultative ». Sans elle, le test 8 affichera « ? À vérifier » (`DATABASE_URL_NOT_SET` ou `CONNECTION_FAILED`). Le script 04 supprime ensuite le rôle, ce qui casse le `DATABASE_URL` de Render. | Écrire noir sur blanc : le critère « DDL refusé » est prouvé par **V-03 à V-05** ; le test 8 est un **bonus** (il prouve que `search_path` et `statement_timeout` s'appliquent à une vraie connexion). S'il est fait : retirer `DATABASE_URL` de Render au nettoyage. **Le guide (étape 3, point 7) va déjà dans ce sens** : test 8 facultatif. | Backend, BDD |
| PQ-07 | `app.js`, `testWriteWithoutCsrf` | Le test 6 accepte **n'importe quel** 403. Un 403 de la signature (corps JSON `FORBIDDEN`) serait compté comme une réussite du CSRF. Peu probable après le test 1, mais la preuve doit être sans ambiguïté. | Exiger que le 403 **ne soit pas** le JSON de signature (la page de refus CSRF de Django est en HTML). En attendant : contrôle manuel de la grille (6-14). | Architecte |
| PQ-08 | `settings.py` (`EXPECTED_SITE_URL` facultatif) | Si la variable est vide, le contrôle de `site_url` (SG-08) est **désactivé** sans que personne le voie. | En mode `prototype`, refuser de démarrer si `EXPECTED_SITE_URL` est vide (comme pour le secret). En attendant : ligne 5-03 de la grille. | Backend |
| PQ-09 | Interprétation du test 3 | Si `CSRF_TRUSTED_ORIGINS` ne contient pas **exactement** l'origine du site, la connexion factice échoue en 403 (« Origin checking failed ») : la page affichera un échec au test 3, et on risque de conclure à tort que **RB-17 a échoué**, alors que c'est un réglage. | Règle de lecture (§3) : un 403 au test 3 avec une réponse **HTML** = problème de configuration CSRF, à corriger puis relancer ; ce n'est **pas** un échec de RB-17. Seuls un cookie absent (test 2), un cookie de session lisible (test 3) ou `sessionValid: false` (test 4) sont des échecs de RB-17. | Propriétaire, Backend |
| PQ-10 | `proto/tests.py` | Les tests de signature **n'ont jamais été exécutés** (Python absent du poste). SG-11 (`X-Forwarded-*` jamais lu avant la signature), SG-13 (refus de `DEBUG` hors local) et SG-17 (liste blanche d'une seule entrée) n'ont pas de test. Le seul contrôle réel de la signature sera P-02 et P-03 bis. | Ajouter SG-11, SG-13, SG-17 ; exécuter la suite **une fois** (installation locale, ou une seule exécution GitHub Actions d'environ 2 min) et noter le résultat dans la grille (ligne 6-24). | Backend |
| PQ-11 | `middleware.py` (`/healthz` en `GET` seulement) | Si les sondes de Render utilisent `HEAD` [Hypothèse : non vérifié], elles recevraient 403 et le déploiement échouerait. | Le résultat réel (déploiement Render « Live » avec la sonde `/healthz`) tranche : ligne 4-02. Si échec, autoriser aussi `HEAD` pour ce seul chemin. | Backend |

### 2.3 Mineurs

| # | Où | Constat | Correction proposée |
|---|---|---|---|
| PQ-12 | Site Netlify public | N'importe qui peut obtenir une session factice et appeler `/db-check` en boucle (consommation Neon). Données fictives : risque faible. | Durée de vie courte ; suppression dès la fin des tests (section E). |
| PQ-13 | Noms des variables | Netlify : `API_PROXY_SIGNING_SECRET` ; Render : `NETLIFY_PROXY_SIGNING_SECRET` ; L06 v2 §4.2 utilise `API_PROXY_SIGNING_SECRET` des deux côtés. Cohérent **dans** le prototype, pas avec L06. | Aligner le nom en phase 1 (Architecte, Backend). Non modifié ici. |
| PQ-14 | `app.js` (noms `__Host-…` codés en dur) | En local (`APP_ENV=local`), les cookies s'appellent `sessionid` et `csrftoken` : la page donnerait de faux échecs. | Préciser dans le README que la page ne sert qu'une fois déployée. |
| PQ-15 | `SESSION_COOKIE_AGE` = 30 min | Les contrôles manuels faits plus de 30 min après « Lancer tous les tests » donneraient de faux échecs (session expirée). | Relancer les tests juste avant chaque série de contrôles manuels (grille, section C). |
| PQ-16 | `/api/proto/health` | Renvoie l'heure et l'ancienneté du processus, alors que `contrats-api.md` §3.1 ne renvoie que `status`. Normal pour mesurer le réveil. | Ne pas reprendre en phase 1. |
| PQ-17 | V-04 | L'attendu suppose qu'aucun rôle ne peut créer dans `public` (comportement de PostgreSQL 15 et plus) ; Neon pourrait avoir modifié ce réglage [Non vérifié]. | Si V-04 est **accepté**, noter le fait : ce n'est pas bloquant pour le prototype, mais le script d'amorçage de la phase 1 devra faire `REVOKE CREATE ON SCHEMA public FROM PUBLIC`. |

### 2.4 Cohérence des noms et des chemins (frontend ↔ backend)

| Élément | `public/app.js` | `backend` (`urls.py`, `views.py`, `settings.py`) | Cohérent |
|---|---|---|---|
| Préfixe du proxy | `/api/proto` | `api/proto/…` ; règle `netlify.toml` `/api/proto/*` → `…/api/proto/:splat` | Oui |
| Chemins | `/health`, `/csrf`, `/login`, `/me`, `/write`, `/request-info`, `/db-check` | les mêmes, plus `/logout` (non appelé, PQ-04) et `/healthz` (hors proxy) | Oui |
| Cookies | `__Host-csrftoken`, `__Host-sessionid` | `CSRF_COOKIE_NAME`, `SESSION_COOKIE_NAME` hors local | Oui (déployé seulement, PQ-14) |
| En-tête CSRF | `X-CSRFToken` | `CSRF_HEADER_NAME = "HTTP_X_CSRFTOKEN"` | Oui |
| Champ de `/me` | `sessionValid` | `sessionValid` (+ `sessionCookieReceived`, `csrfCookieReceived`, `requestSecure`) | Oui |
| Champ de `/request-info` | `xNfSignValid` | `xNfSignValid` | Oui |
| Champ de `/db-check` | `createTable` = `REFUSED_AS_EXPECTED` / `UNEXPECTED_SUCCESS` | mêmes valeurs (+ `OTHER_ERROR`, affiché « À vérifier ») | Oui |
| Corps envoyés | `/login` `{username}`, `/write` `{note}` | ignorés par le serveur ; `Content-Type: application/json` accepté | Oui |
| Variable de signature | `signed = "API_PROXY_SIGNING_SECRET"` (Netlify) | `NETLIFY_PROXY_SIGNING_SECRET` (Render), même valeur | Oui dans le prototype (PQ-13 pour L06) |

**Aucune incohérence de nom entre le frontend et le backend : je n'ai rien corrigé dans `prototype/`.**

---

## 3. Règle de décision : quand peut-on écrire « RB-17 levé » ?

RB-17 est **levé** si et seulement si **toutes** les conditions suivantes sont remplies et notées dans la grille, le **même jour**, sur le **déploiement de production** du site de test :

1. Tests 2, 3, 4, 5, 6 et 9 de la page « ✔ Réussi » sur **un navigateur d'ordinateur** (Chrome ou Edge) **et** sur **un téléphone** (Safari sur iPhone **ou**, à défaut, Chrome sur Android ; idéalement les deux).
2. `/me` indique `sessionCookieReceived = true`, `sessionValid = true` et `requestSecure = true` (visible dans le détail du test 4).
3. Contrôles manuels 6-11 à 6-13 : **deux** `Set-Cookie` sur la réponse de `login` ; attributs du cookie de session (`HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, `Domain` = l'adresse exacte du site, sans point devant) ; attributs du cookie CSRF (`Secure`, `SameSite=Strict`, non `HttpOnly`) ; noms `__Host-…` intacts.
4. Déconnexion (6-18) : après `logout`, le cookie de session a disparu et `/me` dit `sessionValid = false` (dès que PQ-04 est corrigé).
5. Le 403 du test 6 est une réponse **HTML** de Django, pas le JSON de signature (6-14).
6. Cache : test à deux navigateurs réussi (6-17).
7. SameSite=Strict (6-16) : un lien depuis un autre site vers `/api/proto/me` donne `sessionCookieReceived = false`, et l'adresse tapée directement donne `true`.

**Échec de RB-17** (arrêt et retour vers toi, L07) : cookie CSRF absent au test 2, cookie de session **lisible** au test 3, `sessionValid = false` au test 4, un attribut perdu ou modifié, un seul `Set-Cookie` sur la connexion, ou le test 6 qui **accepte** l'écriture sans jeton.
**Non concluant** (on corrige un réglage et on relance, ce n'est pas un échec) : 403 HTML au test 3 (`CSRF_TRUSTED_ORIGINS`, PQ-09), 403 JSON au test 1 (secret ou contexte), 404 au test 1 (`API_ORIGIN`), session expirée (PQ-15).

---

## 4. Grille de résultats à remplir par le propriétaire

Elle suit **l'ordre des étapes de `prototype/GUIDE-PHASE0.md`** : chaque section porte le numéro de l'étape du guide. Remplis-la au fur et à mesure, puis envoie-la à l'orchestrateur avec le rapport copié de la page (étape 6, point E).

**Règles** : réponds par **oui / non / ?** ; dans « Remarque », seulement un code (`403`, `504`…), une durée, un nom de cookie ou d'en-tête, ou la ligne `ERROR: …` d'un message SQL. **Jamais** : une valeur de cookie, un jeton, un mot de passe, une chaîne de connexion, une adresse IP, l'hôte Neon (`….neon.tech`). Les adresses `…netlify.app` et `…onrender.com` du prototype ne sont pas secrètes, mais rien ne t'oblige à les écrire.

Date des tests : ………… Navigateur d'ordinateur (nom et version) : ………… Téléphone(s) : …………

### Étape 1 du guide — Comptes

| # | Vérification | Attendu | Obtenu | Remarque |
|---|---|---|---|---|
| 1-01 | Comptes GitHub, Neon, Render, Netlify créés, offre gratuite | oui | | |
| 1-02 | MFA activé sur les quatre (le second facteur est demandé à la reconnexion) et sur la messagerie de récupération | oui | | |
| 1-03 | Aucune carte bancaire saisie nulle part | oui | | |

### Étape 2 du guide — Code sur GitHub

| # | Vérification | Attendu | Obtenu | Remarque |
|---|---|---|---|---|
| 2-01 | Dépôt `RaynoxPlanning` **privé** | oui | | |
| 2-02 | Aucun fichier `.env` ni secret poussé | oui | | |

### Étape 3 du guide — Neon (scripts 01 à 03 ; un bloc V-xx à la fois)

| # | Vérification | Attendu (avec les corrections PQ-01, PQ-02) | Obtenu | Remarque (`ERROR: …` seulement) |
|---|---|---|---|---|
| 3-01 | Projet `raynox-proto` en région **Frankfurt** | oui | | |
| 3-02 | 01 bloc 0 : version | `version_num` ≥ 160000 | | |
| 3-03 | 01 blocs 1 à 5 | 4 rôles ; tous `false` sauf `peut_se_connecter` ; limites 3, 10, 3, 2 | | si `PASSWORD NULL` refusé : message |
| 3-04 | 01 bloc 3 `GRANT … WITH INHERIT FALSE, SET TRUE` | accepté | | |
| 3-05 | 02 en entier (`btree_gist` par `raynox_owner`, tables, vue) | aucune erreur | | rôle qui a installé `btree_gist` : … |
| V-01 | Rôle du SQL Editor | nom noté ; `membre_neon_superuser` = true ; `vrai_superutilisateur` = false | | nom : … |
| V-02 | Droits de `raynox_app` : ajouter `SET ROLE raynox_app;` **avant** la requête, `RESET ROLE;` après | exactement 2 lignes : `proto_audit` INSERT, SELECT ; `proto_shift` DELETE, INSERT, SELECT, UPDATE | | Sans `SET ROLE` : 0 ligne probable, ce n'est **pas** un échec (PQ-01) |
| V-03 | `CREATE TABLE raynox_proto.interdit` par `raynox_app` | `ERROR: permission denied for schema raynox_proto` | | |
| V-04 | `CREATE TABLE public.interdit` par `raynox_app` | `ERROR: permission denied for schema public` | | si accepté : noter (PQ-17) |
| V-05 | `CREATE SCHEMA interdit` par `raynox_app` | `ERROR: permission denied for database …` | | |
| V-06 | Journal : `INSERT` / `UPDATE` / `DELETE` par `raynox_app` | accepté / refusé / refusé | | |
| V-07 | a : 1 ligne et `local_range` affichée ; b : refus d'exclusion ; c : accepté ; d : accepté ; e : 1er accepté, 2e refus d'exclusion | comme indiqué | | |
| V-08 | `rolconfig` | `search_path=raynox_proto` pour les 4 ; délais 10 s et 30 s pour `raynox_app` | | |
| V-09 | `rolconnlimit` | app 10 ; backup 2 ; owner 3 ; readonly 3 | | |
| V-10 | `raynox_readonly` : vue lisible ; table refusée | oui / `ERROR: permission denied for table proto_shift` | | |
| V-11 | `raynox_backup` : lecture acceptée ; `INSERT` refusé | oui / `ERROR: permission denied for table proto_audit` | | |
| V-12 | Transaction du SQL Editor. Étape 1 : ajouter un comptage des lignes `PROTO.ROLLBACK_TEST` **avant** `ROLLBACK`. Étape 2 : faire le comptage après `SET ROLE raynox_backup;`. Étape 3 : regarder l'onglet du premier `INSERT` | 1 ; puis 0 ; puis 0 avec « INSERT 0 1 » visible | | sinon : « non concluant » (PQ-02) |
| 3-06 | Point 7 du guide (facultatif) : **Reset password** proposé pour `raynox_app` | ? | | si non : test n° 8 sauté, ou solution `psql` |

### Étape 4 du guide — Render

| # | Vérification | Attendu | Obtenu | Remarque |
|---|---|---|---|---|
| 4-01 | Service créé en offre **Free**, région **Frankfurt** | oui | | |
| 4-02 | Déploiement « Live » avec la sonde `/healthz` (PQ-11) | oui | | si échec : premières lignes d'erreur des Logs, sans secret |
| 4-03 | Point 7 : `https://<service>.onrender.com/healthz` | `ok`, rien d'autre | | |
| 4-04 | Point 7 : `https://<service>.onrender.com/api/proto/health` (P-02) | **403** | | |
| 4-05 | `…/healthz/` (barre finale) et `…/api/proto/me`, en direct | **403** et **403** | | |
| 4-06 | `DJANGO_DEBUG` **absent** des variables | oui | | |

### Étape 5 du guide — Netlify

| # | Vérification | Attendu | Obtenu | Remarque |
|---|---|---|---|---|
| 5-01 | Point 4 : ligne « Prototype : proxy /api/proto/* -> … (contexte : production) » dans le journal de build | oui | | |
| 5-02 | `API_PROXY_SIGNING_SECRET` (Production) avec « Contains secret values » coché | oui | | ne jamais écrire la valeur |
| 5-03 | Point 7 : sur Render, `CSRF_TRUSTED_ORIGINS` et `EXPECTED_SITE_URL` = l'adresse **exacte** du site, puis redéploiement (PQ-08, PQ-09) | oui | | |

### Étape 6 du guide — Tests

**6.A — Page de tests** (sur l'ordinateur, puis sur le téléphone pour les tests 2 à 6 et 9)

| # | Test | Attendu | Ordinateur | Téléphone | Remarque |
|---|---|---|---|---|---|
| 6-01 | 1. Réveil | ✔ | | — | voir aussi 6-20 |
| 6-02 | 2. Cookie CSRF | ✔ | | | |
| 6-03 | 3. Connexion factice | ✔ | | | si 403 : voir PQ-09, pas forcément un échec de RB-17 |
| 6-04 | 4. Session renvoyée | ✔ ; dans le détail : `sessionCookieReceived`, `sessionValid`, `requestSecure` = true | | | |
| 6-05 | 5. Écriture avec jeton | ✔ | | | |
| 6-06 | 6. Écriture sans jeton | ✔ (403) | | | |
| 6-07 | 7. En-têtes vus par Django | ✔ (`xNfSignValid` = true) | | — | noms d'en-têtes surprenants : … |
| 6-08 | 8. Droits de la base | ✔, **ou** « ? » si le point 7 de l'étape 3 a été sauté (PQ-06) | | — | |
| 6-09 | 9. Pas de cache | ✔ | | | |
| 6-10 | Bilan affiché par la page | 0 échec | | | |

**6.B — Cookies dans le navigateur** (relancer les tests juste avant : la session dure 30 min, PQ-15)

| # | Vérification | Attendu | Obtenu | Remarque |
|---|---|---|---|---|
| 6-11 | Point 5 : `__Host-sessionid` : HttpOnly / Secure / SameSite / Path / Domain | ✓ / ✓ / `Strict` / `/` / l'adresse du site **sans point devant** | | |
| 6-12 | Point 5 : `__Host-csrftoken` : HttpOnly / Secure / SameSite / Path | **vide** / ✓ / `Strict` / `/` | | |
| 6-13 | Point 6 : nombre de lignes `set-cookie` sur la réponse de `login` | **2** | | |
| 6-14 | Onglet Network, requête `write` refusée (test 6) → Response Headers → `content-type` (PQ-07) | `text/html…` (page CSRF de Django), **pas** `application/json` | | |
| 6-15 | Point 7 : appel direct à Render | **403** (déjà vu en 4-04) | | |

**Contrôles ajoutés par QA** (non décrits dans le guide ; environ 5 minutes)

| # | Vérification | Attendu | Obtenu | Remarque |
|---|---|---|---|---|
| 6-16 | **SameSite=Strict (P-01e)** : envoie-toi un e-mail contenant le lien `https://<site>/api/proto/me`, clique dessus depuis ta messagerie (dans le **même** navigateur, juste après les tests) ; puis tape la même adresse dans la barre d'adresse | 1er : `sessionCookieReceived` false ; 2e : true | | |
| 6-17 | **Cache entre deux personnes (P-06)** : navigateur A juste après « Lancer tous les tests », navigateur B en fenêtre privée jamais connecté ; ouvre `https://<site>/api/proto/me` dans A puis dans B, à moins de 10 s d'intervalle | A : `sessionValid` true ; B : false | | |
| 6-18 | **Déconnexion (P-01d)**, quand la page aura un test 10 (PQ-04) | cookie de session supprimé ; `sessionValid` false | | |
| 6-19 | **Téléphone (P-01f)** : colonne « Téléphone » de 6.A remplie | tests 2 à 6 et 9 ✔ | | Safari iPhone, Chrome Android, ou les deux : … |

**6.C — Réveil (P-04)**

| # | Vérification | Attendu | Obtenu | Remarque |
|---|---|---|---|---|
| 6-20 | Après **20 min** sans visite : durée du test 1, codes intermédiaires, `coldStartLikely` | test ✔ ; durée et codes notés | | durée : … s ; codes : … ; `coldStartLikely` : … |

**6.D — P-03 bis** (facultatif selon le guide ; **recommandé** par QA, car il prouve qu'une preview ne joint pas la production, RB-08)

| # | Vérification | Attendu | Obtenu | Remarque |
|---|---|---|---|---|
| 6-21 | Secret de signature **différent** pour Deploy Previews | oui | | |
| 6-22 | Preview dirigée vers l'API de production : test 1 | **403** | | si 200 : le signaler (RB-08 touché) |

**6.E — Rapport**

| # | Vérification | Attendu | Obtenu |
|---|---|---|---|
| 6-23 | Rapport relu ligne par ligne : aucun cookie, jeton, IP, `postgresql://`, hôte Neon | oui | |
| 6-24 | Tests automatiques `proto/tests.py` exécutés une fois (PQ-10) | tous verts, ou « non fait » | |

### Étape 8 du guide — Tout jeter

| # | Vérification | Attendu | Obtenu |
|---|---|---|---|
| 8-01 | Point 1 : `04-nettoyage.sql`, contrôle final, puis projet Neon supprimé | 0 et 0 ; supprimé | |
| 8-02 | Point 2 : service Render supprimé | oui | |
| 8-03 | Point 3 : site Netlify supprimé ; aucune variable du prototype au niveau de l'équipe | oui | |
| 8-04 | Point 4 : entrées du gestionnaire supprimées (secrets de signature, mot de passe de `raynox_app`, secret de preview) | oui | |
| 8-05 | Point 5 : accès de Netlify et Render à GitHub revus (révoqués si la phase 1 ne commence pas tout de suite) | oui | |
| 8-06 | Fait dans la journée qui suit les tests | oui | |

---

## 5. Questions pour l'orchestrateur

1. PQ-01, PQ-02 : corrections des scripts SQL par la BDD **avant** l'exécution par le propriétaire (sinon V-02 et V-12 risquent de mal conclure).
2. PQ-04, PQ-07 : ajout du test de déconnexion et vérification du type de 403 par l'Architecte avant l'exécution (sinon 6-18 reste vide et RB-17 ne peut pas être déclaré levé selon le §3, point 4).
3. PQ-05 : comparaisons d'en-têtes d'IP côté Backend, ou report de P-08 en phase 1.
4. L07 : écrire « fiche L09 §5.3, hors P-05 et P-09 », et adopter la règle de décision du §3.
5. `GUIDE-PHASE0.md` : à l'étape 6, renvoyer à la grille du §4 et ajouter les contrôles 6-14 et 6-16 à 6-19 (ou renvoyer à la grille pour ces cinq lignes) ; à l'étape 3, signaler les deux corrections de V-02 et V-12 tant que la BDD ne les a pas intégrées aux scripts.
6. Le dossier `prototype/` reste-t-il dans le dépôt après la phase 0 (archivé, non utilisé) ou est-il supprimé ? « Jeté » (L07) ne le précise pas ; le guide (étape 8, point 6) propose une pull request de retrait.
