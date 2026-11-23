# 00 — Cadrage, conventions et journal des décisions

Responsable : **Agent 0 — Orchestrateur**. Ce document est la référence commune de tous les agents. Seul l'orchestrateur le modifie ; un agent qui veut changer une convention le propose dans son rapport.

## 1. Mode de fonctionnement réel

- Les agents 1 à 7 sont de **vrais sous-agents** lancés séparément par l'orchestrateur. Ils ne communiquent pas entre eux : tout passe par l'orchestrateur, qui transmet les livrables pour les revues croisées.
- Le propriétaire a choisi la **qualité plutôt que la vitesse ou le coût** (décision D-004).
- Phase actuelle : **conception uniquement**. Aucun code applicatif, aucune dépendance installée, aucun compte cloud créé, rien déployé.

## 2. Règles pour chaque agent

1. N'écrire **que dans les fichiers qui lui sont attribués** (voir §5). Lire tout le reste librement.
2. Ne jamais écrire de secret, même fictif, qui ressemble à un vrai (pas de fausse clé au format réel). Valeurs d'exemple : `CHANGE_ME`, `exemple.invalid`.
3. Distinguer clairement dans les textes : **[Vérifié]** (source consultée, avec lien et date de consultation), **[Hypothèse]**, **[Recommandation]**, **[Décision à prendre par le propriétaire]**.
4. Les faits externes qui changent dans le temps (prix, quotas, forfaits gratuits, fonctionnalités d'un service) doivent être vérifiés sur la documentation officielle, avec lien et date. Sinon, les marquer **[Non vérifié]**.
5. Signaler les désaccords avec un autre livrable au lieu de les contourner.
6. Écrire en **français**, simplement, pour un propriétaire qui apprend le backend. Expliquer chaque terme technique la première fois.
7. Terminer par un **rapport de fin de phase** dans `docs/conception/rapports/` : travail effectué, fichiers concernés, décisions prises, vérifications réalisées, risques identifiés, questions non résolues.

## 3. Conventions techniques communes (propositions de l'orchestrateur)

Ces conventions s'appliquent sauf objection argumentée d'un agent. Les points marqués « à confirmer » doivent être tranchés par l'agent indiqué.

| Sujet | Convention |
|---|---|
| Langue | Documentation et interface en français. Identifiants de code, tables et colonnes en anglais (`employee`, `shift`), en `snake_case` pour SQL et `camelCase` pour TypeScript. |
| Identifiants | UUID pour les clés primaires exposées à l'API (à confirmer : BDD). |
| Dates | ISO 8601 : `YYYY-MM-DD`. Semaines ISO : `YYYY-Www` (ex. `2026-W43`). La semaine va du lundi au dimanche. |
| Heures | Heures locales `HH:MM`, fuseau unique **Europe/Paris** (un seul magasin pour l'instant). |
| Changements d'heure | Le passage heure d'été/hiver doit être traité explicitement (une nuit de 23 h ou 25 h). À confirmer : BDD + Backend. |
| Créneau passant minuit | Cas à étudier (ex. inventaire de nuit). Non supposé impossible. À confirmer : BDD + Backend, puis propriétaire. |
| Durées | Calculées et stockées en **minutes entières**. Affichées en `7 h 30` ou `7:30`, jamais en décimal ambigu (`7,5`) sans libellé. |
| Horodatages techniques | `timestamptz` (UTC en base), pour les dates de création, modification, publication. |
| Format d'erreur API | `{ "error": { "code": "SHIFT_OVERLAP", "message": "Texte lisible en français", "details": {...} } }` avec les codes HTTP standards (400, 401, 403, 404, 409, 422, 500). Jamais de trace technique ni de secret dans `message`. |
| Concurrence | Verrouillage optimiste (numéro de version sur le planning) proposé ; à confirmer : Backend + BDD. |
| Données | Uniquement **fictives** pendant le développement. |
| Secrets | Voir §8 du cahier des charges : rien dans le frontend, rien dans Git, rien dans `VITE_*`. |

## 4. Glossaire métier (version initiale)

- **Salarié** : personne employée par le magasin, planifiée. Peut ne pas avoir de compte utilisateur.
- **Utilisateur** : personne qui se connecte à l'application (salarié, manager, super-admin).
- **Rayon** : secteur du magasin (fruits et légumes, boucherie, caisse…), avec une couleur.
- **Rayon habituel** : rayon de rattachement du salarié.
- **Créneau** : plage horaire travaillée continue, pour un salarié, un jour, affectée à un rayon.
- **Affectation temporaire** : créneau dont le rayon diffère du rayon habituel.
- **Journée coupée** : plusieurs créneaux le même jour, séparés par une coupure non travaillée.
- **Planning (semaine)** : ensemble des créneaux d'une semaine ISO pour un périmètre (rayon ou magasin, à confirmer).
- **Brouillon** : version en cours de préparation, invisible aux salariés.
- **Version publiée** : version visible par les salariés concernés.
- **Pause** : temps de pause calculé (règle initiale : 3 min par heure travaillée, configurable).
- **Repos quotidien** : temps entre la fin d'une période de travail et le début de la suivante (référence : 11 h).
- **Alerte** : signal visuel non bloquant d'une règle non respectée.
- **Aperçu « Voir en tant que… »** : affichage en lecture seule de l'interface d'un autre utilisateur, pour le super-admin.

## 5. Attribution des fichiers

| Fichier | Responsable | Relecteurs |
|---|---|---|
| `00-cahier-des-charges.md`, `00-cadrage.md` | Orchestrateur | — |
| `L01-architecture.md` | Architecte | Cyber, Backend, BDD |
| `L02-comparaison-netlify-supabase.md` | Architecte | Cyber, BDD |
| `L03-schema-relationnel.md` | BDD | Backend, Cyber, QA |
| `L04-matrice-autorisations.md` | Cyber | Backend, BDD, QA |
| `L05-analyse-risques.md` | Cyber | Architecte, BDD, Backend |
| `L06-structure-depot.md` | Architecte | Orchestrateur, Cyber |
| `L07-plan-developpement.md` | Orchestrateur | Tous |
| `L08-ui-ux.md` (+ `maquettes/`) | Frontend | QA, Backend |
| `L09-plan-tests.md` | QA | Backend, Cyber, Frontend |
| `L10-plan-formation-superadmin.md` | Documentation | Cyber, BDD, Architecte |
| `L11-decisions-ouvertes.md` | Orchestrateur | Tous |
| `contrats-api.md` | Backend | Architecte, Cyber, Frontend, BDD |
| `strategie-protection-donnees.md` | Cyber + BDD (Cyber principal) | Architecte, Documentation |
| `rapports/*.md` | Chaque agent pour son propre rapport | Orchestrateur |
| `revues/*.md` | L'agent relecteur | Orchestrateur |

## 6. Journal des décisions

| # | Date | Décision | Source |
|---|---|---|---|
| D-001 | 2026-10-22 | Composition de l'équipe (agents 0 à 7) et ordre des interventions validés. | Propriétaire |
| D-002 | 2026-10-22 | Livrables en Markdown dans `docs/conception/`, schémas en Mermaid ; dépôt Git initialisé avec `.gitignore` protégeant les secrets. | Propriétaire |
| D-003 | 2026-10-22 | Utilisation de vrais sous-agents plutôt que de rôles simulés. | Propriétaire |
| D-004 | 2026-10-22 | La qualité prime sur la durée et le coût du processus. | Propriétaire |
| D-005 | 2026-10-22 | Des maquettes sont proposées tout au long du processus, consultables sur PC **et** sur téléphone. Toute maquette doit être responsive, autonome et en données fictives. | Propriétaire |
| D-006 | 2026-10-22 | **Rien n'est publié en ligne** (page, artifact, service externe) sans l'accord explicite du propriétaire, demandé à chaque fois. Le portail `docs/portail/` est préparé mais non publié. | Propriétaire |
| D-007 | 2026-10-22 | **Backend en Python** (préférence du propriétaire, pour pouvoir le maintenir lui-même plus tard). **PHP exclu.** Frontend : React + TypeScript sur Netlify. L'Architecte refait l'étude en conséquence (hébergement Python en UE, partage des règles métier). | Propriétaire |
| D-008 | 2026-10-22 | **Budget de 0 €**, en développement comme en production : uniquement des forfaits gratuits, aucun forfait payant ni dépassement facturé. Tous les choix techniques doivent tenir dans cette contrainte. | Propriétaire |
| D-009 | 2026-10-22 | **Modification après publication** : les corrections restent invisibles des salariés jusqu'à ce qu'on clique à nouveau sur « Publier ». Les salariés voient la dernière version publiée. | Propriétaire (réponse DM-2) |
| D-010 | 2026-10-22 | **Renforts entre rayons** : tout salarié peut aider ponctuellement dans n'importe quel rayon (affectation d'un créneau à un autre rayon), sans restriction métier. Droits exacts des managers à préciser (voir L11). | Propriétaire (réponse DM-3) |
| D-011 | 2026-10-22 | **Changement de rayon sur une période** : un salarié peut être rattaché à un autre rayon pour une période fixe (date de début, date de fin), sans changer définitivement son rayon habituel. | Propriétaire |
| D-012 | 2026-10-22 | **Absences** : aucun motif médical n'est saisi ni stocké, pour personne. Deux catégories affichées séparément : **« Absent »** et **« Congés »** (vacances). L'action rapide « absence maladie » devient « Déclarer une absence ». | Propriétaire (réponse DS-1) |
| D-013 | 2026-10-22 | **Démarrage en alpha-test (environ 3 utilisateurs), périmètre MVP minimal.** Le terme « alpha » remplace « bêta ». Le plan de développement (L07) distingue le MVP des fonctionnalités suivantes. Les exigences de sécurité restent valables dès qu'une bêta utilise de vraies données. | Propriétaire |
| D-016 | 2026-10-22 | **Django** pour le backend Python (Django 5.2 LTS, proposition de l'Architecte, L01 v2). | Propriétaire |
| D-017 | 2026-10-22 | **Hébergement à 0 €** : Netlify Free (interface) + Render Free (API Django, Francfort) + Neon Free (PostgreSQL, Francfort) + GitHub Actions (sauvegardes, dépôt privé). Aucune carte bancaire enregistrée nulle part. Validé « par confiance », sous réserve du test des cookies à travers le proxy. | Propriétaire |
| D-018 | 2026-10-22 | **Temps de réveil** d'environ 1 min après 15 min d'inactivité : accepté pour l'alpha. | Propriétaire |
| D-019 | 2026-10-22 | **Pas d'e-mail** : les mots de passe oubliés sont réinitialisés par le SUPER_ADMIN dans l'application. | Propriétaire |
| D-020 | 2026-10-22 | **Fournisseurs américains avec serveurs en UE** (Netlify, Render, Neon, GitHub) : acceptés pour l'alpha. Avis juridique à demander avant tout usage réel élargi. | Propriétaire |
| D-021 | 2026-10-22 | **Données de l'alpha créées par le propriétaire lui-même** (données inventées). Prévoir : un jeu de données fictives modifiable, une procédure pas à pas, et la saisie via l'application ou en SQL (guide d'administration). | Propriétaire |
| D-022 | 2026-10-23 | **Alerte de modification à court terme** : quand on modifie les horaires d'un jour situé à moins de 7 jours (ex. modifier le mercredi alors qu'on est lundi), afficher un **avertissement non bloquant**. But : avertir, jamais empêcher. Libellé à reformuler ; délai probablement configurable (7 jours par défaut). Piste vérifiée par le Backend : pour les temps partiels, le Code du travail prévoit un délai de prévenance de 7 jours ouvrés à défaut d'accord (art. L3123-24, Légifrance). | Propriétaire |
| D-023 | 2026-10-24 | **Toutes les recommandations de L11 sont validées** (Q1 à Q20, S1 à S7), notamment : S1 code de sécurité (MFA) obligatoire pour tout compte qui a l'Édition ; Q17 « Voir en tant que… » reporté juste après l'alpha ; Q16 deux créneaux qui se touchent = une seule période ; Q19 alerte à 7 jours calendaires ; Q20 l'application vouvoie ; Q15 PostgreSQL installé en natif ; S7 identifiants neutres pour les testeurs. | Propriétaire |
| D-024 | 2026-10-24 | **Feu vert pour préparer la phase 0** (prototype technique, jeté ensuite). Les comptes sont créés par le propriétaire lui-même. Aucune mise en ligne sans son accord. | Propriétaire |
| D-025 | 2026-10-24 | **Phase 0 terminée et réussie** : 9 tests automatiques sur 10 (le n° 8 volontairement non configuré), `SameSite=Strict` constaté, réveil mesuré à 33 s, **RB-17 levé**. Prototype entièrement supprimé (Neon, Render, Netlify, secret). Détail : `revues/prototype-resultats.md`. | Orchestrateur, constaté par le propriétaire |
| D-014 | 2026-10-22 | **Publication par rayon** : chaque rayon a son propre planning hebdomadaire, publié par le manager de ce rayon quand il est prêt. | Propriétaire (réponse DM-1) |
| D-015 | 2026-10-22 | **Niveau de droit « lecture » / « édition »** à ajouter au modèle d'autorisations, en plus des rôles. Niveaux par personne et par rayon : Aucun / Lecture / Édition. **Le droit d'édition inclut la publication** (pas de niveau « Publication » séparé). **Seul le SUPER_ADMIN (le propriétaire, unique administrateur pour l'instant) attribue les droits.** Une autre personne recevra plus tard le droit d'édition. Hypothèse de travail pour les renforts, non contredite par le propriétaire : une personne qui a le droit d'édition sur un rayon peut y placer un salarié de n'importe quel rayon. | Propriétaire |
| D-026 | 2026-11-10 | **D-018 rouvert : l'ouverture rapide devient une exigence.** Un temps de réveil de 30 s ou plus reproduirait le défaut de l'ancien fichier Excel, et il n'y a pas d'heure fixe de consultation. Étude comparative des hébergeurs de l'API lancée (contraintes D-017 inchangées : 0 €, aucune carte bancaire) ; pistes notées dans L11 §F-1. | Propriétaire |
| D-027 | 2026-11-10 | **Suite de D-026 : on reste sur Render Free** (`rapports/etude-hebergement-api.md` : aucune alternative à 0 € sans carte bancaire). L'attente au réveil est **acceptée et sera expliquée clairement** au magasin lors de la présentation (environ 30 s pour la première personne après 15 min sans visite). En priorité : **affichage immédiat du dernier planning publié connu** (L11 §F-1). Le réveil automatique en journée par une fonction planifiée Netlify reste une option, à confirmer après lecture des conditions d'utilisation de Render. | Propriétaire |
| D-028 | 2026-11-23 | **Mot de passe oublié, précision de D-019 : réinitialisation manuelle, sur demande.** La personne (salarié, manager ou directeur) **demande** ; le SUPER_ADMIN, qui reste **le propriétaire seul**, réinitialise dans l'application. Aucune délégation au directeur pour l'instant : les directeurs et directrices de magasin ne sont pas des profils techniques, ce qui est réalisable par eux sera évalué **à l'usage**, pendant le test. **Plus tard** : récupération par e-mail (nécessite un fournisseur d'e-mails et une *outbox*, L01). | Propriétaire |
| D-029 | 2026-11-23 | **Transmission de la phrase de passe provisoire : SMS ou e-mail de préférence**, appel ou messagerie en dernier recours. Remplace la consigne « jamais par un canal enregistré » (L05 §4.8 bis) pour cette phrase-là. **Alpha** : le SUPER_ADMIN l'envoie **à la main** (son téléphone, sa boîte mail), 0 €, aucune donnée de contact stockée. **Plus tard** : le salarié **choisit son canal** ; il faudra alors stocker uniquement le contact choisi (donnée personnelle : L03, stratégie de protection, note d'information) et un envoi automatique (SMS payant, e-mail via un fournisseur, D-019). Raison du choix : la phrase est **à usage unique** (changement obligatoire à la première connexion, `must_change_password`) et **expire après 72 h** ; si quelqu'un l'utilise avant la personne, celle-ci ne peut plus se connecter et prévient le SUPER_ADMIN. Conservation : l'application ne garde jamais la phrase en clair (seulement son empreinte, jusqu'au changement) ; une copie restée dans un SMS ne sert plus à rien après usage ou expiration. | Propriétaire |
