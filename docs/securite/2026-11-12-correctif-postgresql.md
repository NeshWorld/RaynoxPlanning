# Correctif PostgreSQL du 12 novembre 2026 : compte rendu

> Rédigé le 2026-11-20. Source principale : l'annonce **officielle** (lien en bas).
> Les CVSS viennent de l'annonce. Les détails de chaque CVE sont à vérifier sur leur page avant de s'y fier.

---

## 1. En bref

- **52 failles** de sécurité corrigées, plus de **140** bugs. C'est le plus gros lot de l'histoire de PostgreSQL (d'après la presse).
- Versions corrigées : **18.7**, 17.12, 16.16, 15.20, 14.25.
- **32 failles** notées **8.8 / 10** (élevé).
- La plupart : **exécution de code** à cause d'erreurs de **mémoire** (*use-after-free*, débordement) ou de **confusion de types**.
- **PostgreSQL 14 est en fin de vie** : plus aucun correctif.
- D'après une source secondaire, **aucune** n'était exploitée activement au 13 novembre (catalogue CISA KEV).

---

## 2. Notre situation

| Où | Version | Statut |
|---|---|---|
| **Ton PC** (`raynox_dev`) | **18.6** | ⚠️ **vulnérable** : passer en **18.7** |
| **Neon** (plus tard) | inconnue | à vérifier le jour où le projet existe |

---

## 3. Le point clé : la plupart demandent d'être **connecté**

Presque toutes les failles notées 8.8 ont **PR:L** : il faut un **compte PostgreSQL**, même avec des droits minimes.

👉 Pourquoi ça nous concerne quand même :

1. Un pirate qui pirate **l'application** (Django) **devient** `raynox_app`.
2. `raynox_app` est un compte connecté → il peut tenter ces failles.
3. Une exécution de code sur le serveur **contourne tous nos GRANT**.

**Le dragon a des failles dans ses écailles.** C'est pour ça qu'on **empile** les protections, et qu'on **met à jour**.

---

## 4. Les failles qui nous parlent

### 🔴 Celles qui touchent nos outils

| CVE | Score | Quoi | Pour nous |
|---|---|---|---|
| CVE-2026-6460 | 8.8 | confusion de types après `ALTER … SET DATA TYPE` | on fait des `ALTER TABLE` |
| CVE-2026-120151 | 8.8 | confusion de types sur un champ de *record* **PL/pgSQL** | tes tests utilisent PL/pgSQL |
| CVE-2026-116318 | 8.8 | **pg_dump** : injection SQL via le **nom** d'une contrainte NOT NULL | les sauvegardes utiliseront pg_dump |
| CVE-2026-116330 | 8.8 | restauration au format *tar* de **pg_dump** : injection de commandes **psql** | idem |
| CVE-2026-116314 | 8.8 | **pg_restore** peut exécuter du code avec une archive piégée | ne **jamais** restaurer une sauvegarde d'origine inconnue |

### 🟡 La seule sans connexion

| CVE | Score | Quoi | Pour nous |
|---|---|---|---|
| CVE-2026-116322 | 5.3 | une demande d'annulation **avant connexion** peut bloquer le serveur (PG 18) | raison de plus pour ne **jamais** exposer le port 5432 à Internet |

### ⚪ Pas concernés aujourd'hui

- **PL/Perl, PL/Tcl, dblink, pg_trgm, FDW, réplication logique** : on ne les utilise pas.
- **Failles du RLS** (CVE-2026-120154, 116311, 116327) : pas de RLS au MVP. À relire si on l'active un jour.
- **PostgreSQL 14** : on est en 18.

---

## 5. Ce qu'il faut faire (sur ton PC)

1. **Mettre à jour en 18.7.** C'est une **mise à jour mineure** : on arrête le serveur, on remplace les programmes. **Pas** de dump/restauration, **pas** de `pg_upgrade`. Les données restent.
   → À faire **toi-même** avec l'installateur officiel (EDB, lien depuis postgresql.org).
2. **Vérifier** après coup, dans psql :
   ```sql
   SELECT version();
   ```
   On doit lire **18.7**.
3. **Étapes après mise à jour** de l'annonce, une par une :

| Étape de l'annonce | Nous |
|---|---|
| Réindexer les index **GIN** suspects | on n'en a pas |
| Réindexer les GiST de **pg_trgm** | on n'utilise pas pg_trgm |
| Réindexer les B-tree sur **bpchar** sans longueur | on utilise `text` |
| Tables **partitionnées** avec `NOT NULL NO INHERIT` | pas de partitions |
| Nouvelle sauvegarde complète si **sauvegardes incrémentales** | pas encore de sauvegardes |

👉 Normalement : **rien de plus à faire**. À re-vérifier après la mise à jour.

---

## 6. Ce que ça change pour la suite du projet

- **Une règle à ajouter dans L02/L10** : suivre les **mises à jour mineures** de PostgreSQL (une par trimestre environ) et les appliquer vite.
- **Sauvegardes** : restaurer **seulement** nos propres sauvegardes, stockées chez nous.
- **Neon** : vérifier qu'il applique bien les mises à jour mineures lui-même (`SELECT version();` une fois le projet créé). **Non vérifié.**
- **PostgreSQL 19** : sortie prévue le 19 novembre. **On reste en 18** : une version toute neuve attend ses premiers correctifs.

---

## Sources

- Annonce officielle : https://www.postgresql.org/about/news/postgresql-187-1712-1616-1520-1425-and-19-rc-2-released-3442/
- Page sécurité officielle : https://www.postgresql.org/support/security/
- Help Net Security : https://www.helpnetsecurity.com/2026/11/13/postgresql-security-update-november-2026/
- HeroDevs : https://www.herodevs.com/blog-posts/postgresql-cve-2026-6460-type-confusion-rce-52-cves
