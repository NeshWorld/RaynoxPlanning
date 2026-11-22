# Fiche de lecture : `app_user` et `department_permission`

> À lire tranquillement. Rien n'est créé : c'est juste pour **comprendre avant d'écrire**.
> Source : `docs/conception/L03-schema-relationnel.md` §2.4 à §2.6.

---

## 0. Pourquoi ces deux-là d'abord ?

- **`app_user`** = **qui se connecte**.
- **`department_permission`** = **ce qu'il a le droit de faire**, rayon par rayon.

Presque toutes les autres tables demandent « **qui** a fait ça ? » :

- qui a publié ? → `planning_publication`
- qui a écrit la note ? → `day_note`
- qui a modifié ? → `audit_event`

Sans `app_user`, elles n'ont **personne à pointer**. C'est **le verrou**.

---

## 1. `app_user` : une personne qui se connecte

### L'idée en une phrase

Un **compte** de l'application. À ne pas confondre avec **`employee`** (une personne **planifiée**).

| | `employee` | `app_user` |
|---|---|---|
| C'est | quelqu'un sur le planning | quelqu'un qui se connecte |
| Exemple | Léa, caissière | le compte de Léa |
| Peut exister seul ? | **oui** (Léa sans compte) | **oui** (le patron, pas planifié) |

👉 Le lien entre les deux : la colonne **`employee_id`**, qui peut être **vide**.

### Pourquoi pas `user` ?

`user` est un **mot réservé** de PostgreSQL. Comme `SELECT` ou `TABLE`.
On l'évite pour ne pas devoir écrire `"user"` entre guillemets partout.

### Les colonnes, par famille

**🔑 Connexion (gérées par Django)**

- **`username`** : l'identifiant. **Unique sans tenir compte des majuscules** : `Testeur1` et `testeur1` ne peuvent pas coexister.
- **`password`** : **jamais le mot de passe**. Seulement son **empreinte** (Argon2id). Personne ne peut la relire, même toi.
- **`last_login`** : dernière connexion. Peut être vide.
- **`is_active`** : `false` = connexion refusée.

**👤 Identité (à nous)**

- **`id`** : uuid, comme d'habitude.
- **`employee_id`** : lien vers `employee`. **Peut être NULL**. **UNIQUE** : un salarié a **au plus un** compte.
- **`display_name`** : nom affiché si ce n'est pas un salarié (le patron).

**🛡️ Rôle et mot de passe provisoire (à nous)**

- **`global_role`** : `'SUPER_ADMIN'` ou `'STANDARD'`. Défaut : `'STANDARD'`.
- **`must_change_password`** : `true` quand le SUPER_ADMIN crée le compte. Tant que c'est `true`, l'utilisateur ne peut **que** changer son mot de passe.
- **`temporary_password_expires_at`** : fin du mot de passe provisoire (**+ 72 h**).

**🕐 Technique**

- **`created_at`**, **`updated_at`**.

### Les règles qui protègent

1. **Un seul SUPER_ADMIN** (D-015).
   Astuce : un **index unique partiel** sur `global_role`, seulement **là où** il vaut `'SUPER_ADMIN'`.
   La valeur indexée est toujours la même → une **deuxième** ligne SUPER_ADMIN est refusée.

2. **Les deux colonnes du mot de passe provisoire ne se contredisent pas.**
   `must_change_password = true` ⇔ une date d'expiration existe.
   Exemple de bug évité : « doit changer son mot de passe » mais **aucune** date d'expiration.

3. **Pas de colonne « rayon du manager »** ici. Les droits vont dans la table suivante.

### ⚠️ Le point important : Django

L03 recommande que **Django crée lui-même** `app_user`.
C'est le **« modèle utilisateur personnalisé »** (`AUTH_USER_MODEL`).

- Django doit le connaître **avant sa toute première migration**.
- Changer d'avis après = **très difficile**.

**Conséquence pour nous** : `app_user` ne s'écrit **probablement pas** en SQL à la main comme les autres.

| Option | Comment | Pour | Contre |
|---|---|---|---|
| **A. Django la crée** | installer Django, écrire le modèle en Python | ce que recommande L03 ; Django gère les mots de passe | il faut **démarrer Django maintenant** |
| **B. SQL à la main** | comme les tables 01 à 07 | tu restes en SQL, tu maîtrises | Django devra **s'y adapter** ensuite : risque de conflit |

👉 **C'est à toi de trancher.** On en parle à ton retour, rien n'est décidé.

---

## 2. `department_permission` : les droits par rayon

### L'idée en une phrase

Pour **chaque personne** et **chaque rayon** : **Lecture** ou **Édition**.

| Niveau | Valeur | Ce qu'il permet |
|---|---|---|
| Lecture | `'READ'` | voir le planning **publié** |
| Édition | `'EDIT'` | brouillon + sauvegarder + **publier** |
| Aucun | **pas de ligne** | rien |

### Pourquoi « Aucun » = pas de ligne ?

**Refuser par défaut**, c'est plus sûr.

- Oublier une ligne → la personne n'a **rien**. Pas grave.
- Avec une ligne `'NONE'`, un bug qui la fait sauter pourrait ouvrir l'accès.

C'est la même logique que le RLS d'hier : **tout est fermé**, on ouvre au cas par cas.

### Les colonnes

- **`user_id`** → `app_user`
- **`department_id`** → `department`
- **`level`** : `'READ'` ou `'EDIT'`
- **`granted_by`** → `app_user` (**qui** a donné le droit : le SUPER_ADMIN)
- **`granted_at`** : quand

### Ce que tu connais déjà 🙂

- **Clé primaire composée** `(user_id, department_id)` : comme `public_holiday` (store + date).
  → une personne a **au plus un** niveau par rayon.
- **Deux FK vers la même table** (`user_id` et `granted_by` → `app_user`). Nouveau, mais rien de magique.
- **Un index** sur `department_id` : pour répondre vite à « **qui** a accès à ce rayon ? ».

### Ce qui est particulier

- **Changer de niveau** = `UPDATE`.
- **Retirer un droit** = `DELETE`. C'est **la seule** table métier où un `DELETE` est normal.
- Le **SUPER_ADMIN n'a pas de lignes** : son rôle lui donne tout.
- **La base ne sait pas qui appelle** (un seul rôle `raynox_app` pour tout le monde). C'est donc l'**API** qui vérifie « seul le SUPER_ADMIN donne des droits ».
- **Déclencheurs d'audit obligatoires** (§2.16.1) : toute modification est tracée, **même faite à la main** dans la console. Ce sera plus tard, avec `audit_event`.

### Exemple concret

Magasin de démo :

| Personne | Rayon | Niveau |
|---|---|---|
| Karim (manager) | Boucherie | EDIT |
| Karim | Surgelés | EDIT |
| Léa (caissière) | Caisses | READ |
| Patron | — | *(aucune ligne : SUPER_ADMIN)* |

C'est exactement ton cas réel de F-19 : **un manager** qui couvre **Boucherie + Surgelés**.

---

## 3. Questions pour toi (à réfléchir, pas à rendre)

1. Pourquoi `employee_id` peut être **NULL**, mais doit être **UNIQUE** ?
2. Dans `department_permission`, que se passe-t-il si on essaie de supprimer un rayon qui a encore des droits ? *(indice : la règle `ON DELETE` du §2.0)*
3. Pourquoi la base ne peut **pas** vérifier elle-même que seul le SUPER_ADMIN donne des droits ?
4. **Option A ou B** pour `app_user` ? Qu'est-ce qui te fait pencher ?

---

## 4. Ordre de création

`department_permission` **dépend** de `app_user` (ses deux FK).
Donc : **`app_user` d'abord**, toujours.
