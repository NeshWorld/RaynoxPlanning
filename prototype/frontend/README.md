# Prototype RaynoxPlanning — phase 0 — partie Netlify

> **Projet jetable**, données **fictives**. Il sert uniquement à vérifier, avant d'écrire l'application, que le proxy signé de Netlify fonctionne avec l'API Django de Render : cookies, CSRF, signature, absence de cache, droits de la base. Il sera **supprimé** après les tests, et **tous ses secrets seront régénérés** (L07, phase 0).

Responsable : Agent 1 (Architecte). Partie API : Agent 3 (Backend), dans un autre dossier. Rien n'est mis en ligne sans ton accord (D-006, D-024).

## 1. Contenu du dossier

| Fichier | Rôle |
|---|---|
| `netlify.toml` | Proxy **signé** `/api/proto/*` → API Render ; en-têtes de sécurité de la page |
| `build.sh` | Commande de build : remplace le marqueur de la cible par `API_ORIGIN`, puis vérifie le résultat |
| `public/index.html`, `public/app.js`, `public/app.css` | Page « Tests du prototype RaynoxPlanning » : bouton « Lancer tous les tests », tableau ✔ / ✘, bouton « Copier le rapport » |

Aucune ressource externe, aucune bibliothèque, rien à installer.

## 2. Variables à définir dans Netlify (noms seulement)

Dans Netlify : **Project configuration → Environment variables**. Saisis les valeurs **toi-même** dans l'interface, **jamais** dans une conversation, un fichier ou une capture.

| Nom | Secret ? | Valeur par contexte | Rôle |
|---|---|---|---|
| `API_ORIGIN` | Non | **Production** : l'adresse de l'API Render du prototype, de la forme `https://nom-du-service.onrender.com` (sans `/` final). **Deploy Previews** : voir le test P-03 bis (§5) | Cible du proxy, insérée au build |
| `API_PROXY_SIGNING_SECRET` | **Oui** : cocher « Contains secret values » | **Une valeur différente par contexte** (Production, Deploy Previews). Chaîne aléatoire longue, générée par ton gestionnaire de mots de passe | Netlify signe chaque requête proxyfiée avec ce secret (en-tête `x-nf-sign`) |

Côté **Render** (partie Backend) : la variable `NETLIFY_PROXY_SIGNING_SECRET` reçoit **la même valeur** que `API_PROXY_SIGNING_SECRET` du contexte **Production** de Netlify, et **seulement** celle-là.

> Sur le forfait gratuit, Netlify ne permet pas de restreindre une variable à l'exécution seule : le secret est aussi lisible pendant le build. Ce dossier n'installe aucune dépendance, donc aucun code tiers ne s'exécute au build (revue Architecte A-10).

## 3. Étapes

Prérequis : comptes Netlify, Render, Neon et GitHub créés par toi, **MFA activé**, **aucune carte bancaire** (L10, procédure E-00). L'API du prototype est déjà déployée sur Render par le Backend, avec le chemin `/healthz` pour les sondes de Render.

1. Dans Netlify : **Add new project → Import an existing project**, choisis le dépôt GitHub privé.
2. **Base directory** : `prototype/frontend`. Laisse Netlify lire `netlify.toml` : commande `sh ./build.sh`, dossier publié `public`.
3. Définis les deux variables du §2 pour le contexte **Production**.
4. Lance le déploiement. Le journal de build doit afficher `Prototype : proxy /api/proto/* -> https://…onrender.com/api/proto/ (contexte : production)`. **Si le build échoue**, le message dit quelle variable manque. C'est voulu : le site n'est jamais publié sans cible valide.
5. Ouvre l'adresse du site (`https://…netlify.app`) et clique sur **« Lancer tous les tests »**. Le premier test peut durer jusqu'à 2 minutes (réveil de Render).
6. Fais les **vérifications manuelles** affichées sous le tableau : attributs des cookies, deux `Set-Cookie`, accès direct à Render (403 attendu).
7. Clique sur **« Copier le rapport »**, relis-le (il ne doit contenir aucune longue suite de caractères ressemblant à un secret), puis transmets-le à l'orchestrateur avec tes constats manuels.
8. Pour P-04 (réveil réel) : laisse le site **20 minutes** sans l'utiliser, puis relance les tests et note la durée et les codes intermédiaires du test n° 1.
9. Fais le test **P-03 bis** (§5).
10. À la fin de la phase 0 : **supprime** le site Netlify et le service Render du prototype, et **régénère** tous les secrets utilisés (L07).

## 4. Ce que vérifie chaque test de la page

| # | Test | Chemin | Réussite | Ce que cela prouve |
|---|---|---|---|---|
| 1 | Réveil | `GET /api/proto/health`, avec réessais pendant 2 min (1, 2, 4, 8 s puis toutes les 10 s) | 200 | Durée du réveil, codes du proxy pendant l'attente (P-04) ; signature acceptée |
| 2 | Cookie CSRF | `GET /api/proto/csrf` | 2xx et cookie `__Host-csrftoken` lisible | Un `Set-Cookie` traverse le proxy (P-01a) |
| 3 | Connexion factice | `POST /api/proto/login` avec `X-CSRFToken` | 2xx ; cookie de session **non** lisible par la page | Cookie de session posé, `HttpOnly` (P-01a, P-01b partiel) |
| 4 | Session renvoyée | `GET /api/proto/me` | 2xx, `sessionValid = true` | **RB-17** : le cookie revient à l'API (P-01c) |
| 5 | Écriture avec CSRF | `POST /api/proto/write` avec `X-CSRFToken` | 2xx | CSRF : cas légitime accepté (P-07) |
| 6 | Écriture sans CSRF | `POST /api/proto/write` sans en-tête | **403 avec le code `CSRF_FAILED`**. `SIGNATURE_INVALID` = échec « le proxy ne signe pas » ; 403 sans code = « à vérifier » | CSRF : cas frauduleux refusé (P-07) |
| 7 | En-têtes vus par Django | `GET /api/proto/request-info` | `xNfSignValid = true` | Signature vérifiée, contexte, en-têtes reçus (P-08) ; valeurs sensibles et IP **masquées** par la page |
| 8 | Droits de la base | `GET /api/proto/db-check` | `createTable = REFUSED_AS_EXPECTED` | **RB-10** : `raynox_app` ne peut pas créer de table |
| 9 | Déconnexion | `POST /api/proto/logout` avec `X-CSRFToken`, puis `GET /api/proto/me` | 2xx, puis `sessionValid = false` | P-01d (grille 6-18) |
| 10 | Pas de cache | Analyse de toutes les réponses | `Cache-Control` contient `no-store` ; ni `Age` ≠ 0, ni `Cache-Status` « hit » | RB-12 / P-06 (le test à deux comptes reste manuel) |

Si le test 2, 3 ou 4 échoue (cookies), **RB-17 n'est pas levé** : on s'arrête et on revient vers toi (L07, L09 §5.3). Le contournement par un jeton stocké en JavaScript est refusé.

## 5. Test P-03 bis : une preview ne peut pas joindre l'API de production

But : prouver que Netlify signe une preview avec le secret **de son contexte**, que l'API de production ne connaît pas [Hypothèse de l'Architecte, à vérifier ici].

1. Contexte **Deploy Previews** : `API_ORIGIN` = **la même adresse que la production** (configuration volontairement fausse) et `API_PROXY_SIGNING_SECRET` = une valeur **différente** de la production.
2. Ouvre une pull request qui touche ce dossier (par exemple une ligne de commentaire du README). Netlify construit une deploy preview, **privée par défaut** (connexion Netlify demandée).
3. Ouvre la preview et lance les tests. Résultat attendu : le **test n° 1 échoue avec 403** (« secret de signature différent… »). Si la preview obtient 200, l'hypothèse est fausse : le signaler, car cela change la protection RB-08.
4. Remets ensuite des valeurs propres au contexte Deploy Previews, ou supprime-les.

## 6. Contrat avec la partie Backend (`prototype/backend/`, relu le 2026-10-24)

La page a été alignée sur les réponses réelles du prototype Django (`proto/views.py`).

| Chemin | Réponse du Backend | Ce que la page vérifie |
|---|---|---|
| `/healthz` (Render seulement, hors proxy) | `ok`, sans signature, sans base (revue A-02) | — (sondes de Render) |
| `GET /api/proto/health` | 200 `{"status": "ok", "processUptimeSeconds", "coldStartLikely", …}` ; 403 sans signature valide | Code 200, durée, réessais |
| `GET /api/proto/csrf` | 200 + `Set-Cookie` du cookie CSRF (`__Host-csrftoken` en ligne) | Cookie lisible par la page |
| `POST /api/proto/login` | Connexion factice (aucun corps exigé) ; 200 + **deux** `Set-Cookie` (session et nouveau jeton CSRF) | 2xx ; cookie de session **non** lisible |
| `GET /api/proto/me` | 200 `{"sessionCookieReceived", "sessionValid", "csrfCookieReceived", "requestSecure"}` | `sessionValid = true` |
| `POST /api/proto/write` | 200 avec `X-CSRFToken` valide ; **403** sans (contrôle CSRF de Django) | 2xx puis 403 |
| `GET /api/proto/request-info` | 200 : noms des en-têtes reçus, quelques valeurs en liste blanche, `xNfSignPresent`, `xNfSignValid`, `clientIpFromNetlify`, `remoteAddr`, `cookieNames` | `xNfSignValid = true` ; **les adresses IP sont masquées par la page** avant affichage et rapport |
| `GET /api/proto/db-check` | Exige la session factice ; 200 `{"connected", "currentUser", "searchPath", "btreeGistInstalled", "createTable": "REFUSED_AS_EXPECTED", …}` | `createTable = REFUSED_AS_EXPECTED` |
| Toutes les réponses | `Cache-Control: private, no-store` (y compris les 403 de signature) | Test n° 10 |

`POST /api/proto/logout` (avec CSRF) est appelé par le test n° 9. Le refus d'une écriture sans jeton doit porter le code `CSRF_FAILED`, et un défaut de signature le code `SIGNATURE_INVALID` (ajouts du Backend demandés par la QA, `revues/prototype-qa.md`). Les vérifications manuelles 6-16 à 6-19 de la grille QA sont rappelées sur la page. Si un champ attendu manque, la page affiche « ? À vérifier » au lieu d'inventer un résultat.

## 7. Vérifications faites sur la documentation officielle (2026-10-24)

| Point | Source |
|---|---|
| `[[redirects]]` avec `status`, `force`, `signed` (nom d'une variable d'environnement) ; `[build]` (`publish`, `command`) ; substitution par `sed` dans la commande de build, valable pour `[[redirects]]` ; redirections de `netlify.toml` globales, non propres à un contexte | https://docs.netlify.com/build/configure-builds/file-based-configuration/ |
| Proxy 200 vers un service externe, `:splat`, délai de **26 s**, signature `x-nf-sign` (JWS HS256 avec `deploy_context`), proxy signé déclaré dans `netlify.toml` | https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/ (consultée le 2026-10-22 et le 2026-10-23) |
| Ordre des règles : première règle qui correspond, de haut en bas ; les règles de `_redirects` passent **avant** celles de `netlify.toml` (d'où l'absence de `_redirects` ici) | https://docs.netlify.com/manage/routing/redirects/overview/ |
| `[[headers]]` (`for`, `[headers.values]`) ; **ces en-têtes ne s'appliquent pas aux réponses proxyfiées** : Django doit envoyer lui-même `Cache-Control` et ses en-têtes | https://docs.netlify.com/manage/routing/headers/ |
| Deploy previews privées par défaut sur les forfaits à crédits | https://www.netlify.com/knowledge-base/how-to-password-protect-a-netlify-site-or-deploy-previews/ (consultée le 2026-10-22) |

**Non vérifié** : que Netlify lise `netlify.toml` dans le dossier de base (*base directory*) et applique les redirections **après** la substitution faite au build. La documentation de `sed` l'implique ; le journal de build et le test n° 1 le confirmeront. Le nom exact de l'en-tête de cache de Netlify (`Cache-Status` supposé) n'est pas vérifié non plus.

**Vérifié localement** (2026-10-24, sans installation, sur une copie dans un dossier temporaire) : `build.sh` échoue si `API_ORIGIN` est vide ou mal formée, remplace le marqueur avec une valeur fictive, échoue si on le relance (plus de marqueur) ; `netlify.toml` se lit sans erreur ; `app.js` passe le contrôle de syntaxe de Node. **La page n'a pas été affichée dans un navigateur** pendant la préparation.

## 8. Risques et précautions

1. **Le site de production du prototype est public** : n'importe qui connaissant l'adresse peut appeler la connexion factice. Données fictives seulement. Garde l'adresse pour toi et supprime le site dès la fin des tests.
2. **Secrets** : saisis seulement dans Netlify et Render ; une valeur par contexte ; jamais dans le dépôt, le rapport ou une capture. Le build ne les affiche jamais. À régénérer après le prototype.
3. **Rapport** : la page masque les adresses IP et tout champ dont le nom évoque un cookie, un jeton, une signature, une session ou un mot de passe. Relis quand même le rapport avant de le transmettre.
4. **Captures d'écran** : masque la colonne « Valeur » des cookies.
5. **Crédits Netlify** : 15 crédits par déploiement de production sur 300 par mois (L10). Les previews sont gratuites. Évite les redéploiements inutiles.
6. **Réveil** : un test n° 1 lent (jusqu'à environ 1 min) est normal ; un code 502 ou 504 pendant l'attente est une information à noter, pas un échec.
7. Ce dossier ne doit **jamais** devenir la base du vrai frontend (L07).
