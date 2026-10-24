# Stratégie de protection des données

| Champ | Valeur |
|---|---|
| Responsables | **Agent 5 — Cybersécurité (principal)** + Agent 4 — Base de données |
| Relecteurs | Architecte (Agent 1), Documentation (Agent 7) |
| Version | 1.3 — étape 4 (2026-10-23) : purges en deux familles alignées sur L03 v3 §7.1, clés de `django_cache` en empreinte validées (§8). 1.2 : rôles recréés avant toute restauration de test (§5.1, §5.4), secret de signature lisible au build et interdiction du retour arrière Render après rotation (§4.3). 1.1 : poste sous Windows 11 Home et clé `age` protégée par une phrase de passe (§3.1, §5.6), numéros des tests d'aperçu. Version 1 : étape 3, complétée pour L03 v2 (19 tables) |
| Périmètre | **Alpha** à environ 3 utilisateurs, budget **0 €** (D-008), stack validée D-016 / D-017 (Django sur Render Free, Neon Free, Netlify Free, GitHub Actions), **données de planning inventées par le propriétaire** (D-021) |
| Documents sources | L03 (schéma), L04 (droits), L05 v2 (risques), L01 v2 / L02 v2 (architecture, sauvegardes), `contrats-api.md`, `regles-metier.md`, rapports BDD (étape 2) et Backend (étape 2b) |

> **À quoi sert ce document.** Il rassemble en un seul endroit **comment les données de RaynoxPlanning sont protégées** pendant tout leur cycle de vie : ce qu'on collecte, où c'est stocké, qui y accède, comment on les sauvegarde et les restaure, combien de temps on les garde, et que faire en cas d'incident. C'est la **référence pour le guide d'administration** (Agent 7).
>
> **Légende** : **[Vérifié]** (source consultée, lien et date), **[Vérifié par l'Architecte / la BDD]** (vérification faite par un autre agent, reprise sans relecture), **[Non vérifié]**, **[Hypothèse]**, **[Recommandation]**, **[Décision à prendre par le propriétaire]**, **[Juriste/DPO]**.
>
> **Aucune mesure n'est une garantie absolue.** Les mesures réduisent la probabilité et l'impact des incidents. Elles n'en dispensent pas : il faut toujours pouvoir les **détecter** et y **réagir** (§9).

---

## Sommaire

0. [Situation de départ : quelles données réelles dans l'alpha ?](#0-situation-de-départ--quelles-données-réelles-dans-lalpha-)
1. [Classification des données, table par table](#1-classification-des-données-table-par-table)
2. [Minimisation : ce qu'on ne collecte pas](#2-minimisation--ce-quon-ne-collecte-pas)
3. [Chiffrement en transit et au repos](#3-chiffrement-en-transit-et-au-repos)
4. [Moindre privilège : rôles PostgreSQL et comptes techniques](#4-moindre-privilège--rôles-postgresql-et-comptes-techniques)
5. [Sauvegardes](#5-sauvegardes)
6. [Restauration](#6-restauration)
7. [Journaux et audit](#7-journaux-et-audit)
8. [Durées de conservation et purge](#8-durées-de-conservation-et-purge)
9. [Réponse à incident](#9-réponse-à-incident)
10. [Passage futur aux vraies données](#10-passage-futur-aux-vraies-données)
11. [Réponses aux questions de la BDD (L03 §10.3)](#11-réponses-aux-questions-de-la-bdd-l03-103) ; 11 bis : aperçu et règle C10 ; 11 ter : tables ajoutées par L03 v2
12. [Sources](#12-sources)

---

## 0. Situation de départ : quelles données réelles dans l'alpha ?

D-021 : les **plannings, salariés, contrats et absences** de l'alpha sont **inventés** par le propriétaire. Cela réduit beaucoup l'enjeu : une fuite de ces données ne toucherait aucune personne réelle.

**Mais trois choses restent réelles, même pendant l'alpha [Hypothèse — à confirmer par le propriétaire] :**

| Donnée réelle | Pourquoi elle existe | Ce qui en découle |
|---|---|---|
| Les **comptes des testeurs** (identifiant, empreinte du mot de passe, secrets MFA, dates de connexion, journal d'audit de leurs actions) | Les 3 testeurs sont de vraies personnes | Une fuite donnerait des empreintes de mots de passe. Si un testeur **réutilise** ce mot de passe ailleurs, il est en danger. **Règle : un mot de passe unique pour RaynoxPlanning**, à dire aux testeurs. |
| Les **secrets techniques** (chaîne de connexion à la base, `DJANGO_SECRET_KEY`, secret de signature du proxy, clé privée `age`) | Indispensables au fonctionnement | Leur fuite permet d'agir sur l'application, même si les données sont fictives. Traités comme en production. |
| Les **comptes des fournisseurs** (GitHub, Netlify, Render, Neon) du propriétaire | Hébergement | Leur compromission permet tout. MFA obligatoire (L05 RB-05). |

**Conséquence :** toute la stratégie ci-dessous s'applique **dès l'alpha**. Certaines exigences ne deviennent **bloquantes** qu'avec de vraies données de salariés ; elles sont signalées au §10.

**Règle d'hygiène des données fictives [Recommandation] :** des noms **manifestement inventés** (« Alice Test », « Bruno Exemple »), jamais des noms de collègues réels « pour faire vrai ». Sinon, ce ne sont plus des données fictives.

---

## 1. Classification des données, table par table

Niveaux repris de L05 §1.1 :
- **S4** : très sensible, la fuite donne un accès ;
- **S3** : sensible ;
- **S2** : interne ;
- **S1** : faible.

« Accès API » renvoie aux règles de L04.

### 1.1 Tables métier (L03 §2)

| # | Table | Contenu principal | Niveau | Données personnelles ? | Accès par l'API (résumé L04) | Remarques de protection |
|---|---|---|---|---|---|---|
| 1 | `store` | Nom du magasin, fuseau | S1 | Non | Tous (lecture) | — |
| 2 | `department` | Rayons, couleurs | S1 | Non | Tous (lecture, P-01) | — |
| 3 | `employee` | Prénom, nom, rayon habituel, statut | **S2** | **Oui** (identité) | Identité minimale pour Lec/Éd du rayon, renfort (E-01, E-02) | Pas de téléphone, adresse, date de naissance (§2). Anonymisation à l'échéance (§8). |
| 4 | `app_user` | Identifiant de connexion, **empreinte Argon2id**, rôle global, lien au salarié | **S4** (empreinte), S2 (le reste) | **Oui** | SA seulement (U-*) ; chacun voit son compte | Empreinte jamais renvoyée par l'API, jamais dans une vue `diag`, jamais dans un journal. |
| 5 | `department_permission` | Qui a Lecture / Édition sur quel rayon | **S3** (c'est la carte des accès) | Oui (lié à une personne) | SA (U-03, U-05) ; chacun voit ses droits | Modifications journalisées par l'API **et** par un déclencheur (§11, point 3). |
| 6 | `employment_contract` | Volume horaire hebdomadaire, dates | **S3** | Oui | SA, Éd du rayon de rattachement, le salarié (E-05) ; jamais Lecture ni renfort | Absent des vues `diag`. |
| 7 | `department_assignment` | Rattachements temporaires datés | S2 | Oui | Éd des rayons concernés, SA | — |
| 8 | `planning_week` | Enveloppe rayon × semaine, version du brouillon | S1 | Non (sauf `draft_updated_by`) | Selon le rayon | — |
| 9 | `shift_draft` | Créneaux en préparation | **S2** | Oui (qui travaille quand) | Éd du rayon et SA uniquement (P-03) | Jamais lus pour un salarié : séparation physique (T-03). |
| 10 | `planning_publication` | Métadonnées d'une publication | S1 | Faible (`published_by`) | Éd, SA (P-11) | Immuable (`SELECT, INSERT`). |
| 11 | `shift_published` | Créneaux publiés (instantanés) | **S2** | Oui | Lec/Éd du rayon, salarié concerné (P-02, C1) | Immuable. Un planning révèle la **présence physique** d'une personne : jamais public (L05 §1.1). |
| 12 | `absence` | Catégorie `ABSENT` / `LEAVE`, dates | **S3** | Oui | Éd, SA ; Lec : catégorie et dates des semaines publiées (C10, voir §11 bis) | **Aucun motif, aucun champ texte** (D-012). |
| 13 | `public_holiday` | Jours fériés | S1 | Non | Tous | — |
| 14 | `day_note` | Note de journée (280 caractères max) | **S2**, risque S3 | Possible (texte libre) | Selon le rayon et l'audience | Risque résiduel : donnée de santé ou jugement personnel saisi par erreur (L05 T-04). Texte brut, jamais dans l'audit. |
| 15 | `business_setting` | Pause, repos, magnétisme | S1 | Non | Tous (lecture), SA (écriture) | — |
| 16 | `audit_event` | Journal des événements sensibles | **S3** | Oui (UUID d'acteurs, IP tronquée éventuelle) | SA (J-01) ; chacun son historique de connexion | Ajout seul ; purge à 12 mois (§7). |
| 17 | `deployment_marker` | « production » / « staging » | S1 | Non | Lecture par l'API au démarrage | Garde-fou contre la confusion d'environnements (§6). |
| 18 | `day_note_published` (L03 v2) | Copie figée des notes de rayon à la publication | **S2**, risque S3 | Possible (texte libre) | Comme `shift_published` (lecteurs du rayon) | Immuable (`SELECT, INSERT`). **Seconde copie du texte des notes** : la purge à 12 mois et toute suppression d'une note contenant une donnée interdite doivent traiter **les deux** tables (§8, §11 ter). |
| 19 | `api_idempotency` (L03 v2 §2.17 bis) | Clé d'idempotence, empreinte de la requête, **réponse mémorisée** (succès seulement) | **S2 à S3** | Oui : la réponse peut contenir l'identité d'un salarié ou des dates d'absence | Interne, jamais exposée, exclue des vues `diag` | Purge à 24 h ; `raynox_app` a `DELETE` sur cette table seulement. Conditions au §11 ter. |

### 1.2 Tables d'authentification (Django + allauth, L03 §2.5)

| Table (indicative) | Contenu | Niveau | Règle |
|---|---|---|---|
| `django_session` | Sessions serveur (identifiant d'utilisateur, état d'aperçu, horodatages) | **S4** | Une session volée = un compte volé. Révocables (stockées en base). Purge des sessions expirées par l'API, au plus une fois par heure (§8, famille A). Jamais accessible à `raynox_readonly`. |
| `mfa_authenticator` (allauth) | Secrets TOTP, clés WebAuthn, codes de récupération | **S4** | Jamais exportés, jamais dans `diag`, présents seulement dans les sauvegardes **chiffrées**. |
| `usersessions_usersession` (allauth.usersessions, L03 v2, nom indicatif) | Une ligne par session : utilisateur, clé de session, **adresse IP**, navigateur, dates | **S3** (IP), S4 pour la clé de session | Index permettant de révoquer **toutes** les sessions d'un compte. Conditions au §11 ter. |
| `account_emailaddress` (allauth) | E-mails | S2 | **Vide** dans le MVP (D-019, pas d'e-mail) [Recommandation]. |
| Tables de permissions Django (`auth_group`…) | Non utilisées | S1 | Aucune donnée. |
| `django_migrations` | Historique des migrations | S1 | — |

### 1.3 Données hors base

| Donnée | Où | Niveau | Protection |
|---|---|---|---|
| Secrets d'environnement (`DATABASE_URL`, `DJANGO_SECRET_KEY`, `API_PROXY_SIGNING_SECRET`) | Variables Render / Netlify / secrets GitHub | **S4** | §4.3 |
| Sauvegardes (`pg_dump` chiffré) | Artefacts GitHub (30 jours) + copie mensuelle hors ligne | **S4** (contiennent tout, y compris les empreintes) | Chiffrement `age` **avant** de quitter le job (§5) |
| Clé privée `age` | PC du propriétaire + support hors ligne au coffre | **S4** | Jamais en ligne (§5.6) |
| Codes de récupération MFA (application, GitHub, Netlify, Render, Neon) | Papier, au coffre | **S4** | Jamais photographiés ni envoyés |
| Journaux techniques Render | Render (durée non documentée) | S2 | Aucune donnée personnelle ni secret (§7.3) |
| Journaux des jobs GitHub Actions | GitHub | S2 | Aucune donnée, comptes de lignes seulement (§7.3) |
| Copie locale du brouillon (navigateur) | `localStorage` / IndexedDB du poste | S2 | Conditions de L05 T-30 |

---

## 2. Minimisation : ce qu'on ne collecte pas

Le principe de **minimisation** du RGPD : on ne collecte que les données **nécessaires** à la finalité, c'est-à-dire faire les plannings du personnel. Une donnée qu'on n'a pas ne peut ni fuiter ni être mal utilisée.

| On ne collecte **pas** | Pourquoi | Source |
|---|---|---|
| Motif d'absence, de quelque nature que ce soit (maladie, accident, enfant malade…) ; pièce justificative | Donnée de santé potentielle (RGPD art. 9) ; inutile pour planifier | D-012, L03 §2.11 |
| Champ de texte libre sur une absence | Porte d'entrée d'un motif | L05 §1.2 |
| Note attachée à une **personne** | Risque de commentaires personnels ou de jugements | L04 N-04 |
| Adresse e-mail | Inutile sans envoi d'e-mails (D-019) | L03 §2.4 |
| Téléphone, adresse postale, date de naissance, numéro de sécurité sociale, photo | Aucun besoin pour planifier | L03 §2.3 |
| Type de contrat (CDI, CDD), salaire, coordonnées bancaires | Hors périmètre (ce n'est pas un outil de paie) | L03 §2.7 |
| Géolocalisation, pointage, adresse IP complète | Aucun besoin ; surveillance des salariés à éviter | L05 §6.1 |
| Historique de chaque sauvegarde de brouillon | Seules les **publications** sont conservées (L03 modèle 3) | L03 §2.10 |
| Contenu des notes, corps de requêtes, mots de passe (même erronés), jetons dans les journaux | Voir §7.2 | L05 §6.2 |
| Données de navigation, traceurs ou outil d'analyse d'audience dans l'interface | Aucun besoin ; éviterait aussi un bandeau de consentement **[Recommandation]** | — |
| Copie des données de production en local ou en préproduction | Exigence n° 8 du cahier des charges | L03 §8 |

**Adresse IP dans l'audit** : **rien n'est stocké** tant que le prototype n'a pas identifié un en-tête fiable (L05 T-07). Ensuite, adresse **tronquée** (`/24` en IPv4, `/48` en IPv6) **[Recommandation]**, voir §11, point 4.

**Garde-fou de schéma [Recommandation] :** toute migration qui ajoute une colonne de type texte libre, ou une colonne sur `employee`, `absence` ou `app_user`, déclenche une **revue Cyber obligatoire** (à inscrire dans CODEOWNERS, L06 v2).

---

## 3. Chiffrement en transit et au repos

**Chiffrement en transit** : les données sont illisibles pendant qu'elles circulent sur le réseau (TLS, le « cadenas » HTTPS). **Chiffrement au repos** : les données stockées sur disque sont illisibles sans clé.

### 3.1 Chaque tronçon

| Tronçon | En transit | Au repos | Statut |
|---|---|---|---|
| Navigateur → Netlify (interface + proxy) | HTTPS (certificat géré par Netlify) | Netlify ne stocke que les fichiers statiques de l'interface, sans données. Les réponses d'API ne doivent **pas** être mises en cache (`Cache-Control: private, no-store`, L05 T-23). | HTTPS : [Hypothèse forte], comportement standard de `*.netlify.app`, à constater au prototype |
| Netlify → Render (API) | HTTPS vers `*.onrender.com`. Render fournit des certificats TLS gérés et gratuits pour toutes les applications et redirige HTTP vers HTTPS. | Render ne stocke **aucune donnée métier** : l'API ne garde rien sur disque (ni fichier, ni cache disque) [Recommandation]. Les variables d'environnement (secrets) sont stockées par Render. Leur chiffrement au repos n'est pas documenté pour le gratuit. | **[Vérifié]** pour le TLS ([Render, TLS](https://render.com/docs/tls), consulté le 2026-10-23) ; versions de TLS et HSTS non précisées par la page ; chiffrement des variables **[Non vérifié]** |
| Render → Neon (base) | Neon **exige** TLS pour toutes les connexions et accepte `sslmode=verify-full`, qui vérifie le certificat et le nom du serveur | « All customer and sensitive data is encrypted using AES-256 encryption at rest » ; les sauvegardes internes de Neon sont dans un stockage objet avec chiffrement côté serveur | **[Vérifié]** ([Neon, Security overview](https://neon.com/docs/security/security-overview), consulté le 2026-10-23) |
| GitHub Actions → Neon (sauvegarde, migrations) | TLS (même exigence Neon) | — | [Vérifié] (Neon) |
| Artefacts de sauvegarde chez GitHub | HTTPS | **Chiffrés par nous** avec `age` avant envoi : ce chiffrement ne dépend pas de GitHub | [Recommandation], indépendant du fournisseur |
| Copie mensuelle hors ligne | — | Reste chiffrée (`age`) sur le disque ou la clé USB | [Recommandation] |
| Poste du propriétaire | — | (v1.1, revue de l'étape 4) Le poste est sous **Windows 11 Home**. BitLocker n'y est normalement pas disponible ; le « chiffrement de l'appareil » peut l'être selon le matériel **[Non vérifié]**. À activer s'il existe. **Dans tous les cas, la clé privée `age` est elle-même protégée par une phrase de passe** (§5.6), pour ne pas dépendre du chiffrement du disque. Au minimum aussi : mot de passe de session et verrouillage automatique. | [Recommandation] |

### 3.2 Exigences

1. **`sslmode=verify-full`** pour toutes les connexions à Neon (API, sauvegarde, migrations), sauf si le prototype montre une incompatibilité. Dans ce cas, `require` au minimum, et l'écart est documenté.
2. **HSTS** (en-tête qui oblige le navigateur à toujours utiliser HTTPS) : configuré par nos soins dans `netlify.toml` / `_headers` (L05 T-25), car aucun fournisseur ne le garantit dans les pages lues.
3. **Aucun chiffrement « maison » des colonnes** dans le MVP **[Recommandation]**. Les empreintes Argon2id ne sont pas réversibles. Les secrets MFA sont gérés par allauth. Le reste n'est pas assez sensible pour justifier la complexité d'une gestion de clés à 0 €.
4. **Limite à connaître :** le chiffrement au repos chez Neon protège contre le vol d'un disque, **pas** contre quelqu'un qui possède la chaîne de connexion. La vraie protection de la base, c'est donc le **secret** de connexion et les **droits minimaux** (§4).

---

## 4. Moindre privilège : rôles PostgreSQL et comptes techniques

### 4.1 Rôles PostgreSQL (validés avec L03 §5)

| Rôle | Qui le détient | Où est son mot de passe | Droits | Interdits |
|---|---|---|---|---|
| Rôle d'administration créé par Neon (membre de `neon_superuser`) | Le propriétaire, **uniquement** pour l'amorçage | Gestionnaire de mots de passe du propriétaire | Créer les rôles, les schémas, l'extension `btree_gist` | Jamais dans une variable d'environnement, jamais utilisé par l'API ni la CI |
| `raynox_owner` | Job GitHub Actions de migration (environnement protégé, approbation du propriétaire) ; le propriétaire en urgence | Secret GitHub d'environnement + gestionnaire de mots de passe | Propriétaire du schéma `raynox` : DDL, purge, anonymisation | Pas superutilisateur, pas `CREATEROLE` ; jamais chez Render |
| `raynox_app` | L'API (Render) | Variable Render | DML table par table (L03 §2.18) ; `INSERT` seul sur l'audit ; `SELECT, INSERT` seuls sur les publications | Aucun DDL, `TRUNCATE`, `BYPASSRLS` ; pas de droits par défaut |
| `raynox_readonly` | Le propriétaire, au quotidien | Gestionnaire de mots de passe | `SELECT` sur les vues `diag` seulement | Aucune table directe, aucune table d'authentification |
| `raynox_backup` | Job de sauvegarde | Secret GitHub | `SELECT` sur tout | Aucune écriture ; aucun autre usage |

**Mots de passe des rôles [Recommandation]** : générés aléatoirement (au moins 32 caractères), **jamais tapés à la main ni réutilisés**, rangés dans un gestionnaire de mots de passe. Il n'y a pas de liste blanche d'IP à 0 € (L05 §5.3) : la longueur de ces secrets est donc la principale barrière.

**Contrôles automatiques (CI)** : comparaison des droits réels avec L03 §2.18 (`information_schema.role_table_grants`) ; refus effectifs testés (`CREATE TABLE`, `UPDATE audit_event`, `DELETE shift_published` en `raynox_app`). Voir L03 §5.2.

### 4.2 Comptes techniques (fournisseurs)

| Compte | Pourquoi il est critique | Exigences |
|---|---|---|
| **GitHub** | Code, CI, secrets des rôles `raynox_owner` et `raynox_backup`, sauvegardes chiffrées, déclencheur du « break-glass » (L05 §4.10) | MFA (passkey ou TOTP) ; codes de récupération au coffre ; dépôt **privé** ; branche `main` protégée ; environnement `production` protégé (approbation manuelle) pour migrations et break-glass ; pas de jeton d'accès personnel sans date d'expiration |
| **Render** | Secrets de l'API, déploiements | MFA ; aucune carte bancaire (D-008) ; aucun autre membre dans l'espace de travail |
| **Neon** | La base elle-même | MFA ; aucune carte ; le rôle d'administration n'est utilisé que pour l'amorçage |
| **Netlify** | Interface, proxy, secret de signature | MFA ; aucune carte ; secret marqué « secret » ; un secret par contexte (L05 T-14) |
| **Messagerie du propriétaire** (adresse de récupération de tous les comptes ci-dessus) | Qui contrôle cette boîte peut réinitialiser **tous** les comptes | MFA ; mot de passe unique ; c'est le compte **le plus important** de toute la chaîne |

La disponibilité gratuite du MFA chez chaque fournisseur est une **[Hypothèse forte]** reprise de L01 v2, à constater compte par compte lors de leur création.

**Règle [Recommandation] :** le compte SUPER_ADMIN de RaynoxPlanning a un **identifiant et un mot de passe différents** de tous ces comptes techniques.

### 4.3 Secrets

| Secret | Où | Rotation |
|---|---|---|
| `DATABASE_URL` (`raynox_app`) | Render (production, préproduction séparées) | En cas de doute ; après chaque restauration (§6) |
| `DJANGO_SECRET_KEY` | Render, une valeur par service | En cas de doute. Effet : tout le monde est déconnecté. |
| `API_PROXY_SIGNING_SECRET` | Netlify (par contexte) + Render | En cas de doute ; au moins **une fois par an** (v1.2 : lisible pendant le build sur Netlify Free, L05 T-28) |
| `raynox_owner`, `raynox_backup` | Secrets GitHub | En cas de doute ; au moins **une fois par an** **[Recommandation]** (comptes à privilèges, CNIL, L05 §4.2) |
| Clé publique `age` | Dépôt ou secret GitHub (non secrète) | Quand la clé privée est perdue ou compromise (§5.6) |

Toute rotation suit la même procédure, à détailler par l'Agent 7 :
1. générer la nouvelle valeur ;
2. la mettre à jour **à tous les endroits** ;
3. redéployer ;
4. vérifier que l'ancienne valeur est refusée ;
5. noter la date (sans la valeur).

**Après une rotation, ne jamais revenir à un déploiement Render antérieur** (v1.2, point soulevé par l'Architecte) : un ancien déploiement pourrait reprendre l'ancienne configuration ou un code qui dépend de l'ancien secret **[Non vérifié : comportement exact du retour arrière de Render]**. Pour annuler un changement de code, on **redéploie** une version corrigée avec la configuration en cours (L05 T-28, v2.3).

**Secret de signature du proxy et build Netlify** (v1.2) : sur Netlify Free, `API_PROXY_SIGNING_SECRET` est lisible pendant le build, donc par une dépendance npm compromise. Son vol permettrait de contourner Netlify, mais **pas** de se connecter. Mesures compensatoires dans L05 T-28 (v2.3) :
- un secret par contexte ;
- peu de dépendances, avec `npm ci` (et `--ignore-scripts` si possible) ;
- contrôle du bundle ;
- limitation par compte ;
- rotation au moindre doute et au moins **une fois par an** (voir le tableau ci-dessus).

---

## 5. Sauvegardes

Montage décrit par l'Architecte (L02 v2 §5) et la BDD (L03 §8). Il est validé par Cyber (L05 T-15) et précisé ici.

### 5.1 Vue d'ensemble

| Élément | Choix | Statut |
|---|---|---|
| **Fréquence** | 1 fois par jour (job planifié GitHub Actions, la nuit) + **avant chaque migration** (manuel) + instantané Neon avant chaque migration | [Recommandation] |
| **Outil** | `pg_dump -Fc` (format « custom », compressé), rôle `raynox_backup`, TLS | L03 §8 |
| **Test de restauration automatisé** | À chaque exécution, **avant** chiffrement : création des **rôles** dans le PostgreSQL **jetable** (même version majeure que Neon) avec le **même script d'amorçage** que pour Neon (`backend/db/roles/`, L03 §5.2), car les rôles ne sont pas dans `pg_dump` (L03 §5.5) ; puis `pg_restore --no-owner --role=raynox_owner` et les `GRANT` ; puis les contrôles sans afficher de données (comptes de lignes, cohérence des totaux de publication, dernière migration, `deployment_marker`) | L03 §8, point 4 |
| **Chiffrement** | `age`, avec la **clé publique** du propriétaire. Seule la clé privée, hors ligne, permet de déchiffrer. | L02 v2 §5 |
| **Emplacement gratuit** | (1) Artefact GitHub Actions du dépôt **privé** ; (2) copie mensuelle sur le PC du propriétaire **et** une copie sur un support hors ligne | L02 v2 §5 |
| **Rétention** | Artefacts : **30 jours** (réglable de 1 à 400 jours en dépôt privé [Vérifié par l'Architecte]). Copies hors ligne : les **3 dernières** copies mensuelles, au plus **[Recommandation]**. | [Décision à prendre par le propriétaire] (30 jours proposés) |
| **Test de déchiffrement** | **Une fois par mois**, par le propriétaire, sur son PC : télécharger la dernière sauvegarde, la déchiffrer, la restaurer dans son PostgreSQL local, vérifier, puis **supprimer** la base locale restaurée | §5.4 |
| **Quotas** | Environ 3 min par jour sur 2 000 min/mois ; quelques dizaines de Mo sur 500 Mo d'artefacts | [Vérifié par l'Architecte] |

### 5.2 Ce qui est protégé, et contre quoi

| Menace | Protégé ? | Par quoi |
|---|---|---|
| Erreur humaine dans la base (suppression, mauvaise migration) | Oui | Historique Neon de 6 h (erreur récente) ; sauvegarde quotidienne (erreur plus ancienne) |
| Perte du compte ou du projet Neon | Oui | Sauvegardes chez GitHub, hors de Neon |
| Perte du compte GitHub | En partie | Copie mensuelle hors ligne : on peut perdre jusqu'à environ 1 mois |
| Vol des artefacts GitHub (compte GitHub compromis) | Oui pour la **confidentialité** | Chiffrement `age` ; la clé privée n'est pas chez GitHub |
| Vol de la clé privée **et** des artefacts | **Non** | D'où la conservation hors ligne de la clé (§5.6) |
| Sauvegarde corrompue ou incomplète | Détecté | Test de restauration à chaque exécution, avec un job en échec signalé par e-mail GitHub |
| Clé privée qui ne fonctionne plus | Détecté (au plus tard en un mois) | Test mensuel de déchiffrement |

### 5.3 Exigences du job [Recommandation]

1. Les journaux du job n'affichent **jamais** de données ni de chaîne de connexion : pas de `set -x`, pas de `SELECT *`, des comptes de lignes seulement.
2. Le fichier **non chiffré** n'existe que dans l'espace temporaire du job. Il n'est jamais envoyé comme artefact, même en cas d'échec : le chiffrement et l'envoi n'ont lieu qu'après des contrôles réussis.
3. Le job **échoue bruyamment** : un échec de sauvegarde, de restauration de test ou de contrôle déclenche une notification par e-mail de GitHub au propriétaire **[Hypothèse : réglage par défaut des notifications, à vérifier]**.
4. Contrôle de fraîcheur : un job séparé (ou le même) vérifie qu'un artefact de moins de 26 h existe, et échoue sinon.
5. Le workflow planifié doit rester actif. GitHub désactive les workflows planifiés des dépôts **publics** après 60 jours sans activité ; pour les dépôts privés, ce n'est **[Non vérifié]** (L02 v2 §5.4). Il faut donc surveiller l'onglet Actions chaque mois, pendant le test de déchiffrement.

### 5.4 Test mensuel de déchiffrement (résumé pour le guide de l'Agent 7)

1. Télécharger la dernière sauvegarde depuis l'onglet Actions (fichier `.age`).
2. Brancher le support qui contient la clé privée (ou utiliser la copie du PC).
3. Déchiffrer avec `age` vers un dossier **local**, jamais synchronisé (pas de dossier OneDrive, Dropbox ou équivalent) **[Recommandation importante : le propriétaire travaille dans un dossier OneDrive]**.
4. (v1.2) **Recréer les rôles d'abord.** Créer une base locale vide (par exemple `raynox_restore_test`), puis y exécuter le **script d'amorçage des rôles** (`backend/db/roles/`, L03 §5.2) : `raynox_owner`, `raynox_app`, `raynox_readonly`, `raynox_backup`, schémas, extension `btree_gist`. Les rôles appartiennent au serveur PostgreSQL et **ne sont pas dans la sauvegarde** (L03 §5.5). Sans cette étape, `pg_restore` échoue, ce qui ferait croire à tort qu'une bonne sauvegarde est mauvaise. Si les rôles existent déjà sur le PostgreSQL local (test précédent), le script doit pouvoir être relancé sans erreur, ou l'on passe cette étape après avoir vérifié qu'ils sont là. Les mots de passe de ces rôles **locaux** sont propres au poste : jamais ceux de la production.
5. Restaurer dans cette base **locale** : `pg_restore --no-owner --role=raynox_owner`, puis rejouer les `GRANT` si le script ne les contient pas (L03 §8). La base restaurée porte `deployment_marker = production` : l'API locale **refuse** de démarrer dessus (L03 §2.17), ce qui est voulu.
6. Vérifier quelques comptes de lignes et la date de la dernière publication.
7. **Supprimer** la base locale restaurée et le fichier déchiffré.
8. Ranger la sauvegarde **chiffrée** sur le support hors ligne (rotation des 3 dernières).
9. Consigner dans un carnet (papier ou fichier sans données) : date, sauvegarde testée, résultat.

Si le test manque **deux mois de suite**, la condition RB-07 de L05 n'est plus remplie.

### 5.5 Contenu sensible des sauvegardes

La sauvegarde contient **tout**, y compris les empreintes de mots de passe, les secrets MFA et les sessions. C'est **accepté** (§11, point 6), à quatre conditions : chiffrement systématique, clé privée hors ligne, rétention de 30 jours, et **purge des sessions après toute restauration** (§6.3).

### 5.6 Si la clé privée est perdue (ou volée)

| Situation | Conséquence | Que faire, dans l'ordre |
|---|---|---|
| **Perdue** (support égaré, disque mort) mais la seconde copie existe | Aucune | Refaire immédiatement une seconde copie à partir de la copie restante, et la ranger au coffre. |
| **Perdue, les deux copies** | **Toutes** les sauvegardes existantes sont illisibles : c'est comme n'avoir **aucune** sauvegarde | 1. Générer une **nouvelle paire de clés** `age` hors ligne, faire deux copies de la clé privée. 2. Remplacer la clé publique dans GitHub. 3. Lancer **tout de suite** une sauvegarde manuelle. 4. Faire **immédiatement** le test de déchiffrement (§5.4) avec la nouvelle clé. 5. Supprimer les anciens artefacts, devenus inutiles. 6. Consigner l'incident. Tant que l'étape 4 n'a pas réussi, la seule protection est l'historique de 6 h de Neon. |
| **Volée ou peut-être copiée** (PC compromis, clé USB perdue hors du domicile) | Quiconque a la clé **et** l'accès aux artefacts peut lire toutes les sauvegardes | Comme la ligne précédente, **plus** : supprimer **immédiatement** tous les artefacts chiffrés avec l'ancienne clé, y compris les copies hors ligne, ou les rechiffrer avec la nouvelle clé ; vérifier la sécurité du compte GitHub (sessions, jetons) ; si de vraies données étaient concernées, appliquer le §9.2 (violation possible). |

**Prévention [Recommandation]** : deux copies de la clé privée, sur deux supports et dans deux lieux différents (PC + coffre) ; (v1.1) la clé privée **doit** être protégée par une **phrase de passe**. `age` accepte un fichier de clé lui-même chiffré par phrase de passe : on le crée en envoyant la sortie d'`age-keygen` à `age -p`, et `age -d -i` le déchiffre automatiquement en demandant la phrase **[Vérifié : README d'age, section « Passphrase-protected key files », https://github.com/FiloSottile/age, consulté le 2026-10-23]**. La phrase est générée, notée sur papier et rangée **séparément** des copies de la clé. Le vol du PC ou de la clé USB ne suffit plus alors à lire les sauvegardes. Cela compense l'absence probable de BitLocker sous Windows 11 Home (§3.1). La procédure de L10 (module G) est à adapter en conséquence.

---

## 6. Restauration

### 6.1 Quand restaurer, et depuis quoi

| Situation | Source de la restauration | Ce qu'on perd (au pire) |
|---|---|---|
| Erreur détectée **dans les 6 heures** (mauvaise manipulation, migration ratée) | **Historique de restauration Neon** (6 h sur le forfait gratuit [Vérifié par l'Architecte, L02 v2]), de préférence dans une **branche** Neon pour vérifier avant de basculer | Les modifications faites **après** l'instant choisi |
| Erreur détectée plus tard, base corrompue, projet Neon supprimé | **Dernière sauvegarde quotidienne** (artefact GitHub) | Jusqu'à **24 h** de modifications (perte maximale admise, appelée « RPO ») |
| Compte GitHub perdu **et** base perdue | **Dernière copie mensuelle hors ligne** | Jusqu'à environ **1 mois** |
| Déménagement vers un autre fournisseur (Neon change ses conditions) | Sauvegarde du jour, restaurée chez le nouveau fournisseur (L01 v2 §12) | Rien si l'on gèle les écritures pendant le déménagement |
| Retour à une version précédente de l'**API** | **Pas de restauration de la base** : le retour arrière de Render ne touche pas la base [Vérifié par l'Architecte] | — |

**Durée de remise en service visée** : de l'ordre d'une **demi-journée** pour l'alpha **[Hypothèse]**, à mesurer lors de la première répétition (§6.4).

### 6.2 Procédure (principes ; procédure pas à pas : Agent 7)

1. **Geler** : passer l'application en lecture seule ou suspendre le service Render, et prévenir les testeurs.
2. **Conserver la preuve** : faire une sauvegarde de l'état actuel, même abîmé, pour comprendre ce qui s'est passé. Elle est chiffrée comme les autres.
3. **Choisir la source** (§6.1) et l'instant. Restaurer **d'abord dans une base séparée** (branche Neon ou nouveau projet), jamais directement sur la production.
4. **Recréer les rôles** avec le script d'amorçage : les rôles ne sont pas dans `pg_dump` (L03 §5.5). Puis lancer `pg_restore --no-owner --role=raynox_owner` et rejouer les `GRANT` (L03 §8).
5. **Vérifier** : comptes de lignes, totaux des publications, dernière migration, `deployment_marker`, test des droits de `raynox_app` (CI).
6. **Basculer** l'API vers la base restaurée, avec une **nouvelle** chaîne de connexion (nouveau mot de passe de `raynox_app`).
7. **Purger les sessions** (§6.3) et redémarrer.
8. **Informer** : dire aux utilisateurs ce qui a été perdu (par exemple « les modifications de mardi après-midi »). Les éditeurs vérifient leurs brouillons et **republient** si nécessaire.
9. **Consigner** : date, cause, source utilisée, perte, durée.

### 6.3 Sécurité de la restauration

- **Purger toutes les sessions** (`django_session`) après une restauration. Une sauvegarde contient les sessions de son époque, y compris celle d'un compte qui aurait été désactivé ou révoqué depuis. Tout le monde se reconnecte.
- **Réappliquer les désactivations et retraits de droits** faits après l'instant restauré. Le journal d'audit de la base abîmée, conservé à l'étape 2, permet de les retrouver.
- **Jamais de restauration de la production vers la préproduction ou le poste local** sans anonymisation (exigence n° 8), sauf le test mensuel de déchiffrement (§5.4), supprimé aussitôt. Pendant l'alpha en données inventées, ce point est sans enjeu, mais l'habitude doit être prise dès maintenant.
- `deployment_marker` empêche l'API de préproduction de démarrer sur une copie de production (L03 §2.17).

### 6.4 Répétition

**[Recommandation]** Une **restauration complète à blanc** (étapes 3 à 7, sur une branche ou un projet Neon de test) **avant** l'ouverture de l'alpha, puis une fois par an. La restauration testée chaque jour par le job ne prouve pas que le **propriétaire** sait le faire : la répétition, si.

---

## 7. Journaux et audit

### 7.1 Trois sortes de journaux

| Journal | Où | Contenu | Rétention |
|---|---|---|---|
| **Journal d'audit** (`audit_event`) | Base Neon | Événements sensibles (L05 §6.1) : qui (UUID), cible éventuelle d'un aperçu, quoi (`event_type`), sur quoi (`target_type`, `target_id`), quand, résultat (`SUCCESS` / `FAILURE` / `DENIED`), `details` en liste blanche, IP tronquée (§2) | **12 mois glissants**, puis purge (§7.4) |
| **Journaux techniques de l'API** | Render | Erreurs, temps de réponse, identifiant de requête (`requestId`), codes HTTP, codes d'erreur internes (`NOT_VISIBLE`…) | Durée de Render, **non documentée** pour le gratuit. Ils sont traités comme **éphémères** : rien d'important n'y est conservé. |
| **Journaux des jobs** (sauvegarde, migration, CI) | GitHub Actions | Étapes, résultats, comptes de lignes | **[Recommandation]** Régler la rétention des journaux du dépôt à **30 jours** (réglable comme les artefacts [Vérifié par l'Architecte]) |

### 7.2 Ce qui n'est **jamais** écrit, dans aucun journal

Repris de L05 §6.2 :
- mots de passe (même erronés) et mots de passe temporaires ;
- empreintes, cookies, jetons (session, CSRF, idempotence) ;
- codes MFA et codes de récupération ;
- chaînes de connexion, en-têtes `Authorization` et `Cookie` ;
- contenu des notes ;
- corps de requêtes et de réponses ;
- requêtes SQL avec leurs valeurs ;
- noms et prénoms dans les journaux **techniques** : on utilise les UUID.

**Contrôle [Recommandation]** : chaque mois, lors du test de déchiffrement, le propriétaire relit un échantillon des journaux de Render et de GitHub à la recherche de ces éléments. S'il en trouve un, c'est un **incident** (§9).

### 7.3 Protection du journal d'audit

- **Ajout seul**, garanti à deux niveaux (L03 §2.16) : droits de `raynox_app` (`SELECT, INSERT`) + déclencheur qui refuse `UPDATE` et `DELETE`, sauf la purge par `raynox_owner` des lignes de plus de 12 mois.
- **Déclencheurs d'audit** sur `department_permission` et `app_user.global_role` / `is_active` : **obligatoires** (§11, point 3).
- Les refus (403, 404 « non visible ») sont journalisés dans une transaction **séparée**, pour ne pas disparaître avec l'annulation de l'action (contrats-api §5).
- **Limite honnête** (L03) : `raynox_owner` peut désactiver le déclencheur. Ce compte n'est utilisé que par un job approuvé, et chaque exécution de ce job est elle-même tracée par GitHub.

### 7.4 Purge

- `audit_event` : job **mensuel** (GitHub Actions, rôle `raynox_owner`, après la sauvegarde du jour) qui supprime les lignes de plus de 12 mois, puis écrit un événement `AUDIT.PURGE` qui ne contient que le **nombre** de lignes supprimées.
- Le reste suit le §8.

---

## 8. Durées de conservation et purge

> **Toutes ces durées sont des propositions à valider par un juriste ou un DPO** (DJ-1). Le référentiel CNIL des durées de conservation pour la gestion des ressources humaines (publié le 2 avril 2026, droit souple sauf durées imposées par un texte) n'a **pas encore été lu en détail** ([CNIL](https://cnil.fr/fr/referentiel-durees-conservation-donnees-rh), page consultée le 2026-10-22 ; PDF non lu). Pendant l'alpha (données inventées), ces durées servent surtout à **construire et tester** les mécanismes de purge.

| Données | Durée proposée | Mécanisme | Source de la proposition |
|---|---|---|---|
| `shift_draft` des semaines passées | 8 semaines après la fin de la semaine | Script mensuel (`raynox_owner`) | L03 §7.1 |
| `planning_publication` + `shift_published` | Toutes les publications pendant 3 mois ; ensuite la **dernière** de chaque semaine, pendant la durée légale de preuve du temps de travail | Script | L03 §7.1 ; une durée d'un an est souvent citée (Code du travail, art. D3171-16) **[Non vérifié — juriste]** |
| `absence` | Même durée que les plannings publiés | Script | L03 §7.1 [Hypothèse] |
| `employment_contract` | Durée du contrat + délai à fixer | Anonymisation | [Juriste] |
| `employee` (après départ) | Désactivation immédiate ; anonymisation à l'échéance des données qui le concernent | Script d'anonymisation (L03 §7.3) | [Juriste] |
| `app_user` (après départ) | Désactivation immédiate + révocation des sessions ; neutralisation (MFA supprimé, identifiant aléatoire) à l'anonymisation | API puis script | L03 §7.2 |
| `department_permission` | Supprimée dès le départ (un départ retire tous les droits) | API, auditée | [Recommandation] |
| `day_note` **et** `day_note_published` | 12 mois, purgées **ensemble** | Script | L03 v2 §7.1 [Hypothèse] |
| `usersessions` (allauth) | Comme la session correspondante | **Famille A** : purge par l'API, au plus une fois par heure, avec les sessions expirées | L03 v3 §7.1, §11 ter |
| `audit_event` | 12 mois glissants | Job mensuel (§7.4) | L05 §6.3 ; la CNIL recommande 6 mois à 1 an pour les journaux, dans la plupart des cas (L05 §6.3) |
| `django_session` | À l'expiration de chaque session ; purge des sessions expirées | **Famille A** : purge par l'API, au plus une fois par heure | L03 v3 §7.1 |
| `django_cache` (compteurs de limitation de débit, L03 v3 §2.17 ter) | Expiration de chaque entrée | **Famille A** : purge par l'API, au plus une fois par heure | L03 v3 §7.1 |
| `api_idempotency` | 24 h | **Famille A** : purge par l'API, au plus une fois par heure | L03 v3 §7.1 |
| Sauvegardes (artefacts) | 30 jours | Rétention GitHub | §5.1 |
| Copies hors ligne | 3 derniers mois | Manuel (§5.4, étape 7) | [Recommandation] |
| Journaux GitHub Actions | 30 jours | Réglage du dépôt | §7.1 |

**Deux familles de purge (v1.3, alignement sur L03 v3 §7.1)** :
- **Famille A — données techniques de courte durée** (`api_idempotency` de plus de 24 h, sessions expirées dans `django_session` et `usersessions`, entrées expirées de `django_cache`) : purgées par **l'API elle-même**, dans une fonction unique, au plus une fois par heure, avec des requêtes écrites en dur, sans paramètre venant de l'utilisateur, sous le rôle `raynox_app` (qui a `DELETE` sur ces seules tables techniques).
- **Famille B — données de longue durée** (brouillons passés, publications, absences, notes, audit, anonymisations) : job **mensuel** avec `raynox_owner`, **après** la sauvegarde du jour, selon les règles ci-dessous.

**Clés de `django_cache` en empreinte (L03 v3 §2.17 ter) : validé.** Une clé contient une empreinte HMAC-SHA-256 de l'identifiant (en minuscules), jamais l'identifiant ni l'IP en clair. Une lecture de la table, d'une sauvegarde ou d'une vue ne révèle donc ni qui a essayé de se connecter, ni d'où. Conditions :
1. Utiliser la fonction de Django prévue pour cela (`salted_hmac`, avec un **sel propre** à cet usage), plutôt que `DJANGO_SECRET_KEY` brute.
2. Accepter qu'une rotation de `DJANGO_SECRET_KEY` remette les compteurs à zéro (effet limité et temporaire).
3. Limite **par compte** tant que l'IP fiable n'est pas connue (L05 T-07). Si l'IP est ajoutée plus tard, elle passe elle aussi en empreinte.
4. Aucune autre table de « tentatives de connexion ». Les échecs restent tracés dans `audit_event`, sans IP avant le prototype.

**Règles communes des purges de la famille B** (L03 §7.1) :
- scripts SQL **relus**, testés en préproduction, lancés avec `raynox_owner` **après** une sauvegarde ;
- enfants avant parents (aucun `CASCADE`) ;
- un événement d'audit par purge (nombre de lignes, jamais le contenu).

**À inscrire au registre** : une donnée purgée ou anonymisée subsiste dans les sauvegardes jusqu'à leur expiration (30 jours, ou 3 mois pour les copies hors ligne).

**Limite signalée par la BDD** : dans un très petit rayon, un salarié anonymisé peut rester reconnaissable par ses horaires. **[Juriste/DPO]**

---

## 9. Réponse à incident

Principes communs :
1. **Contenir** d'abord (arrêter les dégâts).
2. **Révoquer et régénérer** (supprimer ne suffit pas).
3. **Vérifier** ce qui a été touché (journal d'audit, journaux des fournisseurs).
4. **Rétablir**.
5. **Consigner** (date, cause, actions, sans jamais recopier un secret).
6. **Tirer la leçon** (une mesure pour que cela ne recommence pas).

### 9.1 Fuite d'un secret

Exemples : chaîne de connexion collée dans un ticket, `.env` commité, secret dans une capture ou dans un message à un assistant.

| Secret | Actions immédiates (dans l'heure) | Vérifications |
|---|---|---|
| `DATABASE_URL` (`raynox_app`) | Changer le mot de passe de `raynox_app` sur Neon → mettre à jour Render → redéployer | Console Neon : connexions inhabituelles ; journal d'audit : écritures sans session correspondante ; intégrité (comptes de lignes contre la dernière sauvegarde) |
| `raynox_owner` / `raynox_backup` | Changer le mot de passe → mettre à jour les secrets GitHub | Schéma inchangé (`sqlmigrate` / comparaison) ; déclencheurs d'audit toujours actifs ; nouveaux rôles ou droits inattendus |
| `DJANGO_SECRET_KEY` | Nouvelle valeur chez Render → redéployer (tout le monde est déconnecté) | Aucune session suspecte après la rotation |
| `API_PROXY_SIGNING_SECRET` | Nouvelle valeur chez Netlify **et** chez Render → redéployer les deux | Journaux Render : requêtes signées venant d'ailleurs que Netlify (si visible) |
| Clé privée `age` | §5.6 | — |
| Codes de récupération MFA d'un compte | Régénérer les codes chez le fournisseur ; vérifier les connexions récentes | — |

**Si le secret est dans Git** : le supprimer du dernier commit **ne suffit pas**, il reste dans l'historique (cahier des charges §8.9). La **rotation** est donc obligatoire dans tous les cas. Le nettoyage de l'historique est secondaire et délicat : il demande l'accord du propriétaire et l'aide de l'orchestrateur.

### 9.2 Compte compromis (application ou fournisseur)

| Compte | Actions immédiates |
|---|---|
| **Compte utilisateur** de l'application (testeur) | SA : désactiver le compte (ce qui révoque ses sessions) → réinitialiser le mot de passe et le MFA → lire le journal d'audit du compte (publications, modifications de droits) → corriger les plannings si nécessaire (republication de la dernière bonne version) → dire à la personne de changer ce mot de passe **partout** où elle l'a réutilisé |
| **SUPER_ADMIN** | Si le propriétaire a encore accès : changer le mot de passe, réinitialiser le MFA, « déconnecter partout », vérifier le journal d'audit (droits, comptes créés, paramètres). S'il n'a plus accès : **break-glass** (L05 §4.10, job GitHub approuvé). Dans les deux cas, considérer aussi `DJANGO_SECRET_KEY` comme suspecte et la changer. |
| **GitHub, Render, Neon ou Netlify** | Reprendre le compte (procédure du fournisseur) → MFA → révoquer les sessions et jetons → **changer tous les secrets** que ce compte permettait de lire (§9.1) → vérifier les déploiements récents (code inconnu ?), les workflows modifiés et les membres ajoutés |
| **Messagerie de récupération** | Priorité absolue : c'est la clé de tous les autres comptes. La reprendre, puis traiter chaque fournisseur comme ci-dessus. |

**Avec de vraies données de salariés** (après le §10) : si des données personnelles ont pu être lues, modifiées ou perdues, c'est une **violation de données**. Il faut la documenter et, si elle présente un risque, la **notifier à la CNIL sous 72 h** (rappelé par la CNIL, L05 §7) ; informer les personnes si le risque est élevé. **[Juriste/DPO]** Pendant l'alpha en données inventées, seuls les comptes des testeurs sont concernés : il faut quand même les prévenir.

### 9.3 Suspension d'un fournisseur gratuit

Les causes possibles :
- quota atteint (Netlify : crédits ; Render : 750 h ; Neon : calcul) ;
- trafic jugé anormal ;
- changement de conditions ;
- fermeture du compte.

| Fournisseur suspendu | Effet | Que faire |
|---|---|---|
| **Netlify** | Interface inaccessible (« Site not available ») jusqu'au mois suivant | Prévenir les testeurs ; vérifier la cause (déploiements trop nombreux ? robot ?) ; pas de solution gratuite immédiate ; les données ne sont pas touchées |
| **Render** | API inaccessible | Idem ; si la suspension est durable : redéployer l'API chez un autre hébergeur (L01 v2 §12, pas d'équivalent gratuit vérifié ; repli payant). La base et les sauvegardes ne sont pas touchées. |
| **Neon** | Base inaccessible (calcul épuisé : jusqu'au mois suivant, aucune donnée supprimée [Vérifié par l'Architecte]) | Attendre ou restaurer la dernière sauvegarde chez **Supabase Free** (secours, L01 v2 §12) puis basculer `DATABASE_URL` |
| **GitHub** | Plus de CI ni de sauvegardes automatiques ; artefacts peut-être inaccessibles | Faire des sauvegardes **manuelles** depuis le poste du propriétaire (même procédure, même chiffrement) ; la copie mensuelle hors ligne reste disponible |

**Prévention** :
- **aucune carte bancaire** enregistrée (sinon la suspension devient une facture) ;
- au plus environ 15 déploiements de production par mois ;
- consulter les tableaux de consommation chaque mois ;
- répéter le déménagement à blanc (L01 v2 §12).

**Pendant l'alpha**, une indisponibilité est **acceptée** (D-017, D-018). Aucune donnée ne doit exister **seulement** dans RaynoxPlanning (L05 T-29).

### 9.4 Perte de données

Exemples : suppression accidentelle, migration ratée, corruption, projet supprimé.

1. **Arrêter** les écritures (lecture seule ou suspension du service), pour que la situation ne s'aggrave pas et que l'historique de 6 h de Neon reste utile.
2. **Évaluer** l'heure de l'erreur et son étendue (journal d'audit, `diag.v_table_sizes`, comparaison avec la dernière sauvegarde).
3. **Restaurer** selon le §6 : depuis l'historique Neon si l'erreur date de moins de 6 h, sinon depuis la sauvegarde du jour.
4. **Informer** les utilisateurs de ce qui est perdu ; les éditeurs ressaisissent et republient.
5. **Corriger la cause** : script relu, test en préproduction, garde-fou supplémentaire.

---

## 10. Passage futur aux vraies données

Aujourd'hui, les données de l'alpha sont inventées (D-021). Avant d'y mettre les **vraies** données d'un seul salarié, **toutes** les conditions ci-dessous doivent être remplies et cochées par écrit (date, qui a vérifié). Elles reprennent les risques bloquants de L05 §8 et la position de L05 §8.3.

**Sécurité technique**
- [ ] Prototype du proxy réussi : cookies, `Set-Cookie`, CSRF, absence de cache sur `/api/*`, refus des accès directs (L05 RB-17, RB-18).
- [ ] Checklist de déploiement de L05 §9 **entièrement** cochée, sur la version en production.
- [ ] Tests d'autorisation de L04 §6 tous au vert, y compris l'examen des **corps bruts** des réponses.
- [ ] MFA actif sur le SUPER_ADMIN, sur toute personne qui a Édition (si DS-2 est retenu) et sur les cinq comptes techniques du §4.2.
- [ ] Droits PostgreSQL vérifiés en CI ; refus effectifs testés.
- [ ] Sauvegardes : au moins **30 jours** de sauvegardes quotidiennes réussies, au moins **un** test mensuel de déchiffrement consigné, et **une** restauration complète à blanc réalisée par le propriétaire (§6.4).
- [ ] Revue des journaux : aucune donnée interdite (§7.2).
- [ ] `pip-audit` et `npm audit` sans vulnérabilité critique ou élevée non traitée.
- [ ] Les données inventées de l'alpha sont **supprimées** ou isolées : pas de mélange entre vrai et faux dans une même base.

**RGPD et contrats [Juriste/DPO]**
- [ ] Accords de traitement (DPA) vérifiés pour les **offres gratuites** effectivement utilisées. État au 2026-10-23 :
  - **Neon** : un DPA intégré aux conditions d'utilisation existe (page modifiée le 20 août 2025, avec clauses contractuelles types). Un article de Neon dit que tout client en bénéficie automatiquement, sans parler des forfaits. Source : résultats de recherche et [billet Neon du 16 janvier 2025](https://neon.com/blog/gdpr-compliance-and-neon), consulté le 2026-10-23. **[Vérifié en partie]**
  - **Netlify** : DPA incorporé par référence dans ses conditions, avec clauses contractuelles types, selon ses propres pages vues dans les résultats de recherche. Application au forfait gratuit **[Non vérifiée]**.
  - **Render** : page DPA existante, contenu non lisible par l'outil **[Non vérifié]**.
  - **GitHub** : ne reçoit que des sauvegardes chiffrées et du code. À confirmer **[Juriste]**.
- [ ] Transferts hors UE et société mère américaine : avis juridique (D-020 : accepté pour l'alpha, avis à demander avant un usage réel élargi).
- [ ] Registre des traitements rédigé (obligatoire même sous 250 salariés pour un traitement non occasionnel, L05 §7).
- [ ] Mention d'information remise aux salariés concernés ; question de la consultation du CSE posée.
- [ ] Durées de conservation du §8 validées ; purges automatiques en place et testées.
- [ ] Confirmation qu'une absence « Absent » sans motif n'est pas une donnée de santé.

**Organisation**
- [ ] Le propriétaire a suivi au moins une fois chaque procédure du §9 en répétition (rotation d'un secret, désactivation d'un compte, restauration).
- [ ] Décision **écrite et datée** du propriétaire qui accepte les risques résiduels : disponibilité des offres gratuites, transit par des sociétés américaines, SUPER_ADMIN unique (DS-6).
- [ ] Revue sécurité de l'Agent 5 sur la version effectivement déployée (cahier des charges §8.8).

---

## 11. Réponses aux questions de la BDD (L03 §10.3)

| # | Question | Réponse de Cyber |
|---|---|---|
| 1 | **RLS** au MVP ? | **Accepté : pas de RLS au MVP** (alpha, données inventées, 3 utilisateurs, un seul rôle applicatif). Les risques principaux sont traités structurellement (tables brouillon et publié séparées, pas de motif) et par `authorize` + tests. **Condition** : la question est **réexaminée** avant le passage aux vraies données à plus grande échelle (au-delà de l'alpha), avec `shift_draft` comme première table candidate. Je retire ma demande de « RLS partout si possible » pour le MVP ; le désaccord L11 §C est levé à ces conditions. |
| 2 | Noms des salariés dans les vues `diag` ? | **Non.** Les vues travaillent sur des identifiants et des comptes. Pour voir un nom, le propriétaire utilise l'application en tant que SUPER_ADMIN (avec contrôles et audit). Une vue `diag.v_employees` serait un second chemin d'accès aux données personnelles, non audité. |
| 3 | Déclencheurs d'audit sur `department_permission` et `app_user.global_role` ? | **Oui, obligatoires**, et étendus à `app_user.is_active`. Le coût est faible (environ 20 lignes de SQL) pour un gain réel : une trace même si un bogue de l'API oublie de journaliser une modification de droits (L05 T-06, T-27). |
| 4 | IP tronquée dans l'audit ? | **Pas d'IP** tant que le prototype n'a pas identifié un en-tête fiable derrière le proxy (L05 T-07) : une IP falsifiable n'a pas de valeur de preuve. Ensuite, **`/24` en IPv4 et `/48` en IPv6**, seulement sur les événements d'authentification et de sécurité. **[Décision à prendre par le propriétaire]** : oui ou non. |
| 5 | Information montrée lors d'un chevauchement avec un rayon sur lequel l'utilisateur n'a aucun droit | Conforme à L04 C4 : uniquement les créneaux **publiés** de l'autre rayon, affichés « Occupé (autre rayon) » avec les horaires. **Jamais** les brouillons d'un autre rayon, même sous forme d'alerte : une alerte « chevauchement avec un brouillon de la Boucherie » révélerait le contenu d'un brouillon. Le serveur ne calcule donc les chevauchements entre rayons que sur les versions **publiées** des autres rayons. |
| 6 | Rétention des sauvegardes ; empreintes dans les sauvegardes | 30 jours **acceptés** (décision du propriétaire attendue). Empreintes et secrets MFA dans les sauvegardes **acceptés** aux conditions du §5.5. |

## 11 bis. Validation des deux points soulevés par le Backend

### 11 bis.1 « Voir en tant que… » stocké dans la session du SUPER_ADMIN (contrats-api §3.10)

**Verdict : accepté, et préférable au paramètre de lecture prévu dans L05 T-05.** Je corrige T-05 (point 1) et L04 (§1.4, §5.2, C9, AV-04) en conséquence.

Pourquoi c'est mieux : avec un paramètre par requête, une requête qui **oublie** le paramètre écrit silencieusement au nom du SUPER_ADMIN pendant qu'il croit être en aperçu (T-05, scénario d). Avec un état serveur, **toutes** les écritures de la session sont refusées tant que l'aperçu est actif, quel que soit l'onglet ou l'outil.

Vérification point par point contre T-05 :

| Exigence de T-05 | Conception du Backend | Statut |
|---|---|---|
| 1. La session reste celle du SA ; aucun jeton au nom de la cible | `session["preview"] = { targetUserId, startedAt, expiresAt }` ; aucun cookie nouveau | **Conforme** |
| 2. Vérifier à chaque requête que l'appelant est SA | `ActorContext` relit la **cible** en base à chaque requête | **Conforme sous condition** : il doit relire aussi **l'acteur** (toujours actif, toujours SA, MFA vérifié dans cette session). Si l'acteur n'est plus SA, l'aperçu s'arrête. |
| 3. Écritures refusées côté serveur | Middleware avant les routes, y compris allauth ; seules exceptions : quitter l'aperçu et se déconnecter | **Conforme**. Ces deux exceptions restent soumises au CSRF. |
| 4. Lectures calculées comme la cible | Sujet = cible dans `authorize` | **Conforme** |
| 5. Début, fin et refus journalisés | `PREVIEW.START`, `PREVIEW.END`, `PREVIEW.WRITE_DENIED` | **Conforme** |
| 6. Bandeau, sortie, expiration | En-tête `X-Raynox-Preview`, expiration **absolue** à 30 min côté serveur | **Conforme**. L'expiration doit rester **absolue** (calculée depuis `startedAt`) et non glissante. |
| 7. Pas d'aperçu d'un SA | `PREVIEW_TARGET_INVALID` | **Conforme** |

**Conditions supplémentaires [Recommandation] :**
1. L'état d'aperçu est **effacé** à toute nouvelle connexion, à la réauthentification et au changement d'identifiant de session : Django peut conserver les données de session lors du renouvellement de l'identifiant **[Hypothèse — à vérifier par Backend]**.
2. `POST /admin/preview` est refusé si un aperçu est déjà actif (il faut d'abord le quitter), pour que l'audit reste lisible.
3. Tests QA ajoutés (numéros v1.2 de L04) : AV-13 « pendant l'aperçu, une écriture depuis un **autre onglet** ou par `curl` avec le même cookie → 403 `PREVIEW_READ_ONLY` » ; AV-14 « après une nouvelle connexion du SA, plus d'aperçu » ; AV-15 « l'acteur n'est plus SA → fin de l'aperçu ».

### 11 bis.2 Règle C10 de L04 : absence visible avant la republication

**Constat du Backend** : avec C10 (« catégorie et dates des absences pour les **semaines publiées** »), une absence ajoutée **après** la publication d'une semaine devient visible tout de suite par les personnes qui ont Lecture, alors que les créneaux modifiés restent invisibles jusqu'à la republication (D-009).

**Décision de Cyber : C10 est confirmée, avec une précision de rédaction.** Ma recommandation antérieure (L04 Q-09 : « visible à la publication ») est **retirée**.

Raisons :
1. **D-009 porte sur le planning** (les créneaux préparés par l'éditeur), pas sur les absences. L03 §2.11 et `contrats-api.md` traitent l'absence comme un **fait**, non versionné. Pour la faire attendre la publication, il faudrait **copier les absences dans chaque publication**, ce qui ajoute une table et de la complexité pour un gain de confidentialité nul.
2. **Aucune information supplémentaire n'est révélée** : le lecteur aurait appris l'absence de toute façon à la republication, et il voit seulement la catégorie (« Absent » ou « Congés ») et les dates, sans motif (D-012).
3. **Le bénéfice opérationnel est réel** : savoir le matin même qu'un collègue est absent.
4. La protection qui compte est conservée : **rien** n'est visible pour les semaines **pas encore publiées**. On ne voit pas les congés à venir d'un collègue au-delà de l'horizon publié.

Rédaction corrigée de C10 (appliquée dans L04) : *« Avec Lecture sur R, l'utilisateur voit la catégorie et les dates des absences des salariés rattachés à R, **pour les semaines dont au moins une version a été publiée**, **dès leur enregistrement**, y compris si l'absence a été ajoutée après la dernière publication. Il ne voit ni l'auteur, ni les absences des semaines jamais publiées. »*

**[Décision à prendre par le propriétaire]** : le propriétaire peut préférer l'inverse (absences visibles seulement à la republication). C'est acceptable sur le plan de la sécurité, mais cela demande une copie des absences dans la publication (travail BDD et Backend).

---

## 11 ter. Tables ajoutées par L03 v2 (L03 §12.1)

### 11 ter.1 `api_idempotency` : réponses mémorisées pendant 24 h

**Verdict : accepté**, car le besoin est réel (un réessai après la coupure du proxy ne doit pas produire de doublon ni d'erreur trompeuse), et la durée est courte. Conditions :

1. **Autorisation avant rejeu.** Pour une requête rejouée, `authorize` est exécutée **avant** de renvoyer la réponse mémorisée. Si l'utilisateur a perdu ses droits entre-temps, il reçoit 403 ou 404, et non la réponse mémorisée (test L04 AT-08). La clé est déjà liée à son auteur (`user_id` dans la clé primaire) : une clé ne sert jamais à un autre compte.
2. **Aucun secret** : `temporaryPassword` remplacé par `null` avant l'enregistrement, et test automatique qui lit la table après une création de compte (L04 AT-09). Aucun jeton, aucune empreinte.
3. **Contenu** : la réponse est celle que l'auteur a déjà reçue, donc déjà filtrée par la projection de champs. Elle ne lui apprend rien de nouveau. Taille plafonnée (16 Ko, L03).
4. **Exclusions** : pas de vue `diag`, jamais dans l'audit, jamais dans un journal.
5. **Anonymisation et effacement** : le script d'anonymisation d'un salarié (L03 §7.3) supprime aussi les lignes d'`api_idempotency` qui le concernent. Sinon, elles disparaissent seules en 24 h. Avec une ligne par création, c'est sans enjeu en pratique.
6. **Sauvegardes** : ces lignes sont incluses dans `pg_dump`, donc présentes 30 jours dans les sauvegardes chiffrées. C'est accepté : les mêmes données existent de toute façon dans les tables métier.

### 11 ter.2 `allauth.usersessions` : adresses IP des sessions

**Verdict : accepté**, parce que c'est le moyen éprouvé de **révoquer toutes les sessions** d'un compte (T-19, L05 §4.6), conformément à la règle « ne pas développer soi-même ». Conditions :

1. **`USERSESSIONS_TRACK_ACTIVITY = False`**, comme le recommande la BDD : pas de mise à jour continue de l'IP ni de l'heure d'activité. La documentation d'allauth ne dit pas si l'IP est enregistrée à l'ouverture de la session même avec ce réglage. On suppose que **oui [Hypothèse — Backend à vérifier à l'installation]**.
2. **Durée = celle de la session** : la ligne disparaît avec la session (expiration, déconnexion, révocation). Backend vérifie que la purge des sessions expirées (`clearsessions`) supprime aussi ces lignes ; sinon, la purge est ajoutée au même job.
3. **Valeur réelle de l'IP** : derrière le proxy Netlify, l'IP vue par Django est probablement celle d'un serveur de Netlify ou de Render, et non celle du navigateur **[Hypothèse — prototype]**. Tant que l'en-tête fiable n'est pas identifié (L05 T-07), cette IP **ne doit pas** être présentée comme celle de l'utilisateur, ni servir à une décision de sécurité. Elle ne doit **jamais** être copiée dans `audit_event` : l'audit suit sa propre règle (§11, point 4).
4. **Accès** : l'utilisateur voit ses propres sessions (U-09) ; le SUPER_ADMIN, celles des autres (U-10). Ni `raynox_readonly`, ni les vues `diag`.

### 11 ter.3 `DELETE` accordé à `raynox_app` sur `api_idempotency`

**Verdict : accepté.** C'est une table **technique** : supprimer à tort l'une de ses lignes ne fait perdre qu'une protection contre les doublons pendant quelques heures, aucune donnée métier. Conditions :
1. Pas d'`UPDATE` sur `api_idempotency`. (v1.3) Le `DELETE` technique de `raynox_app` couvre aussi `django_session`, `usersessions` et `django_cache` (famille A du §8, L03 v3), et **aucune autre table technique**. Le test automatique des droits (L03 §5.2) échoue si `DELETE` apparaît sur une table imprévue.
2. La requête de purge est **unique**, écrite en dur dans le code (`WHERE created_at < now() - interval '24 hours'`), sans paramètre venant de l'utilisateur.
3. Le principe « l'application ne supprime pas de données métier » reste intact. La liste complète des tables où `raynox_app` peut supprimer (L03 §2.18 : droits, rattachements, brouillon, absences, jours fériés, notes, idempotence) est **relue par Cyber à chaque migration** qui la modifie.

### 11 ter.4 Autres points de L03 §12.1

- **`must_change_password`** : le blocage est fait **côté serveur** dans `ActorContext`. Seuls le changement de mot de passe, `/me` et la déconnexion restent permis. Test L04 AT-07.
- **`day_note_published`** : deux copies du texte, purgées et nettoyées ensemble (§8). Rendu en texte brut dans les deux cas (T-11).

---

## 12. Sources

Consultées le **2026-10-23**, sauf mention contraire.

| Source | Utilisée pour | Statut |
|---|---|---|
| [Neon — Security overview](https://neon.com/docs/security/security-overview) | TLS exigé, `verify-full`, AES-256 au repos, sauvegardes internes chiffrées, liste blanche d'IP réservée au forfait Scale | Lu |
| [Neon — GDPR compliance and Neon (16 janvier 2025)](https://neon.com/blog/gdpr-compliance-and-neon) ; [neon.com/dpa](https://neon.com/dpa) | DPA intégré aux conditions | Billet lu ; DPA vu par les résultats de recherche (modifié le 20 août 2025) |
| [Render — TLS](https://render.com/docs/tls) | Certificats gérés gratuits, redirection HTTP → HTTPS | Lu (versions TLS et HSTS non mentionnées) |
| [Render — DPA](https://render.com/dpa) | Existence d'un DPA | Contenu non lisible — [Non vérifié] |
| Netlify : DPA (`netlify.com/pdf/netlify-dpa.pdf`) et page RGPD | DPA incorporé par référence, avec clauses contractuelles types | Vu par les résultats de recherche — [Non vérifié en lecture directe] |
| allauth User Sessions ([introduction](https://docs.allauth.org/en/latest/usersessions/introduction.html), [configuration](https://docs.allauth.org/en/latest/usersessions/configuration.html)) | Suivi des sessions, `USERSESSIONS_TRACK_ACTIVITY` | Vérifié par la BDD (L03 v2) le 2026-10-23 ; non relu par Cyber |
| [CNIL — Référentiel durées de conservation RH](https://cnil.fr/fr/referentiel-durees-conservation-donnees-rh) | Nature du référentiel | Page lue le 2026-10-22 ; PDF non lu |
| L01 v2, L02 v2, L03, L04, L05 v2, `contrats-api.md`, `regles-metier.md`, rapports BDD et Backend | Faits vérifiés par les autres agents (Neon : historique 6 h, rôles, quotas ; GitHub : rétention 1 à 400 jours ; Render : retour arrière sans la base) | Repris avec la mention « vérifié par l'Architecte / la BDD » |
