# L07 — Plan de développement par phases

Responsable : **Agent 0 — Orchestrateur**. Relecteurs : tous les agents.
Version 1.1 — 2026-10-23 (intègre les revues Documentation, Cyber et Architecte : actions du propriétaire par phase, premier SUPER_ADMIN et break-glass en phase 1, secrets du prototype, `netlify.toml` et `/healthz`).

Cadre : backend Django sur Render Free, interface React + TypeScript sur Netlify Free, PostgreSQL sur Neon Free, sauvegardes par GitHub Actions (D-016, D-017) ; budget 0 € (D-008) ; alpha avec environ 3 utilisateurs et des données inventées (D-013, D-021) ; MVP minimal.

**Règle générale** : aucune phase ne démarre sans l'accord explicite du propriétaire, et aucune n'est déclarée terminée sans ses critères de validation vérifiés (tests passés, preuve fournie). Rien n'est publié ni mis en ligne sans son accord (D-006).

## Vue d'ensemble

```mermaid
flowchart LR
  P0["Phase 0<br/>Prototype technique<br/>(½ à 1 jour)"] --> P1["Phase 1<br/>Socle sécurisé"]
  P1 --> P2["Phase 2<br/>Règles métier + API"]
  P2 --> P3["Phase 3<br/>Grille semaine"]
  P2 --> P4["Phase 4<br/>Absences, admin, téléphone"]
  P3 --> P5["Phase 5<br/>Recette et mise en ligne alpha"]
  P4 --> P5
  P5 --> P6["Après l'alpha<br/>fonctions différées"]
```

Les phases 3 et 4 peuvent avancer en parallèle (des agents différents, des fichiers différents), une fois les contrats de la phase 2 stabilisés.

## Phase 0 — Prototype technique

**Objectif** : lever les inconnues qui pourraient invalider l'architecture **avant** d'écrire l'application.

| Élément | Responsable |
|---|---|
| Le propriétaire crée lui-même les comptes gratuits : GitHub (dépôt privé), Netlify, Render, Neon. **Aucune carte bancaire. MFA activé partout.** Claude ne crée aucun compte. | Propriétaire, guidé par la Documentation |
| Mini-application Django (un endpoint de connexion factice + `/health`) sur Render Free, région Francfort | Backend |
| Page statique sur Netlify Free avec le proxy `/api/*` signé (`x-nf-sign`) | Architecte |
| Base Neon Free à Francfort : création des rôles `raynox_owner` / `raynox_app` / `raynox_readonly`, extension `btree_gist`, `CONNECTION LIMIT`, `ALTER ROLE … SET` | BDD |
| Vérification du rôle utilisé par le SQL Editor de Neon et du comportement de `BEGIN`/`COMMIT` | BDD, Documentation |

**Critères de validation**
- [ ] **RB-17** (définition complète de L05 v2) : le cookie de session `HttpOnly; Secure; SameSite=Strict` posé par Django traverse le proxy Netlify **sans altération, attributs conservés**, revient à chaque requête ; la **protection CSRF de Django fonctionne** à travers le proxy ; et le **CDN ne met pas en cache** les réponses de `/api/*`. **Si ce test échoue, on s'arrête et on revient vers le propriétaire** : il n'existe pas de solution gratuite équivalente, et le contournement par un jeton stocké en JavaScript est refusé.
- [ ] Une requête sans signature `x-nf-sign` valide reçoit un 403 de l'API.
- [ ] Comportement mesuré au réveil de Render (durée, code renvoyé par Netlify après 26 s).
- [ ] `raynox_app` ne peut pas créer de table (DDL refusé).
- [ ] Le proxy signé est déclaré dans `netlify.toml` (et non `_redirects`) et le chemin `/healthz` des sondes Render est exempté de signature sans exposer de donnée (revue Architecte A-01, A-02).
- [ ] Tous les contrôles de la fiche prototype de L09 sont passés, **hors P-05 et P-09** (impossibles avec ce prototype, reportés en phase 1) ; P-08 (IP du client) est noté « non concluant » et revérifié en phase 1. Résultats consignés dans la grille de `revues/prototype-qa.md`, avec la règle de décision « levé / échec / non concluant » de son §3.
- [ ] Le prototype est **jeté** ensuite : il ne devient pas la base du code, et **tous ses secrets sont supprimés ou régénérés** (revue Cyber). Le dossier `prototype/` est supprimé du dépôt au début de la phase 1 ; il reste consultable dans l'historique Git.

**Ce que tu fais toi-même** : créer les comptes (procédure E-00 de L10), activer le MFA partout, n'enregistrer aucune carte bancaire, saisir les secrets dans les interfaces des hébergeurs (jamais dans une conversation), et constater le résultat du test des cookies.

**Formation avant la phase** : modules A (architecture), B (Git/GitHub) et H, partie MFA (L10).

## Phase 1 — Socle sécurisé

**Objectif** : un squelette d'application vide mais **sûr**, déployé en préproduction, avec connexion, droits, base et sauvegardes.

| Élément | Responsable | Relecteurs |
|---|---|---|
| Structure du dépôt (L06 v2), outils de qualité : ruff, mypy/pyright, pytest, ESLint, Prettier, gitleaks (local et CI), pip-audit, npm audit | Architecte | Cyber |
| Projet Django : **modèle utilisateur personnalisé `app_user` défini avant la toute première migration** (presque irréversible), Argon2id, admin Django désactivée en production | Backend | Cyber, BDD |
| django-allauth en mode headless : connexion, déconnexion, MFA du SUPER_ADMIN, codes de secours, `must_change_password` | Backend | Cyber |
| Migrations des 19 tables (L03 v2), `RunSQL` pour les contraintes d'exclusion, les rôles et les `GRANT` | BDD | Backend, Cyber |
| Fonction centrale `authorize()` avec refus par défaut, et squelette des tests d'autorisation issus de L04 | Backend | Cyber, QA |
| Jeu de données fictives modifiable + commande de chargement | BDD | QA, Documentation |
| Sauvegarde nocturne `pg_dump` chiffrée `age` + restauration de test automatique | BDD | Cyber, Documentation |
| Environnements : local, préproduction (données fictives), production ; secrets par contexte | Architecte | Cyber |
| **Création du premier compte SUPER_ADMIN** par script, exécuté une fois avec le rôle propriétaire (aucune page d'initialisation), et **procédure d'urgence (break-glass)** testée en préproduction | Backend, BDD | Cyber, Documentation |

**Critères de validation**
- [ ] Connexion du SUPER_ADMIN avec MFA fonctionnelle en préproduction, via le proxy.
- [ ] Tests de droits PostgreSQL au vert (DDL refusé, audit en ajout seul).
- [ ] Une sauvegarde nocturne a tourné et sa restauration de test a réussi (**RB-07**).
- [ ] Le propriétaire a déchiffré lui-même une sauvegarde (module G).
- [ ] gitleaks et la recherche de secrets dans le bundle sont propres, historique compris (**RB-01**).

- [ ] Le break-glass a été répété une fois en préproduction.

**Ce que tu fais toi-même** : créer ton compte SUPER_ADMIN avec le script, enregistrer ton MFA, imprimer et ranger tes codes de secours, générer la clé de sauvegarde `age` protégée par une phrase de passe et la ranger en deux exemplaires hors OneDrive, et déchiffrer une sauvegarde.

**Formation pendant la phase** : modules C (local sous Windows ; PostgreSQL installé en natif si Q15 est validée), D (PostgreSQL), E1 (comptes, MFA) et G (sauvegardes), selon le calendrier de L10 v2.

## Phase 2 — Règles métier et API

**Objectif** : les calculs et les données exacts et protégés, testables sans interface.

| Élément | Responsable | Relecteurs |
|---|---|---|
| Règles métier en Python (`regles-metier.md`) : durées, pauses, repos de 11 h, chevauchements | Backend | QA |
| Les 41 cas de test (et plus) exportés en **fichiers JSON partagés** | QA | Backend, Frontend |
| Endpoints de lecture : vue semaine (brouillon ou publiée selon le droit), « Mon planning » | Backend | Cyber, Frontend |
| Endpoints d'écriture : sauvegarde par lot (verrouillage optimiste, idempotence), publication, absences | Backend | Cyber, BDD |
| Tests d'autorisation complets, ligne par ligne de L04 (200/401/403/404), corps brut des réponses | QA | Cyber |

**Critères de validation**
- [ ] 100 % des cas JSON au vert en Python.
- [ ] Tous les tests d'autorisation au vert (**RB-03, RB-04**), y compris l'absence du brouillon dans les réponses en lecture.
- [ ] Le scénario de deux éditeurs simultanés renvoie 409 sans perte.

## Phase 3 — Grille de la semaine (ordinateur)

**Objectif** : l'écran principal, fidèle à la maquette v2.

| Élément | Responsable | Relecteurs |
|---|---|---|
| Grille semaine en lecture et en édition, panneau « journée » avec axe vertical (option A), saisie au clavier | Frontend | QA |
| Règles métier en TypeScript pour l'affichage instantané, validées par les **mêmes fichiers JSON** | Frontend | QA, Backend |
| Sauvegarder / Publier, état « publié · N modifications non publiées », conflit 409, annuler / rétablir (Ctrl+Z, Ctrl+Y) | Frontend | Backend, QA |
| Écran « Démarrage du serveur… » et réessais | Frontend | Backend |

**Critères de validation**
- [ ] 100 % des cas JSON au vert en TypeScript, aucun écart avec Python.
- [ ] Tests de bout en bout (Playwright) des scénarios du cahier des charges.
- [ ] Contrôle du bundle : aucun secret.

## Phase 4 — Absences, administration, téléphone

**Objectif** : compléter le MVP. Cette phase peut avancer en parallèle de la phase 3.

| Élément | Responsable |
|---|---|
| Absences et congés (« Absent » / « Congés », sans motif) | Frontend + Backend |
| Administration SUPER_ADMIN : personnes, comptes de test avec phrase de passe, droits par rayon, rattachements datés, rayons et couleurs, paramètres, jours fériés, notes | Frontend + Backend |
| Vue journalière téléphone (lecture seule + « Déclarer une absence ») | Frontend |

**Critères de validation**
- [ ] Tests de bout en bout sur mobile (Playwright, taille téléphone).
- [ ] Tests d'autorisation des routes d'administration.

## Phase 5 — Recette et mise en ligne de l'alpha

**Objectif** : ouvrir l'alpha aux 3 testeurs, avec des données inventées.

**Critères de validation** (tous obligatoires)
- [ ] Checklist de sécurité de L05 §9 déroulée et signée par l'agent Cybersécurité.
- [ ] Recette QA (L09) et checklist de recette alpha du propriétaire.
- [ ] Le propriétaire sait faire seul les cinq gestes de L10 : MFA sur tous les comptes, consultation de la production en lecture seule, restauration testée, retour arrière, exercice de fuite de secret à blanc.
- [ ] **Accord explicite du propriétaire pour la mise en ligne.**

**Ce que tu fais toi-même** : créer les comptes des testeurs (identifiants neutres si S7 est validée), créer tes données inventées (D-021), dérouler la checklist de recette alpha, et donner ton accord.

## Après l'alpha (hors MVP)

Par ordre de priorité proposé, à réévaluer avec le propriétaire après l'alpha :
1. « Voir en tant que… » (prévu dans les contrats, non développé au MVP)
2. Duplication d'une semaine
3. Vue mensuelle des congés
4. Exports PDF et Excel
5. Historique détaillé des modifications
6. Le reste de la liste différée du cahier des charges (§4)

**Avant de vraies données** : conditions de L11 §D (RB-13, DPA, avis juridique), réexamen de la RLS, MFA du futur éditeur.

## Répartition des agents par phase

| Agent | P0 | P1 | P2 | P3 | P4 | P5 |
|---|---|---|---|---|---|---|
| Architecte | ● | ● | ○ | ○ | ○ | ○ |
| Frontend | | ○ | ○ | ● | ● | ○ |
| Backend | ● | ● | ● | ○ | ● | ○ |
| BDD | ● | ● | ○ | | ○ | ○ |
| Cybersécurité | ○ | ● | ● | ○ | ○ | ● |
| QA | | ○ | ● | ● | ● | ● |
| Documentation | ● | ● | ○ | | ○ | ● |

● responsable principal d'au moins un élément · ○ relecture

## Points à recaler

- Le calendrier de formation de L10 a été écrit avant ce plan : la Documentation doit l'aligner sur ces phases (revue de l'étape 4).
- Le script SQL d'exemple de L10 suit L03 v1 : à aligner sur L03 v2.
- Durées : volontairement non estimées en jours. Le rythme dépend de la disponibilité du propriétaire pour valider chaque phase.
