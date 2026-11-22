# Mettre la démo en ligne (temps 1)

**But** : mettre la **simulation** sur Internet pour la montrer à l'équipe.

- Pas de serveur, pas de base : tout tourne **dans le navigateur**.
- Données **fictives** uniquement (D-021). **Jamais de vrais noms.**
- Coût : **0 €**, sans carte bancaire (D-008, D-017).

---

## Ce qui est déjà prêt

| Fichier | Rôle |
|---|---|
| `netlify.toml` (racine du dépôt) | Dit à Netlify **comment construire** le site, en mode simulation (`VITE_API_MODE = "mock"`) |
| `frontend/src/api/mock/data.ts` | L'équipe fictive : 25 salariés, plannings **publiés jusqu'à fin décembre 2026** |

`netlify.toml` contient aussi :

- une règle pour que **recharger une page** ne donne pas d'erreur 404 ;
- des **en-têtes de sécurité** ;
- `noindex` : la démo **n'apparaît pas dans Google**.

---

## Étape 0 — Avant de commencer

1. Les fichiers doivent être **commités et poussés** sur GitHub : Netlify lit le dépôt, pas ton PC.
2. Choisis la **branche** à mettre en ligne :
   - `feat/edition-planning` : elle a tout le travail récent ;
   - `main` : elle n'a pas encore l'édition du planning (la fusion est une décision en attente).

---

## Étape 1 — Créer le compte Netlify (toi seul)

1. Va sur **netlify.com** → *Sign up*.
2. Choisis **« Sign up with GitHub »**.
3. **Aucune carte bancaire.** Si on t'en demande une, arrête-toi et reviens me voir.
4. Active la **double authentification** (code de sécurité) dans les réglages du compte.

> Claude ne crée jamais de compte et ne te demande jamais de mot de passe.

---

## Étape 2 — Brancher le dépôt

*Les noms des boutons peuvent changer un peu : ils n'ont pas été vérifiés le 2026-11-14.*

1. **Add new site** → **Import an existing project** → **GitHub**.
2. GitHub demande quels dépôts Netlify peut lire. Choisis **« Only select repositories »** → `RaynoxPlanning` **seulement**.
3. Choisis la **branche** (étape 0).
4. Netlify lit `netlify.toml` tout seul : **ne remplis rien** dans les champs de build.
5. **Deploy**.

Au bout d'une minute environ, le site est en ligne à une adresse du type `quelque-chose-123.netlify.app`.

---

## Étape 3 — Choisir un joli nom (gratuit)

1. **Site configuration** → **Change site name**.
2. Tape par exemple `raynox-planning`.
3. L'adresse devient **`raynox-planning.netlify.app`**.

---

## Étape 4 — Vérifier

- [ ] La page de connexion s'affiche, avec le bandeau **« Simulation — données fictives »**.
- [ ] Connexion avec `admin` et n'importe quel mot de passe.
- [ ] **Recharger** une page du planning (F5) : pas d'erreur 404.
- [ ] Le planning de **décembre** est rempli.
- [ ] La [**checklist juridique**](checklist-juridique-mise-en-ligne.md) est passée.

---

## Ce que la démo ne fait pas

- Chacun a **sa propre copie** : ce qu'une personne place, les autres ne le voient pas.
- Tout **s'efface** quand on recharge la page.
- L'adresse est **publique** pour qui a le lien. Ce n'est pas grave, puisque les données sont fictives.

---

## Temps 2 — Plus tard : la vraie appli

Même site, **même adresse** : tes testeurs gardent leur lien.

1. Dans `netlify.toml`, passer `VITE_API_MODE` de `"mock"` à `"http"`.
2. Ajouter le **proxy signé** vers l'API Django sur Render (L07, phase 0).
3. Le **secret** du proxy se saisit **dans l'interface de Netlify**, jamais dans le dépôt.
