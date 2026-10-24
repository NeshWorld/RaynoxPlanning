# Revue croisée — Étape 4 — Agent 3 (Backend / API)

| Champ | Valeur |
|---|---|
| Date | 2026-10-23 et 2026-10-24 (travail interrompu deux fois par une limite d'usage, puis repris) |
| Documents relus | L11 v2 ; L03 v2 puis **v3** et `rapports/etape3-bdd.md` ; L04 v1.1 puis **v1.2** ; `strategie-protection-donnees.md` (§11 bis, §11 ter) ; L09 v1 puis v1.1 (§2.4, §11) ; revues `qa.md`, `cybersecurite.md`, `bdd.md`, `architecte.md` et les points de `frontend.md` transmis par l'orchestrateur ; décision **D-022** |
| Fichiers modifiés | `contrats-api.md` → **v1.1** (journal des changements au §0 bis, C-1 à C-19) ; `regles-metier.md` → **v1.1** |
| Contraintes respectées | Aucun code applicatif, aucune installation, aucune commande git, aucun secret. Deux petits scripts de vérification et d'édition ont été exécutés dans le dossier temporaire de la session, hors du projet. |

---

## 1. Constats par gravité

Les constats viennent de mes relectures et des revues des autres agents sur **mes** fichiers.

### 1.1 Majeurs (corrigés)

| # | Constat | Origine | Correction |
|---|---|---|---|
| B-M1 | Un **lecteur** recevait les créneaux de ses collègues dans d'autres rayons, leurs voisins et les alertes qui les concernent (contraire à L04 S-07) | Cyber API-1 | `contrats-api.md` §3.3.2 : pour Lecture, rien des autres rayons, seulement **ses propres** créneaux ailleurs, **ses propres** voisins et **ses propres** alertes ; totaux d'un collègue limités au rayon (L04 v1.2 C2) |
| B-M2 | Limitation de débit **par IP** derrière le proxy : l'IP est commune à tous, donc un attaquant bloquerait tout le monde | Cyber API-2 | Nouveau §5.2 bis : limites **par compte** (connexion), par utilisateur (lectures et écritures), plafond **global** ; aucune limite par IP avant la preuve du prototype ; usage de l'IP transmise par Netlify **seulement après** `x-nf-sign` et seulement si le prototype prouve que Netlify réécrit l'en-tête (limite secondaire haute, audit tronqué) |
| B-M3 | Rejeu d'une réponse mémorisée sans revérifier les droits | Cyber API-3, condition §11 ter.1 | §4.3 : **`authorize` toujours exécutée avant** toute lecture d'`api_idempotency` ; refus → 403 ou 404, jamais la réponse mémorisée (test L04 AT-08) |
| B-M4 | Notes publiées dans `notes_snapshot` ; « déjà publié » comparait seulement `draft_version` ; défaut contradictoire d'`audience` | BDD 2-01 à 2-03, QA DQ-6 | Lecture de **`day_note_published`** ; « déjà publié » si `draft_version` **et** `notes_version` sont inchangés ; état « modifications non publiées » et diagnostic avec les notes ; colonne `audience` **retirée** (L03 v3 B-02) ; notes du magasin versionnées (B-03) |
| B-M5 | Le contrôle préalable des chevauchements ne couvrait que le planning, alors que la base (L03 v3 B-01) refuse aussi un chevauchement entre deux semaines voisines du même rayon : le refus serait arrivé sans détail | BDD 2-04, 3-01 | §3.4.2 étape 9 et `regles-metier.md` R-8 : comparaison avec les brouillons du même rayon des semaines voisines ; `department_id` toujours recopié depuis le planning ; cas T-74 |
| B-M6 | Les sondes de santé de Render, non signées, auraient fait échouer chaque déploiement en 403 | Architecte A-02 | `GET /healthz`, hors `/api/`, **seul** chemin exempté de signature (liste blanche exacte, test sur toutes les routes) ; `/api/v1/health` reste signé pour le réveil |
| B-M7 | Proxy signé décrit comme passant par `_redirects` | Architecte A-01 | §1.1 : règle signée dans **`netlify.toml`**, cible remplacée au build selon le contexte, un secret de signature par contexte |
| B-M8 | La table de cache des compteurs n'existait pas, et l'API ne peut pas la créer | Architecte A-04 | §5.2 bis : `django_cache` (L03 v3 §2.17 ter), créée par migration, clés en empreinte HMAC |

### 1.2 Moyens (corrigés)

| # | Constat | Origine | Correction |
|---|---|---|---|
| B-m1 | Code d'une écriture sur un rayon sans droit non précisé | QA Q-QA-3, L04 v1.2 §4.1 | §1.6 bis : Lecture → 403 `FORBIDDEN` ; aucun droit → 403 `FORBIDDEN_DEPARTMENT` ; objet non visible → 404 ; exemples testables |
| B-m2 | Route « contrat » supposée par L04 AA-06 | QA DQ-2 | Tranché par L04 v1.2 : **pas** de route hors administration (§3.8c). J'avais d'abord proposé une route : je l'ai retirée, Cyber ayant la responsabilité de L04 |
| B-m3 | Aucun endpoint pour J-02 | QA DQ-4 / Q-QA-5 | `GET /api/v1/me/login-history` (§3.6b), 403 en aperçu, sans IP tant qu'elle n'est pas fiable |
| B-m4 | Aperçu : conditions de Cyber (acteur relu, expiration absolue, refus d'un second aperçu, effacement à la connexion) | Cyber §11 bis.1, L04 v1.1 / v1.2 | §3.10 : tout intégré, nouveau code 409 `PREVIEW_ALREADY_ACTIVE` ; si L07 reporte la fonction, **aucune route montée** en production (Cyber API-6, QA C-01) |
| B-m5 | Purges courtes par une « tâche planifiée » | Architecte A-06, L03 v3 §7.1 | Purge **par l'API**, au plus une fois par heure, requêtes écrites en dur (`api_idempotency`, sessions expirées, cache) |
| B-m6 | Mot de passe temporaire « 16 caractères » contre « 4 mots » | QA C-08, Cyber L05 §4.8 bis | Règle de Cyber : 4 mots en minuscules séparés par des tirets, liste d'au moins 7 776 mots, `secrets`, valable 72 h, affiché une fois, à changer à la première connexion |
| B-m7 | « Total du rayon » sans définition | QA C-05 | `regles-metier.md` R-2.1 : « Heures planifiées dans ce rayon » (créneaux du planning, renforts entrants compris, pauses non comprises) et « Heures de l'équipe, tous rayons » ; champs `departmentTotals` |
| B-m8 | Cadence de réessai différente dans la maquette | QA C-04 | §4.2 **confirmé et fait foi** : 1, 2, 4, 8 s puis toutes les 10 s, **arrêt à 90 s**, bouton [Réessayer] ; maquette à aligner ; durée revue après la mesure du prototype |
| B-m9 | Paramètres incomplets ; `updated_at` peu fiable pour le verrouillage ; bornes de contrat absentes | BDD 2-06 à 2-08 | `breakRule`, `contractToleranceMinutes`, `shortNoticeDays` ; `updated_at` écrit explicitement avec microsecondes et test ; `weeklyMinutes` de 60 à 2 880 |
| B-m10 | Besoins d'interface : cellules « modifié » sans seconde requête ; droits enregistrés case par case | Revue UI/UX | `unpublishedChanges.changedDays` et `publishedWorkedMinutesInDepartment` ; `PUT /admin/users/{id}/permissions` **par lot**, transactionnel, avec `expectedGrants` (409) et une ligne d'audit par rayon |
| B-m11 | Réauthentification non montrée sur l'écran des droits | QA C-07 | §3.9.4 : 403 `REAUTH_REQUIRED`, puis boîte de confirmation et rejeu ; confirmation explicite pour l'Édition |

### 1.3 Mineurs (corrigés)

- `key` renommée `idempotency_key` ; succès seulement (BDD 2-05).
- Phrase inexacte « page lue par l'Architecte » sur Django Ninja et la CSRF : corrigée en **[Non vérifié en source primaire]** (Architecte A-14).
- `break_rule` : valeurs alignées sur le `CHECK` de L03 (A à D).
- Lecture de ses sessions pendant un aperçu → 403 (Q-QA-4).

### 1.4 Ajouts demandés (décisions et hypothèses)

- **H-Q16** (L11 Q16, précisée par l'orchestrateur, **non validée** par le propriétaire) : deux créneaux qui se touchent **exactement**, à minuit ou à une autre heure, forment **une seule période** ; un écart, même de 15 min, donne deux périodes ; fusion par journée entière et transitive ; la pause reste calculée par jour de début. Cas T-49, T-62, T-63, T-64 (variantes « stricte » prévues).
- **D-022** : alerte **`SHORT_NOTICE_CHANGE`**, jamais bloquante (`regles-metier.md` R-10, `contrats-api.md` §3.3.3 et §3.5). Elle porte sur chaque couple (salarié, jour) modifié par rapport à la dernière publication. Elle se déclenche à moins de `short_notice_days` jours (7 par défaut, en jours calendaires), par rapport à la date du jour à Paris calculée par le serveur ; le passé est compris. Elle est rappelée dans la confirmation de publication. Libellé proposé : « Modification à moins de 7 jours : samedi 31 octobre (dans 2 jours). Pensez à prévenir Noé Garnier. » Cas T-65 à T-73 et T-75.
- **Code du travail** (indication seulement) :
  - temps partiel : délai de prévenance de **7 jours ouvrés** à défaut d'accord (L3123-11, L3123-31). Un accord peut le réduire jusqu'à 3 jours ouvrés, avec des contreparties en dessous de 7 jours ouvrés (L3123-24) ;
  - L3123-24 a été lu sur Légifrance le 2026-10-24 **[Vérifié]** ; les autres articles et l'arrêt de 2016 n'ont été vus que via des résultats de recherche **[Non vérifié]** ;
  - aucun délai légal général trouvé pour les temps pleins.
- Cas QA T-42 à T-63 intégrés ; valeurs **recalculées** par le Backend avec `zoneinfo` : identiques à celles de QA.

---

## 2. Vérifications réalisées

| Fait | Source | Statut |
|---|---|---|
| Valeurs de T-42 à T-61, T-63, T-64 ; jours de la semaine pour D-022 | Calcul Python (`zoneinfo`), hors projet | [Vérifié par calcul] |
| Article L3123-24 du Code du travail (3 et 7 jours ouvrés) | https://www.legifrance.gouv.fr/codes/id/LEGIARTI000006902564/2026-08-06, consulté le 2026-10-24 | [Vérifié] |
| L3123-11, L3123-31 (7 jours ouvrés à défaut d'accord), Cass. soc. 9 novembre 2016 n° 15-19401 | Résultats de recherche citant code.travail.gouv.fr, Légifrance, CFDT, le 2026-10-24 | [Non vérifié en source primaire] |
| Django Ninja : CSRF automatique pour l'authentification par cookie | Résultats de recherche seulement | [Non vérifié en source primaire] (rétrogradé) |
| Netlify : réécriture de `x-nf-client-connection-ip` ; code renvoyé à la coupure de 26 s ; transit de `Set-Cookie` | — | [Non vérifié] : prototype (L09 P-04, P-08 ; RB-17) |
| Façon dont allauth limite les tentatives (par IP ou par compte) et construit ses clés de cache | — | [Hypothèse] : à lire à l'installation |
| Conservation des données de session par Django lors d'un changement d'identifiant (`cycle_key`) | — | [Hypothèse] : on efface l'aperçu explicitement à la connexion |

---

## 3. Corrections faites (résumé)

- **`contrats-api.md` v1.1**, entrées C-1 à C-19 du §0 bis. Principaux points :
  - §1.1 : `netlify.toml` et `/healthz` ;
  - §1.6 bis : 403 ou 404 ;
  - §2.2 : sessions et aperçu ;
  - §3.3.2 : projection pour les lecteurs, totaux, `changedDays`, notes, absences ;
  - §3.4.2 : chevauchements entre semaines ;
  - §3.5 : `notes_version` et `day_note_published` ;
  - §3.6b : historique de connexions ;
  - §3.8b et §3.8c : notes sans `audience`, pas de route « contrat » ;
  - §3.9.3 et §3.9.4 : mot de passe à 4 mots, droits par lot, réauthentification ;
  - §3.9.6 : paramètres ;
  - §3.10 : conditions de l'aperçu, non monté si reporté ;
  - §4.2 : réessais confirmés ;
  - §4.3 : idempotence et purge ;
  - §5.2 bis : limitation de débit, IP, cache, purges ;
  - §7 : état des écarts.
- **`regles-metier.md` v1.1** :
  - R-2.1 : total du rayon ;
  - R-3.2 : `break_rule` ;
  - R-7.1 : H-Q16 précisée ;
  - R-8 : même rayon et semaines voisines ;
  - R-10 : D-022 ;
  - alerte `SHORT_NOTICE_CHANGE` ;
  - cas T-42 à T-75 ;
  - champs `decisions` et `error` du format des cas.

---

## 4. Désaccords et points ouverts

| # | Avec | Point | Position Backend |
|---|---|---|---|
| D-1 | L07 (report de « Voir en tant que… » après l'alpha) | Contraire au cahier §3.6 ; tout le reste (L04, contrats, maquettes, L10) le prévoit au MVP | **Désaccord sur le fond**, comme QA : je recommande de le garder au MVP, car le contrat et ses tests sont prêts. Si le propriétaire confirme le report : routes **non montées** (déjà écrit). |
| D-2 | L08 §11.2 | Aperçu de 15 min | Je garde **30 min** (L04, Cyber) ; L08 à aligner |
| D-3 | Maquette de démarrage | Réessais toutes les 5 s puis 15 s sans fin | `contrats-api.md` §4.2 fait foi (arrêt à 90 s, bouton) ; maquette à aligner |
| D-4 | L03 (demandes nouvelles, pas un désaccord) | Il manque `business_setting.short_notice_days` (D-022), `app_user.temporary_password_expires_at` (validité de 72 h) et `DELETE` pour `raynox_app` sur `django_session` (purge par l'API) | À ajouter dans L03 v4 (`contrats-api.md` §7.1) |
| D-5 | Ma proposition retirée | Route de lecture d'un contrat | Je me range à L04 v1.2 (moins de surface d'attaque, aucune perte fonctionnelle) |
| D-6 | Ma proposition retirée | Lecteurs : créneaux « autre rayon, sans nom » | Je me range à Cyber (API-1) |
| D-7 | Pause et H-Q16 | Une nuit coupée à minuit peut perdre une minute de pause (arrondi sur deux jours) | Accepté pour le MVP ; question au propriétaire (`regles-metier.md` §12) |

## 5. Questions pour le propriétaire (nouvelles ou précisées)

1. **Q16** : deux créneaux qui se touchent exactement = une seule période, un écart de 15 min = deux périodes ? La pause reste-t-elle calculée par jour de début ?
2. **D-022** : délai de l'avertissement à 7 jours calendaires, ou 10 pour couvrir les 7 jours ouvrés légaux des temps partiels ?
3. **« Voir en tant que… »** : au MVP (recommandé, cahier §3.6) ou après l'alpha (L07) ?
4. Les questions DM-6, DM-7, DM-8 et Q4 (absences visibles tout de suite) restent ouvertes dans L11.
