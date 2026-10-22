# Rapport de fin de phase — Étape 2b — Agent 3 (Backend / API)

Dates : 2026-10-22 et 2026-10-23 (travail interrompu par une limite d'usage, puis repris). Phase : conception uniquement. Je n'ai écrit **aucun code applicatif**, je n'ai rien installé, je n'ai lancé aucune commande git et je n'ai écrit aucun secret. La seule exécution a été un petit script Python de vérification des calculs, placé dans le dossier temporaire de la session, **hors du projet**.

## 1. Travail effectué

- Lecture : cahier des charges ; cadrage (conventions, glossaire, D-001 à D-021) ; L01 v2 (§1 à §17) ; L03 en entier et rapport BDD ; L04 en entier ; L05 v2 (T-05 à T-07, T-17, T-18, T-23 à T-30, §4, §5, §6) ; L08 §4 à §6, §8.3 à §16 ; rapport Frontend §7 et §8 ; rapport Cyber 2a ; L11.
- Rédaction de **`contrats-api.md`** : conventions, catalogue de 41 codes d'erreur, authentification allauth headless, environ 50 endpoints du MVP (vue semaine, sauvegarde par lot, publication, Mon planning, absences, notes, recherche de renfort, administration, aperçu), réveil et proxy, couches serveur, contrats hors MVP esquissés.
- Rédaction de **`regles-metier.md`** : règles R-1 à R-9, codes d'alerte, **41 cas de test**, format des fichiers JSON communs.

## 2. Fichiers

| Fichier | Action |
|---|---|
| `docs/conception/contrats-api.md` | Créé |
| `docs/conception/regles-metier.md` | Créé |
| `docs/conception/rapports/etape2b-backend.md` | Créé (ce rapport) |

## 3. Décisions proposées (à valider)

1. **allauth headless, client `browser` seul**, monté sous `/api/auth/browser/v1/`. Le client `app` (jeton lisible par le JavaScript) est désactivé. Pas d'inscription publique. Les flux qui supposent un e-mail sont désactivés (D-019).
2. **Format d'erreur unique** `{ error: { code, message, details, requestId } }` pour `/api/v1`. Les endpoints allauth gardent leur propre format.
3. **Vue semaine en une requête**, avec projection stricte des champs : un champ non autorisé est **absent**, pas vide.
4. **Sauvegarde par lot** : `POST …/draft/save`, `expectedDraftVersion`, clé d'idempotence (`last_save_key`), refus du lot entier en cas d'erreur, réponse = vue complète recalculée ; **409 détaillé** = brouillon actuel complet + résumé de tes opérations refusées + créneaux disparus.
5. **Publication séparée de la sauvegarde** : elle publie le **dernier brouillon sauvegardé** (C6), avec une clé d'idempotence et la version attendue. Rejouer renvoie la même publication ; publier une version déjà publiée ne crée rien.
6. **Aperçu « Voir en tant que… » = état dans la session serveur du SUPER_ADMIN** (`POST`/`DELETE /admin/preview`), et non un paramètre par requête. Toute écriture est refusée par un middleware placé avant les routes (y compris allauth), expiration à 30 min côté serveur, en-tête `X-Raynox-Preview` sur chaque réponse, audit du début, de la fin et des refus.
7. **Réveil** : `GET /health` (sans base) et `GET /health/db` (`SELECT 1`), sans aucune donnée ; réessais avec temporisation pendant 90 s pour les lectures ; réessai des écritures seulement avec la **même** clé d'idempotence et seulement sur erreur « indisponible ».
8. **Pauses (DM-7)** : option A, **par jour, tous rayons confondus, arrondi à la minute inférieure**, calcul en entiers ; pause **non déduite** du temps affiché.
9. **Repos de 11 h** : une période de travail = la journée de travail du salarié (créneaux de même `workDate`, tous rayons) ; repos = début de la journée suivante − fin de la journée, en UTC ; alerte si strictement inférieur au seuil.
10. **Créneau pendant une absence** : neutralisé (affiché, alerte, non compté). **Écart au contrat (DM-8)** : non calculé les semaines d'absence ou de congés.
11. **Couches** `routes → services → policies / rules → repositories`, une transaction par écriture, audit dans la même transaction, refus journalisés à part.

## 4. Vérifications réalisées (2026-10-23)

| Fait | Source | Statut |
|---|---|---|
| allauth headless pour SPA ; clients `browser` (session et cookie, CSRF) et `app` (`X-Session-Token`) ; même domaine ou domaine parent commun exigé | https://docs.allauth.org/en/latest/headless/introduction.html ; https://codeberg.org/allauth/django-allauth/raw/branch/main/allauth/headless/spec/doc/description.md | [Vérifié] |
| `HEADLESS_CLIENTS`, `HEADLESS_ONLY`, `HEADLESS_TOKEN_STRATEGY`, `HEADLESS_SERVE_SPECIFICATION` et leurs valeurs par défaut | https://docs.allauth.org/en/latest/headless/configuration.html | [Vérifié] |
| Endpoints `/auth/login`, `/auth/session` (401, 410), `/auth/2fa/authenticate`, `/auth/reauthenticate`, `/account/password/change` ; 401 avec flows, 409, 410 | Spécification OpenAPI d'allauth (lien ci-dessus, `openapi.yaml`), lue sur 100 000 caractères sur 118 879 | [Vérifié] en partie |
| Envoi du jeton CSRF par `X-CSRFToken`, `ensure_csrf_cookie` pour une SPA | https://docs.djangoproject.com/en/5.2/howto/csrf/ | [Vérifié] |
| `CSRF_HEADER_NAME`, `CSRF_COOKIE_HTTPONLY = False`, `CSRF_COOKIE_SAMESITE = "Lax"`, `DATA_UPLOAD_MAX_MEMORY_SIZE = 2,5 Mo`, avertissement sur `SECURE_PROXY_SSL_HEADER` | https://docs.djangoproject.com/en/5.2/ref/settings/ | [Vérifié] ; valeurs `SESSION_COOKIE_*` [Non vérifiées] (partie de la page non lue) |
| Ninja : CSRF désactivé par défaut, activé automatiquement avec l'authentification par cookie | https://django-ninja.dev/reference/csrf/ | **Vu via les résultats de recherche** : la page a renvoyé 404 à l'outil. Déjà lue par l'Architecte (L01 §3.1). |
| Changements d'heure 2026 : **29 mars** et **25 octobre** ; 2027 : 28 mars et 31 octobre ; durées 540 / 420 min ; heures 02:00–02:59 non uniques | Calcul Python `zoneinfo` (base IANA) | [Vérifié par calcul] |
| 2026 a 53 semaines ISO (W53 = 28 déc. 2026 → 3 janv. 2027) ; 2027-W53 n'existe pas | Calcul Python | [Vérifié par calcul] |
| Valeurs des 41 cas de test | Implémentation de référence jetable, hors du projet | [Vérifié par calcul] |
| 3 min par heure = 5 %, pause rémunérée d'une convention collective du commerce alimentaire | Recherche interrompue | **[Non vérifié]** |
| Code exact renvoyé par Netlify quand le proxy coupe à 26 s ; en-tête de l'IP client ; transit de `Set-Cookie` | — | [Non vérifié] : prototype L01 §17 |
| Montage d'allauth sous `/api/auth/` ; `allauth.usersessions` ; fonction de « réauthentification récente » ; limitation de débit via le cache | — | [Hypothèse] : à confirmer à l'installation |

## 5. Risques identifiés

| Risque | Mesure |
|---|---|
| Écriture rejouée après une coupure du proxy à 26 s (doublon) | Clés d'idempotence sur toutes les créations, la sauvegarde et la publication ; `PUT` / `DELETE` idempotents ; verrouillage optimiste sur les `PATCH` |
| Écart entre les calculs Python et TypeScript (nuits de changement d'heure surtout) | Calcul en entiers, cas de test communs, y compris pour le changement d'heure |
| Fuite par la réponse de la vue semaine (contrat, brouillon d'un autre rayon) | Projection par la policy ; tests sur le **corps brut** (L04 §6) |
| Endpoints allauth qui supposent un e-mail restés actifs | Désactivation par configuration, puis refus en 404 par un middleware ; test |
| Aperçu oublié ou contourné | État serveur, refus global des écritures, expiration côté serveur |
| Interblocage lors d'un transfert entre deux rayons | Verrous pris dans l'ordre des identifiants |
| Réponse perdue lors d'une réinitialisation de mot de passe | Non rejouable par conception ; relancer est sans danger |
| Deux formats d'erreur (le nôtre et celui d'allauth) | Module `authClient` séparé dans le frontend |

## 6. Questions non résolues (pour le propriétaire)

1. **DM-7** : pause par jour arrondie à la minute inférieure (option A) ? Non déduite du temps affiché ? Quelle convention collective s'applique ?
2. **DM-8** : écart au contrat non calculé les semaines d'absence ou de congés ? Jours fériés non travaillés ?
3. **DM-6** : refus d'un chevauchement dans un même rayon, alerte entre deux rayons ?
4. **DM-10** : pas d'« Écraser » dans le MVP ?
5. Refuser les heures 02:00–02:59 les nuits de changement d'heure ?
6. Créneau passant minuit compté entièrement sur son jour de début ?
7. Créneau pendant une absence : neutralisé ?
8. Changement du rayon d'un créneau (`transfer`) dès le MVP ?
9. Le salarié voit-il son écart au contrat et ses alertes de repos ? Les notes des journées de renfort ?
10. Tolérance de l'écart au contrat ; sous-contrat = alerte ou information ?
11. Absence ajoutée après une publication : visible des collègues tout de suite ?

## 7. Désaccords et écarts avec les autres livrables

| Livrable | Point | Ma position |
|---|---|---|
| **L03 §9** | Pas de table générique d'idempotence | J'en demande une (`api_idempotency`, purge à 24 h). Sans elle, rejouer la déclaration d'une absence donne un 422 `ABSENCE_OVERLAP` incompréhensible. |
| **L03** | Colonnes manquantes | `app_user.must_change_password` ; `planning_publication.notes_snapshot` ; index des sessions par utilisateur ; selon DM-7 / DM-8, `business_setting.break_rule` et `contract_tolerance_minutes`. |
| **L03 §6.2 / L08 §15.3** | « Publier » = sauvegarde + publication en une transaction | Deux requêtes (sauvegarde, puis publication du dernier brouillon sauvegardé), un seul bouton pour l'utilisateur. Conforme à C6 et à la mission. |
| **L04 §1.5 / N-02, N-03** | Notes rattachées au planning (publiées ou brouillon) | L03 ne versionne pas les notes. Je propose une copie des notes dans la publication (`notes_snapshot`). |
| **L04 C10 / Q-09** | Absences visibles en Lecture « pour les semaines publiées » | Appliqué tel quel, mais une absence ajoutée après la publication devient visible tout de suite : léger écart avec l'esprit de D-009, à trancher. |
| **L05 T-05 point 1** | Cible d'aperçu en « paramètre de lecture » | État serveur dans la session du SUPER_ADMIN, plus sûr ; toutes les autres exigences de T-05 sont respectées. À valider par Cyber. |
| **L08 §15.3** | 409 avec les créneaux touchés « de part et d'autre » | Le serveur fournit le brouillon actuel et le résumé de tes opérations ; « les modifications de l'autre » sont déduites par l'interface. |
| **L08 §15.4** | Types d'absence avec niveau de sensibilité | Abandonné (D-012), comme l'a déjà dit la BDD. |
| **L01** | Aucun désaccord de fond | Précision : l'ordre exact des contrôles est donné dans `contrats-api.md` §1.6 et §5.2. |
