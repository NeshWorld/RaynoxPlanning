# Fiche : passer de PostgreSQL 18 à 19 (ton PC)

> Rédigée le 2026-11-22. PostgreSQL 19 est sorti le **19 novembre 2026**.
> **Tout se fait par toi**, sur ton PC. Durée estimée : **45 min à 1 h 30**.

---

## 1. Pourquoi c'est simple chez nous

Une **migration majeure** (18 → 19) est d'habitude délicate : il faut transporter les **données**.

**Chez nous, non** :

- ta base `raynox_dev` se **reconstruit entièrement** avec tes scripts (`backend/db/roles/` puis `backend/db/tables/`) ;
- les tests (`backend/db/tests/`) finissent par `ROLLBACK` : ils ne laissent **aucune** donnée.

👉 Donc **pas** de `pg_upgrade`, **pas** de sauvegarde à restaurer. On **rejoue les scripts** sur un serveur 19 tout neuf.

**Bonus** : c'est la preuve que tes scripts suffisent à recréer la base. C'est exactement ce qu'il faudra faire sur Neon.

---

## 2. Ce que j'ai vérifié (le 2026-11-22)

| Point | Résultat | Statut |
|---|---|---|
| Ton serveur actuel | PostgreSQL **18**, service `postgresql-x64-18`, port 5432 | Fait |
| Connexions (`pg_hba.conf`) | toutes en **scram-sha-256**, seulement depuis ton PC | Fait ✅ |
| `md5` supprimé dans PG 19 | on ne l'utilise **pas** | Fait ✅ |
| RADIUS supprimé dans PG 19 | on ne l'utilise **pas** | Fait ✅ |
| `btree_gist` (créneaux qui se chevauchent) | fourni avec PostgreSQL, et listé en **1.9** pour PG 19 chez Neon | Fait (Neon) |
| Neon propose PG 19 | **oui**, depuis le 19 novembre | Fait |
| Neon : version par défaut | **18** : il faudra **choisir 19** à la création du projet | Fait |
| Neon : changer de version plus tard | **impossible** sur place : nouveau projet + transfert | Fait |
| Django 5.2 + PostgreSQL 19 | **pas trouvé** de confirmation officielle | ⚠️ Incertain |
| Installateur EDB pour la 19 sous Windows | pas vérifié | ⚠️ À voir en téléchargeant |

---

## 3. Le plan, en une image

```
Aujourd'hui            Pendant le test              À la fin
PG 18 (5432)  ──►  PG 18 (5432) + PG 19 (5433)  ──►  PG 19 (5433) seul
```

On garde la 18 **tant que la 19 n'a pas passé tous les tests**. C'est ton filet de sécurité.

---

## 4. Les étapes

### Étape 1 — Télécharger et installer

1. Sur **postgresql.org** → *Download* → *Windows* → l'installateur **EDB**, version **19**.
2. Pendant l'installation :
   - **Port** : l'installateur propose **5433**, car 5432 est déjà pris par la 18. **Garde 5433.**
   - **Mot de passe de `postgres`** : un **nouveau**, que tu tapes toi-même. Ne le note nulle part dans le projet.
   - **Stack Builder** à la fin : **décoche** (inutile pour nous).

✅ **Vérifier** : dans DataGrip, une **nouvelle** connexion `postgres` sur `localhost:5433`, puis :

```sql
SELECT version();
```

👉 Tu dois lire **PostgreSQL 19.0**.

### Étape 2 — Rejouer l'amorçage (rôles et schémas)

Toujours sur la connexion **5433**, dans cet ordre :

| # | Script | Connecté à |
|---|---|---|
| 1 | `roles/01-base-et-roles.sql` | base `postgres` |
| 2 | les **4 mots de passe**, avec `\password nom_du_role` dans **psql** | — |
| 3 | `roles/02-schemas.sql` | base `raynox_dev` |

⚠️ Les mots de passe se tapent **dans psql**, jamais dans un fichier.

### Étape 3 — Rejouer les tables

Connecté en `postgres` à `raynox_dev` (5433), dans cet ordre :

| # | Script | Remarque |
|---|---|---|
| 1 | `01-store-department.sql` | |
| 2 | `02-employee.sql` | |
| — | ~~`02b-employee-noms-check.sql`~~ | **à sauter** : il ne sert qu'aux bases créées avant le 13 novembre |
| 3 | `02c-employee-commentaires.sql` | son en-tête dit « après 02b » : en réalité il a seulement besoin des **bons noms** de contraintes, que `02` donne déjà |
| 4 | `03-employment-contract.sql` | |
| 5 | `04-department-assignment.sql` | |
| 6 | `05-planning-week.sql` | |
| 7 | `06-public-holiday.sql` | |
| 8 | `06b-public-holiday-label-not-blank.sql` | **seulement** si tu as rempli son `TODO(human)` |
| 9 | `07-shift-draft.sql` | |

### Étape 4 — Lancer les tests

Les 4 fichiers de `backend/db/tests/`, dans l'ordre (04, 05, 06, 07).

✅ **C'est bon si** : chaque fichier affiche ses vérifications **réussies** et se termine par `ROLLBACK`, **comme sur la 18**.

❌ **Ça a raté si** : une erreur apparaît. **Ne corrige rien** : copie le message, on le lit ensemble.

### Étape 5 — Comparer avec la 18 (2 minutes)

Lance cette requête **sur les deux serveurs** (5432 et 5433), connecté à `raynox_dev` :

```sql
-- Lists every table and constraint of the project, to compare both servers.
SELECT conrelid::regclass AS table_name, conname, contype
FROM pg_constraint
WHERE connamespace = 'raynox'::regnamespace
ORDER BY 1, 2;
```

👉 Les deux listes doivent être **identiques**.

### Étape 6 — Retirer la 18 (seulement quand tout est vert)

1. Panneau de configuration → Programmes → **désinstaller PostgreSQL 18**.
2. Dans DataGrip, supprimer l'ancienne connexion **5432**.

Pourquoi ne pas la garder « au cas où » : la 18.6 a les **failles corrigées le 12 novembre** (`docs/securite/2026-11-12-correctif-postgresql.md`). Un serveur qu'on n'utilise plus, on ne pense plus à le mettre à jour.

👉 La **mise à jour 18.7** que tu avais prévue devient **inutile** si tu vas jusqu'ici.

---

## 5. Ce que ça change pour le projet

| Où | Changement |
|---|---|
| Ton `.env` local (tranche Django 5) | le port devient **5433** : `…@localhost:5433/raynox_dev` |
| Neon, le jour de la création | choisir **Postgres 19** (le défaut est 18) |
| CI (plus tard) | conteneur PostgreSQL **19**, même version majeure que Neon (L09) |
| L01 / L03 | mettre à jour « PostgreSQL 18 » → **19** (à faire ensemble, plus tard) |
| Tables (décision du 2026-11-22) | **Django** créera les tables par ses migrations. Les étapes 3 à 5 restent utiles : elles prouvent que tes scripts marchent sur la 19, et ils serviront de **corrigé**. Avant la première migration Django, on videra le schéma `raynox` (ensemble, le moment venu). |

---

## 6. Les risques, honnêtement

- **19.0 est une version toute neuve.** Les premiers correctifs (19.1) arrivent en général quelques mois après. Sur une base de **développement** avec des données **fictives**, c'est acceptable.
- **Django et PG 19** : pas de confirmation officielle trouvée. Django 5.2 demande « PostgreSQL 14 ou plus » : la 19 devrait marcher. **Hypothèse**, vérifiée à la tranche 5 (`manage.py check`).
- **La démo du 1er décembre n'est pas concernée** : elle tourne en simulation, sans base.

---

## Sources

- Annonce officielle : https://www.postgresql.org/about/news/postgresql-19-released-3449/
- Neon, versions prises en charge : https://neon.com/docs/postgresql/postgres-version-support
- Neon, extensions : https://neon.com/docs/extensions/pg-extensions
- Neon, changer de version majeure : https://neon.com/docs/postgresql/postgres-upgrade
