# Guide pas à pas de la phase 0 — le prototype technique

| | |
|---|---|
| Pour | Toi, propriétaire et seul SUPER_ADMIN |
| Rédigé par | Agent 7 (Documentation), 2026-10-24 |
| Décisions | D-023 (L11 validée, dont Q15 : PostgreSQL en natif, S7 : identifiants neutres) ; D-024 (feu vert pour préparer la phase 0, comptes créés par toi, aucune mise en ligne sans ton accord) |
| Sources | `prototype/backend/README.md`, `prototype/frontend/README.md`, `prototype/db/README.md` ; L07 (phase 0) ; L10 (procédure E-00, module H) ; L09 §5.3 |
| Durée totale | **4 h 30 à 6 h 30**, en deux ou trois séances, plus 20 minutes d'attente pour le test du réveil |

Légende : **[Vérifié]** (documentation officielle consultée, lien et date) · **[Non vérifié]** · **[Hypothèse]**.

---

> ## Trois règles avant de commencer
>
> 1. **Aucune carte bancaire**, nulle part, même si un écran insiste. Sans carte, les services gratuits **coupent** au lieu de facturer (D-008).
> 2. **Ton gestionnaire de mots de passe reste ouvert** pendant toute la phase 0. Chaque mot de passe, code de secours et secret y va **directement**, puis directement dans le champ de l'hébergeur qui l'attend. Nulle part ailleurs.
> 3. **Tu ne colles jamais un secret dans une conversation**, un ticket, un e-mail, un document ou une capture d'écran : ni mot de passe, ni chaîne de connexion (`postgresql://…`), ni secret de signature, ni code MFA. Ni moi, ni aucun agent n'en avons besoin pour t'aider (étape 7).

> ## Les six conditions de la Cybersécurité (`revues/prototype-cybersecurite.md`)
>
> Le prototype ne peut être mis en ligne que si **toutes** ces conditions sont remplies :
> 1. **Projet Neon jetable**, sans aucune vraie donnée (étape 3).
> 2. **MFA sur tous les comptes, aucune carte bancaire** (étape 1).
> 3. **Secret de signature généré par ton gestionnaire de mots de passe**, propre au prototype, avec **la même valeur** sous `API_PROXY_SIGNING_SECRET` chez Netlify et sous `NETLIFY_PROXY_SIGNING_SECRET` chez Render (étapes 4 et 5).
> 4. **`ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS` et `EXPECTED_SITE_URL` exacts, sans joker** (`*`) : le serveur refuse désormais de démarrer s'il en trouve un (étapes 4 et 5).
> 5. **Tout supprimer dans la journée qui suit les tests** : service Render, rôles et schéma Neon, secrets. La connexion factice est ouverte à **tout visiteur** qui connaît l'adresse (étape 8).
> 6. **Aucune capture ni aucun rapport** ne montre un cookie, un jeton, une chaîne de connexion ou **l'hôte Neon** (étapes 6 et 7).
>
> Organise-toi pour faire les étapes 3 à 8 **sur une seule journée**, ou au plus sur deux journées consécutives en laissant le site en ligne le moins longtemps possible.

## À quoi sert la phase 0, en trois phrases

On met en ligne, **pour quelques heures**, une mini-application **jetable** (une page de test chez Netlify, une petite API chez Render, une base chez Neon) avec des données **fictives**. On vérifie la question qui décide de toute l'architecture gratuite : **le cookie de connexion traverse-t-il le proxy de Netlify ?** (RB-17). Ensuite, on **supprime tout** et on **change tous les secrets** utilisés.

Si ce test des cookies échoue, on s'arrête et on revient vers toi : il n'existe pas de solution gratuite équivalente (L07).

## Ce qui n'a jamais tourné : à lire avant de commencer

Les agents n'ont rien pu exécuter : pas de Python sur ton poste, pas de compte en ligne. Le prototype a été **relu**, pas **testé**. Attends-toi à devoir signaler une erreur ou deux, et c'est normal : c'est le rôle d'un prototype.

| Point [Non vérifié] | Où tu le verras | Ce que tu fais si ça ne marche pas |
|---|---|---|
| Le code Django démarre sans erreur (aucun `manage.py check` lancé) | Journal de déploiement de Render (étape 4) | Tu copies **seulement** les dernières lignes d'erreur, après les avoir relues (aucune valeur secrète), et tu me les envoies |
| Gunicorn écoute sur le bon port sans réglage supplémentaire | Render reste bloqué sur « Deploying » ou signale un port | Même chose ; le Backend a prévu le correctif |
| Render Free est disponible **à Francfort** | Liste des régions à la création du service | Tu choisis une autre région de l'UE si elle existe, sinon tu t'arrêtes et tu me le dis |
| `netlify.toml` est lu dans le sous-dossier `prototype/frontend` et la substitution du build s'applique | Journal de build Netlify, puis test n° 1 | Tu notes le message et tu me l'envoies |
| Netlify transmet `Set-Cookie` sans l'altérer (**RB-17**) | Tests n° 2, 3 et 4 de la page | C'est **le** résultat attendu de la phase 0, positif ou négatif |
| « Reset password » marche pour un rôle créé en SQL (`raynox_app`) | Console Neon (étape 3) | Tu notes « non » : le test de la base (n° 8) sera simplement sauté |
| Le SQL Editor de Neon respecte les transactions, et le rôle qu'il utilise | Script `03`, blocs V-01 et V-12 | Ce sont des résultats à noter, pas des pannes |
| Une preview est signée avec le secret de **son** contexte (P-03 bis) | Test facultatif de l'étape 6 | Résultat à noter |
| Libellés exacts des écrans de Netlify, Render et Neon | Partout | Les services changent souvent leurs écrans : cherche le libellé le plus proche ; en cas de doute, arrête-toi et demande |

---

## Étape 1 — Créer les comptes (procédure E-00)

**Durée estimée : 45 à 60 min.**

### 1. Objectif
Ouvrir toi-même les quatre comptes gratuits du projet : **GitHub** (pour le dépôt privé), **Netlify**, **Render**, **Neon**, chacun protégé par le MFA et sans aucun moyen de paiement.

### 2. Prérequis
- Ton gestionnaire de mots de passe, ouvert.
- Ta **messagerie de récupération** (l'adresse e-mail que tu utiliseras pour ces comptes) déjà protégée par le MFA : c'est elle qui permet de reprendre tous les autres comptes (L10 module H).
- Une application d'authentification sur ton téléphone, ou une passkey (clé d'accès sur ton téléphone ou ton PC).
- Une imprimante, ou une feuille et un stylo, pour les codes de secours.

### 3. Étapes
Pour **chacun** des quatre services, dans cet ordre (GitHub, Neon, Render, Netlify) :
1. Va sur le site officiel du service, en tapant toi-même l'adresse : `github.com`, `neon.com`, `render.com`, `netlify.com`. Ne clique pas sur un lien reçu par e-mail.
2. Inscris-toi **avec ton adresse e-mail et un mot de passe généré par ton gestionnaire** (au moins 20 caractères). Évite les boutons « Continuer avec Google » ou « Continuer avec GitHub » : un seul compte compromis ouvrirait alors tous les autres (L10, E-00).
3. Choisis toujours l'offre **gratuite** (« Free », « Hobby » ou équivalent). Si un écran demande une carte bancaire, **arrête-toi** : ne la saisis pas, et dis-le-moi.
4. Va tout de suite dans les paramètres de sécurité du compte et **active le MFA** (passkey de préférence, sinon application d'authentification ; pas de SMS).
5. Le service affiche des **codes de secours** (ou « recovery codes ») : imprime-les ou recopie-les sur papier, range la feuille dans un lieu sûr (enveloppe, tiroir fermé). Tu peux aussi les mettre dans le gestionnaire. **Jamais** en photo sur ton téléphone.
6. Déconnecte-toi puis reconnecte-toi : le second facteur doit être demandé.
7. Note dans ton carnet de bord : « compte X créé le …, MFA activé, codes rangés », **sans aucune valeur**.

Pour **GitHub** seulement : rien d'autre à créer pour l'instant, le dépôt sera publié à l'étape 2.

### 4. Commandes expliquées
Aucune commande : tout se fait dans les pages web des services.

### 5. Résultat attendu
Quatre comptes, chacun avec le MFA actif (vérifié par une reconnexion), des codes de secours rangés, et **aucun moyen de paiement** enregistré.

### 6. Erreurs courantes
| Erreur | Conséquence | Bonne pratique |
|---|---|---|
| Le même mot de passe pour deux services | Une fuite en ouvre deux | Un mot de passe généré par service |
| Accepter un « essai gratuit » d'une offre payante | Facturation automatique à la fin de l'essai | Toujours l'offre gratuite permanente |
| Reporter le MFA « à plus tard » | Compte exposé pendant toute la phase 0 | MFA **avant** toute autre action |
| Photographier les codes de secours | Ils partent dans une sauvegarde de photos en ligne | Papier ou gestionnaire |

### 7. Risques
Compte pris par un tiers (hameçonnage, mot de passe réutilisé) ; facturation si une carte est enregistrée par erreur.

### 8. Retour arrière
Un compte créé par erreur se supprime depuis ses paramètres (procédure propre à chaque service). Une carte saisie par erreur se retire **immédiatement** dans la page de facturation du service.

---

## Étape 2 — Mettre le code sur GitHub

**Durée estimée : 30 à 45 min** (dont l'installation de GitHub Desktop).

### 1. Objectif
Publier le dossier `D:\RaynoxPlanning` dans un **dépôt GitHub privé**, sans y faire entrer le moindre fichier `.env` ou secret, pour que Render et Netlify puissent y lire le code du prototype.

### 2. Prérequis
- Compte GitHub avec MFA (étape 1).
- **GitHub Desktop**, l'application officielle de GitHub, téléchargée depuis `desktop.github.com` : c'est la méthode la plus simple pour débuter sous Windows (des boutons au lieu de commandes). L'installation est à faire par toi.

### 3. Étapes
1. **Vérifier qu'aucun fichier secret n'existe dans le dossier.** Dans l'Explorateur Windows, ouvre `D:\RaynoxPlanning` et tape `.env` dans la zone de recherche en haut à droite. Le **seul** résultat acceptable est `.env.example` (dans `prototype\backend`), qui ne contient que des valeurs `CHANGE_ME`. S'il y a un autre fichier `.env`, **arrête-toi** et dis-le-moi, sans l'ouvrir dans une conversation. (Vérifié par l'Agent 7 le 2026-10-24 : seul `.env.example` est présent.)
2. Ouvre GitHub Desktop et connecte-le à ton compte GitHub (le navigateur s'ouvre ; ton MFA est demandé).
3. Menu **File → Add local repository**, bouton **Choose…**, sélectionne `D:\RaynoxPlanning`, puis **Add repository** [Vérifié : https://docs.github.com/en/desktop/adding-and-cloning-repositories/adding-a-repository-from-your-local-computer-to-github-desktop, consulté le 2026-10-24]. Le dossier est déjà un dépôt Git : GitHub Desktop le reconnaît.
4. Onglet **Changes** (à gauche) : il liste les fichiers modifiés et pas encore enregistrés. **Lis la liste en entier.** Tu ne dois y voir **aucun** fichier `.env` (sauf `.env.example`), aucun fichier `.key`, `.pem`, `.dump`, `.age`, ni le dossier `.idea` (il est ignoré exprès). Si la liste contient des fichiers des agents (documents, prototype), écris un résumé en bas à gauche (par exemple « Prototype phase 0 »), puis clique sur **Commit to main**.
5. Clique sur **Publish repository** (en haut). Dans la fenêtre :
   - **Name** : `RaynoxPlanning` ;
   - **Keep this code private** : **coché** (indispensable) ;
   - puis **Publish Repository** [Vérifié : documentation GitHub Desktop, « Keep this code private » rend le dépôt non public, consultée via la recherche le 2026-10-24].
6. Sur `github.com`, ouvre le dépôt : un cadenas ou la mention **Private** doit apparaître à côté du nom. Vérifie que les dossiers `prototype/backend`, `prototype/frontend` et `prototype/db` sont là, et qu'aucun fichier `.env` n'apparaît.

### 4. Commandes expliquées
Aucune commande tapée : GitHub Desktop fait l'équivalent de `git add`, `git commit` et `git push` (L10 module B) quand tu cliques sur **Commit to main** puis **Publish repository**. Le fichier `.gitignore` du dépôt empêche déjà Git de suivre les `.env`, les clés et les sauvegardes.

### 5. Résultat attendu
Un dépôt **privé** `RaynoxPlanning` sur ton compte GitHub, avec tout le contenu du dossier, sans aucun fichier secret.

### 6. Erreurs courantes
| Erreur | Conséquence | Bonne pratique |
|---|---|---|
| Décocher **Keep this code private** | Le code, les documents et la structure de sécurité deviennent publics | Toujours coché ; vérifier la mention **Private** |
| Cocher tous les fichiers sans lire la liste | Un fichier sensible pourrait partir | Lire la liste de **Changes** à chaque commit |
| Choisir un sous-dossier au lieu de `D:\RaynoxPlanning` | Message « not a Git repository », ou dépôt incomplet | Choisir le dossier racine |

### 7. Risques
Publication accidentelle en public ; un secret dans un fichier commité (il resterait dans l'historique, même supprimé ensuite).

### 8. Retour arrière
- Dépôt publié en **public** par erreur : sur `github.com`, **Settings → General → Danger Zone → Change repository visibility → Private**, puis préviens-moi.
- Un secret est parti sur GitHub : suis la procédure « Réagir à une fuite de secret » (L10 §3.3). Supprimer le fichier ne suffit pas : on **révoque** et on **régénère** le secret.

---

## Étape 3 — Neon : la base de test

**Durée estimée : 45 à 60 min.**

### 1. Objectif
Créer un projet Neon **dédié au prototype**, en région **Francfort**, y exécuter les scripts `prototype/db/` dans l'ordre, et noter les résultats. Puis, uniquement pour le test n° 8 (« Droits de la base »), donner un mot de passe au rôle `raynox_app`.

### 2. Prérequis
- Compte Neon avec MFA (étape 1).
- Le dossier `D:\RaynoxPlanning\prototype\db` ouvert dans l'Explorateur, pour copier le contenu des scripts (clic droit → Ouvrir avec → Bloc-notes).
- Le tableau de résultats du §5 de `prototype/db/README.md`, recopié dans ton carnet.

### 3. Étapes
1. Dans la console Neon, crée un **nouveau projet** nommé `raynox-proto` (un projet à part, que l'on supprimera en entier à la fin). Région : **AWS Europe Central 1 (Frankfurt)** [Vérifié par l'Architecte : https://neon.com/docs/introduction/regions, 2026-10-22] ; version de PostgreSQL : celle proposée par défaut, **16 ou plus** (le script 01 le vérifie).
2. Ouvre **SQL Editor**, choisis la branche (souvent `production`) et la base (`neondb`) en haut de l'éditeur [Vérifié : https://neon.com/docs/get-started/query-with-neon-sql-editor, 2026-10-24].
3. **Script `01-roles.sql`** : colle d'abord le **bloc 0 seul** et clique sur **Run** (il vérifie le rôle et la version). Puis les blocs 1 à 5. Note les résultats.
4. **Script `02-schema-test.sql`** : **New Query**, colle le fichier **en entier**, un seul **Run**. Note les résultats.
5. **Script `03-verifications.sql`** : **un bloc V-xx à la fois**, chacun dans une **New Query**. Plusieurs blocs **doivent** échouer (un refus prouve la protection). Note chaque résultat (oui / non, et seulement la ligne `ERROR: …` en cas de surprise).
6. **Ne lance pas encore `04-nettoyage.sql`** : il supprimerait `raynox_app`, dont l'API a besoin pour le test n° 8. Il sera lancé à l'étape 8.
7. **Mot de passe de `raynox_app`, uniquement pour le test n° 8.** Fais ce point **au moment de l'étape 4**, avec l'onglet Render ouvert à côté, car le mot de passe va **directement de Neon à Render**, sans aucun fichier intermédiaire (surtout pas un fichier texte, encore moins dans un dossier OneDrive) :
   - menu **Roles** → « … » à côté de `raynox_app` → **Reset password** ; Neon génère et affiche un mot de passe [Vérifié : https://neon.com/docs/manage/roles, 2026-10-24]. Que cette action existe pour un rôle créé en SQL est **[Non vérifié]** ;
   - si elle existe : utilise la fenêtre **Connect** du projet pour obtenir la chaîne de connexion du rôle `raynox_app`, copie-la et colle-la **immédiatement** dans le champ `DATABASE_URL` de Render (étape 4, point 5) ;
   - si elle **n'existe pas** : voir « Solution de secours » ci-dessous, ou bien saute le test n° 8 (les huit autres tests fonctionnent sans base).
8. Ne fais **aucune** capture de la fenêtre **Connect** : elle montre l'hôte Neon et parfois le mot de passe.

**Solution de secours si « Reset password » n'existe pas pour `raynox_app`.** Il faut alors donner un mot de passe au rôle avec l'outil en ligne de commande `psql` : `psql -n` (l'option `-n` désactive l'historique des commandes), puis la commande `\password raynox_app`, qui demande le mot de passe deux fois **sans l'afficher** et ne l'écrit dans aucun historique. Or **`psql` n'est pas installé sur ton PC**. La solution la plus simple : **installer PostgreSQL en natif** avec l'installateur officiel pour Windows, comme tu l'as déjà décidé pour la phase 1 (L11 Q15, D-023) ; l'installateur fournit `psql` [Non vérifié sur la page officielle, qui cite le serveur, pgAdmin et StackBuilder : https://www.postgresql.org/download/windows/, 2026-10-23]. Cette installation prend 20 à 30 minutes et servira de toute façon en phase 1 (L10 module C). Ensuite :
- génère le nouveau mot de passe dans ton gestionnaire (32 caractères, lettres et chiffres) ;
- connecte `psql -n` au projet `raynox-proto` avec le rôle d'administration de Neon (sa chaîne vient de la fenêtre **Connect** ; tape son mot de passe quand `psql` le demande, ne le mets jamais dans la ligne de commande) ;
- tape `\password raynox_app` et colle le mot de passe généré, deux fois ;
- construis `DATABASE_URL` directement dans Render (étape 4, point 5).
Si tu préfères ne pas installer PostgreSQL maintenant, **saute simplement le test n° 8** : le droit `CREATE TABLE` refusé est déjà vérifié par le script 03 (V-03 à V-05), et la vérification par une vraie connexion se fera en phase 1.

### 4. Commandes expliquées
- Les scripts créent quatre rôles **sans mot de passe** (`PASSWORD NULL`) : personne ne peut s'y connecter. Les tests utilisent `SET ROLE` (« agir comme ») depuis l'éditeur, ce qui ne demande aucun mot de passe (`db/README.md` §4).
- Le schéma de test s'appelle `raynox_proto` : c'est un bac à sable, pas le vrai schéma `raynox`.
- **N'utilise pas** le bouton **Fix with AI** de l'éditeur sur ces scripts (il enverrait la requête à un service supplémentaire).
- L'éditeur **garde l'historique** de toutes les requêtes : n'y tape **jamais** de mot de passe.

### 5. Résultat attendu
Le tableau du §5 de `db/README.md` rempli jusqu'à V-12 ; le rôle `raynox_app` existe ; son mot de passe, s'il a été créé, se trouve **seulement** dans le champ `DATABASE_URL` de Render (et dans ton gestionnaire si tu as utilisé la solution de secours), nulle part ailleurs.

### 6. Erreurs courantes
| Erreur | Conséquence | Bonne pratique |
|---|---|---|
| Lancer les scripts dans un projet qui contient de vraies données | Risque pour ces données | Projet `raynox-proto` dédié |
| Lancer le script 03 en entier d'un coup | Le premier refus attendu empêche l'exécution de la suite | Un bloc à la fois |
| Coller le mot de passe dans l'éditeur SQL « pour tester » | Il reste dans l'historique | Gestionnaire, puis directement Render |
| Lancer `04-nettoyage.sql` trop tôt | Le test n° 8 échoue (rôle supprimé) | À l'étape 8 seulement |

### 7. Risques
Faibles : projet jetable, données fictives. Le seul risque réel est la fuite du mot de passe de `raynox_app` : il ne donne accès qu'au schéma de test, et disparaîtra avec le rôle à l'étape 8.

### 8. Retour arrière
Une erreur dans les scripts : note-la, puis supprime le projet `raynox-proto` entier (**Settings → Delete project**) et recommence à l'étape 3.1 quand le correctif est prêt.

---

## Étape 4 — Render : l'API de test

**Durée estimée : 45 à 60 min**, dont environ 5 à 10 min de premier déploiement.

### 1. Objectif
Créer un **service web gratuit** à **Francfort** qui exécute l'API Django du prototype, avec ses variables d'environnement.

### 2. Prérequis
- Compte Render avec MFA, **sans carte bancaire** (étape 1).
- Dépôt GitHub privé publié (étape 2).
- Secret de signature généré (ci-dessous, point 3.1).
- La console Neon ouverte dans un autre onglet, pour le mot de passe de `raynox_app` (étape 3, point 7).

### 3. Étapes
1. **Générer le secret de signature** (il sert à Netlify et à Render). Dans ton gestionnaire, crée une entrée « Raynox prototype — secret de signature (jetable) » et utilise son **générateur de mot de passe** : **48 caractères, lettres et chiffres seulement** (décoche les symboles, pour éviter tout souci de copie). C'est simple et sûr : le générateur tire les caractères au hasard, et 48 caractères dépassent largement le minimum de 32 exigé par l'API. Tu ne le tapes jamais à la main ; tu le copieras deux fois, une fois dans Render, une fois dans Netlify.
2. Dans Render : **New → Web Service** [Vérifié : https://render.com/docs/web-services, 2026-10-24]. Connecte ton compte GitHub quand Render le demande, et n'autorise l'accès **qu'au dépôt `RaynoxPlanning`** si GitHub te propose de choisir (moindre privilège).
3. Choisis le dépôt `RaynoxPlanning`, puis remplis le formulaire avec les valeurs de `prototype/backend/render.yaml` :

| Champ | Valeur |
|---|---|
| **Name** | `raynox-proto-api` (il forme l'adresse `https://raynox-proto-api.onrender.com` ; si le nom est pris, Render en propose un autre : note l'adresse finale) |
| **Region** | **Frankfurt (EU Central)** |
| **Branch** | `main` |
| **Root Directory** | `prototype/backend` (le champ existe dans les réglages **Build & Deploy** [Vérifié : https://render.com/docs/monorepo-support, 2026-10-24] ; sa présence dans le formulaire de création est [Non vérifié]) |
| **Language** | Python 3 |
| **Build Command** | `pip install -r requirements.txt` |
| **Start Command** | `gunicorn proto_project.wsgi:application --workers 2 --timeout 30 --access-logfile -` |
| **Plan** | **Free** |
| **Advanced → Health Check Path** | `/healthz` |
| **Advanced → Auto-Deploy** | **Off** (un déploiement ne part qu'à ta demande) [Non vérifié : emplacement du réglage] |

4. Toujours sous **Advanced**, ajoute les **variables d'environnement** (noms exacts du README backend). Pour chaque valeur secrète, copie-la **depuis ton gestionnaire** et colle-la **directement** dans le champ de Render.

| Nom | Valeur | Secret ? |
|---|---|---|
| `APP_ENV` | `prototype` | Non |
| `EXPECTED_DEPLOY_CONTEXT` | `production` | Non |
| `DJANGO_SECRET_KEY` | Bouton **Generate** de Render s'il est proposé [Non vérifié] ; sinon une valeur de 50 caractères générée par ton gestionnaire | **Oui** |
| `NETLIFY_PROXY_SIGNING_SECRET` | Le secret de signature du point 3.1 | **Oui** |
| `ALLOWED_HOSTS` | L'hôte **exact** du service, sans `https://`, sans `*` : `raynox-proto-api.onrender.com` (ou le nom attribué). Un joker empêcherait le serveur de démarrer | Non |
| `CSRF_TRUSTED_ORIGINS` | **Laisse vide pour l'instant** : l'adresse Netlify n'existe pas encore. Rempli à l'étape 5.7 | Non |
| `EXPECTED_SITE_URL` | **Laisse vide pour l'instant** (étape 5.7) | Non |
| `DATABASE_URL` | Seulement si `raynox_app` a reçu un mot de passe (étape 3, point 7) : voir le point 5 | **Oui** |

   **Ne crée jamais** de variable `DJANGO_DEBUG` : l'API refuserait de démarrer (c'est voulu).
5. **`DATABASE_URL` : de Neon directement à Render**, sans fichier intermédiaire.
   - Cas normal : dans la fenêtre **Connect** de Neon, choisis le rôle `raynox_app` (juste après le **Reset password** de l'étape 3, point 7), copie la chaîne de connexion et colle-la **immédiatement** dans le champ `DATABASE_URL` de Render [Non vérifié : comportement de cette fenêtre pour un rôle créé en SQL].
   - Vérifie dans le champ que la chaîne **se termine par `sslmode=require`** (connexion chiffrée obligatoire). Si ce n'est pas le cas, ajoute `?sslmode=require` à la fin (ou `&sslmode=require` s'il y a déjà un `?`).
   - Si la fenêtre ne propose pas `raynox_app` : tape la forme `postgresql://raynox_app:` + **le mot de passe** + `@` + **l'hôte Neon** + `/neondb?sslmode=require` **directement dans le champ de Render**, en collant le mot de passe et l'hôte depuis la console Neon.
   - Ne laisse jamais cette chaîne dans le presse-papiers : une fois collée, copie un mot quelconque pour l'écraser.
   - Si le mot de passe contenait un caractère autre que des lettres, des chiffres, `-` ou `_`, la connexion peut échouer [Hypothèse] : note-le, ne le modifie pas à la main.
6. Clique sur **Create Web Service**. Le premier déploiement prend quelques minutes. Suis l'onglet **Logs**.
7. Quand le service est en ligne, ouvre dans ton navigateur `https://raynox-proto-api.onrender.com/healthz` : la page doit afficher `ok`. Ouvre ensuite `https://raynox-proto-api.onrender.com/api/proto/health` : la réponse doit être un **403** (l'API refuse tout appel direct non signé : c'est le test P-02, il **doit** échouer).

### 4. Commandes expliquées
- `pip install -r requirements.txt` : installe Django, Gunicorn, psycopg et PyJWT aux versions exactes de la liste.
- `gunicorn proto_project.wsgi:application --workers 2 --timeout 30 --access-logfile -` : démarre le serveur web Gunicorn avec l'application Django, deux processus, 30 secondes au maximum par requête, et un journal des requêtes dans l'onglet **Logs** de Render.
- `/healthz` : seule adresse sans signature ; Render s'en sert pour savoir si le service est vivant. Elle ne touche pas la base.

### 5. Résultat attendu
Service **Live** à Francfort, sur l'offre **Free** ; `/healthz` affiche `ok` ; `/api/proto/health` en direct répond **403** ; aucune carte bancaire demandée ni enregistrée.

### 6. Erreurs courantes
| Message ou symptôme | Cause probable | Que faire |
|---|---|---|
| `ImproperlyConfigured: DJANGO_SECRET_KEY est obligatoire` | Variable absente | L'ajouter, puis redéployer |
| `DisallowedHost` dans les journaux | `ALLOWED_HOSTS` ne contient pas l'hôte exact | Corriger (sans `https://`, sans `/`) |
| Build en échec sur `requirements.txt` | Mauvais **Root Directory** | `prototype/backend` |
| `/api/proto/health` répond 200 en direct | La signature n'est pas exigée : **anomalie de sécurité** | Arrêter, me prévenir |
| Le service ne démarre pas, erreur Python | Code jamais exécuté (voir le tableau du début) | Relire les dernières lignes (aucun secret), me les envoyer |

### 7. Risques
- L'adresse `*.onrender.com` est publique, mais l'API refuse tout appel non signé.
- Un secret collé au mauvais endroit (une conversation, un document) : étape 7.

### 8. Retour arrière
Service mal configuré : corrige la variable dans **Environment**, puis **Manual Deploy**. En cas de doute sur un secret, **Settings → Delete Web Service**, génère de nouveaux secrets et recommence l'étape 4.

---

## Étape 5 — Netlify : la page de test et le proxy signé

**Durée estimée : 30 à 45 min.**

### 1. Objectif
Créer le site Netlify qui sert la page de test et relaie `/api/proto/*` vers Render en **signant** chaque requête, puis compléter les deux variables Render qui attendaient l'adresse du site.

### 2. Prérequis
- Compte Netlify avec MFA, **sans carte bancaire** (étape 1).
- Service Render en ligne et son adresse notée (étape 4).
- Le secret de signature dans ton gestionnaire (étape 4, point 3.1).

### 3. Étapes
1. Dans Netlify : **Add new project → Import an existing project**, choisis GitHub et le dépôt privé `RaynoxPlanning`. Là encore, n'autorise l'accès **qu'à ce dépôt** si on te le propose.
2. **Base directory** : `prototype/frontend`. Netlify lit alors `netlify.toml` : commande de build `sh ./build.sh`, dossier publié `public` (README frontend §3). Ne modifie pas ces deux champs.
3. **Avant** de lancer le premier déploiement (si l'écran le permet ; sinon, laisse le premier build échouer, c'est voulu), ouvre **Project configuration → Environment variables** [Vérifié : https://docs.netlify.com/build/environment-variables/get-started/, 2026-10-24] et crée, pour le contexte **Production** :

| Nom | Valeur | Option |
|---|---|---|
| `API_ORIGIN` | L'adresse Render notée à l'étape 4, **sans `/` final** : `https://raynox-proto-api.onrender.com` | — |
| `API_PROXY_SIGNING_SECRET` | **La même valeur** que `NETLIFY_PROXY_SIGNING_SECRET` chez Render, copiée depuis ton gestionnaire | Cocher **Contains secret values** |

   Pourquoi deux noms pour une seule valeur ? Netlify lit le secret sous le nom désigné par `signed = "API_PROXY_SIGNING_SECRET"` dans `netlify.toml` ; l'API le lit sous le nom `NETLIFY_PROXY_SIGNING_SECRET`. Le nom diffère, la valeur doit être **identique**, caractère pour caractère.
4. Lance le déploiement (**Deploy**). Dans le journal de build, cherche la ligne `Prototype : proxy /api/proto/* -> https://…onrender.com/api/proto/ (contexte : production)`. Si le build échoue, le message dit quelle variable manque.
5. Netlify attribue une adresse aléatoire (`https://mot-mot-123.netlify.app`). Tu peux la changer **maintenant** dans les réglages du site (nom du site), par exemple `raynox-proto-` suivi de quelques lettres de ton choix. Garde cette adresse pour toi : le site de test est public. **Ne change plus le nom ensuite** : l'API vérifie l'adresse exacte.
6. Note l'adresse finale du site, par exemple `https://raynox-proto-xyz.netlify.app`.
7. **Retour chez Render** → service → **Environment** : renseigne
   - `CSRF_TRUSTED_ORIGINS` = l'adresse **exacte** du site, avec `https://`, sans `/` final, sans `*` (un joker empêcherait le serveur de démarrer) ;
   - `EXPECTED_SITE_URL` = la même adresse ;
   puis enregistre et redéploie (**Manual Deploy**) [Non vérifié : Render peut proposer de redéployer automatiquement à l'enregistrement].
8. Chaque déploiement de **production** Netlify consomme **15 crédits** sur 300 par mois [Vérifié : https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/, 2026-10-23] : évite les redéploiements inutiles (cinq ou six suffisent largement pour toute la phase 0).

### 4. Commandes expliquées
- `sh ./build.sh` : petit script exécuté par Netlify. Il vérifie que `API_ORIGIN` a la bonne forme et que le secret existe (sans jamais l'afficher), puis remplace dans `netlify.toml` le marqueur de la cible par l'adresse de Render. Il **échoue exprès** si une variable manque : le site n'est jamais publié sans cible valide.
- La règle `/api/proto/*` de `netlify.toml` : `status = 200` (proxy, l'adresse reste celle de Netlify), `force = true` (elle passe avant tout fichier du même nom), `signed = "API_PROXY_SIGNING_SECRET"` (Netlify ajoute l'en-tête signé `x-nf-sign`).

### 5. Résultat attendu
Site publié en **Production**, journal de build avec la ligne « proxy … (contexte : production) », variables Render complétées, service Render redéployé.

### 6. Erreurs courantes
| Symptôme | Cause probable | Que faire |
|---|---|---|
| Build : « la variable API_ORIGIN est vide » | Variable absente pour le contexte Production | La créer, relancer le déploiement |
| Build : « API_ORIGIN doit être de la forme… » | `/` final, chemin ou faute de frappe | `https://nom.onrender.com` exactement |
| Test n° 1 en 403 permanent | Les deux valeurs du secret diffèrent, ou `EXPECTED_SITE_URL` ne correspond pas à l'adresse du site | Recoller le secret des deux côtés depuis le gestionnaire ; vérifier l'adresse ; redéployer les deux |
| Test n° 5 en 403 « CSRF » | `CSRF_TRUSTED_ORIGINS` absent ou différent de l'adresse du site | Corriger chez Render, redéployer |

### 7. Risques
Le site de test est public : n'importe qui connaissant l'adresse peut lancer la connexion factice (aucune donnée réelle). Le secret de signature est lisible pendant le build sur l'offre gratuite ; ce dossier n'installe aucune dépendance, donc aucun code tiers ne s'exécute au build (README frontend §2).

### 8. Retour arrière
Mauvaise valeur : corrige-la dans **Environment variables**, relance le déploiement. Secret douteux : génère-en un nouveau, mets-le **des deux côtés**, redéploie Render puis Netlify.

---

## Étape 6 — Lancer les tests et noter les résultats

**Durée estimée : 45 à 60 min**, plus **20 min d'attente** pour le test du réveil, plus 20 min pour le test facultatif P-03 bis.

### 1. Objectif
Exécuter les neuf tests de la page, faire les vérifications manuelles des cookies dans le navigateur, remplir la grille de résultats de QA et me la renvoyer **sans aucun secret**.

### 2. Prérequis
Étapes 3 à 5 terminées ; navigateur **Microsoft Edge** ou **Google Chrome** sur ton PC ; la grille de QA `docs/conception/revues/prototype-qa.md` (elle arrive ; en attendant, utilise le tableau du §4 du README frontend et celui du §5 du README db).

### 3. Étapes

**A. Les tests automatiques**
1. Ouvre l'adresse de ton site Netlify. Clique sur **« Lancer tous les tests »**. Le premier test peut durer jusqu'à 2 minutes (réveil de Render) : c'est normal.
2. Le tableau affiche ✔ ou ✘ pour chacun des neuf tests (réveil, cookie CSRF, connexion factice, session renvoyée, écriture avec et sans CSRF, en-têtes, droits de la base, absence de cache). Note chaque résultat dans la grille.

**B. Vérifier les cookies dans le navigateur** (captures décrites en mots)
3. Appuie sur **F12** : les outils de développement s'ouvrent, en bas ou à droite de la fenêtre.
4. Clique sur l'onglet **Application** (dans Edge, il peut être caché derrière le bouton **»** ou **+**). Dans la colonne de gauche, section **Storage**, déplie **Cookies** et clique sur l'adresse de ton site [Vérifié : https://developer.chrome.com/docs/devtools/application/cookies, 2026-10-24].
5. Tu vois un tableau avec les colonnes **Name, Value, Domain, Path, Expires / Max-Age, Size, HttpOnly, Secure, SameSite, Partition Key, Priority** [Vérifié, même page]. Il doit contenir deux lignes :

| Name | HttpOnly | Secure | SameSite | Path | Domain |
|---|---|---|---|---|---|
| `__Host-sessionid` | ✓ (coché) | ✓ | `Strict` | `/` | l'adresse du site, sans point devant |
| `__Host-csrftoken` | vide (non coché : la page doit pouvoir le lire) | ✓ | `Strict` | `/` | l'adresse du site |

   **Ne copie jamais la colonne Value**, et si tu fais une capture, masque-la entièrement (ce sont des jetons de session, même fictifs).
6. Onglet **Network** (Réseau) : coche **Preserve log**, relance les tests, puis clique sur la ligne `login`. Dans le panneau de droite, rubrique **Headers**, section **Response Headers** : tu dois voir **deux** lignes `set-cookie`. Note seulement « 2 lignes set-cookie : oui / non », jamais leur contenu.
7. **Appel direct à Render** : ouvre un nouvel onglet sur `https://<ton-service>.onrender.com/api/proto/health`. Résultat attendu : **403**.

**C. Le réveil (P-04)**
8. Ferme le site, attends **20 minutes** sans rien faire, puis relance les tests. Note la durée du test n° 1 et les codes intermédiaires affichés (502 ou 504 pendant l'attente sont des **informations**, pas des échecs).

**D. Facultatif : P-03 bis (une preview ne joint pas l'API de production)**
9. Suis le §5 du README frontend : pour le contexte **Deploy Previews**, `API_ORIGIN` = la même adresse que la production, et `API_PROXY_SIGNING_SECRET` = une **autre** valeur générée. Ouvre une pull request depuis GitHub Desktop (**Branch → New branch**, modifie une ligne du README frontend, **Commit**, **Push origin**, puis **Create Pull Request**). Ouvre la preview et lance les tests. Attendu : test n° 1 en **403**. Ensuite, supprime les valeurs du contexte Deploy Previews et ferme la pull request sans la fusionner.

**E. Le rapport**
10. Clique sur **« Copier le rapport »** et colle-le dans le Bloc-notes (fichier enregistré **hors OneDrive**, supprimé après l'envoi). **Relis-le ligne par ligne** : il ne doit contenir aucun cookie, aucun jeton, aucune longue suite de caractères aléatoires, aucune adresse IP, aucune chaîne `postgresql://` et **aucun hôte Neon** (adresse en `….neon.tech`). La page masque déjà les valeurs sensibles, mais la relecture reste obligatoire.
11. Remplis la grille de QA (oui / non, durées, codes HTTP, noms d'en-têtes) et ajoute tes constats manuels (points B et C). Envoie-moi la grille et le rapport relus.

### 4. Commandes expliquées
- **F12** : ouvre les outils de développement du navigateur ; ils ne modifient rien sur le site, ils montrent ce que le navigateur reçoit.
- **HttpOnly** coché : le JavaScript de la page ne peut pas lire ce cookie, ce qui protège la session en cas de faille (L05 §4.4).
- **Secure** : le cookie ne circule qu'en HTTPS. **SameSite=Strict** : il n'est pas envoyé quand un autre site t'y renvoie (protection CSRF).
- Préfixe `__Host-` : le navigateur garantit `Secure`, `Path=/` et l'absence de `Domain`.

### 5. Résultat attendu
Neuf tests notés ; cookies conformes au tableau du point 5 ; deux `set-cookie` à la connexion ; 403 en appel direct ; durée de réveil notée ; grille et rapport relus, envoyés **sans secret**.

### 6. Erreurs courantes
| Symptôme | Signification | Que faire |
|---|---|---|
| Tests 2, 3 ou 4 en ✘ (cookies) | **RB-17 n'est pas levé** | Ne cherche pas de contournement : note-le et préviens-moi. C'est un résultat important, pas une faute de ta part |
| Test 8 « ? À vérifier » ou ✘ | `DATABASE_URL` absente ou incorrecte | Noter ; ce test est partiel par nature |
| Test 1 en 403 permanent | Secret ou adresse du site différents de part et d'autre | Étape 5, « Erreurs courantes » |
| Le tableau des cookies est vide | Mauvaise adresse sélectionnée sous **Cookies** | Choisir l'adresse `…netlify.app` |

### 7. Risques
Le seul risque réel est d'envoyer un rapport ou une capture qui contient une valeur sensible : relecture obligatoire, colonne **Value** masquée.

### 8. Retour arrière
Un test échoue pour une raison de configuration : corrige (étapes 4 et 5) et relance. Une valeur sensible est partie dans un message : étape 7, puis L10 §3.3.

---

## Étape 7 — Ce qu'il ne faut jamais faire

**Durée estimée : 5 min de lecture, à relire avant chaque séance.**

### 1. Objectif
Garder en tête les gestes interdits pendant toute la phase 0, et savoir quoi faire si l'un d'eux arrive quand même.

### 2. Prérequis
Aucun.

### 3. Étapes : la liste
1. **Ne jamais coller** une chaîne de connexion (`postgresql://…`), un mot de passe, le secret de signature, `DJANGO_SECRET_KEY`, un code MFA ou un code de secours dans une conversation (avec moi, un agent, un assistant d'intelligence artificielle), un ticket, un e-mail, un document ou une capture d'écran.
2. Ne jamais taper un mot de passe dans le **SQL Editor** de Neon : il garde l'historique.
3. Ne jamais capturer l'écran **Connect** de Neon ni la colonne **Value** des cookies ; aucune capture ni aucun rapport ne doit montrer un cookie, un jeton, une chaîne de connexion ou l'**hôte Neon**.
3 bis. Ne jamais passer une chaîne de connexion ou un mot de passe par un fichier (Bloc-notes, Word, OneDrive) : de Neon directement au champ de Render.
4. Ne jamais enregistrer de **carte bancaire**, même pour « débloquer » un service.
5. Ne jamais rendre le dépôt GitHub **public**.
6. Ne jamais créer de variable `DJANGO_DEBUG` chez Render.
7. Ne jamais réutiliser un secret du prototype pour la phase 1.

### 4. Commandes expliquées
Aucune.

### 5. Résultat attendu
Aucun secret n'a quitté ton gestionnaire et les champs des hébergeurs.

### 6. Erreurs courantes
Coller un message d'erreur complet sans le relire ; faire une capture « de tout l'écran » qui inclut un onglet avec une valeur visible.

### 7. Risques
Un secret collé dans une conversation doit être considéré comme **compromis**, même si tu penses que personne ne l'a lu.

### 8. Retour arrière
Si c'est arrivé : ce n'est pas grave, mais c'est urgent. Pour le prototype, la réponse est simple :
- secret de signature : génère-en un nouveau, mets-le chez Netlify **et** chez Render, redéploie les deux ;
- `DJANGO_SECRET_KEY` : nouvelle valeur chez Render, redéploiement ;
- mot de passe de `raynox_app` : nouveau **Reset password** dans Neon, nouvelle `DATABASE_URL` chez Render ;
- compte d'un service : change son mot de passe, déconnecte toutes les sessions, vérifie le MFA.

Après une rotation, ne reviens **jamais** à un déploiement Render antérieur : il remettrait l'ancien secret (L10 §3.3).

---

## Étape 8 — Après le test : tout jeter

**Durée estimée : 30 à 45 min.** À faire **dans la journée qui suit les tests** (condition n° 5 de la Cybersécurité), dès que la grille de résultats est envoyée. N'attends pas ma réponse pour supprimer : la grille et le rapport suffisent, et la connexion factice reste ouverte à tout visiteur tant que le site existe.

### 1. Objectif
Supprimer tout ce que le prototype a créé en ligne, et rendre inutilisables **tous** les secrets qu'il a utilisés, pour repartir proprement en phase 1 (L07).

### 2. Prérequis
Grille de résultats envoyée et reçue ; accès aux quatre comptes.

### 3. Étapes
1. **Neon** : dans le SQL Editor du projet `raynox-proto`, exécute `04-nettoyage.sql`, blocs dans l'ordre, puis le contrôle final (attendu : **deux zéros**) et note le résultat. Le script supprime les rôles, donc aussi le mot de passe de `raynox_app`. Ensuite, supprime le **projet entier** : **Settings → Delete project**.
2. **Render** : service `raynox-proto-api` → **Settings → Delete Web Service**. `DJANGO_SECRET_KEY` et la copie du secret de signature disparaissent avec lui.
3. **Netlify** : site du prototype → réglages → **Delete project** (ou « Delete site »). Les variables `API_ORIGIN` et `API_PROXY_SIGNING_SECRET` disparaissent avec lui. Vérifie qu'aucune variable du prototype ne reste au niveau de l'équipe.
4. **Gestionnaire de mots de passe** : supprime les entrées du prototype (secret de signature, `DJANGO_SECRET_KEY` si tu l'avais créée, mot de passe de `raynox_app`, autre secret de preview). Ces valeurs ne doivent **jamais** resservir.
5. **GitHub** : dans **Settings → Applications** de ton compte, regarde les accès donnés à Netlify et Render. Si la phase 1 ne commence pas dans les jours qui viennent, **révoque-les** ; tu les redonneras au besoin.
6. **Le code** : le dossier `prototype/` reste pour l'instant dans le dépôt, comme trace. Je proposerai à l'orchestrateur une pull request qui le retire ; c'est toi qui la fusionneras. Il ne sert **jamais** de base au vrai code (L07).
7. Note dans ton carnet : « phase 0 nettoyée le … », la liste des éléments supprimés, sans aucune valeur.

### 4. Commandes expliquées
`04-nettoyage.sql` supprime le schéma de test `raynox_proto` et les quatre rôles de test. Son contrôle final compte ce qui reste : deux zéros signifient qu'il ne reste rien. La suppression du projet Neon efface ensuite la base entière, y compris son historique de 6 heures.

### 5. Résultat attendu
Plus de projet Neon, de service Render ni de site Netlify du prototype ; aucun secret du prototype encore valable ; carnet à jour. Tes **comptes** (GitHub, Netlify, Render, Neon) restent ouverts, avec leur MFA : ils serviront en phase 1.

### 6. Erreurs courantes
| Erreur | Conséquence | Bonne pratique |
|---|---|---|
| Supprimer le service mais garder le secret « pour plus tard » | Un secret connu resservirait en production | Toujours de nouveaux secrets en phase 1 |
| Oublier le site Netlify | Page publique restée en ligne | Cocher les trois suppressions dans le carnet |
| Supprimer ton **compte** Neon au lieu du **projet** | Il faudra le recréer en phase 1 | Supprimer le projet `raynox-proto` seulement |

### 7. Risques
Faibles : tout est fictif. Le seul risque est d'oublier un élément en ligne ou un secret encore valable.

### 8. Retour arrière
Aucun retour arrière n'est souhaitable : si un test doit être refait, on recrée tout avec de **nouveaux** secrets en suivant à nouveau les étapes 3 à 6.

---

## Récapitulatif des durées

| Étape | Durée estimée |
|---|---|
| 1. Créer les comptes | 45 à 60 min |
| 2. Mettre le code sur GitHub | 30 à 45 min |
| 3. Neon | 45 à 60 min |
| 4. Render | 45 à 60 min |
| 5. Netlify | 30 à 45 min |
| 6. Tests et résultats | 45 à 60 min (+ 20 min d'attente, + 20 min si P-03 bis) |
| 7. Interdits | 5 min |
| 8. Tout jeter | 30 à 45 min |
| **Total** | **environ 4 h 30 à 6 h 30** |

Découpage conseillé : **séance 1**, un jour quelconque = étapes 1 et 2 (rien n'est encore en ligne). **Séance 2, sur une seule journée** = étapes 3, 4, 5 et 6 (avec la pause de 20 minutes), puis l'étape 8 le jour même, ou au plus tard le lendemain (condition n° 5 de la Cybersécurité). Compte environ 3 h 30 à 5 h pour cette journée.
