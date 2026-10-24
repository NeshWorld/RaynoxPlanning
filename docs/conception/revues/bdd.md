# Revue croisée — Étape 4 — Agent 4 (Base de données) : intégrité des données

Date : 2026-10-23 · Documents relus : L11 v2 ; `contrats-api.md` (v1, 2026-10-23 00:24) ; `regles-metier.md` ; L04 ; L09 ; L10 v2 (§3, procédure SQL de création de données de test) ; `strategie-protection-donnees.md`. Point de référence : **L03 v3**, corrigé dans la foulée de cette revue (historique en tête de L03).

Je n'ai modifié que mes propres fichiers (L03 et cette revue). Aucun code, aucune commande git, aucun secret.

Gravité : **Bloquant** (perte ou corruption de données possible, ou contradiction qui empêche de développer) · **Majeur** (incohérence qui produira un bogue ou un test faux) · **Mineur** (précision, alignement de nom) · **Info**.

Aucun constat **bloquant**.

---

## 1. Constats sur mon propre fichier (L03), corrigés en v3

| # | Gravité | Section L03 | Constat | Correction faite |
|---|---|---|---|---|
| B-01 | **Majeur** | §2.10.2 | La contrainte d'exclusion comparait les créneaux **du même planning** (rayon × semaine). Un créneau du dimanche 22:00 → lundi 06:00 (semaine 44) et un créneau du lundi 05:00 (semaine 45), dans le **même** rayon, n'étaient donc pas comparés. Or L11 Q1 recommande de refuser le chevauchement dans un même rayon. | Colonne `shift_draft.department_id`, imposée par une FK composée `(planning_week_id, department_id, week_start) → planning_week(id, department_id, week_start)`. L'exclusion porte maintenant sur `(department_id, employee_id, local_range)`. |
| B-02 | **Majeur** | §2.13 | `day_note.audience` valait `'EDITORS'` par défaut dans la base, alors que les contrats prévoient `'ALL'` sans envoyer le champ. Résultat : aucune note n'aurait été visible des lecteurs (signalé par QA, L09 DQ-6). | **Tranché : colonne retirée du MVP.** L04 N-02 a déjà décidé que la Lecture voit les notes publiées ; aucun écran ni contrat ne permet de choisir l'audience ; la décision L08 q. 18 n'est pas prise. Réintroduction possible avec `db_default='ALL'`. |
| B-03 | **Majeur** | §2.13 | Notes du magasin non versionnées, alors que L11 v2 Q14 recommande « visibles au prochain Publier ». | Notes du magasin versionnées : toutes les lignes `planning_week` de la semaine voient leur `notes_version` augmenter. Nouvelle colonne `day_note_published.department_id` (`NULL` = note du magasin). |
| B-04 | **Majeur** | §2.0 | Le `default=` de Django est appliqué en Python : sans `DEFAULT` en base, tout `INSERT` écrit en SQL (L10, données de test) échoue sur `NOT NULL`. L10 §3.2 l'a constaté (« `column_default` vide »). | Règle 7 : `db_default=` pour toute colonne `NOT NULL` avec défaut [Vérifié, documentation Django 5.2, 2026-10-23]. |
| B-05 | Mineur | §2.2 | Les teintes réservées aux alertes (ambre, orange, rouge, L08 §7) n'étaient pas refusées par la base. L10 en utilise une (`amber`). | `CHECK (palette_color NOT IN ('amber','orange','red'))`. |
| B-06 | Mineur | §2.11 | La base ne bornait pas la durée d'une absence (l'API la limite à 366 jours). | `CHECK (end_date - start_date < 366)`. |
| B-07 | Mineur | §2.4 | `username` était unique **en tenant compte** des majuscules. | `UniqueConstraint(Lower("username"))` recommandé. |
| B-08 | Mineur | §5.4 | `diag.v_planning_status` ignorait `notes_version` : l'état « publié avec modifications » était invisible au diagnostic. | Colonnes `notes_version` et `source_notes_version` ajoutées. |
| B-09 | Mineur | §7.3 | Les réponses mémorisées dans `api_idempotency` peuvent citer un salarié anonymisé, sans moyen de les cibler (document `jsonb`). | Le script d'anonymisation **vide** `api_idempotency`, qui ne sert qu'aux réessais des dernières 24 h. |
| B-10 | Mineur | §8 | L09 BK-02 et BK-08 attendaient une réponse de la BDD. | Comptages dans le même instantané (`pg_export_snapshot` + `pg_dump --snapshot`) ; seuils de taille définis. |

---

## 2. `contrats-api.md` (Backend) : cohérence avec L03 v3

Le fichier date d'avant L03 v2 (00:24 contre 00:36) : les écarts 2-01 à 2-03 sont attendus.

| # | Gravité | Section | Constat | Correction proposée |
|---|---|---|---|---|
| 2-01 | **Majeur** | §3.5 (étape 5), §3.8b, §7.1 point 3 | La copie des notes se fait encore dans `notes_snapshot jsonb`. | Copier dans `day_note_published` (notes du rayon **et** du magasin, L03 §6.2). Les lecteurs lisent la dernière publication ; les éditeurs lisent `day_note`. |
| 2-02 | **Majeur** | §3.5 (étape 4), §3.3.2 (`planning.state`) | « Déjà publié » ne compare que `draft_version`. Une note modifiée après publication ne serait jamais republiée, et l'état resterait `PUBLISHED`. | Comparer **`draft_version` et `notes_version`** (L03 §2.9, §6.2). Les endpoints de notes renvoient la nouvelle `notesVersion`. |
| 2-03 | **Majeur** | §3.8b | Il reste la phrase « En attendant : `ALL` » sur `audience`. | À supprimer : la colonne est retirée (B-02). |
| 2-04 | **Majeur** | §3.4.2 (étape 9), et `regles-metier.md` R-8 | Le contrôle préalable des chevauchements porte sur « le même planning ». Avec B-01, la base refuserait aussi un chevauchement avec la semaine voisine du même rayon : la réponse serait un 422 « sans détail fin ». | R-8 : comparer aussi les créneaux **du même rayon** des semaines voisines (déjà chargés dans `neighbors`). La création et le transfert recopient `department_id` depuis le planning (jamais depuis le client). |
| 2-05 | Mineur | §4.3 | La colonne s'appelle `key` ; `status_code` n'est pas restreint. | `idempotency_key` ; ne mémoriser que les réponses 2xx (L03 §2.17 bis). |
| 2-06 | Mineur | §3.9.6 | `GET /settings` n'expose pas `contractToleranceMinutes` ; `PATCH /admin/settings` n'accepte ni `breakRule` ni `contractToleranceMinutes`. | Ajouter les deux champs, avec les valeurs autorisées par les `CHECK` (L03 §2.14). |
| 2-07 | Mineur | §3.7 (`PATCH` absence), §3.8b (`PATCH` note) | Le verrouillage optimiste se fait sur `expectedUpdatedAt`. Il ne marche que si `updated_at` change à **chaque** écriture (`auto_now` n'agit qu'avec `save()`, pas avec `QuerySet.update()`) et si l'horodatage garde ses microsecondes en JSON. | Le préciser dans le contrat, avec un test ; ou utiliser une colonne `version` comme pour `business_setting`. |
| 2-08 | Mineur | §3.9.2 | Les bornes de `weeklyMinutes` ne sont pas indiquées. | 60 à 2 880 (`CHECK`, L03 §2.7) → 422 `VALIDATION_ERROR` avant la base. |
| 2-09 | Info | §6 (duplication, hors MVP) | `skipAbsenceDays: true` par défaut ; L03 §6.3 recommandait de copier avec une alerte. | Sans enjeu au MVP. À trancher par le propriétaire le jour où la route sera développée ; les deux variantes sont compatibles avec le schéma. |
| 2-10 | Info | §3.4.2 (étape 5), §3.9 | Ordre des verrous pour le transfert ; refus de désactiver un rayon encore utilisé comme rayon habituel. | Cohérent avec L03. Rien à changer. |

## 3. `regles-metier.md`

| # | Gravité | Section | Constat | Correction proposée |
|---|---|---|---|---|
| 3-01 | Majeur | R-8 | Voir 2-04. | Étendre la règle « même rayon » aux semaines voisines. |
| 3-02 | Info | R-1, L11 Q16 | Deux créneaux qui se touchent à minuit (22:00 → 00:00 `+1`, puis 00:00 → 06:00) : les plages `[)` ne se chevauchent pas, la base les accepte. | Aucun changement de schéma : regrouper les deux créneaux en une seule période de travail est une règle de calcul. |
| 3-03 | Info | R-3.2, R-4.3 | `break_rule` et `contract_tolerance_minutes` sont cohérents avec L03 v2/v3. | — |

## 4. `L04-matrice-autorisations.md`

| # | Gravité | Section | Constat | Correction proposée |
|---|---|---|---|---|
| 4-01 | Mineur | U-02 (désactivation), fixture « D » de L09 | Rien n'est dit sur les lignes `department_permission` d'un compte désactivé. Si elles sont gardées, une **réactivation** rend en silence d'anciens droits (refus par défaut non respecté). | [Recommandation BDD] Supprimer les droits à la désactivation (audit avec les anciennes valeurs), ou afficher l'écran des droits pour revue à la réactivation. À trancher par Cyber. |
| 4-02 | Info | N-01 à N-03, C6, C10, AT-07, AT-09 | Cohérents avec L03 v3. N-02 justifie le retrait d'`audience`. | — |

## 5. `L09-plan-tests.md` (QA)

| # | Gravité | Section | Constat | Correction proposée |
|---|---|---|---|---|
| 5-01 | **Majeur** | §3.7 DB-03 | `day_note_published` manque parmi les tables immuables. | DB-03 : `UPDATE`/`DELETE` refusés aussi sur `day_note_published`. |
| 5-02 | **Majeur** | §3.7 | Rien ne teste les droits sur `api_idempotency`. | DB-13 : en `raynox_app`, `UPDATE` refusé, `DELETE` accepté **uniquement** sur cette table (le `DELETE` de DB-05 n'apparaît que là). |
| 5-03 | Majeur | §2 / tests d'API | Rien ne teste le chevauchement entre semaines (B-01). | Cas : même rayon, dim. W44 22:00 → lun. 06:00 et lun. W45 05:00 → 09:00 → 422 `SHIFT_OVERLAP` ; même cas dans deux rayons → alerte seulement. Plus un test du filet : insertion directe avec un `department_id` différent de celui du planning → refus par la FK composée. |
| 5-04 | Mineur | §3.4 / N-02 | La ligne N-02 parle de `notes_snapshot`. | « `day_note_published` de la dernière publication ». |
| 5-05 | Mineur | §3.7 DB-08, DB-09 | DB-08 ne vérifie pas que la purge **légitime** passe ; DB-09 n'inclut ni les tables récentes ni les tables techniques. | DB-08 bis : `DELETE` par `raynox_owner` d'une ligne de plus de 12 mois → accepté. DB-09 : ajouter `usersessions_usersession` et `api_idempotency`. |
| 5-06 | Mineur | §1.4 (fixtures) | L'index unique n'autorise **qu'un seul** SUPER_ADMIN. Un test « aperçu d'un autre SUPER_ADMIN → refus » ne peut donc viser que soi-même. | Écrire ce test sur la cible = soi-même, et ajouter un test DB : un second `SUPER_ADMIN` est refusé par la base. |
| 5-07 | Mineur | DQ-6 | Le défaut d'`audience` est à trancher. | **Tranché** (B-02) : colonne retirée ; les notes N-02 sont toujours visibles en Lecture une fois publiées. |
| 5-08 | Info | §7.1 BK-02, BK-08 | Les recommandations attendaient la BDD. | Réponses dans L03 v3 §8 (B-10). BK-06 : ajouter le comptage de la FK composée et du `CHECK` des couleurs. |

## 6. `L10-plan-formation-superadmin.md` : ce qu'il faut changer pour L03 v2 / v3

Le tableau des 19 tables (§3.1) est déjà à jour. La **procédure SQL de création de données de test** a été écrite d'après L03 v1. Changements précis :

| # | Gravité | Bloc / endroit | Ce qui ne marche plus ou devient faux | Changement à faire |
|---|---|---|---|---|
| 6-01 | **Majeur** | Bloc 3 (rayons) | `'amber'` est refusé par le nouveau `CHECK` (B-05), et L08 §7 le réserve aux alertes. Le script échouerait à cet endroit. | Remplacer par un identifiant de la palette réelle (par exemple `'slate'` [Hypothèse]) ; expliquer que l'ambre, l'orange et le rouge sont réservés. |
| 6-02 | **Majeur** | Bloc 6 (`planning_week`) | `notes_version` (v2) est absente de la liste des colonnes. Si Backend n'applique pas `db_default` (B-04), l'`INSERT` échoue sur `NOT NULL`. | Ajouter `notes_version` = `0` dans la liste et les valeurs, et l'expliquer en une ligne (« compteur des notes, comme `draft_version` pour les créneaux »). |
| 6-03 | **Majeur** | Bloc 7 (`shift_draft`) | `department_id` (v3) manque : `NOT NULL`, l'insertion échoue. | Ajouter `department_id` à la liste et `pw.department_id` au `SELECT`. Explication : « la base vérifie, avec la clé étrangère composée, que ce rayon est bien celui du planning ». |
| 6-04 | Majeur | Nouveau bloc facultatif (notes) | Si le propriétaire ajoute une note en SQL sans augmenter `notes_version`, « Publier » répondra « déjà publié » et la note ne sera jamais visible des lecteurs. | Soit interdire d'ajouter des notes en SQL (par l'application seulement), soit donner un bloc qui fait l'`INSERT INTO day_note` **puis** `UPDATE planning_week SET notes_version = notes_version + 1` pour la semaine (et pour tous les rayons si la note est celle du magasin). |
| 6-05 | Mineur | §3.2 « Commandes expliquées », `column_default` | « C'est normal avec Django » : avec `db_default` (B-04), les défauts apparaîtront dans `information_schema`. | Nuancer : « vide si les défauts sont calculés en Python ; le script fournit de toute façon les valeurs, ce qui marche dans les deux cas ». |
| 6-06 | Mineur | Bloc 5 (contrats) | La jointure par le seul prénom (`e.first_name = v.first_name`) créerait des contrats en double si la préproduction a déjà un autre « Zoé » ; l'exclusion arrêterait alors le script. | Joindre sur prénom **et** nom (les noms sont déjà dans le bloc 4). |
| 6-07 | Mineur | Tableau « Erreurs courantes » | Il manque les nouveaux messages. | `violates foreign key constraint` (rayon du créneau différent de celui du planning) ; `violates exclusion constraint "draft_no_overlap_same_department"` (chevauchement dans le même rayon) ; `check constraint` sur `palette_color` (couleur réservée) ou sur la durée d'une absence. |
| 6-08 | Mineur | §3.1, requête `diag.v_planning_status` | La requête n'affiche pas les compteurs de notes. | Ajouter `notes_version, source_notes_version`, et expliquer qu'un état « publié avec modifications » peut venir des notes seules. |
| 6-09 | Mineur | §3.1, ligne « Absences et notes » | « les notes de rayon figées » | « les notes **du rayon et du magasin** figées à chaque publication » (B-03). |
| 6-10 | Info | Bloc 8 (absence) | Toujours valide (2 jours < 366). | Mentionner la nouvelle borne dans l'explication. |

## 7. `strategie-protection-donnees.md` (Cybersécurité)

| # | Gravité | Section | Constat | Correction proposée |
|---|---|---|---|---|
| 7-01 | Mineur | §1.1, ligne 14 (`day_note`) | « Selon le rayon et l'audience ». | « Selon le rayon (Édition : actuelles ; Lecture : publiées) » ; `audience` est retirée. |
| 7-02 | Mineur | §1.1, ligne 18 (`day_note_published`) | Elle parle des « notes de rayon ». | Notes du rayon **et** du magasin (B-03). |
| 7-03 | Mineur | §11 ter.1, point 5 | « Supprime aussi les lignes d'`api_idempotency` qui le concernent » : impossible à cibler (réponse en `jsonb`). | « Vide la table `api_idempotency` » (L03 v3 §7.3). |
| 7-04 | Mineur | §6.3 | Après une restauration, seules les sessions `django_session` sont purgées. | Purger aussi `usersessions` (sinon, des lignes pointent vers des sessions disparues) et `api_idempotency` (des clés d'avant la restauration ne doivent pas être rejouées). |
| 7-05 | Info | §5, §7.4, §8 | Durées, ordre des purges, rôles et chiffrement sont cohérents avec L03 v3. La purge des publications doit supprimer `shift_published` et `day_note_published` **avant** `planning_publication` (pas de `CASCADE`). | Une phrase à ajouter au §8 (règles communes). |

## 8. L11 v2

| # | Gravité | Point | Constat |
|---|---|---|---|
| 8-01 | Info | Q14 | L03 v3 la suit, notes du magasin comprises (B-03). Si le propriétaire répond « tout de suite » pour les notes du magasin, il suffit de ne plus les versionner : aucune table ne change. |
| 8-02 | Info | Q4 / Q7 | « Visible tout de suite » (Q4) et « uniquement sur les semaines publiées » (Q7) sont compatibles : c'est la règle C10 et l'avis Cyber §11 bis.2. `absence_published` n'est pas créée (hors MVP, L03 §9). |
| 8-03 | Info | §C (Temps, RLS) | Conforme à L03. |

## 9. Désaccords

- **Avec le Backend** : `notes_snapshot jsonb` (contrats) contre `day_note_published` (L03 v2/v3). Je maintiens la table (contraintes, purge, même modèle que les créneaux). Il faut aligner les contrats (2-01).
- **Avec la Cybersécurité** : la RLS reste un désaccord ouvert (L03 §5.3, L11 §C). Ma revue n'y ajoute rien.
- Aucun autre désaccord. Le retrait d'`audience` (B-02) est un **arbitrage BDD** demandé par QA ; il s'appuie sur L04 N-02 et ne contredit aucune décision du propriétaire.

---

## 10. Complément (après les revues Cyber et Architecte) : intégré à L03 v3

| Demande | Source | Suite donnée dans L03 v3 |
|---|---|---|
| Déclencheurs d'audit sur les droits | `revues/cybersecurite.md` BDD-1 | **Obligatoires** (§2.16.1) sur `department_permission`, `app_user` (`global_role`, `is_active`) et `department_assignment`. Fonction `SECURITY DEFINER` ; auteur transmis par `set_config('raynox.actor_user_id', …, true)` ; `details` filtré par liste blanche ; une modification faite hors de l'application est visible (`actor_user_id` vide, `db_role` renseigné). Tests à ajouter dans L09 (DB et BK-06). |
| Table du cache de limitation de débit | `revues/architecte.md` A-04 ; `revues/cybersecurite.md` API-2 | Table `django_cache` (§2.17 ter), créée par `RunSQL` avec `raynox_owner`, DML pour `raynox_app`, exclue de `diag` et de BK-02. Limite **par compte** tant que l'IP n'est pas fiable ; clés de cache en empreinte HMAC, pour qu'elles ne révèlent ni identifiant ni IP (à valider par Backend et Cyber). **20 tables.** |
| `search_path` | `revues/architecte.md` A-05 | `ALTER ROLE … SET search_path` pour les quatre rôles (§5.2) ; l'API passe par le point d'accès direct de Neon. |
| Règle de purge unique | `revues/architecte.md` A-06 | Famille A (`api_idempotency`, sessions expirées, cache) purgée par l'API au plus une fois par heure, avec `raynox_app`. Famille B (audit, brouillons, publications, absences, notes, anonymisation) purgée par le job mensuel `raynox_owner`, après sauvegarde (§7.1). `contrats-api.md` §4.3 et `strategie-protection-donnees.md` §8 (ligne `django_session` : « job ») sont à aligner. |
| Anonymisation : sessions ; `client_ip_prefix` | `revues/cybersecurite.md` BDD-2, BDD-3 | Sessions supprimées avant de rompre le lien compte ↔ salarié (§7.3) ; `client_ip_prefix` reste `NULL` jusqu'au prototype (§2.16). |
