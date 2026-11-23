# L01 — Architecture globale (version 2 : backend Python, budget 0 €, alpha à 3 utilisateurs)

| | |
|---|---|
| Responsable | Agent 1 — Architecte |
| Relecteurs | Cybersécurité, Backend, Base de données |
| Statut | **Version 2.1**. La v2 a été validée sur ses choix principaux : Django (D-016), hébergement à 0 € (D-017, sous réserve du test des cookies à travers le proxy), temps de réveil (D-018), pas d'e-mail (D-019), fournisseurs américains (D-020). La v1 (backend TypeScript) est conservée en **annexe A** comme option comparée |
| Date | 2026-10-22 ; **v2.1 le 2026-10-23** (revue croisée de l'étape 4, voir `revues/architecte.md`) |
| Changements v2.1 | Représentation du temps alignée sur L03 (§5.5) ; proxy signé et contextes : `netlify.toml` + substitution au build au lieu de `_redirects` (§7) ; exemption du contrôle de santé de Render (§7) ; retour arrière Render Free limité aux deux déploiements précédents (§6) ; ordre des contrôles aligné sur `contrats-api.md` (§2.3) ; Playwright dès la phase 3 (§13) ; bibliothèque de fuseaux côté TypeScript (§8.2) ; correction d'une mention « Vérifié » sur Django Ninja (§3.1) |
| Données d'entrée (propriétaire, 2026-10-22) | **D-007** : backend **Python**, PHP exclu, frontend React + TypeScript sur Netlify. **D-008** : budget 0 €, en développement comme en production, sans aucun dépassement facturé. **D-013** : alpha-test d'environ 3 utilisateurs, MVP minimal, solution la plus simple, portable, sans infrastructure de montée en charge. **D-021** : données de planning inventées par le propriétaire ; les comptes des testeurs peuvent toutefois être de vraies personnes (L11 S7). Les exigences de sécurité du cahier des charges restent entières dès qu'il y a de vraies données. |

Légende : **[Vérifié]** (source officielle consultée le 2026-10-22, lien fourni), **[Non vérifié]**, **[Hypothèse]**, **[Recommandation]**, **[Décision à prendre par le propriétaire]**.

Documents liés : `L02-comparaison-netlify-supabase.md` v2 (bases de données gratuites, sauvegardes), `L06-structure-depot.md` v2 (dépôt, outils).

---

## 1. Résumé en une page

**Pourquoi tout change.** Netlify Functions n'exécute pas Python ([Vérifié] : seuls TypeScript, JavaScript et Go sont documentés, https://docs.netlify.com/build/functions/lambda-compatibility/). L'API Python doit donc tourner **chez un second hébergeur**, et le tout doit rester **gratuit sans carte bancaire**.

**[Recommandation] Combinaison à 0 € :**

| Rôle | Service (forfait gratuit) | Région | Carte bancaire exigée ? | Au dépassement d'un quota |
|---|---|---|---|---|
| Interface (fichiers statiques) + proxy `/api/*` | **Netlify Free** | CDN mondial | Non indiqué par la doc [Non vérifié] ; **ne pas en ajouter** | **Coupure** : projets en pause, aucun achat possible sur Free [Vérifié] |
| API Python (Django) | **Render Free** (service web) | **Francfort** [Non vérifié pour le forfait gratuit] | Non exigée [Vérifié] | **Coupure** sans moyen de paiement (suspension) [Vérifié] |
| Base PostgreSQL | **Neon Free** (2 projets : production et préproduction) | **Francfort** | **Non** [Vérifié] | **Coupure** du calcul jusqu'au mois suivant, écritures refusées au plafond de stockage, aucune donnée supprimée [Vérifié] |
| Sauvegardes chiffrées + test de restauration | **GitHub Actions** (dépôt privé) | — | Non | **Blocage** des exécutions sans moyen de paiement [Vérifié] |

**Règle d'or du 0 € : n'enregistrer aucune carte bancaire nulle part.** Sans moyen de paiement, chaque service ci-dessus **coupe** au lieu de facturer. Le revers est que l'application peut devenir indisponible ; avec 3 utilisateurs, les quotas sont très loin d'être atteints (§10).

**Stack logicielle** (inchangée par le budget) : **Django 6.1 + Django Ninja** (6.1 retenue le 2026-11-22 à la place de 5.2 LTS, §3.4), serveur Gunicorn ; authentification Django + **django-allauth** (MFA) ; hachage **Argon2id** ; ORM Django ; migrations Django relues en SQL ; React + TypeScript + Vite côté interface ; règles horaires **Python faisant foi** + copie TypeScript vérifiée par des **cas de test JSON communs**.

**Ce qu'il faut accepter à 0 €** (§11) : **jusqu'à environ 1 minute d'attente** quand l'API s'est endormie (après 15 min sans requête) ; aucune garantie de disponibilité ; des conditions de service qui peuvent changer ; et un point à trancher : **Render déconseille son offre gratuite pour la production** (« Do not use them for production applications ») alors que l'alpha utilise de vraies données (§11.2).

---

## 2. Schéma des interactions (v2)

```mermaid
flowchart LR
  subgraph NAV["Navigateur (zone NON fiable)"]
    SPA["SPA React (bundle public)<br/>VITE_* publiques uniquement<br/>calculs horaires TS = INDICATIFS<br/>message « réveil du serveur… »"]
  end

  subgraph NETLIFY["Netlify Free — CDN mondial"]
    CDN["Fichiers statiques<br/>aucun secret"]
    PROXY["Proxy /api/* → API (statut 200)<br/>SIGNÉ : en-tête x-nf-sign<br/>(contient deploy_context)<br/>délai max 26 s"]
    NENV[("API_PROXY_SIGNING_SECRET<br/>(seul secret chez Netlify)")]
  end

  subgraph RENDER["Render Free — Francfort"]
    subgraph DJ["Django + Ninja (Gunicorn)<br/>s'endort après 15 min sans requête"]
      SIG["0. Vérifie x-nf-sign + contexte<br/>sinon 403 (accès direct refusé)"]
      VAL["1. Validation (schémas Pydantic)"]
      AUTHN["2. Session Django (cookie HttpOnly)<br/>+ CSRF"]
      AUTHZ["3. Autorisations — FONT FOI"]
      RULES["4. Règles horaires Python — FONT FOI"]
      ORM["5. ORM Django (paramétré)"]
    end
    RENV[("Variables Render :<br/>DJANGO_SECRET_KEY,<br/>DATABASE_URL (raynox_app),<br/>API_PROXY_SIGNING_SECRET")]
  end

  subgraph NEON["Neon Free — Francfort"]
    PGP[("Projet PRODUCTION<br/>raynox_app : DML seulement<br/>raynox_owner : migrations<br/>historique de restauration 6 h")]
    PGS[("Projet PRÉPRODUCTION<br/>données fictives")]
  end

  subgraph GH["GitHub (dépôt privé, Actions gratuites)"]
    BK["Sauvegarde quotidienne :<br/>pg_dump → restauration de test<br/>→ chiffrement age → artefact"]
    MIG["Migrations : job manuel<br/>approuvé, compte raynox_owner"]
  end

  OWNER["PC du propriétaire<br/>clé privée de déchiffrement (hors ligne)<br/>copie mensuelle des sauvegardes"]

  SPA -- "HTTPS fichiers" --> CDN
  SPA -- "HTTPS /api/* + cookie<br/>même origine, pas de CORS" --> PROXY
  NENV -.-> PROXY
  PROXY -- "HTTPS + x-nf-sign" --> SIG --> VAL --> AUTHN --> AUTHZ --> RULES --> ORM
  RENV -.-> DJ
  ORM -- "TLS, raynox_app" --> PGP
  BK -- "TLS, raynox_backup" --> PGP
  MIG -- "TLS, raynox_owner" --> PGP
  BK -. "téléchargement mensuel" .-> OWNER
  SPA -. "INTERDIT" .-x PGP
```

La **préproduction** (deploy previews Netlify → un second service Render gratuit → projet Neon de préproduction) suit le même schéma avec ses propres secrets ; elle n'est pas dessinée pour garder le schéma lisible (voir §9).

### 2.1 Ce que le navigateur peut et ne peut pas atteindre

| Le navigateur **peut** | Le navigateur **ne peut pas** |
|---|---|
| Télécharger l'interface depuis Netlify | Joindre PostgreSQL (aucune route ; Neon n'est joint que par l'API et GitHub Actions) |
| Appeler `https://<site>/api/*` avec son cookie de session | Lire le cookie de session (`HttpOnly`) |
| Lire les variables `VITE_*` (publiques) | Lire une variable d'environnement Netlify ou Render |
| Faire des calculs **indicatifs** | Faire valider une règle ou une autorisation : tout est recalculé et revérifié en Python |
| Connaître l'adresse technique de l'API (`*.onrender.com`, non secrète) | L'utiliser directement : sans signature `x-nf-sign` valide, l'API répond 403 |

### 2.2 Où sont les secrets

| Secret | Où | Qui peut le lire |
|---|---|---|
| `DJANGO_SECRET_KEY` (signe sessions, CSRF, liens) | Variables d'environnement **Render**, une valeur par service (production / préproduction) | L'API ; le propriétaire (compte Render) |
| `DATABASE_URL` du rôle **`raynox_app`** (lecture/écriture des tables métier, **aucun DDL**) | Variables Render | L'API ; le propriétaire |
| `API_PROXY_SIGNING_SECRET` | Netlify (variable marquée secrète) **et** Render | Netlify (signe), l'API (vérifie) |
| Rôle **`raynox_owner`** (migrations) | Secret GitHub Actions dans un environnement protégé ; jamais chez Render | Job de migration ; le propriétaire |
| Rôle **`raynox_backup`** (lecture pour `pg_dump`) | Secret GitHub Actions | Job de sauvegarde |
| Clé **publique** de chiffrement des sauvegardes (`age`) | Dépôt ou secret GitHub (une clé publique n'est pas secrète) | Tous |
| Clé **privée** de déchiffrement | **Hors ligne**, sur le PC du propriétaire + copie papier/clé USB au coffre | Le propriétaire seul |
| Mots de passe des utilisateurs | Empreinte **Argon2id** en base, jamais en clair | Personne |

**[Vérifié]** Signature du proxy : Netlify envoie un en-tête `x-nf-sign` (JWS signé HMAC HS256) contenant `deploy_context`, `exp`, `iss`, `netlify_id`, `site_url` ; le secret est référencé par le **nom** d'une variable d'environnement (scope *Runtime*) — https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/.
**[Vérifié]** Rôles PostgreSQL chez Neon : un rôle créé en SQL (`CREATE ROLE … WITH LOGIN`) n'a que les droits de base sur le schéma `public` et **n'est pas** membre de `neon_superuser` (contrairement aux rôles créés depuis la console) ; le rôle par défaut n'est pas superutilisateur — https://neon.com/docs/manage/roles. Le rôle `raynox_app` exigé par L05 (RB-10) est donc réalisable à 0 €.

### 2.3 Où se font les contrôles d'autorisation

Un seul endroit fait foi : **l'API Django**, dans un ordre imposé par un middleware et une classe de base commune des routes :

0. **Origine** : `x-nf-sign` valide, non expirée, `deploy_context` attendu (l'API de production n'accepte que `production`) → sinon `403`. Seule exception : le chemin de contrôle de santé interne de Render (§7.3).
1. **Authentification** (session Django) + **CSRF** pour toute écriture → `401`/`403`. Ces contrôles sont des middlewares et passent donc avant la validation du corps (ordre exact : `contrats-api.md` §5.1 et §5.2, qui fait foi).
2. **Validation** des entrées (schémas Ninja/Pydantic) → `400`/`422`.
3. **Autorisation** (rôle × rayon × état du planning × mode « Voir en tant que… » en lecture seule) → `403`/`404` (L04).
4. **Règles métier** Python ; conflit de version → `409`.
5. **ORM**, toujours filtré par le périmètre autorisé.

Le SUPER_ADMIN passe par le même rôle `raynox_app` : aucun droit DDL (exigence n° 6, RB-10). **L'interface d'administration de Django** (`/admin`) modifie n'importe quelle ligne sans passer par nos règles : **[Recommandation] désactivée en production** pour le MVP.

---

## 3. Choix du framework Python

### 3.1 Comparaison

| Critère | **Django + Django Ninja** | Django + DRF | FastAPI |
|---|---|---|---|
| Versions (PyPI, 2026-10-22) | Django 6.1.2 / LTS 5.2.18 ; django-ninja 1.7.1 | djangorestframework 3.18.3 | fastapi 0.160.0 ; starlette 1.9.0 |
| Comptes, mots de passe, permissions | **Intégrés** | Intégrés | À assembler |
| Sessions serveur révocables, cookie `HttpOnly` | **Intégrées** | Intégrées | À assembler (le `SessionMiddleware` de Starlette stocke la session dans un cookie signé côté client [Hypothèse forte]) |
| Protection CSRF | **Intégrée** ; Ninja l'active automatiquement pour l'authentification par cookie [**Vu via les résultats de recherche** citant https://django-ninja.dev/reference/csrf/ ; la page elle-même n'a pas été lue par l'outil. Correction v2.1 : la v2 indiquait à tort « Vérifié ». `contrats-api.md` §2.4 garde de toute façon `CsrfViewMiddleware` actif sur tout `/api/` et teste chaque route] | Intégrée | Absente |
| Migrations, ORM | **Intégrés** | Intégrés | Alembic + SQLAlchemy à ajouter |
| MFA | django-allauth : TOTP, WebAuthn/passkeys, codes de récupération [Vérifié : https://docs.allauth.org/en/latest/mfa/introduction.html] | idem | À assembler |
| Avis de sécurité 2025-2026 (base OSV) | **0** pour django-ninja | **8**, dont **3 « HIGH » publiés le 2026-10-22** | 0 pour fastapi ; plusieurs pour **Starlette**, dont un contournement d'authentification par en-tête `Host` (« BadHost », CVE-2026-48710) |

Sources : `https://pypi.org/pypi/<paquet>/json` et `https://api.osv.dev/v1/query` (OSV agrège les avis GitHub et PyPA), consultés le 2026-10-22 ; https://github.com/encode/starlette/security/advisories.

### 3.2 Ce qu'il faudrait assembler soi-même avec FastAPI

Hachage et politique des mots de passe ; gestion des comptes (création par l'admin, désactivation, réinitialisation) ; **sessions serveur** (stockage, rotation, révocation, expiration) ; **protection CSRF** ; **MFA** ; limitation des tentatives ; ORM et migrations ; éventuellement une interface d'administration. La bibliothèque la plus connue, fastapi-users, est annoncée **en mode maintenance** [Non vérifié sur le dépôt officiel]. Chacune de ces briques serait **notre** code de sécurité.

### 3.3 Le point décisif : « solution d'authentification éprouvée » (L05 §4)

L05 interdit de développer soi-même cryptographie, stockage des mots de passe ou MFA. **Django satisfait cette exigence d'origine** : authentification, sessions et CSRF existent depuis plus de quinze ans, avec une équipe de sécurité dédiée. FastAPI la respecterait seulement en apparence (un assemblage de bibliothèques tierces).

**[Vérifié]** Django fournit `Argon2PasswordHasher` (Argon2id), activé en le plaçant en tête de `PASSWORD_HASHERS` avec `argon2-cffi` ; paramètres réglables par sous-classe ; re-hachage automatique à la connexion — https://docs.djangoproject.com/en/5.2/topics/auth/passwords/. Les valeurs par défaut ne sont pas publiées sur cette page [Non vérifié] → les fixer aux minimums OWASP de L05 §4.1.

### 3.4 Recommandation

**[Recommandation] Django 6.1 + Django Ninja + django-allauth (mode « headless » pour SPA, MFA) + Argon2id + Gunicorn.**
- **Django 6.1 plutôt que 5.2 LTS** (décision du 2026-11-22) : 6.1 reçoit les correctifs **jusqu'en décembre 2027**, 5.2 jusqu'en avril 2028 ; la prochaine LTS **6.2** sort en avril 2027 (correctifs jusqu'en avril 2030). Le saut 6.1 → 6.2 est bien plus petit que 5.2 → 6.2, pour seulement 4 mois de support en moins [Vérifié : https://www.djangoproject.com/download/]. **Montée vers 6.2 à prévoir avant décembre 2027.** Projet installé en Django **6.1.3** sous **Python 3.14** ; Django 6.1 prend en charge « PostgreSQL 15 and higher » [Vérifié : https://docs.djangoproject.com/en/6.1/ref/databases/].
- **Ninja plutôt que DRF** : schémas Pydantic, documentation OpenAPI qui sert à générer les types TypeScript du frontend, aucun avis de sécurité recensé.
- **allauth headless** : conçu pour les SPA [Vérifié : https://docs.allauth.org/en/latest/headless/introduction.html] ; 65.20.1 du 2026-10-20 [Vérifié PyPI] ; exiger ≥ 65.19.4 (contournement du compteur de tentatives CVE-2026-97764 [vu via résultats de recherche, Non vérifié sur NVD]). Alternative plus légère : `django-otp` 1.7.5 pour le seul TOTP. **Tranché par le Backend (v2.1)** : allauth est retenu (passkeys et codes de récupération, préférence de Cyber), `django-otp` est écarté (`contrats-api.md` §2.1).
- **Gunicorn (WSGI) plutôt qu'ASGI** : pas besoin d'asynchrone ; plusieurs avis Django 2026 visent spécifiquement le mode ASGI (CVE-2026-3902, CVE-2026-5766, CVE-2026-33034) [Vérifié : https://docs.djangoproject.com/en/dev/releases/security/].

---

## 4. Avis de sécurité récents et politique de mises à jour

Tout composant très utilisé a des avis de sécurité ; un projet sans aucun avis est souvent un projet peu examiné. Ce qui compte : la gravité **dans notre usage**, la vitesse des correctifs, et notre capacité à mettre à jour vite.

| Composant | Avis 2025-2026 marquants | Lecture pour nous | Politique de mises à jour |
|---|---|---|---|
| **Django** | **7 injections SQL** : `FilteredRelation` (CVE-2025-57833, CVE-2025-13372), argument `_connector` de `QuerySet`/`Q` (CVE-2025-64459), `annotate`/`aggregate`/`extra` sur MySQL (CVE-2025-59681), PostGIS (CVE-2026-1207), alias et caractères de contrôle (CVE-2026-1287), `order_by` + `FilteredRelation` (CVE-2026-1312) ; dénis de service ; fuites via cache (`Vary`, `Set-Cookie`, CVE-2026-48588) ; abus de privilèges et XSS dans l'admin. Dernière publication : 6 octobre 2026 | Les injections visent des usages où **une donnée de l'utilisateur sert de nom de colonne, d'alias ou d'argument nommé**, pas `filter(champ=valeur)`. Nos règles (§5.3) les excluent ; pas de MySQL ni de PostGIS ; admin désactivée | **Très bonne** : équipe de sécurité, pré-annonce une semaine avant sur django-announce, injection SQL classée « High », correctifs pour les deux dernières versions et la LTS [Vérifié : https://docs.djangoproject.com/en/dev/internals/security/] |
| Django Ninja | Aucun (OSV) | Petite couche au-dessus de Django | Projet communautaire actif ; politique formelle [Non vérifiée] |
| django-allauth | 3 « MODERATE » (SSO tiers, redirection SAML) + CVE-2026-97764 | SSO non utilisé ; version ≥ 65.19.4 | Publications fréquentes |
| psycopg 3 | Aucun (OSV, avis GitHub ; vérifié le 2026-11-23) | Paquet `[binary]` en local : il embarque ses propres bibliothèques réseau et de chiffrement, corrigées seulement en mettant psycopg à jour. Doc : « PostgreSQL 10 to 18 » ; la 19 n'est pas listée [Hypothèse : compatible, même protocole ; preuve à la tranche Django 5] | **3.3.9** (2026-11-12). Pour la production, la doc préfère l'installation compilée `[c]` : à trancher au déploiement [Vérifié : https://www.psycopg.org/psycopg3/docs/basic/install.html] |
| Gunicorn | Contrebande de requêtes (avis de 2024 republiés) | Version récente (26.2.0) | — |
| DRF, Starlette/FastAPI | Voir §3.1 | Écartés | — |
| uv, Ruff (outils de développement) | Aucun | Éditeur Astral racheté par OpenAI (annonce du 19 mars 2026), engagement de rester open source [Vérifié via presse : https://simonwillison.net/2026/Mar/19/openai-acquiring-astral/] | Repli possible : pip + pip-tools |

**[Recommandation] Règles minimales dès le MVP** : versions épinglées (`uv.lock`) ; `pip-audit` à chaque PR ; abonnement à django-announce ; **correctif de sécurité Django appliqué dans la semaine**.

---

## 5. Accès aux données et migrations

### 5.1 Choix

- **ORM Django** pour tout l'usage courant (requêtes paramétrées automatiquement).
- **psycopg 3 brut**, ponctuellement, uniquement `cursor.execute(sql, params)` (requêtes de calcul complexes).
- SQLAlchemy Core / Alembic : adaptés à FastAPI, en double avec Django → écartés. SQL pur pour les migrations : écarté (Django suppose que ses migrations décrivent le schéma ; mélanger crée des divergences).

### 5.2 Migrations

- Générées par `makemigrations`, **relues en SQL** via `manage.py sqlmigrate` (le SQL est collé dans la PR) : le propriétaire voit le SQL réellement exécuté.
- **Pas de migration au démarrage de l'API** : cela exigerait que l'API détienne le rôle propriétaire du schéma (contraire à RB-10). Les migrations passent par un **job GitHub Actions manuel**, approuvé par le propriétaire, **après une sauvegarde**, avec `raynox_owner`.
- Rôles et droits : scripts SQL dans `backend/db/roles/` (BDD + Cyber) et migrations `RunSQL` pour les `GRANT` des nouvelles tables.
- Changements cassants : principe « ajouter, migrer, puis supprimer » pour que l'ancienne et la nouvelle version fonctionnent pendant le déploiement.

### 5.3 Règles d'usage de l'ORM (tirées des CVE 2025-2026)

1. Jamais `filter(**donnees_utilisateur)`, `Q(**…)`, `exclude(**…)` (CVE-2025-64459).
2. Jamais de nom de champ, d'alias ou de tri venant de l'utilisateur sans **liste blanche** (`order_by`, `annotate`, `FilteredRelation`).
3. Interdits : `extra()`, `RawSQL` concaténé, `cursor.execute(f"…")`.
4. Contrôle automatique : règles de sécurité de **Ruff** (famille `S`, reprise de Bandit) + revue Cyber de tout fichier contenant `raw`, `extra` ou `cursor`.

### 5.4 Connexions

L'API est un **processus permanent** quand elle est éveillée : 2 travailleurs Gunicorn, connexions persistantes (`CONN_MAX_AGE`, `CONN_HEALTH_CHECKS`) [Hypothèse : réglages à fixer par Backend]. Neon met la base en veille après 5 min d'inactivité sur Free (non désactivable) [Vérifié : https://neon.com/docs/introduction/plans] : la première requête après une pause attend son réveil [Non vérifié : durée, de l'ordre de la seconde selon Neon]. TLS obligatoire (`sslmode=require`, idéalement `verify-full`). Avec 3 utilisateurs, aucun pooler n'est nécessaire.

### 5.5 Représentation du temps (v2.1, alignée sur L03 §3)

**Retenu (L03 v2 §3, `regles-metier.md` R-1, L11 §C)** : on **stocke** l'heure murale (*l'heure lue sur une horloge à Paris*) sous la forme `work_date` (jour local de début) + `start_time` + `end_time` + `ends_next_day`. On **calcule** les durées et les repos en **instants UTC**, en Python, après conversion avec le fuseau du magasin (`store.time_zone` = `Europe/Paris`). Les horodatages techniques (`created_at`, `published_at`, audit) restent en `timestamptz`.

Cela **remplace** ma proposition de la v1 (annexe A §4, point 2), qui manipulait les créneaux en instants UTC. La position de la BDD est meilleure : ce qui est stocké est exactement ce qui a été saisi (lisible par le propriétaire dans la console SQL), la duplication de semaine reste correcte lors d'un changement d'heure, et un futur changement des règles d'heure d'été ne décale pas les plannings déjà enregistrés.

Conséquences d'architecture :
1. La colonne générée `local_range` (heure murale) sert **uniquement** à détecter les chevauchements ; elle ne sert **jamais** à calculer une durée (L03 §3.5).
2. Les heures 02:00–02:59 des deux nuits de changement d'heure sont refusées (`TIME_NOT_UNIQUE_DST`, L11 Q11).
3. Les deux implémentations des règles (Python et TypeScript) doivent savoir convertir une heure murale de Paris en instant et détecter une heure inexistante ou répétée (§8.2, point 7).
4. **Base des fuseaux horaires figée et identique partout** [Recommandation] : côté Python, déclarer la dépendance `tzdata` dans `uv.lock`, pour que le serveur Render, la CI et le poste local utilisent la même version de la base IANA, au lieu de celle du système d'exploitation de chacun [Hypothèse : `zoneinfo` utilise d'abord la base du système, puis le paquet `tzdata` ; à confirmer]. Côté navigateur, la base des fuseaux est celle du navigateur : un écart n'est possible que si les règles d'heure d'été changent, et le serveur fait foi.

---

## 6. Hébergement Python gratuit en UE

Critères imposés : gratuit, **sans carte bancaire** (ou risque de facturation signalé), comportement au dépassement, mise en veille, région UE sur le gratuit, conditions d'usage compatibles avec un usage réel. Vérifications du 2026-10-22.

| Service | Gratuit ? | Carte exigée ? | Région UE gratuite | Veille / démarrage à froid | Conditions d'usage | Verdict |
|---|---|---|---|---|---|---|
| **Render Free** | Oui : 750 h/mois par espace de travail, 512 Mo [Vérifié : https://render.com/docs/free ; https://render.com/pricing] | **Non** : un moyen de paiement n'intervient qu'en cas de dépassement [Vérifié] | Francfort existe [Vérifié : https://render.com/docs/regions] ; disponibilité **pour le forfait gratuit** [Non vérifié] | **Veille après 15 min sans trafic, ~1 min de réveil** [Vérifié] | « **Do not use them for production applications** » ; Render peut redémarrer le service à tout moment ; suspension possible en cas de trafic anormal [Vérifié] | **Retenu**, avec la réserve sur la production (§11.2) |
| Koyeb (offre gratuite) | 1 service web gratuit, Francfort ou Washington | **Oui** : carte exigée, pré-autorisation de 29 $, et l'inscription sélectionne par défaut le forfait Pro facturé au prorata [Vérifié : https://www.koyeb.com/docs/faqs/pricing] | Francfort | Veille [Non vérifié] | Au-delà des allocations : facturation à l'usage [Vérifié] | **Écarté** : carte + risque de facturation |
| alwaysdata (Free) | Oui : 1 Go, 256 Mo de RAM, ¼ de CPU, sauvegardes 3 jours [Vérifié : https://help.alwaysdata.com/en/docs/admin-billing/billing/public-cloud-prices/] | [Non vérifié] | France [Hypothèse] | Non [Hypothèse] | « **The Free plan cannot be used for profit purposes** » ; sites limités à l'adresse alwaysdata.net et le forfait ne peut pas servir à exécuter des services [Vérifié, même page] ; connexions distantes aux bases interdites depuis un compte gratuit [via résultats de recherche, Non vérifié] | **Écarté** : un planning pour un supermarché est un usage à but lucratif |
| PythonAnywhere (Beginner) | Oui | Non [Hypothèse] | Serveurs UE [Non vérifié] | — | **Accès Internet sortant limité à des sites autorisés en HTTP(S)** → impossible de joindre une base PostgreSQL externe ; pas de PostgreSQL sur le gratuit ; 100 s de CPU par jour [Vérifié : https://www.pythonanywhere.com/pricing/] | **Écarté** |
| Google Cloud Run | Franchise mensuelle gratuite | **Oui** : compte de facturation exigé, carte demandée à l'inscription ; au-delà, facturation [Vérifié : https://docs.cloud.google.com/free/docs/free-cloud-features] | Paris | Veille par défaut | — | **Écarté** : carte + facturation au dépassement |
| Fly.io | **Pas d'offre gratuite** (essai de 2 h ou 7 jours) [Vérifié : https://docs.fly.io/about/pricing] | Oui après l'essai | Paris | — | — | **Écarté** |
| Clever Cloud | Crédits d'essai à l'inscription seulement ; instance la moins chère ≈ 4,56 €/mois [Vérifié : https://clever.cloud/pricing/ ; API https://api.clever-cloud.com/v4/billing/price-system?zone_id=par] | Non à l'inscription | Paris | Non | Base « DEV » gratuite réservée aux tests, sans sauvegarde [Vérifié] | **Écarté** à 0 € ; **meilleur choix payant** si le budget change (annexe B) |
| Scaleway Serverless Containers | Franchise mensuelle | [Non vérifié] | Paris | Veille après 15 min [Vérifié] | Facturation au-delà de la franchise [Vérifié] | Écarté (risque de facturation, conteneurs Docker) |
| VPS gratuit (« Always Free » de certains clouds) | Parfois | Généralement oui [Non vérifié] | — | — | Administration système complète par le propriétaire | **Écarté** par principe : serveur à administrer |

**[Recommandation] Render Free, région Francfort**, déploiement natif Python (commande de build + commande de démarrage Gunicorn, sans Docker) [Vérifié : https://render.com/docs/web-services], depuis GitHub.

**Retour arrière (v2.1, remarque de la Documentation vérifiée le 2026-10-23)** :
- sur l'offre gratuite, retour possible **seulement vers les deux déploiements précédents les plus récents** (« *Rollbacks (only to the two most recent previous deploys)* ») [Vérifié : https://render.com/docs/free] ;
- un retour arrière lancé **depuis le tableau de bord désactive le déploiement automatique** du service (pas s'il est lancé par l'API de Render) ; il faut le réactiver ensuite [Vérifié : https://render.com/docs/rollbacks] ;
- le déploiement visé tourne avec **ses** variables d'environnement d'origine ; la configuration actuelle du service n'est pas modifiée et sert aux déploiements suivants [Vérifié, même page] ;
- il ne restaure pas la base [Vérifié, même page].

Conséquences : (1) regrouper les mises en production pour qu'une version stable figure toujours parmi les deux précédentes ; si elle n'y est plus, on « revient en avant » en redéployant l'ancien commit depuis Git ; (2) **après la rotation d'un secret** (fuite, `strategie-protection-donnees.md` §9.1), ne jamais revenir à un déploiement antérieur à la rotation : il reprendrait l'ancienne valeur, révoquée ou compromise. On redéploie à la place. Les ports sortants bloqués sur Free sont 25, 465 et 587 (e-mail) [Vérifié : https://render.com/docs/free] : la connexion à PostgreSQL (5432) n'est pas gênée, mais **l'envoi d'e-mails est impossible** depuis l'API gratuite (réinitialisation par l'admin seulement, ce qui convient au MVP).

---

## 7. Même origine : proxy Netlify signé

Le navigateur appelle `https://<site>.netlify.app/api/…` ; Netlify transmet à `https://<api>.onrender.com/api/…`. Pour le navigateur, **tout vient du même site** : cookie de session de premier niveau (`HttpOnly`, `Secure`, `SameSite=Strict` possible), **pas de CORS**, aucun nom de domaine à acheter.

| Point | Constat | Statut |
|---|---|---|
| Syntaxe | `/api/*  https://api.exemple.invalid/api/:splat  200` | [Vérifié] https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/ |
| Inclus dans Netlify Free | Les redirections et réécritures font partie de la plateforme ; chaque requête compte comme « web request » (2 crédits / 10 000), les redirections étant explicitement listées ; le cas précis des réécritures proxy n'est pas nommé | [Vérifié pour le barème, Non vérifié pour le proxy] https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/ |
| **Délai** | **26 s** maximum par requête proxyfiée | [Vérifié] — **attention** : le réveil de Render (~1 min) dépasse 26 s → la première requête peut échouer ; l'interface doit **réessayer** automatiquement (§8.3) |
| `Set-Cookie` vers le navigateur | Non documenté officiellement ; une note Netlify range `Set-Cookie` parmi les en-têtes « pouvant être remplacés » | **[Non vérifié] → premier test du prototype** |
| Cookies vers l'API | Transmis selon un membre de l'équipe Netlify sur le forum | [Non vérifié] https://answers.netlify.com/t/clarification-on-cookie-forwarding-behavior-for-rewrites-proxies/112442 |
| Cache | Netlify peut mettre en cache si l'API envoie `ETag`/`Last-Modified` | [Vérifié] → `Cache-Control: private, no-store` sur toute réponse authentifiée (RB-12) |
| Règles par contexte | Les redirections de `netlify.toml` sont **globales** et n'interpolent pas les variables, sauf le nom de variable du proxy signé. Netlify propose pour les adapter au contexte : un fichier `_redirects` généré, une extension de build, ou une substitution `sed` dans la commande de build (valable pour `[[redirects]]`) | [Vérifié] https://docs.netlify.com/build/configure-builds/file-based-configuration/ |
| **Signature et contexte : contrainte combinée (v2.1)** | Le proxy **signé** doit être déclaré **dans `netlify.toml`** (« *Signed proxies must be defined in the Netlify configuration file* »). Un `_redirects` généré ne peut donc **pas** porter la signature. | [Vérifié] https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/ |
| CDN mondial | Netlify termine le TLS et relaie **toutes** les requêtes et réponses de l'API, y compris les données personnelles, depuis un nœud qui peut être hors UE ; Netlify est une société américaine | [Décision à prendre par le propriétaire, avis Cyber] — à inscrire au registre RGPD |

Points de configuration à soigner (Backend + Cyber) : `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS` (origine du site Netlify), `SECURE_PROXY_SSL_HEADER` ; ne faire confiance aux en-têtes `X-Forwarded-*` **que si la signature est valide** (c'est le type d'erreur exploité par « BadHost » chez Starlette et par CVE-2026-3902 chez Django ASGI) ; l'IP réelle du client (pour limiter les tentatives de connexion) est à lire dans l'en-tête transmis par Netlify [Non vérifié : nom exact].

### 7.2 Mécanisme retenu pour la signature par contexte (v2.1, corrige la v2)

La v2 proposait un `_redirects` généré au build. C'est incompatible avec la signature (ligne ci-dessus). **[Recommandation]** :
1. `netlify.toml` déclare la règle `/api/*` avec `status = 200`, `force = true` et `signed = "API_PROXY_SIGNING_SECRET"`. La cible est un **marqueur** (par exemple `API_ORIGIN_PLACEHOLDER/api/:splat`).
2. La commande de build remplace ce marqueur par la valeur de `API_ORIGIN` du contexte (production → API de production ; deploy preview → API de préproduction), par la méthode `sed` documentée par Netlify ou par une petite extension de build locale. La commande **échoue** si le marqueur subsiste ou si `API_ORIGIN` est vide.
3. `API_PROXY_SIGNING_SECRET` a **une valeur par contexte**. L'API de production ne connaît que la valeur de production. Une preview signe donc avec un autre secret, et sa requête est refusée par l'API de production même si la cible était fausse. La vérification de `deploy_context` s'ajoute à cette barrière. [Hypothèse : Netlify signe avec la valeur du contexte du déploiement ; **à vérifier au prototype**.]
4. La règle de repli de la SPA (`/*` → `/index.html`, 200) vient **après** la règle `/api/*` : Netlify applique la première règle qui correspond.
5. Ni `API_ORIGIN` ni le marqueur ne sont secrets.

**Limite à connaître** : sur Netlify Free, les variables ne peuvent pas être restreintes par scope (fonction Pro, L01 annexe A §2.2). Le secret de signature est donc aussi lisible **pendant le build**, donc par une dépendance npm compromise exécutée à ce moment. Un tel attaquant pourrait forger `x-nf-sign` et appeler directement l'API de Render. Il lui faudrait encore une session valide : seule la barrière « origine » tombe. Mesures : `npm ci` avec un fichier de verrouillage, `npm audit`, peu de dépendances de build, et rotation du secret en cas de doute. À évaluer par Cyber.

### 7.3 Contrôle de santé de Render (v2.1)

Render peut sonder un chemin de santé pour les déploiements sans interruption [Vérifié : https://render.com/docs/web-services, réglage facultatif]. Ces sondes viennent de Render, **pas** de Netlify : elles n'ont pas d'en-tête `x-nf-sign`. Si le middleware de signature s'appliquait aussi à ce chemin, chaque déploiement échouerait. **[Recommandation]**
- soit ne configurer **aucun** chemin de santé sur Render Free (le plus simple au MVP) ;
- soit un chemin dédié, **exempté de la seule vérification de signature**, par exemple `/healthz` hors de `/api/`. Il répond `200 ok` sans toucher la base, sans rien révéler, et sans exposer d'autre route (liste blanche d'un seul chemin exact).

`GET /api/v1/health` (`contrats-api.md` §3.1) reste, lui, sous signature : c'est le préchauffage de l'interface à travers le proxy.

**Alternative : sous-domaine `api.`** d'un domaine acheté (≈ 10–15 €/an [Non vérifié]) : **exclue par le budget**. Sans domaine personnel, `*.netlify.app` et `*.onrender.com` sont des sites différents : les cookies de session seraient des cookies tiers, bloqués par les navigateurs. **Le proxy est donc la seule option à 0 €.**

---

## 8. Règles métier : Python fait foi, sans écarts

Un seul code pour le navigateur et le serveur n'est plus possible (Python dans le navigateur via WebAssembly : plusieurs Mo, écarté).

### 8.1 Options

| Option | Recalcul à l'écran | Risque d'écart | Verdict |
|---|---|---|---|
| **A. Python fait foi + copie TypeScript + cas de test JSON communs** | Instantané | Faible si les cas communs sont exécutés par les deux | **Retenue** |
| B. Calcul serveur à chaque modification | Lent, et **impossible quand l'API dort** (jusqu'à ~1 min) | Nul | Écartée : contraire au « recalcul immédiat » (cahier §3.2) |
| C. Calcul seulement à la sauvegarde | Aucun | — | Écartée |

### 8.2 Organisation retenue (version MVP)

1. **Python fait foi** : `backend/planning/rules/` (fonctions pures : durées, pauses, repos de 11 h, semaines ISO, changement d'heure). C'est le code que le propriétaire maintient.
2. **Copie TypeScript minimale** : `packages/rules-ts/`, limitée à l'affichage (totaux du jour et de la semaine, pauses, alerte de repos sur les données chargées). Rien qui décide.
3. **Cas de test communs** : `shared/rules-fixtures/*.json`, chaque cas = `{ "id", "description", "parametres", "entree", "attendu" }`, avec un numéro de version des règles. **pytest** et **Vitest** lisent les mêmes fichiers. Scénarios du cahier inclus dès le départ (deux créneaux le même jour, fin 20 h et reprise 6 h, nuit du changement d'heure, repos entre deux semaines).
4. **Le serveur renvoie ses totaux** à chaque sauvegarde ; l'interface remplace les siens. Un écart est signalé en développement et journalisé en production (sans données personnelles).
5. Les **paramètres** (3 min de pause par heure, 11 h) viennent de l'API, jamais codés en dur dans le TypeScript.
6. Propriétaires : Python = Backend (puis le propriétaire) ; TypeScript = Frontend relu par Backend ; cas de test = QA relus par Backend. Une modification de règle commence **par les cas de test**.
7. **(v2.1) Fuseaux côté TypeScript** : la copie TypeScript doit convertir une heure murale de Paris en instant et **rejeter** les heures inexistantes ou répétées (`regles-metier.md` R-1.4). `Date` seul ne le permet pas de façon fiable. Options : l'API `Temporal` (avec `disambiguation: "reject"`) si elle est disponible dans les navigateurs visés, sinon une prothèse (*polyfill*) ou une petite bibliothèque de fuseaux [Non vérifié : prise en charge de `Temporal` par les navigateurs en 2026]. Choix : Frontend, avec un critère de taille du bundle. Les cas communs sont exécutés sous plusieurs fuseaux de machine (L09 §10.2) pour prouver que le résultat ne dépend pas du fuseau du poste.

### 8.3 Conséquence de la mise en veille sur l'interface

L'interface affiche « Démarrage du serveur, cela peut prendre jusqu'à une minute… » quand l'API ne répond pas, et **réessaie** les lectures. Les **écritures** (sauvegarder, publier) ne sont jamais rejouées automatiquement sans **clé d'idempotence** (*identifiant unique de l'opération qui permet au serveur de reconnaître et d'ignorer un doublon*) : sinon un clic pourrait publier deux fois. Contrat : Backend + Frontend.

---

## 9. Environnements (local, préproduction, production)

| | Local | Préproduction (previews) | Production (alpha) |
|---|---|---|---|
| Interface | Vite, qui relaie `/api` vers `localhost:8000` (même principe qu'en production) | Deploy preview Netlify (gratuite, **privée** par défaut [Vérifié : https://www.netlify.com/knowledge-base/how-to-password-protect-a-netlify-site-or-deploy-previews/]) | Site Netlify |
| API | `manage.py runserver` | **2e service Render Free** (les 750 h sont partagées, mais un service endormi n'en consomme pas [Vérifié]) | Service Render Free |
| Base | PostgreSQL local : **installation classique sous Windows** recommandée par la Documentation (L11 Q15, DT-6 : Docker Desktop est plus lourd et son moteur WSL 2 n'est pas listé pour Windows 11 Home), même version majeure que Neon | **Projet Neon distinct**, données **fictives** | Projet Neon de production |
| Routage `/api` | Proxy Vite | Règle signée de `netlify.toml`, cible remplacée au build par `API_ORIGIN` du contexte (§7.2) → API de préproduction ; secret de signature propre à la préproduction ; elle **refuse** `deploy_context = production` | Même règle → API de production ; secret propre à la production ; elle **n'accepte que** `production` |
| Secrets | `.env` local | Valeurs propres au service de préproduction | Valeurs propres à la production |
| Déploiement | — | Automatique depuis `main` | **Manuel**, après tests verts (attention : 15 crédits Netlify par déploiement de production, §10) |

La triple vérification (cible par contexte, secret de signature par contexte, **et** refus du mauvais contexte signé par l'API) empêche une preview d'atteindre les données réelles même en cas d'erreur de configuration : c'est la levée de **RB-08** à 0 €.

**Deux déploiements à ordonner** : migrations → API → interface ; l'API reste compatible avec la version précédente de l'interface pendant au moins un déploiement.

---

## 10. Quotas gratuits face à 3 utilisateurs

| Ressource | Quota gratuit | Besoin estimé pour 3 utilisateurs [Hypothèse] | Marge |
|---|---|---|---|
| Netlify : crédits | 300 / mois, plafond strict [Vérifié : https://www.netlify.com/pricing/] | Requêtes : ~10 000 / mois → 2 crédits. Bande passante : < 1 Go → < 20 crédits. **Déploiements de production : 15 crédits chacun** | **Le seul vrai plafond : ~15 déploiements de production par mois** (les previews sont gratuites [Vérifié]) |
| Render : heures d'instance | 750 h / mois / espace de travail [Vérifié] | 2 services, éveillés seulement pendant l'usage | Large |
| Render : bande passante sortante | Montant affiché seulement dans le tableau de bord [Vérifié] | Très faible | [Non vérifié] |
| Neon : calcul | 100 unités-heure par projet et par mois [Vérifié : https://neon.com/pricing] | Base réveillée quelques heures par jour à la plus petite taille | Large [Hypothèse] |
| Neon : stockage | 1 Go par projet [Vérifié] | Quelques Mo | Très large |
| GitHub Actions (dépôt privé) | 2 000 min / mois, 500 Mo d'artefacts [Vérifié : https://docs.github.com/en/billing/concepts/product-billing/github-actions] | Sauvegarde quotidienne ~3 min + tests à chaque PR | Large |

**Aucune infrastructure de montée en charge n'est prévue.** Si l'application dépasse l'alpha, on change de forfait ou d'hébergeur (annexe B) sans réécriture (§12).

---

## 11. Ce que le gratuit ne permet pas

### 11.1 Limites à accepter

1. **Aucune garantie de disponibilité** (pas de SLA, pas de support). Render peut redémarrer le service gratuit à tout moment [Vérifié].
2. **Temps de réveil** : jusqu'à environ 1 minute après 15 min sans requête (Render), plus le réveil de Neon.
3. **Coupure au dépassement** plutôt que facturation : c'est voulu, mais une coupure rend l'application indisponible jusqu'au mois suivant (Netlify : « Site not available » [Vérifié]).
4. **Conditions modifiables** à tout moment par chaque fournisseur ; les offres gratuites sont les premières à changer (Render limite déjà sa base gratuite à 30 jours, Koyeb exige désormais une carte).
5. **Sauvegardes à faire nous-mêmes** : Neon Free garde seulement 6 h d'historique et un instantané manuel [Vérifié] → sauvegarde quotidienne GitHub Actions (L02 v2 §5).
6. **Journaux courts et rudimentaires** (durée de conservation de Render Free [Non vérifié]) ; pas d'outil de supervision.
7. **Pas d'envoi d'e-mails** depuis l'API (ports bloqués sur Render Free) : réinitialisation des mots de passe par l'administrateur.
8. **Pas de nom de domaine** : adresse en `*.netlify.app`.
9. **Données qui transitent par un CDN mondial** (Netlify) et des sociétés américaines (Netlify, Render, Neon, GitHub), même avec des régions de stockage en UE.

### 11.2 Risques bloquants de L05 face au budget 0 €

| Condition | À 0 € | Comment |
|---|---|---|
| RB-01 Aucun secret exposé | **Faisable** | Secrets chez Render/GitHub ; gitleaks + analyse de secrets de Netlify (la détection « intelligente » n'est pas sur Free [Vérifié : https://docs.netlify.com/build/environment-variables/secrets-controller/] ; l'analyse des variables marquées secrètes reste active [Hypothèse]) |
| RB-02 Pas d'accès navigateur à la base | **Faisable** | Aucune route ; Neon joint uniquement par l'API et la CI |
| RB-03 / RB-04 Autorisations serveur et tests | **Faisable** | pytest |
| RB-05 MFA SUPER_ADMIN et comptes techniques | **Faisable** | allauth/django-otp ; MFA gratuite sur GitHub, Netlify, Render, Neon [Hypothèse forte, à vérifier compte par compte] |
| RB-06 Hachage | **Faisable** | Argon2id |
| **RB-07 Sauvegarde automatique + restauration testée** | **Faisable**, avec une discipline | GitHub Actions + `age` + test de restauration à chaque sauvegarde + test manuel mensuel du déchiffrement (L02 v2 §5) |
| RB-08 Previews isolées | **Faisable** | Projets Neon distincts + contexte signé |
| RB-09 « Voir en tant que » en lecture seule | **Faisable** | Code serveur |
| RB-10 Rôle applicatif sans DDL | **Faisable sur Neon** [Vérifié] | `CREATE ROLE` en SQL |
| RB-11 / RB-12 / RB-14 / RB-15 | **Faisables** | Règles de code, `Cache-Control`, journaux filtrés, `pip-audit` / `npm audit` |
| **RB-13 RGPD avant vraies données** | **Difficile — à trancher** | (a) **Render déconseille son gratuit pour la production** : une alpha avec de vrais salariés est un usage réel ; ce n'est pas une interdiction contractuelle explicite dans la page lue, mais c'est un signal clair que le service n'est pas fait pour cela. (b) Les accords de traitement (DPA) des offres gratuites et la liste des sous-traitants ne sont **pas vérifiés** (Netlify, Render, Neon). (c) Transit par un CDN mondial. → **[Décision à prendre par le propriétaire, avec avis Cyber]** : accepter ce risque pour une alpha de 3 personnes, informées, avec un minimum de données personnelles (pas de motif médical détaillé), **ou** rester en données fictives tant qu'un hébergeur adapté n'est pas possible |

Ce qui reste pleinement faisable à 0 € : **toute la sécurité applicative** (authentification, autorisations, secrets, isolation des environnements, sauvegardes testées). Ce qui ne l'est pas : la **garantie de service** et une **assurance contractuelle** sur la conformité des hébergeurs gratuits.

---

## 12. Portabilité et plan de secours

Pour déménager sans réécriture, tout reste **standard** :
- API : projet Python classique (`pyproject.toml` + `uv.lock`), démarré par une seule commande Gunicorn, configuré uniquement par variables d'environnement (méthode « twelve-factor »). Aucun service propre à Render dans le code. Le même projet tourne sur Clever Cloud, Koyeb, Scaleway ou un serveur.
- Base : PostgreSQL standard, sans extension propre à Neon ; une sauvegarde `pg_dump` se restaure ailleurs.
- Interface : fichiers statiques ; seuls la règle de proxy signée de `netlify.toml` et la substitution au build dépendent de Netlify.

| Si… | Solution de secours à 0 € | Solution de secours payante (si le budget change) |
|---|---|---|
| Neon change ses conditions | **Supabase Free, région Paris** (API de données désactivée ; pas de sauvegarde, mise en pause après 7 jours de faible activité, avec un e-mail d'avertissement environ une semaine avant ; reprise par « Resume project » [Vérifié : https://supabase.com/docs/guides/platform/free-project-pausing]) | Supabase Pro (25 $) ou PostgreSQL Clever Cloud (≈ 5 €/mois, sous réserve d'un rôle limité) |
| Render change ses conditions | **Pas d'équivalent vérifié** gratuit, sans carte et en UE pour Python. Repli temporaire : application en **lecture seule** ou retour aux données fictives | **Clever Cloud nano, Paris (≈ 6 €/mois)** |
| Netlify change ses conditions | Hébergement statique gratuit d'un autre fournisseur [Non vérifié] ; le proxy est à recréer | — |

**[Recommandation]** Répéter une fois, pendant le développement, un **déménagement à blanc** (restaurer la sauvegarde sur Supabase Free et redéployer l'API ailleurs en local) : c'est le vrai test de portabilité.

---

## 13. Indispensable dès le MVP, ou plus tard

| Indispensable dès le MVP (vraies données) | Peut attendre |
|---|---|
| Authentification Django + Argon2id ; MFA du SUPER_ADMIN | MFA pour tous les managers (selon décision L05) |
| Autorisations côté serveur + tests pytest de chaque règle d'autorisation | Playwright complet (tous profils, WebKit, accessibilité) chaque nuit : dès la phase 3 selon L09 si le quota le permet |
| Secrets hors du code ; gitleaks avant chaque commit ou déploiement ; `pip-audit` / `npm audit` | Dependabot, CodeQL, Bandit séparé (les règles `S` de Ruff suffisent au début) |
| Sauvegarde quotidienne chiffrée + test de restauration | Rétention fine, deuxième lieu de stockage automatisé |
| Séparation production / préproduction (bases distinctes, contexte signé) | Préproduction toujours disponible |
| Proxy signé ; `Cache-Control: no-store` ; CSRF | — |
| Règles horaires Python + copie TS + cas de test communs | Couverture exhaustive des cas limites |
| Journal des événements sensibles (connexion, publication, changement de rôle) | Observabilité avancée, tableaux de bord |
| CI minimale : lint (Ruff, ESLint), tests, audit des dépendances, gitleaks ; vérification des types Python en mode de base (L07 phase 1) | Vérification des types en mode strict, matrice de versions, mesures de performance |
| **(v2.1) Dès la phase 3 : une vingtaine de parcours Playwright** sous Linux (Ctrl+Z / Ctrl+Y, vue téléphone, réveil du serveur, conflit), un sous-ensemble à chaque PR (L09 §10, désaccord DQ-1 accepté) | — |

---

## 14. Anticipation des évolutions

| Évolution | Prévision |
|---|---|
| Exports PDF/Excel | Python adapté (bibliothèques matures [Hypothèse]) ; à cause des **26 s** du proxy et du réveil de l'API, exports lourds **asynchrones** |
| Historique | Colonnes d'audit + journal des événements sensibles dès le MVP ; versions publiées immuables |
| Notifications | Non disponibles à 0 € (pas d'e-mail depuis Render Free) ; prévoir une table *outbox* le jour venu |
| Plus d'utilisateurs, plusieurs magasins | Entité `store` dès le MVP [Recommandation à BDD] ; passage à un forfait payant (annexe B) |

---

## 15. Coût

| | Développement | Production (alpha) |
|---|---|---|
| Netlify | 0 € | 0 € |
| Render | 0 € | 0 € |
| Neon | 0 € | 0 € |
| GitHub (dépôt privé, Actions) | 0 € | 0 € |
| Nom de domaine | aucun | aucun |
| **Total** | **0 €** | **0 €**, à condition de **n'enregistrer aucune carte bancaire** |

---

## 16. Décisions à soumettre au propriétaire

1. Valider **Django + Django Ninja** (plutôt que FastAPI).
2. Valider la combinaison **Netlify Free + Render Free (Francfort) + Neon Free (Francfort) + sauvegardes GitHub Actions**.
3. **Accepter ou non** d'utiliser Render Free, que Render déconseille pour la production, avec de vraies données pour l'alpha (RB-13) ; sinon rester en données fictives.
4. Accepter le transit des données par le CDN mondial de Netlify et des sociétés américaines (avis Cyber).
5. Accepter le temps de réveil (~1 min) et l'absence de garantie de disponibilité.
6. Réinitialisation des mots de passe par l'administrateur uniquement (pas d'e-mail possible à 0 €).
7. Admin Django désactivée en production.
8. PostgreSQL local : installation classique sous Windows (recommandation de la Documentation, L11 Q15), plutôt que Docker Desktop.
9. Ne jamais enregistrer de carte bancaire sur ces services (règle d'exploitation).

## 17. Prototype technique (avant tout développement)

Sur données fictives, une demi-journée : (1) le proxy Netlify transmet-il cookies et `Set-Cookie` sans les altérer ? (2) vérification de `x-nf-sign` et refus des accès directs ; (3) un service Render Free peut-il être créé à **Francfort** ? (4) comportement réel du réveil Render + Neon derrière la limite de 26 s ; (5) allauth headless + CSRF à travers le proxy ; (6) création du rôle `raynox_app` sur Neon et refus effectif d'un `CREATE TABLE` ; (7) sauvegarde, chiffrement, restauration de bout en bout ; **(v2.1)** (8) la substitution de la cible dans `netlify.toml` au build fonctionne, et une preview signe avec **son** secret (§7.2) ; (9) un déploiement Render réussit avec le chemin de santé choisi (§7.3) ; (10) retour arrière Render puis réactivation du déploiement automatique (§6).

---

# Annexe B — Si le budget change un jour (rappel des options payantes vérifiées)

Prix publics consultés le 2026-10-22, hors taxes [Hypothèse].

| Poste | Option | Prix | Source |
|---|---|---|---|
| API Python | Clever Cloud nano (512 Mio), Paris, société française, déploiement par `git push`, sans veille [Hypothèse] | ≈ 6,08 €/mois (pico ≈ 4,56 €, XS ≈ 16,22 €) | API https://api.clever-cloud.com/v4/billing/price-system?zone_id=par |
| API Python | Render Starter, Francfort | 7 $/mois | https://render.com/pricing |
| Base | Supabase Pro, Paris : sauvegardes quotidiennes 7 j | 25 $/mois | https://supabase.com/pricing |
| Base | PostgreSQL Clever Cloud XXS Small (1 Go, 45 connexions, sauvegarde quotidienne gardée 7 jours) ; **seuls le propriétaire et des utilisateurs en lecture seule peuvent être créés** → RB-10 à négocier avec le support | 5,25 €/mois | API https://api.clever-cloud.com/v2/products/addonproviders ; https://www.clever.cloud/developers/doc/deploy/databases/postgresql/ |
| Base | Neon Launch : restauration à la minute sur 7 jours | à l'usage | https://neon.com/pricing |
| Interface | Netlify Personal (1 000 crédits) | 9 $/mois | https://www.netlify.com/pricing/ |

---

# Annexe A — Option comparée : backend TypeScript sur Netlify Functions (version 1 du 2026-10-22)

> Cette annexe reproduit la v1 de ce document. Elle reste valable **comme option comparée** : un seul hébergeur pour l'interface et l'API, un seul code de règles métier, pas de proxy ni de veille de 15 min. Elle a été écartée par la décision D-007 (backend Python). Note budgétaire : à 0 €, cette option aurait elle aussi dû renoncer à Netlify Pro (fonctions exécutées aux États-Unis sur Free) et à Supabase Pro. Les titres sont décalés d'un niveau ; les renvois à « L02 » visent l'annexe de L02 v2.


## L01 — Architecture globale (version 1)

| | |
|---|---|
| Responsable | Agent 1 — Architecte |
| Relecteurs | Cybersécurité, Backend, Base de données |
| Statut | Version 1 — proposition, rien n'est décidé tant que le propriétaire n'a pas validé |
| Date | 2026-10-22 |

Légende : **[Vérifié]** (source officielle consultée le 2026-10-22, lien fourni), **[Non vérifié]**, **[Hypothèse]**, **[Recommandation]**, **[Décision à prendre par le propriétaire]**.

Les comparaisons chiffrées de fournisseurs (forfaits, sauvegardes, régions) sont dans `L02-comparaison-netlify-supabase.md`. Ce document s'appuie sur leur conclusion.

---

### 1. Résumé en une page

RaynoxPlanning est **une seule application web** composée de trois blocs :

1. **Le frontend** (ce que le navigateur télécharge et exécute) : une application React, écrite en TypeScript, construite par Vite, hébergée comme simples fichiers statiques sur le **CDN** de Netlify. *CDN (Content Delivery Network) : réseau de serveurs qui distribue des fichiers statiques rapidement, sans exécuter de logique métier.* Le frontend **ne contient aucun secret** et **ne parle jamais directement à la base de données**.
2. **Le backend** : des **Netlify Functions** écrites en TypeScript. *Fonction serverless : petit programme qui s'exécute à la demande sur l'infrastructure du fournisseur, sans serveur à administrer ; il démarre quand une requête arrive et peut être arrêté ensuite.* C'est là, et seulement là, que se trouvent les secrets, l'authentification, les contrôles d'autorisation et les règles métier qui font foi.
3. **La base PostgreSQL**, hébergée par un fournisseur géré en **région UE**, accessible **uniquement depuis les fonctions** avec un compte technique à privilèges limités.

L'authentification (vérifier qui est connecté) est faite **dans les fonctions**, avec une bibliothèque éprouvée qui stocke ses données dans notre PostgreSQL et remet au navigateur un **cookie de session `HttpOnly`** (*cookie que le JavaScript de la page ne peut pas lire, ce qui limite le vol de session en cas de faille XSS*).

**[Recommandation]** Stack : React + TypeScript + Vite + Tailwind CSS · Netlify Functions (TypeScript) avec un petit routeur (Hono) · Zod pour la validation · Kysely (constructeur de requêtes typé) + migrations en **SQL pur** · Better Auth pour l'authentification · Vitest + Playwright pour les tests · un paquet partagé `domain` pour les règles métier pures.

**[Recommandation]** Base de données : PostgreSQL géré **Supabase, région Paris (`eu-west-3`)**, utilisé **uniquement depuis les fonctions** (API de données Supabase désactivée). Netlify Database reste une alternative sérieuse, à réévaluer si deux points bloquants sont levés (région non documentée, copie des données de production dans les deploy previews). Détails et arguments : L02.

---

### 2. Schéma des interactions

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

#### 2.1 Ce que le navigateur peut et ne peut pas atteindre

| Le navigateur **peut** | Le navigateur **ne peut pas** |
|---|---|
| Télécharger les fichiers statiques (HTML/JS/CSS) depuis le CDN | Joindre PostgreSQL (ni directement, ni via une API de données du fournisseur) |
| Appeler `https://<site>/api/*` (même domaine), avec son cookie de session | Lire le cookie de session (`HttpOnly`) |
| Lire les variables `VITE_*` (publiques par construction) | Lire une variable d'environnement serveur |
| Faire des calculs métier **indicatifs** (affichage immédiat) | Faire valider une règle métier ou une autorisation : tout est revérifié côté serveur |
| Afficher un mode « Voir en tant que… » **que le serveur a autorisé** | Choisir lui-même l'utilisateur dont il voit les données sans contrôle serveur |

#### 2.2 Où sont les secrets

| Secret | Où il vit | Qui peut le lire |
|---|---|---|
| Chaîne de connexion du compte **`raynox_app`** (privilèges limités) | Variable d'environnement Netlify, marquée « contient des valeurs secrètes », scope *Functions*, valeur différente par contexte (production / previews) | Les fonctions à l'exécution ; le propriétaire (Team Owner) dans l'interface Netlify |
| Chaîne de connexion du compte **propriétaire du schéma** (migrations) | **Pas dans Netlify.** Secrets GitHub Actions (environnement protégé) + poste du propriétaire au moment d'une migration manuelle | Le job de migration ; le propriétaire |
| Secret de signature des sessions (`BETTER_AUTH_SECRET`) | Variable Netlify secrète, scope *Functions* | Les fonctions |
| Clé publique de chiffrement des sauvegardes | Secret GitHub Actions | Job de sauvegarde (la clé **privée** de déchiffrement reste hors ligne chez le propriétaire) |
| Mots de passe des utilisateurs | **Nulle part en clair** : seulement un hachage `scrypt` en base (Better Auth) [Vérifié : https://www.better-auth.com/docs/authentication/email-password] | Personne |

**[Vérifié]** Netlify permet des valeurs différentes par contexte de déploiement (Production, Deploy Previews, Branch deploys, Local development) et l'option « Contains secret values » ; la restriction par *scope* (Builds / Functions / Runtime) n'est disponible que sur les forfaits **Pro et Enterprise** — https://docs.netlify.com/build/environment-variables/overview/ (consulté le 2026-10-22).

**[Vérifié]** Netlify analyse le dépôt et le résultat du build à la recherche des valeurs des variables marquées secrètes et **fait échouer le build** s'il en trouve ; la « smart detection » (détection heuristique) est disponible à partir du forfait Personal — https://docs.netlify.com/build/environment-variables/secrets-controller/ (consulté le 2026-10-22). C'est un filet de sécurité, pas une garantie.

#### 2.3 Où se font les contrôles d'autorisation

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

### 3. Stack proposée, élément par élément

#### 3.1 Frontend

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

#### 3.2 Backend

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

#### 3.3 Accès aux données : ORM ou constructeur de requêtes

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

#### 3.4 Validation

**[Recommandation] Zod** (v4). Un schéma Zod décrit une donnée attendue (« `startTime` est une chaîne `HH:MM` ») ; il sert à la fois :
- côté serveur, à **rejeter** toute entrée mal formée avant de toucher la base ;
- côté client, à afficher des erreurs de formulaire cohérentes ;
- à produire automatiquement les **types TypeScript** de l'API (pas de divergence entre front et back).

Les schémas vivent dans le paquet partagé `contracts` (voir §4). La validation côté client est un confort ; seule celle du serveur protège.

#### 3.5 Authentification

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

#### 3.6 Tests

| Niveau | Outil | Ce qu'il teste |
|---|---|---|
| Unitaires | **Vitest** | Paquet `domain` (durées, pauses, repos de 11 h, changement d'heure) — tests nombreux, rapides, sans base |
| Intégration API | Vitest + **vraie base PostgreSQL** jetable (conteneur Docker en CI, ou base locale) | Chaque route : autorisations (manager d'un autre rayon → 403), publication, conflits de version → 409 |
| Bout en bout | **Playwright** | Parcours réels dans un navigateur, y compris taille téléphone |

Pas de base simulée (« mock ») pour les tests d'autorisation : les filtres SQL font partie de la sécurité. Stratégie détaillée : L09 (QA).

---

### 4. Partager la logique métier pure entre frontend et backend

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
2. **[Remplacé en v2.1 par §5.5 : heure murale stockée, calcul en UTC, position de L03]** **Représentation du temps** : les créneaux sont manipulés en **instants absolus** (UTC) pour les calculs de durée et de repos, et convertis en heure locale `Europe/Paris` uniquement à l'affichage et à la saisie. Cela traite correctement les nuits de 23 h ou 25 h et les créneaux passant minuit. Le format de stockage exact est à décider par BDD + Backend (cadrage §3). Toutes les durées en **minutes entières**.
3. **Aucune dépendance lourde** dans `domain` (au plus une petite bibliothèque de fuseaux horaires), pour que le paquet reste léger dans le bundle navigateur.
4. **Le serveur ne fait jamais confiance aux totaux envoyés par le client** : il les recalcule. Le client peut envoyer ses totaux uniquement pour détecter une divergence (signe de bogue ou de version obsolète).
5. **Versionnement** : si une règle change (par ex. arrondi des pauses), un client resté ouvert sur l'ancienne version affichera un total différent du serveur ; le serveur renvoie ses propres totaux et le client les affiche. Acceptable, à documenter.
6. Ce paquet est la cible n° 1 des tests (QA) : tableaux de cas « entrée → résultat attendu », y compris les scénarios du cahier des charges (fin 20 h, reprise 6 h le lendemain ; deux créneaux le même jour).

Mise en œuvre : **npm workspaces** (fonction intégrée à npm, aucun outil supplémentaire) ; le frontend et les fonctions importent `@raynox/domain` et `@raynox/contracts`. Structure détaillée : L06.

---

### 5. Connexions PostgreSQL depuis du serverless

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

### 6. Environnements : local, preview, production

| Environnement | Base de données | Données | Qui y accède | Secrets |
|---|---|---|---|---|
| **Local** (poste du propriétaire / agents) | PostgreSQL local (Docker Desktop ou installation Windows native) [Décision à prendre par le propriétaire] | **Fictives** (seeds) | Développeur | `.env` local, jamais commité, mots de passe faibles tolérés (cahier §8.10) |
| **Preview** (deploy previews Netlify, une par pull request) | Base **distincte** « staging » (autre projet chez le fournisseur) | **Fictives uniquement, toujours** | Propriétaire, relecteurs ; previews **privées** | Valeurs propres au contexte « Deploy Previews » |
| **Production** | Base de production | Réelles **après** validation sécurité (exigence n° 10) | Utilisateurs authentifiés | Valeurs du contexte « Production » uniquement |

*Deploy preview : version temporaire du site que Netlify construit automatiquement pour chaque proposition de modification (pull request), à une adresse distincte, pour la tester avant de la publier.*

#### 6.1 Le risque des deploy previews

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

### 7. Anticipation des évolutions (sans les développer)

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

### 8. Hébergement des données en UE (RGPD)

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

### 9. Et si le backend était en Python ?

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

### 10. Sauvegardes : principe d'architecture

Le détail est dans L02 et la stratégie dans `strategie-protection-donnees.md` (Cyber + BDD), mais le principe structure l'architecture :

**[Recommandation]** Ne pas dépendre **uniquement** des sauvegardes du fournisseur :
1. **Sauvegardes du fournisseur** (forfait payant en production) pour les restaurations rapides.
2. **Sauvegarde logique indépendante** (`pg_dump`) planifiée chaque nuit par GitHub Actions avec un compte dédié en lecture, **chiffrée** avec une clé publique (la clé privée reste hors ligne chez le propriétaire), stockée hors du fournisseur de base (stockage objet UE), rétention définie avec Cyber/RGPD. Elle permet aussi de **changer de fournisseur**.
3. **Test de restauration** périodique (mensuel au début) dans une base jetable, avec contrôle automatique (nombre de lignes, dernière publication) — exigence n° 9 « restaurables et testées ».

Note : `pg_dump` ne peut pas tourner dans une Netlify Function (pas l'outil, limite de 30 s pour les fonctions planifiées) [Vérifié pour la limite ; Hypothèse pour l'outil] ; d'où GitHub Actions.

---

### 11. Coûts indicatifs (à confirmer dans L02)

| Phase | Configuration | Coût mensuel indicatif |
|---|---|---|
| Développement (données fictives) | Netlify Free + Supabase Free (2 projets : staging et « future prod » vide) | 0 $ |
| Production avec vraies données | Netlify **Pro** (20 $) + Supabase **Pro** (à partir de 25 $) + stockage des sauvegardes externes (quelques centimes) | ≈ 45 $/mois [Vérifié pour les prix publics, voir L02] |

**[Décision à prendre par le propriétaire]** budget de production.

---

### 12. Décisions demandées au propriétaire (récapitulatif)

1. Valider la stack (§3) — en particulier TypeScript côté serveur plutôt que Python (§9).
2. Fournisseur PostgreSQL : recommandation Supabase serveur uniquement (L02).
3. Forfaits payants (Netlify Pro, Supabase Pro) **avant** toute donnée réelle : condition pour la région UE des fonctions, les scopes de variables et les sauvegardes.
4. Réinitialisation des mots de passe : par l'admin (v1) ou par e-mail.
5. PostgreSQL local : Docker Desktop ou installation native Windows.
6. Question juridique : hébergeurs américains avec régions UE — acceptable ?
