# Rapport de fin de phase — Étape 3 — Agent 7 (Documentation / Accompagnement administrateur)

Date : 2026-10-23. Livrable : **L10 — Plan de formation du super-administrateur** (v1).

## 1. Travail effectué

- Lecture : cahier des charges (§1 Agent 7, §7, §8) ; cadrage (conventions, D-001 à D-021) ; L01 v2 (§1 à §17) ; L06 v2 ; L05 v2 (T-13 à T-23, §4, §5, §6, §8, §9) ; L03 (§0 à §5, §8) ; L02 v2 (§2.1, §5, §6) ; contrats d'API (§2, §3.9) ; L04 (§1, §3.6 à §3.8) ; L11 v2 ; L08 (palette).
- Rédaction de `L10-plan-formation-superadmin.md` :
  1. **Parcours en neuf modules** (A à I), chacun avec objectif, prérequis, durée, compétences visées, contenu, exercice sur le local ou la préproduction en données inventées, critère « je sais le faire seul ». Total estimé : 35 à 45 h.
  2. **Sommaire détaillé du guide `docs/admin/`** : 50 procédures réparties en sections A à E (plus G pour les sauvegardes), chacune avec les 8 rubriques imposées en résumé et la phase où elle pourra être rédigée et testée.
  3. **Deux procédures modèles rédigées en entier** : « Créer ses propres données de test en SQL dans la console Neon » (script en 10 blocs cohérent avec les tables de L03, garde-fou d'environnement, répétition à blanc par `ROLLBACK`, explication de chaque ligne) et « Réagir à une fuite de secret » (tableau secret par secret : impact, révocation, mise à jour, effet visible).
  4. **Glossaire** de 55 termes.
  5. **Calendrier** par phase supposée et liste de contrôle « avant la première mise en ligne de l'alpha ».
- Rappel, en tête du document et dans les procédures, de ne **jamais** transmettre de secret dans une conversation (y compris à un assistant IA).

## 2. Fichiers concernés

- Créé : `docs/conception/L10-plan-formation-superadmin.md`
- Créé : `docs/conception/rapports/etape3-documentation.md` (ce rapport)
- Aucun autre fichier modifié. Aucun code, aucune installation, aucune commande Git, aucun secret.

## 3. Décisions et recommandations

- **DT-6 : PostgreSQL local en installation native** (installateur EDB, avec pgAdmin), même version majeure que Neon. Raisons : PC sous Windows 11 Home, édition que la page Docker consultée ne cite pas pour le moteur WSL 2 ; une seule couche à comprendre ; pas de question de licence. Docker possible plus tard. **À valider par le propriétaire.**
- **Données de test en SQL : préproduction uniquement.** Le rôle de la console Neon est membre de `neon_superuser` (avec `pg_write_all_data` et `BYPASSRLS`), vérifié sur la documentation Neon. En production, données créées **par l'application** (méthode 1 de D-021).
- **Changement de mot de passe des rôles PostgreSQL** avec `\password` dans `psql`, jamais `ALTER ROLE … PASSWORD` dans l'éditeur de la console, qui garde l'historique des requêtes.
- **Le script SQL fournit toujours `id`, `created_at` et `updated_at`** : Django calcule souvent ces valeurs en Python, sans valeur par défaut dans la base.
- **Clés `age` et copies déchiffrées hors des dossiers OneDrive.**
- Liste de neuf cases « avant la première mise en ligne » : si une case n'est pas cochée, l'Agent 7 recommande de reporter.

## 4. Vérifications réalisées

Faits externes consultés le 2026-10-23 (liens dans L10 §6) : SQL Editor Neon, rôles Neon et `neon_superuser`, suivi de consommation Neon, retours arrière Render, Render Free, gestion des déploiements Netlify, crédits Netlify Free, licence et prérequis de Docker Desktop, installateur PostgreSQL Windows, `age`, téléchargement d'artefacts GitHub.

Cohérence du script SQL de §3.2 vérifiée **à la lecture** contre L03 : noms de tables et de colonnes, `CHECK`, contraintes d'unicité et d'exclusion, colonne générée `local_range`, FK composée `(planning_week_id, week_start)`, dates (le 2 novembre 2026 est bien un lundi, W45). **Le script n'a pas été exécuté** : aucune base n'existe à ce stade.

## 5. Risques identifiés

- **Écart avec L01 v2 §6** : le retour arrière Render « en un clic » est limité, sur l'offre gratuite, **aux deux déploiements précédents** [Vérifié, render.com/docs/free]. À intégrer par l'Architecte dans L01.
- Retour arrière Render depuis le tableau de bord : **désactive le déploiement automatique** et remet les variables d'environnement du déploiement visé [Vérifié]. Piège possible après une rotation de secret.
- La formation repose sur des **routines humaines** (test de restauration mensuel, revue hebdomadaire) : c'est aussi la condition de levée de RB-07 et RB-15 (L05 §8.2).
- Le script SQL de §3.2 dépend de L03 v1 : à revérifier après la première migration réelle.

## 6. Questions non résolues

Détail dans L10 §7 :
1. **DT-6** (propriétaire).
2. Rôle utilisé par le SQL Editor de Neon et comportement de `BEGIN`/`COMMIT` dans une même exécution : à ajouter au prototype (Architecte, BDD).
3. Accès en écriture du propriétaire à la préproduction hors console (BDD, Cyber).
4. Nom et comportement de la commande de chargement du jeu de données fictives, avec refus en production (BDD, Backend).
5. Calendrier à recaler sur L07 (orchestrateur).

## 7. Désaccords

Aucun désaccord de fond. Point factuel signalé à l'Architecte (§5, premier point).
