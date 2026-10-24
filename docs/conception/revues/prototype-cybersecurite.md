# Revue de sécurité — Prototype de la phase 0 — Agent 5 (Cybersécurité)

| Champ | Valeur |
|---|---|
| Relecteur | Agent 5 — Cybersécurité |
| Date | 2026-10-24 |
| Fichiers relus | `prototype/backend/` (settings, middleware, vues, URL, tests, `.env.example`, `.gitignore`, `render.yaml`, `requirements.txt`, README) ; `prototype/frontend/` (`netlify.toml`, `build.sh`, `public/app.js`, `index.html`, README) ; `prototype/db/` (scripts 01 à 04, README) |
| Méthode | Lecture du code et recherche de motifs de secrets. Aucune exécution, aucun déploiement, aucun accès aux services. |
| Verdict | **Déployable**, une fois la correction C-1 faite (appliquée) et sous les **conditions de déploiement** du §3. Aucun constat de gravité élevée. |

---

## 1. Points vérifiés (conformes)

| Exigence | Constat |
|---|---|
| **Aucun secret dans les fichiers** | Aucun mot de passe, aucune chaîne de connexion réelle, aucune clé. `.env.example` ne contient que `CHANGE_ME` et `exemple.invalid`. `.env` et `.env.*` sont ignorés par Git. `render.yaml` : `sync: false` pour les secrets, et `generateValue` pour `DJANGO_SECRET_KEY`, donc personne ne voit cette valeur. Les tests génèrent un secret aléatoire (`secrets.token_urlsafe(48)`). |
| **`x-nf-sign`** | Algorithme **imposé** (`algorithms=["HS256"]`) ; `iss = netlify` ; `exp` et `iss` obligatoires ; aucune tolérance de délai (`leeway=0`) ; `deploy_context` comparé à la valeur attendue ; refus si le secret manque ou fait moins de 32 caractères ; jeton de plus de 4 Ko refusé ; toute exception → refus (jamais de 500) ; **un seul corps 403** pour toutes les causes ; le jeton n'est jamais journalisé. |
| Exemption | **Seul `GET /healthz`**, chemin exact, sans paramètre (`APPEND_SLASH=False`, donc `/healthz/` reste en 403). Contournement de développement limité à `APP_ENV=local` **et** `DEBUG` **et** secret absent. |
| Ordre des middlewares | `NoStoreMiddleware` enveloppe tout (les 403 de signature portent aussi `no-store`), puis la signature, **avant** `SecurityMiddleware` : `X-Forwarded-Proto` n'est lu qu'après vérification. |
| **Cookies** | Hors local : `__Host-sessionid` et `__Host-csrftoken`, `Secure`, `Path=/`, sans `Domain`, `SameSite=Strict` ; session `HttpOnly` ; cookie CSRF lisible par le JavaScript (normal, recommandation de Django). Le préfixe n'est retiré qu'en local. |
| **CSRF** | `CsrfViewMiddleware` actif ; aucune vue `csrf_exempt` ; connexion, déconnexion et écriture en `POST` ; jeton envoyé dans `X-CSRFToken` ; `CSRF_TRUSTED_ORIGINS` sans joker (refus au démarrage) ; rotation du jeton et de la session à la connexion. |
| **`no-store`** | Sur **toutes** les réponses de l'API, `ETag` et `Last-Modified` retirés. Le commentaire de `netlify.toml` rappelle à juste titre que Netlify n'applique pas ses en-têtes aux réponses proxyfiées. |
| **`request-info`** | Renvoie les **noms** des en-têtes et des cookies. Il ne renvoie les **valeurs** que d'une liste blanche (`Host`, `Origin`, `X-Forwarded-Proto`, `X-Forwarded-For`, `X-NF-Client-Connection-IP`) et de `REMOTE_ADDR`. Jamais la valeur de `Cookie` ni de `x-nf-sign`, ce que le test `test_request_info_never_returns_secret_values` vérifie. Les IP affichées sont celles **de l'appelant lui-même**. |
| **`db-check`** | Exige la session factice ; ne renvoie jamais `DATABASE_URL` ni de message d'erreur complet (code SQLSTATE seulement) ; le `CREATE TABLE` de test est toujours annulé. |
| **Rapport copiable** (`app.js`) | Masque les clés « sensibles » (cookie, sign, token, secret, session, csrf…) et les adresses IPv4 et IPv6 ; aucune valeur de cookie ni de jeton n'est affichée ; pas d'`innerHTML` ni d'`eval`. Le rapport demande de le relire avant de le transmettre. |
| **`DEBUG`** | Démarrage refusé si `DJANGO_DEBUG=1` hors `APP_ENV=local` ; `APP_ENV` limité à `local` ou `prototype` ; `DJANGO_SECRET_KEY` obligatoire hors local. |
| Page Netlify | CSP stricte (`default-src 'none'`, `script-src 'self'`, `frame-ancestors 'none'`), HSTS, `nosniff`, `no-referrer`, `X-Frame-Options`, COOP, `Permissions-Policy`, `no-store`. `build.sh` vérifie le format d'`API_ORIGIN` (ce qui empêche une injection dans `sed`) et n'affiche jamais le secret. |
| **Rôles SQL** | `PASSWORD NULL` pour les quatre rôles, aucun mot de passe dans les fichiers ; `NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS` ; `CONNECTION LIMIT` ; `statement_timeout` ; `REVOKE ALL ON SCHEMA … FROM PUBLIC`. Le README interdit de taper un mot de passe dans l'éditeur SQL, dont l'historique est conservé. Le script 04 supprime tout. |
| Dépendances | Versions **exactes** épinglées, aucune publiée dans les 7 derniers jours (prudence face aux paquets piégés). Pas de frontend npm : aucun risque de dépendance compromise au build. |

---

## 2. Constats

| # | Gravité | Fichier | Constat | Correction |
|---|---|---|---|---|
| **C-1** | Moyenne (**corrigé**) | `backend/proto_project/settings.py` | `CSRF_TRUSTED_ORIGINS` refusait les jokers, mais **pas `ALLOWED_HOSTS`**. Une valeur `*` ou `.onrender.com` saisie par erreur dans Render aurait été acceptée (RB-18). | **Corrigé directement** : démarrage refusé si un hôte contient `*` ou commence par `.`. Syntaxe vérifiée, code non exécuté. Le Backend peut ajouter le test correspondant. |
| **C-2** | Moyenne | `backend/proto/views.py` (`login`, `db_check`) | La connexion est **factice et ouverte** : toute personne qui connaît l'adresse du site Netlify peut obtenir une session puis appeler `db-check`. Elle y apprend le nom du rôle, le `search_path` et la version de PostgreSQL, et peut **réveiller Neon en boucle** (calcul du forfait gratuit) ou occuper les 10 connexions de `raynox_app`. Il n'y a aucune donnée réelle, mais c'est une surface ouverte. | Pas de changement de code nécessaire pour un prototype jetable, **à condition** de limiter la durée d'exposition (condition D-5 du §3). Si le prototype doit rester en ligne plus d'une journée : ajouter un code d'accès (variable secrète comparée en temps constant) ou une limite de fréquence sur `db-check`. |
| **C-3** | Faible | `settings.py`, `render.yaml` | `EXPECTED_SITE_URL` est facultatif : vide, la revendication `site_url` n'est pas vérifiée (SG-08). Le risque est faible, puisqu'un autre site ne possède pas le secret. | **Renseigner** `EXPECTED_SITE_URL` sur Render (condition D-4). En phase 1, le rendre **obligatoire** hors local. |
| **C-4** | Faible | `settings.py` | Sessions en **cookie signé** (`signed_cookies`) : non révocables, et contenu lisible par le client (signé, pas chiffré). C'est acceptable ici : pas de vrai compte, seulement `testeur-proto` et une heure, le choix est documenté. | **Ne jamais** reprendre ce réglage en phase 1 : sessions **en base** (L05 §4.10). Déjà écrit dans le fichier. |
| **C-5** | Faible | Deux noms pour le secret de signature | `API_PROXY_SIGNING_SECRET` (Netlify) contre `NETLIFY_PROXY_SIGNING_SECRET` (Render). | Voir §4.1. |
| **C-6** | Info | `frontend/public/app.js` | L'expression qui masque l'IPv6 ne masque pas une adresse qui commence par `::` (par exemple `::1`). Ce sont seulement des adresses locales, sans enjeu ; les IPv4 et les IPv6 publiques sont masquées. Le rapport inclut aussi l'hôte `*.onrender.com` (non secret, L01). | Aucune action requise ; relire le rapport avant de le transmettre (déjà demandé). |
| **C-7** | Info | `db/01-roles.sql` | Le rôle d'administration Neon devient membre des quatre rôles (`SET TRUE`, `INHERIT FALSE`) pour les tests par `SET ROLE`. C'est sans risque supplémentaire : ce rôle a déjà presque tous les droits. | Rien pour le prototype. En phase 1, le script d'amorçage réel est revu avec la BDD. |

---

## 3. Conditions avant déploiement (bloquantes)

Le prototype ne doit être déployé que si **toutes** ces conditions sont remplies :

| # | Condition |
|---|---|
| D-1 | C-1 appliquée (fait). |
| D-2 | Projet ou branche Neon **jetable**, sans aucune vraie donnée ; comptes GitHub, Netlify, Render et Neon avec **MFA** ; **aucune carte bancaire** (D-008). |
| D-3 | Secret de signature **généré** par le gestionnaire de mots de passe (au moins 32 caractères aléatoires), saisi seulement dans les interfaces de Netlify et de Render, **propre au prototype**, jamais réutilisé en phase 1. |
| D-4 | `ALLOWED_HOSTS` = l'hôte Render exact ; `CSRF_TRUSTED_ORIGINS` et `EXPECTED_SITE_URL` = l'adresse exacte du site Netlify (`https://….netlify.app`). |
| D-5 | **Exposition limitée** (C-2) : le service Render n'est actif que pendant la séance de tests. Ensuite, dans la journée : supprimer le service Render, exécuter le script 04 (suppression des rôles et du schéma de test), supprimer le site Netlify ou sa variable de secret, et effacer les entrées correspondantes du gestionnaire de mots de passe (README backend, étape 8 ; L07 PLAN-2). |
| D-6 | Aucune capture d'écran ni aucun rapport ne montre une valeur de cookie, un jeton, une chaîne de connexion ou l'hôte du point d'accès Neon (déjà exigé par les README). |

---

## 4. Points à trancher

### 4.1 Deux noms pour le secret de signature

**Acceptable pour le prototype, à unifier en phase 1.** Ce n'est pas une faille : les deux variables doivent seulement contenir la même valeur, ce que les README expliquent. Mais deux noms pour un même secret compliquent la procédure de **rotation**, où il faut changer les deux côtés en même temps. L06 v2 et L10 §3.3 utilisent un nom unique, `API_PROXY_SIGNING_SECRET`, chez Netlify **et** chez Render.

**Décision** : en phase 1, nom unique `API_PROXY_SIGNING_SECRET` des deux côtés. Pour le prototype, on garde les noms actuels, puisque le secret est jetable et supprimé après les tests (D-5). Renommer maintenant serait aussi acceptable s'il n'est pas encore déployé ; c'est le choix du Backend.

### 4.2 Mot de passe de `raynox_app` pour `db-check`

**Procédure validée, avec ces précisions** (à intégrer au README de `db/` ou du backend) :

1. **Neon → Roles → `raynox_app` → Reset password** : Neon **génère** le mot de passe et l'affiche une fois. Le copier **immédiatement** dans le gestionnaire de mots de passe.
2. **Composer `DATABASE_URL` sans éditeur de texte intermédiaire.** Pas de Bloc-notes, et surtout **pas de fichier dans OneDrive**, qui serait synchronisé dans le cloud. Prendre la chaîne de connexion proposée par Neon pour `raynox_app` (bouton de copie) et la coller **directement** dans la variable `DATABASE_URL` du service Render. Vérifier qu'elle contient `sslmode=require` (ou `verify-full`).
3. **Jamais** dans l'éditeur SQL de Neon (historique conservé), jamais `ALTER ROLE … PASSWORD '…'`, jamais dans un message, une conversation, un ticket ou une capture d'écran. Personne n'a besoin de voir la valeur.
4. **Si « Reset password » n'existe pas pour un rôle créé en SQL** : méthode de repli = `psql -n` sur le PC, connecté avec le rôle d'administration, puis `\password raynox_app`. Le mot de passe est demandé deux fois sans être affiché ni gardé dans l'historique (L10 §3.3, section 4). On génère d'abord la valeur dans le gestionnaire. C'est la méthode qui servira en phase 1.
5. **Après les tests** : script 04 (le rôle et son mot de passe disparaissent), suppression du service Render (et donc de `DATABASE_URL`), suppression de l'entrée du gestionnaire (D-5).
6. Si une erreur de connexion apparaît, `db-check` ne renvoie qu'un code SQLSTATE. On ne « vérifie » pas la chaîne en la recopiant ailleurs : on la ressaisit depuis le gestionnaire.

---

## 5. Pour la phase 1 (rappel)

- Sessions en base, et non en cookie signé (C-4).
- `EXPECTED_SITE_URL` obligatoire (C-3).
- Nom de secret unique (§4.1).
- Test automatique « joker refusé » pour `ALLOWED_HOSTS` et `CSRF_TRUSTED_ORIGINS` (L09 CS-03).
- Aucun secret du prototype réutilisé (L07 PLAN-2).
