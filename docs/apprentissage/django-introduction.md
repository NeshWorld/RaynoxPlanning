# Cours : introduction à Django

> Ton **premier framework** 🎉
> On s'entraîne sur un **projet jouet** (un carnet de recettes), **pas** sur RaynoxPlanning.
> Pourquoi : pour RaynoxPlanning, certains réglages doivent être faits **avant** la toute première migration (§10). Sur un jouet, tu peux tout casser sans risque.

**Durée** : environ 1 h, en plusieurs fois si tu veux. Chaque partie se termine par un ✅ : tu peux t'arrêter là.

---

## 1. Ce qu'est Django, en 4 lignes

- Un **framework web** écrit en **Python**.
- Il reçoit une **demande** (« donne-moi `/recettes/` ») et renvoie une **réponse** (une page, des données).
- **Toi**, tu écris des petits morceaux. **Lui** décide quand les lancer.
- Nom : **Django Reinhardt**, guitariste de jazz manouche.

| | Bibliothèque | Framework |
|---|---|---|
| Qui commande ? | **toi** | **lui** |
| Image | une boîte à outils | une maison déjà construite |

---

## 2. Le trajet d'une demande

```
Navigateur  « /recettes/ »
   ↓
urls.py      l'aiguilleur : « /recettes/ → telle vue »
   ↓
views.py     le chef de rayon : décide quoi faire
   ↓   ↘
   ↓    models.py  la base de données
   ↓
template     la mise en page (HTML)
   ↓
Navigateur
```

Django appelle ça **MVT** (Modèle, Vue, Template). Ailleurs, on dit **MVC**.

⚠️ **Piège du vocabulaire** : la *view* de Django = le *controller* du MVC.

✅ *Pause possible.*

---

## 3. L'environnement virtuel (`venv`)

### C'est quoi ?

Une **boîte isolée** par projet, avec **sa** version de Python et **ses** paquets.

**Exemple concret** : le carnet de recettes a Django 5.2, un autre projet a Django 4.2. Sans boîte, ils se marchent dessus.

### Les commandes (PowerShell, sur ton PC)

```powershell
mkdir D:\DjangoDecouverte
cd D:\DjangoDecouverte
py -m venv .venv
```

- `py -m venv` : « Python, lance ton module `venv` ».
- `.venv` : le nom du dossier-boîte. Le point au début est une convention, pas une obligation.

### Utiliser la boîte

Deux façons. **Choisis la 2 si la 1 affiche une erreur rouge** sur les « scripts désactivés ».

1. **Activer** la boîte (le début de la ligne affiche alors `(.venv)`) :
   ```powershell
   .\.venv\Scripts\Activate.ps1
   ```
2. **Sans activer** : on appelle directement le Python de la boîte :
   ```powershell
   .\.venv\Scripts\python -m pip --version
   ```

> Dans la suite, j'écris `python`. Si tu n'as **pas** activé la boîte, remplace-le par `.\.venv\Scripts\python`.

⚠️ Ne change **pas** la politique d'exécution de Windows pour ça : la façon 2 suffit.

✅ *Pause possible.*

---

## 4. Installer Django

```powershell
python -m pip install django
```

Vérifier :

```powershell
python -m django --version
```

👉 Tu dois voir un numéro, par exemple `5.2.x` ou `6.x`.

**À savoir** : la **5.2** est une version **LTS** (*Long Term Support* : correctifs de sécurité pendant plusieurs années). C'est celle que citent nos docs de conception.

---

## 5. Créer un projet

```powershell
django-admin startproject carnet .
```

- `startproject` : « crée-moi le squelette ».
- `carnet` : le nom du projet.
- **le point final** `.` : « crée-le **ici**, sans dossier en plus ». Sans lui, tu aurais `carnet\carnet\`, ce qui est déroutant.

### Ce que Django a créé

```
D:\DjangoDecouverte\
├── manage.py          la télécommande
└── carnet\
    ├── settings.py    le tableau de réglages
    ├── urls.py        l'aiguilleur principal
    ├── wsgi.py        pour la mise en ligne (pas maintenant)
    ├── asgi.py        idem
    └── __init__.py    « ce dossier est un paquet Python »
```

👉 Les deux fichiers que tu ouvriras le plus : **`settings.py`** et **`urls.py`**.

---

## 6. Lancer le serveur

```powershell
python manage.py runserver
```

Ouvre **http://127.0.0.1:8000/** dans ton navigateur.

🚀 Une **fusée** s'affiche : Django tourne **sur ton PC**.

### Le message jaune ou rouge dans le terminal

> *You have 18 unapplied migration(s)…*

**Pas grave.** Django a des tables à lui (comptes, sessions) qu'il n'a pas encore créées. Sur ce projet jouet, tu peux les créer :

```powershell
python manage.py migrate
```

Il crée un fichier `db.sqlite3` : c'est **SQLite**, sa base par défaut, un simple fichier. Pour RaynoxPlanning, on utilisera **PostgreSQL** à la place.

**Arrêter le serveur** : `Ctrl + C` dans le terminal.

✅ *Pause possible. Tu as un site qui tourne !*

---

## 7. Créer une app

Un **projet** = le magasin. Une **app** = un rayon.

```powershell
python manage.py startapp recettes
```

```
recettes\
├── models.py      les tables, en Python
├── views.py       les réponses
├── admin.py       l'interface d'administration
├── apps.py        la carte d'identité de l'app
├── tests.py       les tests
└── migrations\    l'historique des changements de tables
```

### Déclarer l'app au projet

Dans `carnet\settings.py`, cherche la liste `INSTALLED_APPS` et ajoute une ligne **à la fin** :

```python
INSTALLED_APPS = [
    # ... the lines already there ...
    "recettes",
]
```

👉 Sans ça, Django **ignore** ton app.

---

## 8. Première page

### La vue : `recettes\views.py`

```python
from django.http import HttpResponse


def accueil(request):
    # Every view receives the request and must return a response.
    return HttpResponse("Bienvenue dans le carnet de recettes !")
```

- `request` : la demande du navigateur (qui, quoi, comment). Django la **donne** à ta fonction.
- `HttpResponse` : la réponse, ici un simple texte.

### L'aiguillage : `carnet\urls.py`

```python
from django.contrib import admin
from django.urls import path

from recettes import views

urlpatterns = [
    path("admin/", admin.site.urls),
    path("", views.accueil),
]
```

- `path("", views.accueil)` : « l'adresse **vide** (la page d'accueil) → la fonction `accueil` ».
- ⚠️ On écrit `views.accueil` **sans parenthèses** : on donne la fonction **à Django**, c'est **lui** qui l'appellera. C'est exactement la définition d'un framework (§1).

Relance `runserver`, recharge la page : ton texte remplace la fusée.

✅ *Pause possible.*

---

## 9. Exercice (à toi)

Ajoute une **deuxième page** à l'adresse `/contact/` qui affiche « Écris-moi ! ».

**Indices** :

1. Il te faut une **nouvelle fonction** dans `views.py`. Inspire-toi d'`accueil`.
2. Il te faut une **nouvelle ligne** dans `urlpatterns`.
3. Regarde comment est écrit `"admin/"` : avec ou sans `/` au début ? à la fin ?

**C'est bon si** : http://127.0.0.1:8000/contact/ affiche ton texte, et la page d'accueil marche toujours.

**Cas tordu** : essaie http://127.0.0.1:8000/contact (sans `/` final). Que se passe-t-il ? Et http://127.0.0.1:8000/n-importe-quoi/ ?

---

## 10. Le lien avec RaynoxPlanning (à lire, pas à faire)

| Sur le jouet | Sur RaynoxPlanning, plus tard |
|---|---|
| SQLite (`db.sqlite3`) | **PostgreSQL** `raynox_dev`, rôle `raynox_app` |
| `migrate` tout de suite, sans réfléchir | **d'abord** déclarer `AUTH_USER_MODEL` (ton option A, `app_user`), **ensuite** la première migration |
| Pages en texte | Des **données JSON** pour le frontend React |
| Pas de mot de passe | Le mot de passe de la base **jamais** dans le code : dans une variable d'environnement |

👉 **Pourquoi l'ordre compte** : Django crée sa table d'utilisateurs **à la première migration**. Si elle est créée avant qu'on lui dise « utilise `app_user` », revenir en arrière est très pénible.

---

## 11. Mots-clés à retenir

| Mot | En une phrase |
|---|---|
| **framework** | il commande, tu remplis les trous |
| **venv** | une boîte isolée par projet |
| **projet** | le magasin : les réglages communs |
| **app** | un rayon : une partie du site |
| **`manage.py`** | la télécommande |
| **`settings.py`** | les réglages |
| **`urls.py`** | l'aiguilleur |
| **vue** | une fonction qui reçoit `request` et renvoie une réponse |
| **`runserver`** | lance le site sur ton PC, pour tester |
| **migration** | le fichier qui change les tables (comme tes `tables/0X-….sql`) |
| **`migrate`** | exécute les migrations (comme ton `\i`) |
| **SQLite** | la base par défaut de Django : un simple fichier |

---

## 12. Questions pour vérifier (pas à rendre)

1. Pourquoi `views.accueil` s'écrit **sans** parenthèses dans `urls.py` ?
2. Que se passe-t-il si tu oublies d'ajouter `"recettes"` dans `INSTALLED_APPS` ? *(Essaie !)*
3. Quelle différence entre un **projet** et une **app** ?
4. Pourquoi on ne lance **pas** `migrate` « pour voir » sur RaynoxPlanning ?

---

## Pièges Windows fréquents

| Symptôme | Cause probable |
|---|---|
| `'python' n'est pas reconnu` | utilise `py`, ou le Python de la boîte `.\.venv\Scripts\python` |
| Erreur rouge sur les « scripts » en activant | utilise la façon 2 du §3 |
| `That port is already in use` | un autre `runserver` tourne encore : `Ctrl + C` dans l'autre terminal |
| `No module named django` | tu n'es pas dans la boîte : active-la, ou passe par `.\.venv\Scripts\python` |
