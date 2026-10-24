# RaynoxPlanning — Synthèse de la phase de conception

Rédigée par l'**Agent 0 (Orchestrateur)** le 2026-10-24, à la fin de l'étape 4 (relectures croisées).

## 1. Ce qui a été fait

Sept agents spécialisés, lancés comme de **vrais sous-agents séparés** (D-003), ont produit les 11 livrables demandés. Chacun a été relu par les agents désignés. Les agents ne se parlent pas directement : l'orchestrateur a transmis chaque livrable et chaque constat. Les interruptions dues aux limites d'usage n'ont rien fait perdre, car chaque étape est enregistrée dans Git.

| # | Livrable | Fichier | Responsable | Relu par |
|---|---|---|---|---|
| 1 | Architecture | `L01-architecture.md` (v2.1) | Architecte | Cyber, Backend, BDD |
| 2 | Comparaison des bases | `L02-comparaison-netlify-supabase.md` (v2.1) | Architecte | Cyber, BDD |
| 3 | Schéma relationnel | `L03-schema-relationnel.md` (v3, 20 tables) | BDD | Backend, Cyber, QA, Architecte |
| 4 | Matrice des autorisations | `L04-matrice-autorisations.md` (v1.2) | Cyber | Backend, BDD, QA |
| 5 | Analyse des risques | `L05-analyse-risques.md` (v2.4) | Cyber | Architecte, BDD, Backend |
| 6 | Structure du dépôt | `L06-structure-depot.md` (v2.1) | Architecte | Orchestrateur, Cyber |
| 7 | Plan de développement | `L07-plan-developpement.md` (v1.1) | Orchestrateur | Tous |
| 8 | Proposition UI/UX + maquettes | `L08-ui-ux.md` (v2), `maquettes/` | Frontend | QA, Backend |
| 9 | Plan de tests | `L09-plan-tests.md` (v1.1) | QA | Backend, Cyber, Frontend |
| 10 | Formation du super-administrateur | `L10-plan-formation-superadmin.md` (v2.1) | Documentation | Cyber, BDD, Architecte, QA |
| 11 | Décisions ouvertes | `L11-decisions-ouvertes.md` | Orchestrateur | Tous |
| + | Contrats d'API, règles de calcul | `contrats-api.md`, `regles-metier.md` (v1.1) | Backend | Architecte, Cyber, Frontend, BDD, QA |
| + | Protection des données | `strategie-protection-donnees.md` (v1.3) | Cyber + BDD | Architecte, Documentation |

Rapports de fin de phase : `rapports/`. Relectures croisées : `revues/`. Décisions du propriétaire : `00-cadrage.md` §6 (D-001 à D-022).

## 2. La solution retenue, en bref

- **Interface** : React + TypeScript, servie par **Netlify Free**.
- **Serveur** : **Django 5.2 LTS** (Python) sur **Render Free**, à Francfort. Il est joint uniquement à travers un proxy Netlify signé, ce qui donne une seule adresse et des cookies sûrs.
- **Base** : PostgreSQL sur **Neon Free**, à Francfort. Le serveur s'y connecte avec un rôle limité ; le navigateur n'y accède jamais.
- **Sauvegardes** : chaque nuit par **GitHub Actions** (dépôt privé), chiffrées avec `age` (clé protégée par une phrase de passe) et testées par une restauration automatique.
- **Coût : 0 €.** Aucune carte bancaire n'est enregistrée nulle part : au pire, un service est coupé, jamais facturé.
- **Calculs** : Python fait foi. Le navigateur recalcule en TypeScript pour l'affichage instantané, et les deux sont vérifiés par les mêmes 75 cas de test.

## 3. Désaccords entre agents

| Sujet | Issue |
|---|---|
| Représentation du temps (instants UTC ou heure locale) | **Tranché** : heure locale stockée, calcul en UTC (BDD). L'Architecte s'est aligné. |
| Better Auth / Supabase Auth | **Sans objet** après le choix de Django (allauth, éprouvé). |
| RLS (filtrage par ligne dans PostgreSQL) | **Accepté sans RLS au MVP** par Cyber, à condition de réexaminer la question avant les vraies données. Compensé par un rôle sans DDL et des tests automatiques des droits. |
| Format du mot de passe provisoire | **Tranché par Cyber** : 4 mots sur une liste de 7 776 (environ 51,7 bits), valable 72 h. |
| Code de sécurité pour les comptes de test qui peuvent publier | **Ouvert** : Cyber dit obligatoire, l'orchestrateur s'y range ; c'est à toi de trancher (L11 S1). |
| « Voir en tant que… » au MVP ou après l'alpha | **Ouvert** : l'orchestrateur propose après l'alpha ; QA et Backend rappellent qu'il figure dans ton cahier des charges et recommandent de le garder (L11 Q17). |
| Chevauchement de créneaux | Proposition de refus dans un même rayon et d'alerte entre deux rayons, à valider (L11 Q1). |

## 4. Ce qui n'est pas vérifié (honnêtement)

- **Le point bloquant RB-17** : personne ne sait encore si le cookie de connexion traverse le proxy Netlify. Seul le **prototype** (phase 0) peut le dire. S'il échoue, il n'y a pas de solution gratuite équivalente, et on revient vers toi.
- Le **script SQL** de L10 n'a jamais été exécuté, faute de base.
- Les **maquettes** ont été vérifiées à l'affichage (vues ordinateur et téléphone, aucune erreur), mais leurs boutons de démonstration n'ont pas tous été cliqués par l'orchestrateur.
- Certaines sources n'ont pas pu être lues : guide ANSSI, recommandation CNIL sur le MFA, contrats de sous-traitance (DPA) de Render et Netlify.
- Aucune ligne de code de l'application n'existe : la conception est un plan, pas une preuve.
- Petit alignement restant, à faire au début de la phase 1 : le test automatique des droits de L09 (DB-05) doit inclure les nouveaux `DELETE` de `raynox_app` sur `django_session` et `usersessions` (L03 v3).

## 5. Avant de vraies données (pas pour l'alpha à données inventées)

Ces points **bloquent** tout usage avec de vrais salariés : prototype RB-17 réussi, DPA vérifiés (RB-13), avis d'un juriste (CLOUD Act, conservation, information des salariés), réexamen de la RLS, code de sécurité pour toute personne qui peut publier, checklist de sécurité de L05 §9 signée.

## 6. Ce qu'il te reste à faire pour démarrer

1. **Répondre aux questions de L11** (Q1 à Q19, S1 à S7). Chacune a une recommandation : « d'accord pour tout » suffit, sauf pour **S1** et **Q17**, qui sont de vrais choix.
2. **Donner ton feu vert pour la phase 0** (prototype d'une demi-journée à une journée). C'est le premier code du projet, jeté ensuite.
3. Pour la phase 0, **créer toi-même** les comptes gratuits (GitHub, Netlify, Render, Neon), sans carte bancaire et avec le code de sécurité activé partout, en suivant la procédure E-00 de L10. Claude ne crée aucun compte et ne te demandera jamais un mot de passe.
