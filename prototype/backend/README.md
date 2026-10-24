# Prototype de la phase 0 — partie serveur (Django, JETABLE)

> **Ce projet sera jeté.** Il ne sert qu'à vérifier, avant d'écrire l'application, que le cookie de session et la protection CSRF traversent le proxy Netlify (**RB-17**), que l'API refuse toute requête non signée, et à mesurer le réveil de Render. Il **ne devient pas** la base du vrai code. Après les tests, tous ses secrets sont **supprimés ou régénérés** (L07, phase 0).
>
> **Code non exécuté** : Python n'est pas installé sur le poste du propriétaire et l'agent n'a rien pu lancer. Le code a été relu, mais il n'a jamais tourné. Voir « Ce qui n'a pas été vérifié ».

## Ce qu'il y a dans le dossier

| Fichier | Rôle |
|---|---|
| `requirements.txt` | Dépendances, versions exactes (Django 5.2.18 LTS, Gunicorn 26.2.0, psycopg 3.3.6, PyJWT 2.15.1), vérifiées sur PyPI le 2026-10-24 |
| `.python-version` | `3.13` : Render prend la dernière version 3.13.x (documentation Render « Setting your Python version », consultée le 2026-10-24) |
| `render.yaml` | Service web Render **Free**, région **Francfort**, démarrage Gunicorn, sonde `/healthz` |
| `proto_project/settings.py` | Réglages, **tous** lus dans les variables d'environnement |
| `proto/middleware.py` | Vérification de la signature `x-nf-sign` ; `Cache-Control: no-store` partout |
| `proto/views.py` | Les endpoints de test |
| `proto/tests.py` | Tests automatiques (signature, `/healthz`, CSRF), **à lancer plus tard** |
| `.env.example` | Exemple de variables, valeurs fictives (`CHANGE_ME`) |

Choix propres au prototype, à ne **pas** reprendre tels quels :
- **pas de base Django** (ni ORM, ni migrations, ni admin, ni comptes) ;
- **sessions dans un cookie signé** (`signed_cookies`) : le rôle `raynox_app` ne peut pas créer la table des sessions, et on ne teste ici que le **transport** du cookie. Le vrai code utilisera des sessions **en base**, révocables (L05 §4.10) ;
- **connexion factice** : aucun mot de passe, aucun compte réel, un utilisateur fictif `testeur-proto`.

## Les endpoints

Toutes les réponses portent `Cache-Control: private, no-store`. Aucune ne renvoie la valeur d'un cookie, d'un jeton, de `x-nf-sign`, de `DATABASE_URL` ni d'un secret.

| Méthode et chemin | Signature exigée | CSRF | Ce qu'il fait | Test L09 |
|---|---|---|---|---|
| `GET /healthz` | **Non** (seule exception, chemin exact, sans paramètre) | — | Renvoie `ok`, rien d'autre ; ne touche pas la base | SG-15, SG-16 |
| `GET /api/proto/health` | Oui | — | Heure du serveur (UTC), ancienneté du processus, `coldStartLikely` (démarré depuis moins de 2 min), temps de traitement : pour mesurer le réveil | P-04 |
| `GET /api/proto/csrf` | Oui | — | Pose le cookie CSRF (`__Host-csrftoken`) ; le jeton n'est pas dans le corps, la page le lit dans `document.cookie` | P-07 |
| `POST /api/proto/login` | Oui | **Oui** (`X-CSRFToken`) | Connexion **factice** : crée une session, change l'identifiant de session et le jeton CSRF. La réponse porte **deux** `Set-Cookie` | P-01a, P-01b |
| `GET /api/proto/me` | Oui | — | Booléens seulement : cookie de session reçu ? session valide ? cookie CSRF reçu ? requête vue comme HTTPS ? | P-01c |
| `POST /api/proto/write` | Oui | **Oui** | Écriture factice (rien n'est enregistré). Sans jeton CSRF → 403 de Django | P-07 |
| `POST /api/proto/logout` | Oui | **Oui** | Vide la session ; Django supprime le cookie | P-01d |
| `GET /api/proto/request-info` | Oui | — | **Noms** des en-têtes reçus ; valeurs de quelques en-têtes non secrets seulement (`host`, `origin`, `x-forwarded-proto`, `x-forwarded-for`, `x-nf-client-connection-ip`) ; présence de `x-nf-sign` ; IP vue par Django ; **noms** des cookies reçus | P-08 |
| `GET /api/proto/db-check` | Oui | — | Exige la session factice. Se connecte avec `DATABASE_URL` (rôle `raynox_app`) et rapporte : connexion, `current_user`, `search_path`, version du serveur, présence de `btree_gist`, et le résultat d'un `CREATE TABLE` (**attendu : `REFUSED_AS_EXPECTED`**). La transaction est **toujours annulée**. Seuls des codes d'erreur (SQLSTATE) sont renvoyés, jamais de message complet | P-10 (en partie) |

Signature `x-nf-sign` : jeton HS256 vérifié avec PyJWT. Algorithme **imposé** (HS256), `iss` = `netlify`, `exp` obligatoire et sans tolérance, `deploy_context` = `EXPECTED_DEPLOY_CONTEXT`, `site_url` = `EXPECTED_SITE_URL` (si renseigné). Tout refus de signature donne **le même** 403 : `{"error":{"code":"SIGNATURE_INVALID", …}}`, quel que soit le motif (absente, expirée, mauvais émetteur, autre contexte). Un refus CSRF donne `403 {"error":{"code":"CSRF_FAILED", …}}` (réglage `CSRF_FAILURE_VIEW`), sans le motif détaillé de Django. Les deux portent `Cache-Control: private, no-store`. Secret absent ou de moins de 32 caractères : **tout** est refusé (échec « fermé »). La seule exception est en local, avec `DJANGO_DEBUG=1` et sans secret configuré.

## Variables à définir dans Render (sans valeur ici)

Saisies **par le propriétaire** dans l'interface de Render, jamais dans une conversation ni dans un fichier.

| Variable | Contenu attendu | Dans `render.yaml` |
|---|---|---|
| `APP_ENV` | `prototype` | valeur fixée |
| `EXPECTED_DEPLOY_CONTEXT` | `production` (le déploiement principal du site Netlify de test) | valeur fixée |
| `DJANGO_SECRET_KEY` | générée par Render | `generateValue: true` |
| `NETLIFY_PROXY_SIGNING_SECRET` | **la même valeur** que la variable désignée par `signed = …` dans le `netlify.toml` de l'Architecte ; au moins 32 caractères aléatoires | `sync: false` |
| `ALLOWED_HOSTS` | l'hôte du service, `<service>.onrender.com` (Render fournit aussi `RENDER_EXTERNAL_HOSTNAME`, ajouté automatiquement s'il existe) | `sync: false` |
| `CSRF_TRUSTED_ORIGINS` | l'origine **exacte** du site Netlify de test, `https://<site>.netlify.app`, sans joker | `sync: false` |
| `EXPECTED_SITE_URL` | la même origine ; son hôte est aussi accepté dans `ALLOWED_HOSTS` | `sync: false` |
| `DATABASE_URL` | chaîne de connexion du rôle **`raynox_app`** du projet Neon de test, avec `sslmode=require` (préparée par la BDD, `prototype/db/`) | `sync: false` |

Ne **jamais** définir `DJANGO_DEBUG` sur Render : l'API refuserait de démarrer (c'est voulu, test SG-13).

## Commandes

- **Construction** (Render) : `pip install -r requirements.txt`
- **Démarrage** (Render) : `gunicorn proto_project.wsgi:application --workers 2 --timeout 30 --access-logfile -`. Gunicorn écoute sur le port fourni par Render dans `PORT` [Hypothèse : comportement par défaut de Gunicorn quand `PORT` existe ; sinon ajouter `--bind 0.0.0.0:$PORT`].
- **Tests en local, plus tard** (si Python est installé un jour ; rien n'est installé pour l'instant) : `APP_ENV=local python manage.py test proto`.

Le dossier n'est pas à la racine du dépôt : `render.yaml` indique `rootDir: prototype/backend`. Render cherche normalement `render.yaml` **à la racine** du dépôt [Hypothèse] : pour un Blueprint, copier ce fichier à la racine du dépôt de test, ou créer le service à la main avec les mêmes réglages.

## Déroulé du test (avec la page de test de l'Architecte)

1. `GET /api/proto/health` à travers le site Netlify → 200. Le même appel en direct sur `https://<service>.onrender.com/api/proto/health` → **403** (P-02).
2. `GET /api/proto/csrf`, puis `POST /api/proto/login` avec `X-CSRFToken` → vérifier dans les outils du navigateur les deux cookies `__Host-sessionid` (`HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, sans `Domain`) et `__Host-csrftoken` (P-01a, P-01b).
3. `GET /api/proto/me` → `sessionCookieReceived: true`, `sessionValid: true` (P-01c).
4. `POST /api/proto/write` sans jeton → 403 ; avec jeton → 200 (P-07).
5. `GET /api/proto/request-info` → noter le nom de l'en-tête qui porte l'IP réelle, et la valeur de `host` (P-08).
6. Laisser l'API 20 min sans requête, puis rappeler `/api/proto/health` : chronométrer, noter le code renvoyé par Netlify après 26 s et `coldStartLikely` (P-04).
7. `GET /api/proto/db-check` → `currentUser = raynox_app`, `createTable = REFUSED_AS_EXPECTED` (P-10, partie DDL).
8. Après les tests : supprimer le service Render, supprimer ou régénérer `NETLIFY_PROXY_SIGNING_SECRET` et le mot de passe du rôle de test.

## Ce qui n'a pas été vérifié

- **Rien n'a été exécuté** : ni `manage.py check`, ni les tests, ni Gunicorn. Des erreurs de frappe ou d'import restent possibles.
- Le comportement du **proxy Netlify** sur `Set-Cookie`, l'en-tête `Host` transmis, `X-Forwarded-Proto` posé par Render, l'en-tête `x-nf-client-connection-ip` : c'est justement l'objet du prototype.
- Le préfixe `__Host-` et la suppression du cookie à la déconnexion à travers le proxy.
- La disponibilité de Render Free **à Francfort**, et le comportement de `healthCheckPath` sur l'offre gratuite.
- Le fonctionnement du moteur de sessions `signed_cookies` sans `django.contrib.sessions` dans `INSTALLED_APPS` [Hypothèse forte : ce moteur n'utilise pas de table].
- Les droits réels de `raynox_app` sur Neon (le refus attendu est `42501`, `InsufficientPrivilege`).
