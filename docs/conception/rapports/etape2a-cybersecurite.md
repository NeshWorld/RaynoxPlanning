# Rapport de fin de phase — Étape 2a — Agent 5 (Cybersécurité)

| Champ | Valeur |
|---|---|
| Agent | Agent 5 — Cybersécurité |
| Date | 2026-10-22 |
| Phase | Étape 2a : matrice des autorisations, L05 v2 (décisions D-005 à D-015, budget 0 €, stack proposée par l'Architecte en v2) |
| Destinataire | Agent 0 — Orchestrateur |

## 1. Travail effectué

- J'ai relu le journal des décisions D-005 à D-015 (`00-cadrage.md` §6), `L11-decisions-ouvertes.md`, L01 v2, la partie sauvegardes de L02 v2, les points sécurité de L06 v2 et le rapport `etape1b-architecte-python.md`.
- J'ai rédigé `L04-matrice-autorisations.md` (v1) :
  - le modèle de droits D-015 expliqué simplement ;
  - 63 opérations, chacune évaluée pour 6 colonnes : SA, Édition, Lecture, Aucun, salarié concerné, aperçu ;
  - 13 conditions ;
  - les décisions **403 ou 404** et **SameSite** ;
  - le pseudo-algorithme `authorize`, refus par défaut ;
  - 59 cas de test pour QA ;
  - 9 questions ouvertes.
- J'ai mis à jour `L05-analyse-risques.md` en **v2** :
  - un historique des versions ;
  - T-04 réduit au risque résiduel (D-012) ;
  - T-06 complété (D-015) ;
  - T-07, T-10, T-14, T-15 et T-18 complétés pour la stack et le 0 € ;
  - quatre nouvelles menaces : T-27 (droits par rayon), T-28 (proxy signé), T-29 (hébergement gratuit), T-30 (copie locale du brouillon) ;
  - nouvelles sous-sections §4.10 (Django + allauth) et §5.3 (Neon) ;
  - audit en base (§6.3), compléments RGPD (sous-traitants, minimisation pour l'alpha) ;
  - nouveaux risques bloquants RB-17 et RB-18 ;
  - **réévaluation RB-01 à RB-18 à 0 €** (§8.2) et position sur RB-13 et Render Free (§8.3) ;
  - checklist complétée et état de l'étape 2 (§10.0).
- Aucun code applicatif, aucune installation, aucun compte, aucune commande git, aucun secret.

## 2. Fichiers

| Fichier | Action |
|---|---|
| `docs/conception/L04-matrice-autorisations.md` | Créé |
| `docs/conception/L05-analyse-risques.md` | Mis à jour (v2) |
| `docs/conception/rapports/etape2a-cybersecurite.md` | Créé (ce rapport) |

## 3. Décisions proposées par l'Agent 5

Ce sont des recommandations, à valider par l'orchestrateur et le propriétaire.

1. **403 ou 404** (L04 §4.1) : la règle « peut-il voir la ressource ? ».
   - **404** pour un objet précis désigné par son identifiant mais non visible. La réponse est identique à celle d'un objet inexistant, ce qui empêche l'énumération par IDOR.
   - **403** pour une action interdite sur une ressource visible, pour la collection d'un rayon (les rayons ne sont pas secrets, et le message de L08 reste clair) et pour les routes d'administration.
   - **401** sans session.
2. **SameSite** (L04 §4.2) : **`Strict`**, **en plus** du jeton CSRF intégré à Django et de la vérification de `Origin`. C'est possible parce que l'interface et l'API sont servies par la même origine grâce au proxy, et parce que `netlify.app` figure sur la Public Suffix List [Vérifié] : chaque site Netlify, y compris chaque preview, est un site distinct. C'est **conditionné au prototype** (RB-17).
3. **Droits** : aucun droit implicite (le rayon habituel ne donne rien automatiquement). Lecture = version publiée seulement. Un renfort donne accès à l'identité minimale et aux créneaux publiés ailleurs, jamais au contrat. Déplacer un créneau entre rayons exige Édition sur les deux rayons.
4. **Après D-012** : aucun champ libre ni sous-type sur une absence. Les notes ne sont attachées qu'aux journées et aux événements, jamais aux personnes. T-04 passe en probabilité faible.
5. **MFA** obligatoire pour toute personne qui a Édition sur au moins un rayon (ce qui remplace « managers »).
6. **Stack proposée** :
   - Django + allauth est jugé **conforme** à l'exigence « solution éprouvée ». J'abandonne ma préférence de l'étape 1 pour un service géré.
   - Le proxy signé doit être fermé par défaut, avec **un secret de signature distinct par contexte**.
   - `CSRF_TRUSTED_ORIGINS` et `ALLOWED_HOSTS` doivent contenir des valeurs exactes, **sans le joker `*.netlify.app`**.
   - Aucun en-tête `X-Forwarded-*` n'est pris en compte avant la vérification de la signature.
   - Sessions stockées en base ; `is_superuser` et `is_staff` jamais utilisés.
7. **Désaccords de L11** :
   - copie locale du brouillon : **acceptée sous conditions** (T-30) ;
   - clé de déchiffrement absente de GitHub : **je rejoins l'Architecte** ;
   - absence de liste blanche d'IP sur la base : **acceptée** avec des mesures compensatoires ;
   - « Render Free n'est pas une faille de sécurité » : **je rejoins en partie l'Architecte**, mais RB-13 reste bloquant pour la partie RGPD et contrats.

## 4. Vérifications réalisées (2026-10-22)

| Fait | Source | Statut |
|---|---|---|
| `netlify.app` est dans la Public Suffix List | Fichier officiel publicsuffix.org | [Vérifié] |
| `x-nf-sign` (HS256, claims), délai de 26 s, cache possible avec `ETag` ; aucune mention des cookies, de `Host` ni de l'IP du client | Documentation Netlify sur les rewrites et proxies | [Vérifié] |
| Contrôle `Origin` / `Referer` de Django, `CSRF_TRUSTED_ORIGINS` | Documentation Django 5.2 (CSRF) | [Vérifié] |
| Avertissement sur `SECURE_PROXY_SSL_HEADER` ; `CSRF_COOKIE_SAMESITE` à `Lax` par défaut ; `CSRF_COOKIE_HTTPONLY` peu utile en pratique | Documentation Django 5.2 (Settings) | [Vérifié] ; les valeurs par défaut des cookies de session sont [Non vérifiées] sur la partie lue |
| « Do not use them for production applications », redémarrages, suspensions | Documentation Render (instances gratuites) | [Vérifié] ; régions et conservation des journaux non mentionnées |
| Existence d'un DPA Render | render.com/dpa | Page trouvée, **contenu non lisible** : [Non vérifié] |
| Fonctionnement « navigateur » ou « application » d'allauth en mode headless | Documentation allauth | [Non vérifié] : pages non lisibles par l'outil |
| Faits Neon, Render, GitHub Actions, CVE Django | L01 v2 et L02 v2 (Architecte) | Repris avec la mention « vérifié par l'Architecte » |

## 5. Risques identifiés (nouveaux ou modifiés)

- **T-28 Proxy** : accès direct, signature mal vérifiée, secret de signature lisible pendant le build sur Netlify Free (pas de restriction par usage), `Set-Cookie` altéré, cache du CDN.
- **T-27 Droits par rayon** : erreur d'attribution, droits périmés, publication sans double contrôle.
- **T-29 Hébergement gratuit** : disponibilité et garanties contractuelles.
- **T-04 résiduel** : une donnée de santé saisie dans une note.

## 6. Risques bloquants

- **Toujours bloquants** : RB-01 à RB-16, avec les précisions de la v2.
- **Nouveaux** :
  - **RB-17** : le prototype du proxy n'a pas démontré que les cookies et la CSRF fonctionnent, ou l'échec est contourné par un jeton stocké en JavaScript ;
  - **RB-18** : accès non signé accepté, joker dans les origines ou les hôtes, ou en-têtes `X-Forwarded-*` pris en compte sans vérification préalable de la signature.
- **Réévaluation à 0 €** : tous les risques bloquants sont levables gratuitement, sauf :
  - **RB-13** (RGPD) : seulement en partie. Les DPA des offres gratuites ne sont pas vérifiés, le CDN est mondial et les fournisseurs sont américains ;
  - **RB-17** : inconnu, sans solution gratuite si le prototype échoue.
- **RB-07** (sauvegardes) et **RB-15** (dépendances) sont levables, mais reposent sur une routine humaine : test de déchiffrement mensuel, audits hebdomadaires.

## 7. Points de vigilance

**Pour l'Architecte**
- Prévoir deux secrets de signature (Production et previews).
- Faire passer au prototype les tests T-28 (a) à (f).
- Ne jamais utiliser de joker dans `CSRF_TRUSTED_ORIGINS` ; fixer une adresse de branche stable pour la préproduction.
- Identifier l'en-tête fiable qui porte l'IP du client.
- Si `Set-Cookie` ne passe pas le proxy, ne pas basculer vers des jetons stockés en JavaScript : remonter la question au propriétaire.

**Pour le Backend**
- Implémenter `authorize` comme point unique (L04 §5).
- Vérifier que chaque route a une règle (test AD-08).
- Fixer explicitement les paramètres Argon2id.
- Gérer les délais d'inactivité et les durées absolues par profil.
- Stocker les compteurs de tentatives en base.
- Utiliser le client « navigateur » d'allauth.

**Pour la BDD**
- Aucun champ libre sur les absences.
- Rôles créés en SQL.
- Pas d'accès de `raynox_readonly` aux tables d'authentification.
- Audit en ajout seul.
- Droits stockés comme données métier.

**Pour QA**
- Écrire les 59 cas de L04 §6, en vérifiant le **corps brut** des réponses.

## 8. Questions pour le propriétaire

1. Alpha en **deux temps** (données fictives tant que RB-17 et les DPA ne sont pas réglés, puis vraies données minimisées) : d'accord ?
2. Rattachement d'un salarié à un autre rayon pour une période (D-011) : réservé au SUPER_ADMIN ?
3. Les collègues avec Lecture voient-ils « Absent » et « Congés » (catégorie et dates, semaines publiées seulement) ?
4. Un salarié en renfort voit-il les notes publiées des journées où il travaille dans un autre rayon ?
5. Avec Lecture : totaux d'heures visibles, mais sans comparaison au contrat ?
6. MFA obligatoire pour toute personne qui a Édition ?
7. Les questions encore ouvertes de l'étape 1 : DS-3 (longueur des mots de passe), DS-4 (durée des sessions), DS-6 (indisponibilité du SUPER_ADMIN), rétention des sauvegardes de 30 jours.

**Pour un juriste ou un DPO** : DPA de Netlify, Render et Neon pour leurs offres gratuites, transferts hors UE, confirmation qu'une absence « Absent » sans motif n'est pas une donnée de santé, durées de conservation.

## 9. Prochaines étapes pour l'Agent 5

- Lire en entier : le DPA de Render (et ceux de Netlify et Neon), la documentation allauth headless, le guide ANSSI en vigueur, le référentiel CNIL RH, la recommandation CNIL sur la journalisation et la recommandation CNIL sur le MFA.
- Rédiger `strategie-protection-donnees.md` avec la BDD.
- Relire L03 (schéma relationnel) et `contrats-api.md` dès qu'ils sont disponibles.
- Relire les résultats du prototype (RB-17).
