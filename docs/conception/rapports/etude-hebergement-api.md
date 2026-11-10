# Étude — Hébergement de l'API Python et ouverture rapide (D-026, L11 §F-1)

Rédigé par l'**agent Architecte / hébergement** le **2026-11-10**. Phase : conception uniquement (aucun compte créé, rien installé, rien publié, aucun commit). Seul fichier écrit : ce rapport.

Légende : **[Vérifié : URL]** = lu aujourd'hui sur la page officielle du fournisseur ; **[Non vérifié]** = non confirmé par une source officielle ; **[Calcul]** = déduit des chiffres vérifiés ; **[Hypothèse]** = estimation de l'auteur.

---

## 1. Résumé en 10 lignes

1. **Aucune alternative gratuite, sans carte, en UE et compatible Django + Neon ne fait vraiment mieux que Render Free aujourd'hui.** La seule techniquement meilleure (Koyeb, réveil 1 à 5 s) **exige une carte bancaire** → éliminée.
2. Vercel Hobby accepte Django et une région UE, mais **interdit l'usage commercial** → éliminé tant que Vercel ne confirme pas le contraire par écrit.
3. **Recommandation principale : rester sur Render Free et combiner deux leviers** :
   - **(A) afficher tout de suite le dernier planning connu** (stale-while-revalidate) : ouverture quasi immédiate **à toute heure**, même serveur endormi ;
   - **(B) un réveil planifié** pendant une large plage horaire (environ 5 h – 0 h 30, heure de Paris), **par une fonction planifiée Netlify** plutôt que par GitHub Actions.
4. **GitHub Actions ne convient pas pour le réveil** dans un dépôt privé : le quota gratuit serait dépassé (≈ 3 700 min/mois pour ≈ 2 000 inclus) et **les sauvegardes seraient bloquées** avec lui.
5. Le réveil planifié **ne doit pas toucher la base** : un `/health/db` toutes les 10 min ferait dépasser le quota de calcul Neon Free (coupure de la base jusqu'au mois suivant).
6. Neon se réveille en **« quelques centaines de millisecondes »** selon Neon : ce n'est pas lui le problème, c'est Render (33 s mesurées).
7. Incertitude principale : **Render ne dit nulle part, dans ce que j'ai pu lire, si le réveil planifié est autorisé ou interdit.** Risque faible mais réel.

---

## 2. Rappel du problème

| Élément | Valeur | Source |
|---|---|---|
| Mise en veille Render Free | après **15 min** sans trafic entrant | [Vérifié : https://render.com/docs/free] |
| Réveil annoncé par Render | « about one minute » | [Vérifié : https://render.com/docs/free] |
| Réveil **mesuré** en phase 0 | **33,4 s**, dont un 504 du proxy Netlify à 29,1 s puis réessai | `revues/prototype-resultats.md` |
| Délai max du proxy Netlify | ~26 s | L01 §7 |
| Exigence | ouverture rapide **à toute heure** (23 h 30 compris) | D-026, L11 §F-1 |

---

## 3. Tableau comparatif des hébergeurs (vérifié le 2026-11-10)

| Service | Offre gratuite aujourd'hui | Carte bancaire exigée | Veille / réveil | Région UE en gratuit | Django + Neon externe | Verdict |
|---|---|---|---|---|---|---|
| **Render Free** (statu quo) | **Oui** : 750 h d'instance / mois / espace de travail ; un service endormi n'en consomme pas [Vérifié : https://render.com/docs/free] | **Non** (D-017, constaté en phase 0) | Veille après 15 min ; réveil « about one minute » [Vérifié : même page] ; **33 s mesurées** | Francfort, **utilisé en phase 0** (constaté) ; la doc des régions ne précise pas le forfait [Vérifié : https://render.com/docs/regions] | Oui (prouvé en phase 0) | **Retenu** + leviers §4 |
| **Koyeb** (Free Instance) | **Oui** : 1 service web gratuit par organisation, 512 Mo, 0,1 vCPU [Vérifié : https://www.koyeb.com/docs/reference/instances] | **Oui** : « We require a credit card to prevent fraud and abuse », pré-autorisation de 29 $ [Vérifié : https://www.koyeb.com/docs/faqs/pricing] | Veille après **1 h** sans trafic ; démarrage à froid **1 à 5 s** (« Deep Sleep ») [Vérifié : https://www.koyeb.com/docs/run-and-scale/scale-to-zero] | Francfort ou Washington [Vérifié] | Oui [Hypothèse] | **Éliminé : carte bancaire exigée** |
| **Google Cloud Run** | Franchise mensuelle (2 M requêtes…) | **Oui** : « A Google Cloud billing account is required » [Vérifié : https://docs.cloud.google.com/free/docs/free-cloud-features] | Mise à l'échelle à zéro | Paris / Francfort existent [Non vérifié pour la franchise] | Oui | **Éliminé : carte** + facturation au dépassement |
| **Fly.io** | **Non** : « New organizations don't have a free tier » ; essai de 1 $ sur 7 jours [Vérifié : https://docs.fly.io/about/pricing] | Oui après l'essai [Vérifié] | — | — | — | **Éliminé : pas d'offre gratuite** |
| **Railway** | Plan Free : **1 $ de crédit / mois**, 0,5 Go RAM [Vérifié : https://docs.railway.com/reference/pricing/plans] | Ambigu : « Railway requires the use of a post-paid card » (FAQ) [Vérifié, portée exacte non claire] | Non documenté | [Non vérifié] | Oui [Hypothèse] | **Éliminé** : 1 $/mois ne couvre pas un service permanent [Hypothèse] + carte probable |
| **PythonAnywhere** (Beginner) | Oui, 100 s de CPU / jour [Vérifié : https://www.pythonanywhere.com/pricing/] | Non indiqué | — | Serveur UE [Non vérifié] | **Non** : sortie Internet « Specific sites via HTTP(S) only » → **impossible de joindre Neon** [Vérifié : même page] | **Éliminé** |
| **Vercel Hobby** (Python) | Oui ; Python **GA**, Django détecté [Vérifié : https://vercel.com/docs/functions/runtimes/python] ; 4 h de CPU actif / mois [Vérifié : https://vercel.com/docs/plans/hobby] | Non indiqué officiellement [Non vérifié] | Démarrage à froid non chiffré ; pré-chauffage réservé aux plans payants [Vérifié : https://vercel.com/kb/guide/improve-function-cold-start-performance-on-vercel] | **1 région au choix** (ex. Francfort `fra1`, Paris `cdg1`) [Vérifié : https://vercel.com/docs/functions/configuring-functions/region] | Oui en théorie | **Éliminé** : « Hobby teams are restricted to **non-commercial personal use only** » [Vérifié : https://vercel.com/docs/limits/fair-use-guidelines]. Un planning de supermarché est très probablement un usage commercial |
| **Netlify Functions** | — | — | — | — | **Python non supporté** (L01 §1) | **Éliminé** |
| **Cloudflare Workers (Python)** | Oui | [Non vérifié] | Très faible | Mondial | Paquets cités : FastAPI, Pydantic ; **ni Django ni psycopg mentionnés**, accès base par « bindings » (D1, KV) [Vérifié : https://developers.cloudflare.com/workers/languages/python/] | **Éliminé** : incompatible avec Django + PostgreSQL |
| **Oracle Cloud Always Free** | Oui (machines virtuelles) | **Oui** : « most users need a mobile phone number and a credit card » [Vérifié : https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier.htm] | Pas de veille | Oui | Oui | **Éliminé : carte** + serveur Linux à administrer soi-même |
| **Microsoft Azure** (App Service F1) | Oui : 10 applis, **1 h de calcul / jour** [Vérifié : https://azure.microsoft.com/en-us/pricing/purchase-options/azure-account] | **Oui** : « a credit card or a debit card » [Vérifié : même page] | — | Oui | Oui | **Éliminé : carte** (et 1 h/jour insuffisant) |
| **Hugging Face Spaces** | CPU Basic gratuit, mais « creating a new Space that runs on compute… requires a paid plan » [Vérifié : https://huggingface.co/docs/hub/spaces-gpus] | — | Veille après 48 h | [Non vérifié] | — | **Éliminé** |
| **Leapcell** (Hobby) | Oui, 0 $ [Vérifié : https://leapcell.io/pricing] | Non indiqué | Non indiqué | « US, Asia and other regions » : **UE non citée** | [Non vérifié] | **Éliminé** faute de région UE vérifiée ; jeune fournisseur |
| **alwaysdata, Clever Cloud, Scaleway** | Déjà écartés en L01 §6 (usage lucratif interdit / payant / risque de facturation) | — | — | — | — | Non réexaminés |
| **Deta Space** | Service fermé [Non vérifié] | — | — | — | — | Non retenu |

**Conclusion du tableau.** Avec les règles « 0 € pour toujours » et « aucune carte nulle part », **Render Free reste la seule option vérifiée** pour une API Django en UE qui joint Neon. Le gain ne viendra pas d'un changement d'hébergeur, mais des leviers ci-dessous.

---

## 4. Leviers sans changer d'hébergeur

### 4.1 Levier A — Garder l'API éveillée pendant une plage horaire

#### Conformité avec Render
- La page officielle de l'offre gratuite **ne mentionne ni n'interdit** les appels de maintien en éveil [Vérifié : https://render.com/docs/free].
- Elle prévoit une suspension en cas de volume « uncommonly high » de trafic **émis par le service** (sortant) : un appel entrant toutes les 10 min n'entre pas dans ce cas [Vérifié : même page ; interprétation = Hypothèse].
- Le texte de la politique d'usage acceptable n'a **pas pu être lu** (page vide pour l'outil) [Non vérifié : https://render.com/acceptable-use].
- Sur le forum communautaire, des avis non officiels jugent la pratique « contraire à l'esprit » du gratuit [Non vérifié, avis non officiel].
- Rappel : Render écrit « Do not use them for production applications » [Vérifié : https://render.com/docs/free] (déjà noté en L01 §11.2).
- **Risque : faible à modéré.** Pire cas plausible : un avertissement ou une suspension du service gratuit. Prévoir le repli §5.2.

#### Quota d'heures Render (750 h / mois / espace de travail)

| Scénario | Heures / mois | Verdict |
|---|---|---|
| Production éveillée **24 h/24** | 24 × 31 = **744 h** [Calcul] | **Dangereux** : il resterait 6 h pour la préproduction ; au-delà de 750 h, Render **suspend tous les services gratuits** de l'espace jusqu'au mois suivant [Vérifié : https://render.com/docs/free] |
| Production éveillée **≈ 20 h/jour** (ex. 03:00–23:00 UTC = 4 h/5 h – 0 h/1 h à Paris) | ≈ 20 × 31 + traînes de 15 min ≈ **630 h** [Calcul] | **Correct** : ≈ 120 h restent pour la préproduction |

Note : la nuit (environ 0 h 30 – 5 h), l'API redort ; le levier B couvre ce cas.

#### Quota de calcul Neon Free (100 CU-heures / projet / mois)
- Neon se met en veille après **5 min** sans activité, **non désactivable** en gratuit [Vérifié : https://neon.com/docs/introduction/scale-to-zero].
- 100 CU-h = **400 h** à la plus petite taille 0,25 CU [Vérifié : https://neon.com/docs/introduction/plans].
- **Si le réveil appelle une route qui interroge la base** (`/health/db`, comme écrit dans L11 §F-1) : la base resterait éveillée toute la plage, soit ≈ 20 h × 31 × 0,25 = **155 CU-h** [Calcul] → **dépassement** → **calcul coupé jusqu'au mois suivant** [Vérifié : https://neon.com/pricing]. **À proscrire.**
- **Donc** : le réveil doit appeler une route **qui ne touche pas la base** (simple `/health`). Neon reste libre de dormir et se réveille à la première vraie requête.
- Point technique à prévoir : Neon ferme les connexions inactives au bout du délai, et chaque nouvelle connexion repousse la mise en veille [Vérifié : résultats de recherche sur https://neon.com/docs/introduction/compute-lifecycle]. Django doit donc reconnecter proprement (vérification de connexion avant usage) [Hypothèse de conception].
- Vérifier à la mise en ligne que la taille de calcul est **fixée à 0,25 CU** (le gratuit autorise jusqu'à 2 CU, ce qui consommerait 8 fois plus vite) [Vérifié pour la limite : https://neon.com/pricing ; réglage exact à vérifier dans la console].

#### Avec quel outil déclencher le réveil ?

| Outil | Coût / quota | Fiabilité | Verdict |
|---|---|---|---|
| **GitHub Actions** (dépôt **privé**) | GitHub Free = **12 $ d'usage inclus / mois**, soit ≈ 2 000 min Linux [Vérifié : https://docs.github.com/en/billing/concepts/product-billing/github-actions] ; chaque tâche est comptée en **minutes entières** [Vérifié via résultat de recherche sur docs.github.com, sens exact de l'arrondi discuté]. Un appel toutes les 10 min sur 20 h ≈ **3 700 tâches ≈ 3 700 min / mois** [Calcul] | Les planifications « can be delayed » et des tâches « may be dropped » en charge [Vérifié : https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows] | **À écarter** : quota dépassé → « usage is blocked » [Vérifié] → **les sauvegardes quotidiennes seraient bloquées aussi** |
| GitHub Actions (dépôt **public** séparé) | Gratuit sur dépôt public [Vérifié] | Mêmes retards ; **désactivation après 60 jours sans activité** du dépôt [Vérifié] ; adresse de l'API exposée publiquement | Possible mais fragile |
| **Fonction planifiée Netlify** | Disponible « on all pricing plans » [Vérifié : https://docs.netlify.com/build/functions/scheduled-functions/] ; Free = **300 crédits / mois, limite stricte**, calcul des fonctions = 10 crédits par Go-heure [Vérifié : https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/]. ≈ 3 700 appels de ~0,5 s à 1 Go ≈ 0,5 Go-h ≈ **5 crédits / mois** [Calcul + Hypothèse sur la durée et la mémoire] | Cron en **UTC** ; ne tourne que sur le déploiement **publié** (pas sur les previews : la préproduction n'est pas réveillée, ce qui économise les heures Render) [Vérifié : même page] ; régularité non documentée [Non vérifié] | **Recommandé** : aucun nouveau compte, aucune carte, quota très large. Seule réserve : quelques lignes de TypeScript (pas de logique métier, donc compatible D-007 en esprit) ; la fonction tourne aux États-Unis sur Free, mais l'appel ne contient aucune donnée personnelle |
| UptimeRobot (Free) | 50 sondes, toutes les **5 min**, « No credit card required », usage commercial accepté [Vérifié : https://uptimerobot.com/pricing/] | Pas de plage horaire en gratuit (fenêtres de maintenance payantes) [Vérifié via résultats de recherche sur uptimerobot.com] → **24 h/24 → 744 h** | Écarté (quota Render) sauf si la préproduction quitte Render |
| cron-job.org | « absolutely free », jusqu'à 1 fois / min [Vérifié : https://cron-job.org/en/] | Opérateur et conditions commerciales non lus [Non vérifié] | Repli possible ; nouveau compte tiers |

### 4.2 Levier B — Afficher tout de suite le dernier planning connu (faisabilité)

**Faisable, et c'est le seul levier qui couvre vraiment « à toute heure », y compris quand l'API dort ou que Render est en panne.**

- L'interface elle-même est servie par le CDN de Netlify : elle s'affiche vite même si l'API dort [Hypothèse forte, cohérente avec la phase 0].
- Le dernier planning **publié** peut être gardé sur l'appareil (stockage du navigateur) et affiché immédiatement avec sa date (« mis à jour il y a 2 h »), puis rafraîchi en arrière-plan. Les bibliothèques de gestion de données côté React proposent ce mode de persistance [Non vérifié pour la bibliothèque exacte du projet].
- **Ce que cela ne règle pas** : les **écritures** (saisie, modification) attendent toujours l'API. Le message « Démarrage du serveur… » et le réessai automatique (contrats d'API §4.2) restent nécessaires.

Points de vigilance déjà listés en L11 §F-1, à confier au frontend et à la cybersécurité :
1. **Effacer** ces données à la déconnexion et sur appareil partagé (poste Cyber).
2. **Données personnelles** sur l'appareil (noms et horaires des collègues) : à inscrire dans `strategie-protection-donnees.md`.
3. Session expirée : le rafraîchissement échoue (401) → afficher clairement « données du … », proposer de se reconnecter.
4. **Changement arrivé au rafraîchissement** : le rendre très visible (lien D-022).
5. Ne garder que le planning **publié**, jamais les brouillons.

---

## 5. Recommandation

### 5.1 Option principale : Render Free + levier B + levier A (Netlify)

1. **Levier B en priorité** (affichage immédiat du dernier planning connu) : il répond à l'exigence **à 23 h 30 comme à 3 h du matin**, sans dépendre d'aucun quota ni d'aucune tolérance de Render.
2. **Levier A en complément** : fonction planifiée Netlify, appel toutes les **10 min** (marge de 5 min sous le seuil de 15 min), plage **03:00–23:00 UTC** (couvre environ 4 h/5 h – 0 h/1 h à Paris selon l'heure d'été), sur une route `/health` **sans base de données**, exemptée ou signée selon le choix fait pour le contrôle de santé (L01 §7.3).
3. **Corriger L11 §F-1** lors de la prochaine mise à jour (non fait ici, consigne) : remplacer « appel planifié de `/health/db` » par « appel d'une route **sans accès à la base** », et « GitHub Actions » par « fonction planifiée Netlify ».
4. **Surveiller** chaque mois, au début : heures Render consommées, CU-h Neon, crédits Netlify.

Effet attendu : pendant la plage, ouverture **sans les 33 s** ; hors plage, affichage immédiat du dernier planning connu, avec réveil en arrière-plan.

### 5.2 Option de repli : levier B seul

Si Render signale un abus, si la régularité des appels Netlify se révèle insuffisante, ou si un quota approche de sa limite : **supprimer le réveil planifié** et garder seulement l'affichage du dernier planning connu + l'écran « Démarrage du serveur… » pour les écritures. L'ouverture reste rapide en lecture ; seule la première écriture après une pause attend ~30 s.

### 5.3 À garder en tête (hors règles actuelles)

- **Koyeb** serait la meilleure solution technique (réveil 1 à 5 s, Francfort) **si** la règle « aucune carte » était un jour assouplie. Ce n'est pas une recommandation : D-017 l'interdit.
- **Vercel Hobby** deviendrait envisageable **uniquement** si Vercel confirmait **par écrit** qu'un outil interne de planning pour un magasin n'est pas un « usage commercial ». Peu probable vu la définition (« financial gain of anyone involved »).
- Les options payantes (Clever Cloud ≈ 6 €/mois, Render Starter 7 $/mois) restent dans L01 annexe B.

---

## 6. Incertitudes honnêtes

| Point | Niveau de certitude |
|---|---|
| Render autorise-t-il le réveil planifié ? | **Inconnu** : rien d'explicite dans la doc lue ; politique d'usage illisible pour l'outil ; à relire à la main avant la mise en ligne |
| Régularité réelle des fonctions planifiées Netlify (retards ?) | **Non vérifié** ; à mesurer pendant l'alpha |
| Consommation réelle de crédits Netlify par la fonction | Estimation (≈ 5 / 300 par mois) ; à vérifier sur le tableau de bord |
| Ce qui se passe sur Netlify Free à 300 crédits épuisés | **Non vérifié** (projet probablement mis en pause) : surveiller |
| Temps de réveil de Neon en conditions réelles depuis Render | Officiel : « a few hundred milliseconds » [Vérifié : https://neon.com/docs/connect/connection-latency] ; non mesuré isolément en phase 0 |
| Délai de connexion conseillé par Neon | Exemples à **10 s** [Vérifié : même page] |
| Les offres gratuites changent vite | Certain : à revérifier avant la mise en ligne (Koyeb a ajouté la carte, Fly.io a retiré son gratuit en 2024 [Vérifié : https://docs.fly.io/about/pricing]) |

---

## 7. Sources consultées le 2026-11-10

- https://render.com/docs/free
- https://render.com/docs/regions
- https://render.com/acceptable-use (contenu non lisible par l'outil)
- https://neon.com/pricing
- https://neon.com/docs/introduction/scale-to-zero
- https://neon.com/docs/introduction/plans
- https://neon.com/docs/manage/computes
- https://neon.com/docs/connect/connection-latency
- https://www.koyeb.com/pricing
- https://www.koyeb.com/docs/faqs/pricing
- https://www.koyeb.com/docs/reference/instances
- https://www.koyeb.com/docs/run-and-scale/scale-to-zero
- https://docs.fly.io/about/pricing
- https://www.pythonanywhere.com/pricing/
- https://docs.railway.com/reference/pricing/free-trial
- https://docs.railway.com/reference/pricing/plans
- https://vercel.com/docs/plans/hobby
- https://vercel.com/docs/limits/fair-use-guidelines
- https://vercel.com/docs/functions/configuring-functions/region
- https://vercel.com/docs/functions/runtimes/python
- https://vercel.com/kb/guide/improve-function-cold-start-performance-on-vercel
- https://docs.cloud.google.com/free/docs/free-cloud-features
- https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier.htm
- https://azure.microsoft.com/en-us/pricing/purchase-options/azure-account
- https://huggingface.co/docs/hub/spaces-gpus
- https://developers.cloudflare.com/workers/languages/python/
- https://leapcell.io/pricing
- https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
- https://docs.github.com/en/billing/concepts/product-billing/github-actions
- https://docs.netlify.com/build/functions/scheduled-functions/
- https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/
- https://uptimerobot.com/pricing/
- https://cron-job.org/en/
