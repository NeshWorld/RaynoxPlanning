# Revue croisée — Étape 4 — Agent 5 (Cybersécurité)

| Champ | Valeur |
|---|---|
| Relecteur | Agent 5 — Cybersécurité |
| Date | 2026-10-23 |
| Angle de revue | **Surfaces d'attaque** : ce qu'un utilisateur, un ex-utilisateur ou un attaquant externe pourrait lire, modifier ou bloquer |
| Documents relus | L11 v2, `contrats-api.md`, L03 v2, L09, L10, L07, maquettes `planning-semaine-v2.html`, `admin-droits.html`, `demarrage-connexion.html` |
| Fichiers de l'Agent 5 corrigés | L04 (v1.2), L05 (v2.2), `strategie-protection-donnees.md` (v1.1) |

**Gravités** :
- **Élevée** : à corriger avant le développement de la partie concernée ;
- **Moyenne** : à corriger avant la phase indiquée ;
- **Faible** : amélioration ou incohérence documentaire ;
- **Info** : constat positif ou point à garder en tête.

Aucun constat ne crée de nouveau **risque bloquant** : les RB-01 à RB-18 de L05 restent la liste de référence.

---

## 1. Synthèse

L'ensemble est **solide** du point de vue des surfaces d'attaque :
- refus par défaut ;
- projection des champs ;
- 404 indiscernables ;
- signature du proxy fermée par défaut ;
- `SameSite=Strict` + CSRF ;
- aucun jeton dans le JavaScript ;
- tests des droits PostgreSQL ;
- procédure de fuite de secret complète.

**Aucun document ne demande un secret au propriétaire ni n'en contient.**

Les quatre points les plus importants :

1. **Moyenne** — `contrats-api.md` §3.3.2 donne à un lecteur (Lecture seule) les créneaux de ses collègues **dans d'autres rayons** et les alertes qui les concernent. L04 (S-07) ne le prévoit pas.
2. **Moyenne** — **Limitation de débit par IP derrière le proxy** : tous les utilisateurs semblent venir de la même adresse. Un attaquant pourrait bloquer la connexion de tout le monde (`contrats-api.md` §5.2, L09 SC-16).
3. **Moyenne** — **Rejeu d'une réponse mémorisée** (`api_idempotency`) : `contrats-api.md` §4.3 ne dit pas que l'autorisation est revérifiée avant de renvoyer la réponse.
4. **Moyenne** — **Clé privée `age` en clair** sur un PC sous Windows 11 Home, probablement sans BitLocker (L10 module G).

---

## 2. Constats par document

### 2.1 `contrats-api.md` (Backend)

| # | Gravité | Section | Constat | Correction proposée |
|---|---|---|---|---|
| API-1 | **Moyenne** | §3.3.2 (`externalShifts`, `neighbors`, `alerts`) | Pour Lec(R), le contrat renvoie les créneaux publiés des collègues dans d'autres rayons (`kind: "OTHER_DEPARTMENT"`), ainsi que leurs voisins et les alertes de repos qui les concernent. L04 S-07 dit **Non** pour Lecture. Un salarié apprendrait ainsi les horaires de ses collègues ailleurs, et les alertes de gestion qui les concernent. | Pour Lec(R) : **aucun** `externalShifts` ni `neighbors` pour les collègues ; seules ses **propres** alertes. L04 C2 est précisée en v1.2. Les éditeurs (Éd(R), SA) gardent le comportement actuel (C4). |
| API-2 | **Moyenne** | §5.2 (limitation de débit), §2.2 (`/auth/login`) ; aussi §3.1 (`/health` « par client ») | Tant que l'en-tête fiable de l'IP n'est pas identifié (prototype P-08), `REMOTE_ADDR` est l'adresse d'un serveur Netlify ou Render, **commune à tous**. Une limite par IP (connexion d'allauth si elle compte par IP **[Non vérifié]**, `/health` limité « par client ») permettrait à un attaquant de **bloquer tout le monde**, ou de bloquer le réveil. | Écrire dans le contrat : limites **par compte** pour la connexion ; limites par IP **désactivées ou très hautes** jusqu'au résultat de P-08 ; `/health` limité globalement de façon large (ou pas du tout : il ne lit rien). Voir L05 T-07 (v2.2). |
| API-3 | **Moyenne** | §4.3 (idempotence) | Le texte ne dit pas que, pour un réessai, `authorize` est exécutée **avant** de renvoyer la réponse mémorisée. Sans cela, un utilisateur dont les droits viennent d'être retirés pourrait relire pendant 24 h la réponse d'une création. | Ajouter : « la policy est évaluée avant toute lecture de `api_idempotency` ; refus → 403 / 404, jamais la réponse mémorisée » (L04 AT-08, `strategie-protection-donnees.md` §11 ter.1). |
| API-4 | Faible | §3.4, §3.5, §3.8b (écritures) | Le code renvoyé pour une écriture sur un rayon sans droit n'est pas précisé (question QA Q-QA-3). | Tranché dans **L04 §4.1 v1.2** : Lecture → 403 `FORBIDDEN` ; aucun droit → 403 `FORBIDDEN_DEPARTMENT` ; objet précis non visible → 404. À reprendre dans le contrat. |
| API-5 | Faible | §4.3 (tableau `api_idempotency`) ; §3.8b (`notes_snapshot`) | Ces passages sont antérieurs à L03 v2 : colonne `key` (devenue `idempotency_key`), purge par « tâche planifiée » (devenue purge par l'API), `notes_snapshot` (devenue `day_note_published`). | Aligner sur L03 v2 §2.17 bis et §2.13.1. |
| API-6 | Faible | §3.10 et L07 | L07 reporte « Voir en tant que… » **après l'alpha**. | Si c'est confirmé : **ne monter aucune route d'aperçu** en production avant son développement complet et ses tests (une route à moitié faite est une surface d'attaque gratuite). |
| API-7 | Info | §1.5, §1.6, §2.2, §2.7, §3.9.3 | Le corps 404 est unique ; les 403 de signature sont génériques ; les messages ne contiennent pas de données techniques ; le message de connexion est identique que le compte existe ou non ; il n'existe pas de route « mot de passe oublié » ; `temporaryPassword` est affiché une fois et jamais rejoué ; aucune route n'attribue SUPER_ADMIN ; `Cache-Control: no-store` est posé partout, erreurs comprises ; le client allauth `app` est désactivé. | Conforme à L04 et L05. |
| API-8 | Info | §1.6, ordre de priorité | Le 422 de schéma passe avant le 404 de visibilité. Cela ne révèle rien, puisque le schéma ne dépend pas des données. | Accepté. |

### 2.2 `L03-schema-relationnel.md` v2 (BDD)

| # | Gravité | Section | Constat | Correction proposée |
|---|---|---|---|---|
| BDD-1 | **Moyenne** | §2.6, §10.3 q. 3 | Les déclencheurs d'audit sur `department_permission` et `app_user.global_role` restent « à trancher ». | **Obligatoires**, étendus à `app_user.is_active` (`strategie-protection-donnees.md` §11, point 3). Le déclencheur n'écrit dans `details` que des champs de la liste blanche (ancien et nouveau niveau, identifiants). |
| BDD-2 | Faible | §7.3 (anonymisation) | Le script ne supprime pas les lignes d'`api_idempotency` liées au salarié, ni les sessions (`django_session`, `usersessions`) du compte neutralisé (« via le code Django » seulement pour le MFA). | Ajouter ces deux suppressions, ou renvoyer explicitement à une commande Django qui les fait, puis la tester. |
| BDD-3 | Faible | §2.16 (`client_ip_prefix`) | La colonne existe, mais rien ne dit qu'elle doit rester vide. | Rester `NULL` tant que le prototype n'a pas identifié l'en-tête fiable ; ensuite `/24` ou `/48`, sur les événements d'authentification seulement. |
| BDD-4 | Info | §10.3 | Les réponses de Cyber sont au §11 de `strategie-protection-donnees.md` : RLS non exigée au MVP (réexamen avant de vraies données) ; pas de noms dans `diag` ; pas d'alerte fondée sur le brouillon d'un autre rayon ; sauvegardes de 30 jours acceptées. | À reporter dans L03. |
| BDD-5 | Info | §2.17 bis, §2.18 | `DELETE` de `raynox_app` limité à `api_idempotency` parmi les tables techniques, et couvert par le test CI des droits. | Accepté (`strategie` §11 ter.3). |

### 2.3 `L09-plan-tests.md` (QA) : couverture des risques bloquants

| RB | Couvert par | Avis |
|---|---|---|
| RB-01 | gitleaks (PR + historique), contrôle du bundle | Couvert |
| RB-02 | Phase 1 | Couvert, mais **aucun test explicite** ne vérifie que le bundle ne contient aucune chaîne de connexion ni aucun hôte Neon. Le contrôle du bundle (§6) le fait en partie : suffisant. |
| RB-03 / RB-04 | Table §3.2, IDOR, canari, BR-01 à BR-09 | Couvert ; très bon test de complétude des identifiants L04 |
| RB-05 | SC-14 (application) | MFA des **comptes techniques** : vérification manuelle à ajouter explicitement à la recette §9.3 (case « MFA actif sur GitHub, Netlify, Render, Neon et la messagerie ») |
| RB-06 | Phase 1 | **Pas de test explicite** visible : voir QA-3 |
| RB-07 | §7.1, §7.2 | Couvert |
| RB-08 | SG-07, P-03, CS-01 | Couvert |
| RB-09 | §3.6 | Couvert (à reporter si l'aperçu est reporté) |
| RB-10 | DB-01 à DB-12 | Couvert (DB-12 excellent) |
| RB-11 | Ruff `S`, règles propres | Couvert |
| RB-12 | BR-06, P-06 | Couvert |
| RB-13 | Phase 5, manuel | Couvert (relève du juriste) |
| RB-14 | Phase 2 | **Pas de test concret** : voir QA-1 |
| RB-15 | pip-audit / npm audit chaque nuit | Couvert |
| RB-16 | SG-13, tests de configuration | Couvert |
| RB-17 | P-01a à P-01f | Couvert |
| RB-18 | SG-01 à SG-12, CS-01 à CS-03 | Couvert |

| # | Gravité | Section | Constat | Correction proposée |
|---|---|---|---|---|
| QA-1 | **Moyenne** | §6, phase 2 | RB-14 (journaux sans secrets ni données) n'a pas de test. | Test pytest qui capture les journaux techniques (`caplog`) pendant : une connexion échouée, une connexion réussie, une création de compte (mot de passe temporaire), une réinitialisation, une note, une erreur 500 provoquée. Échec si on y trouve le mot de passe saisi, le mot de passe temporaire, une valeur de cookie, le texte de la note, un corps de requête ou une chaîne de connexion. |
| QA-2 | **Moyenne** | SC-16 | Le test ne couvre pas le cas « toutes les requêtes viennent de la même IP (le proxy) ». | Ajouter : 10 échecs sur le compte A n'empêchent pas le compte B de se connecter, avec la même `REMOTE_ADDR` (L05 T-07 v2.2). |
| QA-3 | Faible | Phase 1 | RB-06 n'a pas de test explicite. | Test : `PASSWORD_HASHERS[0]` est Argon2 ; un compte créé a une empreinte au format `argon2$argon2id$…` ; les paramètres respectent au moins m = 19 MiB, t = 2, p = 1 (L05 §4.1). |
| QA-4 | Faible | §3.6 | Les numéros AV-09 à AV-12 de L09 sont différents de ceux que L04 v1.1 avait ajoutés. | **Corrigé dans L04 v1.2** : les ajouts de Cyber deviennent AV-13 à AV-15. Les ajouter à L09 : autre onglet ou `curl`, reconnexion du SA, acteur qui n'est plus SA. |
| QA-5 | Faible | §3.8 | La liste « AT-01 à AT-06 » ne reprend pas AT-07 à AT-09 (L04 v1.1) : mot de passe temporaire, autorisation avant rejeu, aucun secret dans `api_idempotency`. ID-S7 couvre partiellement AT-09. | Reprendre AT-07 à AT-09. AT-08 est le test de API-3. |
| QA-6 | Faible | §9.2, phase 2 | Les tests AV figurent en phase 2 alors que L07 reporte l'aperçu après l'alpha. | Aligner sur la décision de L07. Ajouter un test « aucune route `/admin/preview` montée » tant que la fonction n'est pas livrée. |
| QA-7 | Info | §5.3, §5.4 | Fiche prototype P-01 à P-10 et tests de signature SG-01 à SG-14 : complets et conformes à L05 T-28. | — |

### 2.4 `L10-plan-formation-superadmin.md` (Documentation)

| # | Gravité | Section | Constat | Correction proposée |
|---|---|---|---|---|
| DOC-1 | **Moyenne** | Module G (`age-keygen -o C:\RaynoxCles\age-cle-privee.txt`) | La clé privée est stockée **en clair** sur le PC. Sous Windows 11 Home, BitLocker n'est normalement pas disponible **[Non vérifié pour ce PC]**. Le vol ou la perte du PC (ou de la clé USB) suffit alors à lire **toutes** les sauvegardes, pour qui accède aussi aux artefacts. | Protéger le fichier de clé par une **phrase de passe** : `age-keygen` envoyé à `age -p` produit un fichier `.age` ; `age -d -i` le déchiffre en demandant la phrase **[Vérifié : README d'age, 2026-10-23]**. Phrase notée sur papier et rangée séparément. Activer le « chiffrement de l'appareil » de Windows s'il est proposé. `strategie-protection-donnees.md` §3.1 et §5.6 sont mis à jour. |
| DOC-2 | Faible | §3.2 (données de test en SQL) | Le script s'exécute dans l'éditeur SQL de Neon avec le rôle d'administration (membre de `neon_superuser`), en préproduction. C'est acceptable (données inventées), et le texte interdit bien la production. | Préférer, quand c'est possible, `psql` avec `raynox_owner` (moindre privilège, transactions garanties). Garder l'interdiction absolue en production. |
| DOC-3 | Faible | §3.3 (fuite de secret), ligne `DATABASE_URL` | Il manque la vérification d'**intégrité** après une fuite du rôle `raynox_app` : un attaquant a pu **modifier** des données. | Ajouter à l'étape 5 : comparer les comptes de lignes et la dernière publication à la sauvegarde du jour (`strategie` §9.1) ; restaurer si nécessaire. |
| DOC-4 | Info | §3.3 en entier | La procédure est conforme au cahier des charges §8.9 : révoquer d'abord, `\password` plutôt qu'`ALTER ROLE … PASSWORD`, aucune valeur dans le carnet, rapport gitleaks non partagé, pas de retour à l'ancien secret. **Aucune étape ne demande de transmettre un secret.** | — |
| DOC-5 | Info | Module H, D-06, D-07 | MFA par passkey ou TOTP, pas de SMS ; codes de secours imprimés ; break-glass par GitHub sans porte dérobée, répété en préproduction ; dépôt hors de OneDrive. | Conforme à L05 §4.9 et §4.10. |

### 2.5 `L07-plan-developpement.md` (Orchestrateur)

| # | Gravité | Section | Constat | Correction proposée |
|---|---|---|---|---|
| PLAN-1 | **Moyenne** | Phase 0, critères | Seuls 2 des contrôles du prototype figurent dans les critères (cookie aller-retour, 403 sans signature). Le cookie peut « marcher » alors que des attributs sont perdus, ou que le CDN met une réponse en cache. | Critère : « fiche **L09 §5.3 (P-01a à P-10) entièrement réussie et consignée** », notamment : deux `Set-Cookie` intacts avec leurs attributs (P-01a, P-01b), refus d'une signature d'un autre contexte (P-03), pas de cache CDN (P-06), CSRF à travers le proxy (P-07), en-têtes reçus (P-08). |
| PLAN-2 | **Moyenne** | Phase 0, « le prototype est jeté » | Jeter le code ne suffit pas : le prototype a créé des **secrets et des accès** (projet Neon et ses rôles, secret de signature, service Render, `DJANGO_SECRET_KEY`). | Ajouter : supprimer le projet Neon et le service Render du prototype, ou **régénérer** tous leurs secrets avant de les réutiliser ; ne jamais reprendre en production un secret du prototype. |
| PLAN-3 | Faible | Phase 1, critères | Il manque plusieurs contrôles de configuration déjà testés par L09 : secrets de signature **distincts** entre production et previews, `CSRF_TRUSTED_ORIGINS` et `ALLOWED_HOSTS` exacts, `DEBUG = False`, admin non montée, déclencheurs d'audit, job de break-glass. | Ajouter « SG-01 à SG-14, CS-01 à CS-05, DB-01 à DB-12 au vert » (référence L09) et la répétition du break-glass en préproduction. |
| PLAN-4 | Faible | Phases 2 et 3 | Les critères de sécurité de ces phases ne sont pas listés : rejeu idempotent revérifié (AT-08), erreurs sans fuite (AF-02), journaux propres (RB-14, QA-1), en-têtes CSP et HSTS, tests XSS sur les notes (AA-10). | Les ajouter, en renvoyant à L09. |
| PLAN-5 | Info | « Après l'alpha » | Reporter « Voir en tant que… » réduit la surface d'attaque du MVP. | **D'accord**, avec la condition API-6. |

### 2.6 L11 v2 (Orchestrateur)

| # | Gravité | Point | Constat | Correction proposée |
|---|---|---|---|---|
| DEC-1 | Faible | S1 (MFA) | « Comptes de test : facultatif ». Or `contrats-api.md` §2.6 rend le MFA obligatoire pour **toute** personne qui a Édition, et L09 SC-14 le teste. | Garder la règle du contrat (Édition ⇒ MFA, dès l'alpha) : plus simple, sans exception à coder, et peu contraignante pour 3 personnes. Sinon, documenter l'exception et son test. |
| DEC-2 | Faible | S6 (IP tronquée) | La recommandation « tronquée » doit préciser : **rien** avant que le prototype ait identifié l'en-tête fiable. | Reformuler (BDD-3). |
| DEC-3 | Info | §C « Voir en tant que… » | La validation par Cyber est **faite** (`strategie` §11 bis.1). | Mettre à jour la mention « validation Cyber en cours ». |
| DEC-4 | Info | §C RLS | Cyber accepte l'absence de RLS au MVP, avec réexamen avant de vraies données. | Le désaccord peut être marqué « levé sous condition ». |

### 2.7 Maquettes v2 (Frontend)

| # | Gravité | Fichier | Constat | Correction proposée |
|---|---|---|---|---|
| UI-1 | Faible | `admin-droits.html` | Les phrases de passe d'exemple (quatre mots réels reliés par des tirets) ont **exactement** le format des vraies phrases provisoires. Le cadrage §2 règle 2 interdit les secrets fictifs qui ressemblent à de vrais. | Remplacer par une valeur manifestement factice, par exemple `exemple-exemple-exemple-exemple`, ou `CHANGE_ME`. |
| UI-2 | Faible | L08 §11.2 / `planning-semaine-v2.html` | L08 indique 15 min pour l'aperçu ; la maquette affiche « 30 min après le début » ; `contrats-api.md` et L04 disent 30 min. | **30 min** fait foi (L04 v1.2). L08 est à aligner. |
| UI-3 | Info | `planning-semaine-v2.html`, vue Lecture | Seul le contrat de la personne connectée (« vous ») est affiché. Les lignes des collègues n'ont ni contrat ni écart. Aucun brouillon n'est visible. | Conforme à C2. |
| UI-4 | Info | `demarrage-connexion.html` | Message d'erreur identique pour l'identifiant et le mot de passe ; « Mot de passe oublié ? » renvoie à l'administrateur ; le second facteur n'apparaît que pour le SUPER_ADMIN ; changement forcé du mot de passe provisoire ; aucune adresse e-mail, aucune IP. | Conforme. Penser à afficher le MFA aussi pour les comptes avec Édition (DEC-1). |
| UI-5 | Info | `admin-droits.html` | Phrase de passe affichée une seule fois, case « J'ai noté », confirmation du mot de passe avant création et réinitialisation, identifiants neutres conseillés (`testeur1`), confirmation explicite à l'attribution d'Édition. | Conforme à L05 T-27 et §4.10. |

---

## 3. Corrections apportées à mes propres fichiers

| Fichier | Version | Changements |
|---|---|---|
| `L04-matrice-autorisations.md` | 1.2 | §4.1 : tableau des codes pour les écritures sans droit (Q-QA-3) ; AA-06 et AA-08 réécrits (il n'existe pas de route « contrat » hors administration) ; C2 précisée (rien des autres rayons ni aucune alerte sur les collègues pour Lecture, API-1) ; AV-13 à AV-15 renumérotés (QA-4) ; durée de l'aperçu fixée à 30 min ; aucune route d'aperçu avant sa livraison (API-6) |
| `L05-analyse-risques.md` | 2.2 | T-07 : danger d'une limitation par IP réglée sur l'adresse du proxy (API-2) |
| `strategie-protection-donnees.md` | 1.1 | §3.1 : poste sous Windows 11 Home ; §5.6 : clé `age` **protégée par une phrase de passe** (vérifié) ; renumérotation des tests AV |

---

## 4. Désaccords

Aucun désaccord bloquant. Deux positions à arbitrer par l'orchestrateur :
- **DEC-1** : MFA obligatoire pour les comptes de test avec Édition (Cyber et contrat d'API) contre « facultatif » (L11 S1).
- **API-1** : rien des autres rayons pour un lecteur. C'est une restriction par rapport à la proposition « autre rayon, sans nom » du Backend, qui l'avait lui-même soumise à validation par Cyber.

## 5. À faire par les autres agents (résumé)

| Agent | Constats |
|---|---|
| Backend | API-1, API-2, API-3, API-4, API-5, API-6 |
| BDD | BDD-1, BDD-2, BDD-3, BDD-4 |
| QA | QA-1 à QA-6 |
| Documentation | DOC-1, DOC-2, DOC-3 |
| Orchestrateur | PLAN-1 à PLAN-4, DEC-1 à DEC-4 |
| Frontend | UI-1, UI-2, UI-4 (affichage du MFA pour les éditeurs) |

---

## 6. Compléments après la revue (demandes de l'orchestrateur, 2026-10-23)

| Sujet | Décision Cyber | Où |
|---|---|---|
| Secret de signature du proxy lisible pendant le build (Netlify Free) | Impact moyen, probabilité faible : son vol contourne Netlify mais ne permet pas de se connecter. Mesures compensatoires : un secret par contexte ; `npm ci` (avec `--ignore-scripts` si possible) et peu de dépendances ; contrôle du bundle ; limitation par compte ; rotation annuelle et au moindre doute | L05 T-28 (v2.3), `strategie` §4.3 (v1.2) |
| Retour arrière Render après une rotation de secret | **Interdit** : on redéploie une version corrigée avec la configuration en cours | L05 T-28 (v2.3), `strategie` §4.3 |
| Test mensuel de restauration et job automatique | Recréer les **rôles** (script `backend/db/roles/`) **avant** `pg_restore`, dans les deux cas | `strategie` §5.1 et §5.4 (v1.2) |
| Mot de passe provisoire (F-1 de `revues/frontend.md`) | **4 mots** tirés d'une liste d'au moins **7 776** mots par un générateur cryptographique, soit ≈ **51,7 bits**. C'est conforme au seuil CNIL de 50 bits avec restriction d'accès. Usage unique, valable 72 h, affiché une fois. 5 mots si la liste est plus petite, ou si l'on passe aux vraies données sans limitation des tentatives vérifiée. | L05 §4.8 bis (v2.4) |
