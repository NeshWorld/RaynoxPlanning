# Le SQL de RaynoxPlanning, expliqué

Un chapitre par fichier `.sql`, dans l'ordre où on les lance.

Le **pourquoi** des tables est dans **L03**. Ici, on explique **ce que fait chaque ligne**.

---

## Chapitre 1 — `roles/01-base-et-roles.sql`

**En une phrase :** ce fichier crée les **comptes** qui pourront entrer dans la base, puis la **base** elle-même.

**Image :** un magasin.
- La **base** = le magasin.
- Les **rôles** = les badges du personnel.
- Chaque badge ouvre **certaines portes** seulement.

**Où le lancer :** connecté en `postgres`, sur la base `postgres`.

Pourquoi pas sur `raynox_dev` ? Parce qu'elle **n'existe pas encore** : c'est ce fichier qui la crée.

---

### Bloc 1 — Les 4 rôles

```sql
CREATE ROLE raynox_app LOGIN NOSUPERUSER
  NOCREATEDB NOCREATEROLE NOBYPASSRLS
  CONNECTION LIMIT 10;
```

**Qui fait quoi :**

- **`raynox_owner`** : le **propriétaire**. Il crée les tables. Personne ne s'en sert au quotidien.
- **`raynox_app`** : l'**application** (Django). Elle lit et écrit, mais ne peut **pas** créer ni supprimer de table.
- **`raynox_readonly`** : pour **regarder** (diagnostic). Lecture seule.
- **`raynox_backup`** : pour les **sauvegardes**.

**Les mots-clés :**

- **`LOGIN`** : ce rôle peut se **connecter**.
- **`NOSUPERUSER`** : pas de super-pouvoir. Un superuser peut **tout** faire, même contourner les règles.
- **`NOCREATEDB`** : ne peut pas créer de base.
- **`NOCREATEROLE`** : ne peut pas créer d'autres comptes.
- **`NOBYPASSRLS`** : ne peut pas contourner les règles de sécurité par ligne.
- **`CONNECTION LIMIT 10`** : 10 connexions en même temps, maximum.

**Pourquoi 4 rôles et pas un seul ?**

Si un pirate prend la main sur l'application, il a les droits de **`raynox_app`**. Il ne peut donc **pas** supprimer une table.

C'est le principe du **moindre privilège** : chacun a **juste** ce qu'il lui faut.

**À retenir :** les rôles appartiennent au **serveur entier**, pas à une seule base.

---

### Bloc 2 — Les minuteurs de l'application

```sql
ALTER ROLE raynox_app
  SET statement_timeout = '10s';
ALTER ROLE raynox_app
  SET idle_in_transaction_session_timeout = '30s';
```

- **`statement_timeout = '10s'`** : une requête qui dure plus de **10 secondes** est **arrêtée**.
- **`idle_in_transaction_..._timeout = '30s'`** : une transaction ouverte qui **ne fait rien** pendant 30 secondes est **fermée**.

**Pourquoi ?** Une transaction ouverte **réserve** des lignes (verrou). Si l'appli plante au milieu, ces lignes resteraient bloquées **pour tout le monde**.

**Exemple :** Léa enregistre son planning, le serveur plante. Sans minuteur, le planning des Caisses resterait verrouillé. Avec, il se libère au bout de 30 s.

---

### Bloc 3 — Le « dossier » par défaut

```sql
ALTER ROLE raynox_app
  SET search_path = raynox;
```

**`search_path`** = le dossier où PostgreSQL **cherche** les tables quand on ne précise pas.

Avec ce réglage, l'appli peut écrire `employee` au lieu de `raynox.employee`.

**Exception :** `raynox_readonly` cherche dans **`diag`**, pas dans `raynox`. Il ne voit que les vues de diagnostic, pas les données directement.

---

### Bloc 4 — La base

```sql
CREATE DATABASE raynox_dev;
```

Crée la base de **développement** (sur ton PC).

**Attention, piège :** la base appartient à **`postgres`**, pas à `raynox_owner`. C'est le **schéma** `raynox` (chapitre 2) qui appartiendra à `raynox_owner`.

**Pourquoi ?** C'est pareil chez Neon, l'hébergeur prévu : la base appartient au compte d'administration. On imite la vraie situation.

---

### Bloc 5 — Qui peut entrer ?

```sql
REVOKE ALL PRIVILEGES
  ON DATABASE raynox_dev FROM PUBLIC;
GRANT CONNECT ON DATABASE raynox_dev
  TO raynox_owner, raynox_app,
     raynox_readonly, raynox_backup;
```

- **`PUBLIC`** = **tous** les rôles du serveur, même ceux créés plus tard.
- Par défaut, PostgreSQL laisse **`PUBLIC`** se connecter à toute nouvelle base. C'est trop ouvert.
- **`REVOKE`** : on **retire** ce droit à tout le monde.
- **`GRANT`** : on le **redonne** seulement à nos 4 rôles.

**Image :** on change la serrure, puis on distribue 4 clés.

---

### Pas de mot de passe dans le fichier

Les mots de passe sont saisis **après**, dans psql :

```
\password raynox_app
```

La saisie est **masquée**. Elle n'est jamais écrite dans un fichier ni dans Git.

---

### Vérifie que tu as compris

1. Pourquoi l'appli ne peut-elle pas supprimer une table ?
2. Que se passe-t-il si une requête dure 15 secondes ?
3. Pourquoi lancer ce fichier sur la base `postgres` et pas sur `raynox_dev` ?
4. Que veut dire `PUBLIC` ?

« Je ne sais pas » est une réponse valable.
