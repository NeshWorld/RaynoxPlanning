# Prototype phase 0 — Scripts de base de données (Neon Free)

Auteur : Agent 4 (BDD), 2026-10-24. Références : L07 v1.1 (phase 0), L09 §3.7 et §5.3 (P-10), L03 v3 §5.

> **Ces scripts n'ont jamais été exécutés par un agent.** C'est toi qui les exécutes, dans un projet Neon **jetable ou de préproduction**, avec des données inventées. Jamais sur une base qui contient de vraies données.

## 1. Ce que le prototype doit prouver

| # | Question de la phase 0 (L07) | Script | Preuve attendue |
|---|---|---|---|
| Q1 | Peut-on créer, **en SQL**, des rôles qui ne sont **pas** membres de `neon_superuser` ? | 01, puis 03 (V-01) | Les 4 rôles existent, `rolsuper` et `rolcreaterole` à `false` |
| Q2 | `CONNECTION LIMIT` et `ALTER ROLE … SET` sont-ils acceptés par Neon ? | 01, puis 03 (V-08, V-09) | Les valeurs apparaissent dans `pg_roles` |
| Q3 | L'extension `btree_gist` s'installe-t-elle, et par quel rôle ? | 02 (bloc 3) | `CREATE EXTENSION` réussit avec `raynox_owner` ; sinon, avec le rôle de Neon (à noter) |
| Q4 | La colonne générée `local_range` et la contrainte d'exclusion fonctionnent-elles ? | 02, puis 03 (V-07) | Chevauchement dans le même rayon refusé, y compris entre deux semaines ; autre rayon et créneaux qui se touchent acceptés |
| Q5 | `raynox_app` ne peut **pas** créer de table (RB-10) | 03 (V-03 à V-05) | Trois refus `permission denied` |
| Q6 | Les droits réels correspondent à L03, et le journal est en ajout seul | 03 (V-02, V-06, V-10, V-11) | Liste exacte des droits ; `UPDATE` et `DELETE` refusés sur le journal |
| Q7 | Quel rôle utilise le SQL Editor ? | 03 (V-01) | Nom du rôle, membre de `neon_superuser` |
| Q8 | `BEGIN` / `ROLLBACK` / `COMMIT` sont-ils respectés dans le SQL Editor ? | 03 (V-12) | Comptages à 0 après l'annulation |

## 2. Où cliquer dans la console Neon

[Vérifié : https://neon.com/docs/get-started/query-with-neon-sql-editor et https://neon.com/docs/manage/roles, consultés le 2026-10-24]

1. Connecte-toi à la console Neon, avec le MFA activé.
2. Choisis le **projet** du prototype (ou celui de préproduction), **jamais** celui de production.
3. Menu **Postgres database** → **SQL Editor**.
4. En haut de l'éditeur, choisis la **branche** et la **base** (souvent `neondb`).
5. Colle un bloc, puis clique sur **Run**. Chaque instruction affiche son propre résultat, dans un onglet numéroté.
6. **New Query** vide l'éditeur pour le bloc suivant.

Deux précautions, propres au SQL Editor :
- **L'historique des requêtes est conservé** pour le projet (bouton **History**). La documentation ne décrit pas comment en effacer une entrée. **N'y tape donc jamais de mot de passe**, même un instant.
- N'utilise pas le bouton **Fix with AI** sur ces scripts : inutile, et il enverrait le texte de la requête à un service supplémentaire.

## 3. Ordre d'exécution

| Étape | Fichier | Comment | Durée indicative |
|---|---|---|---|
| 1 | `01-roles.sql` | Bloc 0 d'abord, seul : vérifie le rôle et la version (≥ 16). Puis les blocs 1 à 5, un par un ou ensemble. | 5 min |
| 2 | `02-schema-test.sql` | En entier, en un seul **Run** : le `SET ROLE` du début doit rester actif jusqu'au `RESET ROLE` de la fin. Si une erreur apparaît, note-la et reprends à partir du bloc concerné, en commençant par `SET ROLE raynox_owner;`. | 5 min |
| 3 | `03-verifications.sql` | **Un bloc V-xx à la fois**, chacun dans une **New Query**. Note chaque résultat dans le tableau du §5. | 20 min |
| 4 | `04-nettoyage.sql` | Les blocs dans l'ordre, puis le contrôle final (deux zéros). | 5 min |

Pourquoi « un bloc à la fois » au script 03 : plusieurs tests **doivent** échouer (un refus prouve la protection), et une erreur peut empêcher l'exécution de la suite du même **Run**. Chaque bloc commence par son propre `SET ROLE`, parce qu'on ne sait pas encore si deux **Run** successifs partagent la même connexion.

## 4. Les mots de passe : pourquoi il n'y en a aucun

- Les rôles sont créés avec `PASSWORD NULL` : **personne ne peut s'y connecter**. Les tests utilisent `SET ROLE` (« agir comme ») depuis le SQL Editor, qui n'a besoin d'aucun mot de passe. Les droits vérifiés sont exactement ceux du rôle endossé.
- Un mot de passe écrit dans un fichier du dépôt, dans le SQL Editor (historique conservé) ou dans une conversation serait un **secret exposé** (cahier des charges §8). D'où cette règle : **aucun mot de passe nulle part** pendant le prototype.

### Partie B (facultative) : tester une vraie connexion

Elle seule prouve que `search_path`, `statement_timeout` et `CONNECTION LIMIT` s'appliquent **à la connexion**, et pas seulement dans le catalogue.

1. Console Neon → ta branche → **Postgres database** → **Roles** → menu « … » du rôle `raynox_app` → **Reset password**. Neon **génère** le mot de passe et l'affiche [Vérifié : https://neon.com/docs/manage/roles, 2026-10-24]. Que cette action marche pour un rôle créé en SQL est **[Non vérifié]** : c'est un résultat à noter.
2. Copie-le **directement** dans ton gestionnaire de mots de passe. Ne le colle nulle part ailleurs : ni dans le SQL Editor, ni dans un document, ni dans un message.
3. Connecte-toi depuis ton PC avec `psql` (si PostgreSQL est installé, L11 Q15). Lance `psql -n` : l'option `-n` désactive l'édition de ligne **et l'historique** des commandes. Tape ensuite `SHOW search_path;` (attendu : `raynox_proto`), puis `SHOW statement_timeout;` (attendu : `10s`), puis `CREATE TABLE interdit(i int);` (attendu : refus).
4. Ne recopie jamais la chaîne de connexion affichée par Neon (elle contient le mot de passe) : ni dans tes notes, ni dans une capture d'écran.
5. Le script 04 supprime le rôle : le mot de passe disparaît avec lui. Efface aussi l'entrée du gestionnaire.

Si **Reset password** n'est pas proposé pour un rôle créé en SQL, ne cherche pas de contournement : note-le. La BDD et la Cybersécurité proposeront une méthode pour la phase 1.

## 5. Noter les résultats (sans aucun secret)

Recopie ce tableau dans ton carnet, ou dans `docs/conception/rapports/` si l'orchestrateur le demande. Pour chaque ligne : **oui / non**, et en cas de surprise, **seulement** le message d'erreur (la ligne `ERROR: …`).

| Test | Attendu | Obtenu (oui/non) | Remarque (message d'erreur seulement) |
|---|---|---|---|
| 01 bloc 0 : version ≥ 16 | oui | | |
| 01 : les 4 `CREATE ROLE` passent | oui | | |
| 01 : `GRANT … WITH SET TRUE` passe | oui | | |
| 02 : `CREATE EXTENSION btree_gist` par `raynox_owner` | oui | | |
| 02 : tables et vue créées | oui | | |
| V-01 : rôle du SQL Editor | nom noté, membre `neon_superuser` | | |
| V-02 : droits exacts (2 lignes, après `SET ROLE raynox_app`) | oui | | |
| V-02 bis : grille `has_table_privilege` conforme | oui | | |
| V-04 : création dans `public` refusée | oui | | si acceptée : noter (QA PQ-17), non bloquant |
| V-03 / V-04 / V-05 : trois refus | oui | | |
| V-06 : `INSERT` accepté, `UPDATE` et `DELETE` refusés | oui | | |
| V-07 a à e : exclusion | comme indiqué | | |
| V-08 : `rolconfig` | oui | | |
| V-09 : limites 10 / 2 / 3 / 3 | oui | | |
| V-10 / V-11 : lecture seule et sauvegarde | oui | | |
| V-12 étape 1 : « INSERT 0 1 », puis comptage 1 dans la transaction | oui | | sinon : **non concluant** |
| V-12 étape 2 : comptage 0 par `raynox_backup` | oui | | 1 = transaction non respectée |
| V-12 étape 3 : « INSERT 0 1 » visible, puis comptage 0 | oui | | sinon : non concluant, ou « tout ou rien » non respecté |
| Partie B (facultative) : **Reset password** disponible pour un rôle SQL | ? | | |
| 04 : contrôle final 0 et 0 | oui | | |

**Ne jamais noter** : un mot de passe, une chaîne de connexion (`postgresql://…`), l'hôte complet du point d'accès Neon, ni une capture d'écran de l'écran « Connect ». Avant toute capture d'écran, vérifie qu'aucun de ces éléments n'apparaît.

## 6. Ce que ces scripts ne font pas

- Ils ne créent ni le vrai schéma `raynox`, ni les 20 tables : ce sera le travail des migrations Django de la phase 1 (L07).
- Ils ne testent pas la sauvegarde ni la restauration (phase 1, L09 §7).
- Ils ne créent aucun compte, ni chez Neon ni dans l'application.
