# Revue croisée — Étape 4 — Agent 1 (Architecte) — cohérence technique

| | |
|---|---|
| Auteur | Agent 1 — Architecte |
| Date | 2026-10-23 |
| Documents relus | `00-cadrage.md` §6 (D-001 à D-021) ; `L11-decisions-ouvertes.md` v2 ; `L03-schema-relationnel.md` v2 ; `contrats-api.md` v1 ; `regles-metier.md` v1 ; `L07-plan-developpement.md` v1 ; `L09-plan-tests.md` (§2, §5, §6, §7, §10, §11) ; `strategie-protection-donnees.md` ; et, pour la remarque de la Documentation, `L10-plan-formation-superadmin.md` §B |
| Fichiers modifiés par moi | `L01-architecture.md` → **v2.1** ; `L02-comparaison-netlify-supabase.md` → **v2.1** (§5.5 ajouté) ; `L06-structure-depot.md` → **v2.1**. Aucun autre fichier modifié. |
| Vérifications refaites le 2026-10-23 | https://render.com/docs/free (retour arrière limité aux deux déploiements précédents) ; https://render.com/docs/rollbacks (désactivation du déploiement automatique, variables d'environnement du déploiement visé) ; https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/ et https://docs.netlify.com/build/configure-builds/file-based-configuration/ (consultées le 2026-10-22, relues pour la contrainte du proxy signé) |

Légende de gravité : **Bloquant** = empêcherait le prototype ou la phase 1 de fonctionner, ou contredit une exigence de sécurité ; **Important** = écart à corriger avant la phase concernée ; **Mineur** = cohérence ou précision.

---

## 1. Constats

### 1.1 Bloquants

| # | Fichier / section | Constat | Correction | Statut |
|---|---|---|---|---|
| **A-01** | **L01 v2 §7 et §9, L06 v2** (mes fichiers) ; repris par `contrats-api.md` §1.1, L09 §5.2, L10 | J'avais proposé un fichier `_redirects` **généré au build** pour envoyer `/api/*` vers l'API de préproduction ou de production selon le contexte. Or Netlify exige que le proxy **signé** (`x-nf-sign`) soit déclaré **dans `netlify.toml`** (« *Signed proxies must be defined in the Netlify configuration file* »). Un `_redirects` ne peut donc pas porter la signature : soit le proxy n'est pas signé (l'API refuse tout en 403), soit il n'est pas adapté au contexte. Les redirections de `netlify.toml` sont globales, mais Netlify documente une substitution par `sed` dans la commande de build, valable pour `[[redirects]]`. | **Corrigé dans L01 v2.1 §7.2 et L06 v2.1** : règle `/api/*` signée dans `netlify.toml`, avec `force = true` et une cible « marqueur » remplacée au build par `API_ORIGIN` du contexte ; build en échec si le marqueur subsiste ; **un secret de signature par contexte** ; repli SPA après la règle API. **À faire par les autres** : remplacer `_redirects` par « règle signée de `netlify.toml` » dans `contrats-api.md` §1.1 (Backend), L09 §5.2 (QA) et L10 (Documentation) ; **ajouter aux critères de la phase 0 de L07** (Orchestrateur) : « une preview signe avec **son** secret et l'API de production la refuse » [Hypothèse : Netlify signe avec la valeur du contexte du déploiement, à vérifier]. | Mes fichiers corrigés ; les autres à corriger |
| **A-02** | `contrats-api.md` §3.1 et §5.2 (middleware n° 0) ; L01 v2 §2.3 | Si un **chemin de santé** est configuré sur Render, ses sondes viennent de Render, **sans** `x-nf-sign`. Le middleware n° 0 les refuserait en 403 et chaque déploiement échouerait. Le contrat met `GET /api/v1/health` sous signature, ce qui est juste pour le préchauffage par l'interface, mais il ne dit rien des sondes de Render. | **Corrigé dans L01 v2.1 §7.3** : au MVP, **aucun** chemin de santé sur Render ; sinon un chemin unique `/healthz`, hors `/api/`, exempté **seulement** de la signature (liste blanche d'un chemin exact), sans base ni information. **À faire par le Backend** : l'ajouter au §5.2 de `contrats-api.md`, avec un test qui vérifie qu'aucun autre chemin n'échappe à la signature (L09 §5.4). | À intégrer par le Backend |

### 1.2 Importants

| # | Fichier / section | Constat | Correction proposée | Responsable |
|---|---|---|---|---|
| A-03 | L01 v1 (annexe A §4) / L03 §3 / L11 §C | Représentation du temps : ma v1 proposait des instants UTC ; L03 retient l'heure murale stockée + calcul en UTC. **Je me range à la position de la BDD**, qui est meilleure pour le propriétaire et pour la duplication de semaine. | **Corrigé** : L01 v2.1 §5.5 (nouveau) et annexe A marquée « remplacé ». L'orchestrateur peut retirer ce désaccord de L11 §C. Ajout : dépendance **`tzdata`** dans `uv.lock`, pour que Render, la CI et le poste local utilisent la même base des fuseaux. | Fait (Architecte) ; Backend à confirmer pour `tzdata` |
| A-04 | `contrats-api.md` §5.2 (limitation de débit) / L03 §2.18 | Le contrat met les compteurs de limitation de débit dans un **cache en base** (`DatabaseCache`), partagé par les 2 processus Gunicorn. Cette table n'existe pas dans L03 (19 tables), elle n'a pas de `GRANT` pour `raynox_app`, et `createcachetable` n'est **pas** une migration : il doit être lancé par `raynox_owner` (DDL). Sans cela, l'API échoue à la première connexion. | L03 : ajouter la table du cache (par exemple `raynox.django_cache`) avec `SELECT, INSERT, UPDATE, DELETE` pour `raynox_app`, l'exclure des vues `diag` et des comptages BK-02, et préciser sa purge (expiration gérée par Django). Création par une migration `RunSQL` ou par le job de migration, jamais par l'API. | BDD + Backend |
| A-05 | L03 §2.0 point 1 (`search_path=raynox` dans les options de connexion) | Passer `search_path` dans les options de connexion dépend du point d'accès : avec un pooler en mode transaction, les options de démarrage peuvent ne pas être prises en compte [Hypothèse]. | Plus robuste : `ALTER ROLE raynox_app SET search_path = raynox` (et de même pour `raynox_owner`, `raynox_backup`), comme L03 le fait déjà pour `statement_timeout`. **[Recommandation]** l'API utilise le point d'accès **direct** de Neon : 2 connexions persistantes suffisent pour 3 utilisateurs, et cela évite les limites du pooler (instructions préparées, `SET`, instantanés). | BDD |
| A-06 | L03 §7.1 (purge des sessions « GitHub Actions ou API ») ; `contrats-api.md` §4.3 (purge d'`api_idempotency` par « tâche planifiée ») | Deux incohérences : (1) `contrats-api.md` parle encore d'une tâche planifiée, alors que L03 v2 et `strategie-protection-donnees.md` §8 retiennent une purge par l'API ; (2) lancer `clearsessions` depuis GitHub Actions obligerait à confier à GitHub un secret de plus (`raynox_app` ou `raynox_owner`). | Une seule règle : **les purges techniques à courte durée (sessions expirées, `api_idempotency`) sont faites par l'API**, au plus une fois par heure, avec `raynox_app` (`DELETE` déjà accordé, à étendre à `django_session`). Les purges de rétention longue (audit à 12 mois, brouillons à 8 semaines) restent dans le job mensuel `raynox_owner`. Aligner `contrats-api.md` §4.3. | Backend, BDD |
| A-07 | `strategie-protection-donnees.md` §9.1 (fuite d'un secret) ; L10 B-08 | **[Vérifié]** Un retour arrière Render exécute le déploiement visé avec **ses** variables d'environnement d'origine. Après la rotation d'un secret, revenir à un déploiement antérieur remettrait l'ancienne valeur, révoquée (panne) ou compromise (faille). | Ajouter dans §9.1 et dans B-08 : « après une rotation, ne jamais revenir à un déploiement antérieur à la rotation ; redéployer ». Fait côté L01 v2.1 §6. | Cyber, Documentation |
| A-08 | L01 v2 §6 (mon fichier) ; remarque de la Documentation | **[Vérifié]** Sur Render Free, retour arrière **seulement vers les deux déploiements précédents les plus récents** ; un retour arrière depuis le tableau de bord **désactive le déploiement automatique**. La remarque de la Documentation est exacte. | **Corrigé** dans L01 v2.1 §6 : regrouper les mises en production ; au-delà de deux déploiements, « revenir en avant » en redéployant l'ancien commit ; réactiver le déploiement automatique ; point (10) ajouté au prototype (§17). | Fait |
| A-09 | L06 v2 §6 (mon fichier) / L09 DQ-1 | Playwright était « plus tard ». QA le demande dès la phase 3 : `Ctrl+Z` / `Ctrl+Y`, la vue téléphone et l'écran de réveil sont des comportements du navigateur. Le budget de L09 §10 (≈ 1 240 min/mois sur 2 000 en développement soutenu, ≈ 450 en alpha) le permet. | **Accepté et corrigé** : L06 v2.1 (Playwright dès la phase 3, dossier `frontend/e2e/` dont QA est propriétaire) et L01 v2.1 §13. L06 renvoie à L09 §10 pour le budget. | Fait |
| A-10 | Netlify Free (L01 v2.1 §7.2) → `strategie-protection-donnees.md` §4.3 | Sur Free, une variable ne peut pas être restreinte par scope : le secret de signature est aussi lisible **pendant le build**, donc par une dépendance npm compromise. Elle pourrait forger `x-nf-sign` et appeler l'API Render directement. Il lui faudrait encore une session : seule la barrière d'origine tombe. | À évaluer et inscrire par Cyber (risque résiduel accepté ou non) ; mesures : `npm ci`, `npm audit`, peu de dépendances de build, rotation en cas de doute. | Cyber |
| A-11 | `regles-metier.md` R-7.1 / L09 T-49 / L11 Q16 | Deux créneaux qui se touchent à minuit (22:00 → 00:00 puis 00:00 → 06:00) donnent aujourd'hui deux périodes et une alerte « repos 0 min ». L11 recommande d'en faire **une seule période**. | Si le propriétaire valide Q16 : R-7.1 doit définir la fusion (deux créneaux du même salarié dont la fin de l'un égale le début de l'autre, à minuit, forment une période), `rulesVersion` passe à 2, T-49 change. Aucun effet sur le schéma (`local_range` en `[)` considère déjà qu'ils se touchent sans se chevaucher). | Backend, QA, après décision du propriétaire |
| A-12 | `regles-metier.md` R-1.4 / L01 §8.2 | La copie TypeScript doit détecter les heures inexistantes ou répétées et convertir l'heure murale en instant. `Date` seul ne le permet pas de façon fiable. | **Ajouté** dans L01 v2.1 §8.2 point 7 : `Temporal` (avec prothèse si besoin) ou une petite bibliothèque de fuseaux, choix du Frontend, avec un critère de poids du bundle [Non vérifié : prise en charge de `Temporal` dans les navigateurs]. L09 exécute déjà les cas communs sous 4 fuseaux de machine : c'est la bonne preuve. | Frontend |
| A-13 | L02 v2 §5 (mon fichier) / L09 BK-02 et Q-QA-8 / L03 §8 | Le job de sauvegarde devait préciser : (1) le script d'amorçage des rôles avant `pg_restore` ; (2) un client `pg_dump` de la même version majeure que Neon ; (3) des comptages et un `pg_dump --snapshot` sur **le même instantané**, ce qui exige le point d'accès **direct** de Neon ; (4) le réveil de Neon pendant la nuit. | **Corrigé** : L02 v2.1 §5.5. Réponse à Q-QA-8 : oui, avec une connexion directe. | Fait ; BDD pour le script |

### 1.3 Mineurs

| # | Fichier / section | Constat | Correction proposée | Responsable |
|---|---|---|---|---|
| A-14 | `contrats-api.md` §2.4 point 5 et §8 | « Cette page était lue par l'Architecte le 2026-10-22 (L01 §3.1) » : c'est **inexact**. J'avais moi aussi vu l'information sur Django Ninja et le CSRF **via des résultats de recherche**, et je l'avais marquée à tort « Vérifié » dans L01 v2. | **Corrigé dans L01 v2.1 §3.1.** Retirer la phrase dans `contrats-api.md`. Le reste tient : `CsrfViewMiddleware` reste actif sur tout `/api/` et un test le prouve route par route. | Backend |
| A-15 | L01 v2 §2.3 (mon fichier) / `contrats-api.md` §5.1, §7.2 | Ordre des contrôles : le contrat met session et CSRF (middlewares) **avant** la validation du corps. Sans conséquence de sécurité. | **Corrigé** : L01 v2.1 §2.3 renvoie à l'ordre de `contrats-api.md`, qui fait foi. | Fait |
| A-16 | L07 phase 0 | Seuls `raynox_owner`, `raynox_app` et `raynox_readonly` sont listés ; il manque `raynox_backup` (L03 §5.1). Il manque aussi trois critères : création d'un service Render Free **à Francfort** (non vérifié pour le gratuit), substitution de la cible et signature par contexte (A-01), déploiement avec le chemin de santé choisi (A-02). | Compléter la phase 0 (voir aussi L01 v2.1 §17, points 3 et 8 à 10). | Orchestrateur |
| A-17 | L07 phase 1 / L06 v2 | L07 met mypy/pyright dès la phase 1 ; L06 v2 les mettait plus tard. | **Aligné** : L06 v2.1, vérification des types en mode de base dès la phase 1, mode strict plus tard. | Fait |
| A-18 | L01 v2 §9 (mon fichier) / L11 Q15 | PostgreSQL local : la Documentation recommande l'installation classique sous Windows (Docker Desktop plus lourd, WSL 2 non listé pour Windows 11 Home). | **Aligné** dans L01 v2.1 §9 et §16. | Fait |
| A-19 | Render Free (0,1 CPU, 512 Mo [Vérifié : https://render.com/pricing]) / L05 §4.1 / L03 §5.2 | Argon2id aux minimums OWASP (19 Mio, t = 2) sur 0,1 CPU peut rendre une connexion lente, surtout au réveil. Avec `statement_timeout` = 10 s et la coupure du proxy à 26 s, il faut une mesure. | Prototype : mesurer la durée d'une connexion à froid ; garder les **minimums** OWASP (ne pas les dépasser sans mesure) ; Gunicorn 2 processus au plus. | Backend, Cyber |
| A-20 | `netlify.toml` (L06 v2.1) | Sans `force = true`, un fichier statique qui porterait le même chemin qu'une route `/api/...` masquerait la règle de réécriture [Hypothèse : comportement standard des réécritures Netlify]. | Prévu dans L01 v2.1 §7.2. | Fait |
| A-21 | L11 §C (« Temps ») | Le désaccord avec L01 v1 est levé (A-03). | Mettre à jour L11 §C : « aligné en L01 v2.1 ». | Orchestrateur |

---

## 2. Points de cohérence vérifiés sans écart

- **D-016 / D-017** : la pile est identique partout : Django 5.2 LTS + Ninja + allauth headless (client `browser` seul) + Argon2id, Gunicorn, Render Free (Francfort), Netlify Free, Neon Free, GitHub Actions en dépôt privé. `django-otp` est écarté par le Backend : L01 v2.1 l'indique.
- **RB-10** : rôles L03 §5, `strategie-protection-donnees.md` §4.1 et L01 §2.2 concordent ; aucun droit par défaut pour `raynox_app` ; test automatique des droits (L03 §5.2, L09 §3.7).
- **RB-08** : bases Neon séparées, contexte signé refusé par l'API de production, `deployment_marker` (L03 §2.17) : cohérent, renforcé par le secret par contexte (A-01).
- **26 s / réveil** : `statement_timeout` 10 s, Gunicorn 30 s, idempotence (`last_save_key`, `idempotency_key`, `api_idempotency`), réessais du client (`contrats-api.md` §4), tests RV (L09 §5.1) : cohérents entre eux et avec L01 §8.3.
- **Sauvegardes (RB-07)** : L02 v2 §5, L03 §8, L09 §7, `strategie-protection-donnees.md` §5 et §6 décrivent le même montage ; la rétention de 30 jours (L11 S5) est appliquée partout.
- **Budget CI** : L09 §10 tient dans 2 000 min avec Playwright, sous Linux, avec priorité absolue aux sauvegardes ; cohérent avec L02 §5.3.
- **Coûts** : aucun livrable ne suppose un service payant ; aucune carte bancaire (D-017).

---

## 3. Désaccords

| # | Avec | Point | Ma position |
|---|---|---|---|
| DA-1 | BDD (L03 §5.3) / Cyber (L11 §C) | RLS au MVP | **Je soutiens la BDD** pour l'alpha (données inventées, 3 utilisateurs, une seule couche d'autorisation en Python testée ligne par ligne). À réexaminer avant de vraies données, première table candidate `shift_draft`. Ce n'est plus un désaccord de ma part avec la BDD. |
| DA-2 | BDD (L03 §3) | Représentation du temps | **Désaccord levé** : je me range à L03 (A-03). |
| DA-3 | QA (L09 DQ-1) | Playwright au MVP | **Désaccord levé** : accepté dès la phase 3 (A-09). |
| DA-4 | Backend (`contrats-api.md` §3.1) | Contrôle de santé | Pas un désaccord sur le fond, mais un manque : exemption d'un seul chemin, ou aucun chemin de santé (A-02). |
| DA-5 | Cyber (à venir) | Secret de signature lisible au build sur Netlify Free (A-10) | Je le considère comme un risque **résiduel acceptable** pour l'alpha (il ne contourne que l'origine, pas l'authentification). Cyber peut juger autrement. |

---

## 4. Résumé des modifications de mes fichiers

| Fichier | Sections modifiées |
|---|---|
| `L01-architecture.md` → v2.1 | En-tête (statut, décisions D-016 à D-021) ; §2.3 (ordre des contrôles) ; §3.1 (mention Ninja corrigée) ; §3.4 (allauth retenu) ; **§5.5 nouveau** (temps, `tzdata`) ; §6 (retour arrière Render) ; §7 (contrainte du proxy signé) ; **§7.2 et §7.3 nouveaux** (signature par contexte, contrôle de santé) ; §8.2 point 7 (fuseaux en TypeScript) ; §9 (routage, PostgreSQL local) ; §12 ; §13 (Playwright phase 3, types phase 1) ; §16 ; §17 (points 8 à 10) ; annexe A §4 point 2 marqué « remplacé » |
| `L02-comparaison-netlify-supabase.md` → v2.1 | En-tête ; **§5.5 nouveau** (rôles avant restauration, version de `pg_dump`, instantané cohérent par point d'accès direct, réveil de Neon, sessions après restauration) |
| `L06-structure-depot.md` → v2.1 | En-tête ; §1 point 3 ; arborescence (`frontend/e2e/`, suppression de `_redirects.template`, rôle de `scripts/netlify/` et de `netlify.toml`) ; §3 (propriétaire de `frontend/e2e/` : QA) ; §4.2 (`API_ORIGIN`, secret par contexte) ; §6 (types phase 1, Bandit hebdomadaire, Playwright phase 3, `tzdata`, renvoi au budget de L09, chemin de santé) |
