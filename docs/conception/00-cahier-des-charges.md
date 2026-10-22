# RaynoxPlanning — Cahier des charges (source : propriétaire)

> Ce document reprend fidèlement les exigences transmises par le propriétaire le 2026-10-22. Il fait foi. Toute divergence entre ce document et un livrable doit être signalée à l'orchestrateur.

## 0. Mission générale

Concevoir puis, après validation, développer **RaynoxPlanning**, une application web responsive de gestion des plannings du personnel d'un supermarché.

Le projet doit être :
- moderne, ergonomique et facile à utiliser ;
- modulaire, maintenable et évolutif ;
- sécurisé dès sa conception ;
- compatible avec un hébergement **Netlify** ;
- fonctionnel sur ordinateur et navigateur mobile ;
- compréhensible et administrable par son propriétaire, qui apprend encore le développement backend (Python, SQL), et n'a jamais administré de backend en production.

Règle fondamentale : pas de code avant présentation et validation de l'architecture, du plan de développement et des décisions nécessitant validation. Vitesse de génération ≠ qualité.

## 1. Organisation multi-agents

- **Agent 0 — Orchestrateur / Chef de projet** : besoins métier, étapes, attribution, contrats d'interface front/back/BDD, dépendances, revues croisées, éviter les modifications contradictoires, centraliser les décisions et questions pour le propriétaire, valider l'intégration. Ne modifie pas arbitrairement les décisions des agents sans justification. Responsable de la cohérence.
- **Agent 1 — Architecte** : stack, organisation des dossiers, séparation front/back, contrats API, compatibilité Netlify, comparaison des BDD, anticipation des évolutions, limiter la complexité. À étudier : React + TypeScript + Vite, Tailwind CSS ou équivalent, Netlify Functions, PostgreSQL, Netlify Database, Supabase. Une autre stack peut être proposée si justifiée. Projet qui commence petit mais pourra être utilisé réellement par un magasin.
- **Agent 2 — Frontend / UI-UX** : interface principale du planning, hiérarchie visuelle, composants réutilisables, navigation, responsive, interactions, lisibilité des horaires, états de chargement/erreur/confirmation. Tous les éléments n'ont pas le même poids visuel. Priorité aux informations opérationnelles : **salarié, jour, horaire, affectation, heures travaillées, alertes**.
- **Agent 3 — Backend / API** : API, lectures/écritures, règles métier, calcul des durées et pauses, contrôle des droits côté serveur, brouillons, publication, validations, conflits de modifications simultanées. Aucune règle de sécurité ne dépend uniquement du frontend. Backend testable indépendamment de l'interface.
- **Agent 4 — Base de données** : schéma PostgreSQL, entités/relations, clés, contraintes, migrations, index, brouillons et versions publiées, sauvegardes/restauration, éviter pertes et incohérences. Entités initiales : utilisateurs, salariés, rayons, rôles et autorisations, contrats de travail, plannings, créneaux horaires, affectations temporaires, congés, absences, événements et notes, paramètres métier. Ne pas créer toutes les tables si des décisions métier restent ouvertes.
- **Agent 5 — Cybersécurité** (dès la conception) : analyse des menaces, risques liés aux données du personnel, stratégie d'authentification, séparation des rôles, autorisations sur chaque opération sensible, injections SQL, accès aux données d'autres rayons, sessions et cookies, secrets, variables d'environnement, données sensibles dans les logs, dépendances, politiques de sécurité BDD, sauvegarde/récupération, checklist avant déploiement. Peut signaler un **risque bloquant**. Un audit automatique n'est pas une garantie.
  - Exigences impératives :
    1. Aucun mot de passe en clair en base.
    2. Aucun secret de connexion dans le frontend.
    3. Aucun accès direct privilégié à PostgreSQL depuis le navigateur.
    4. Requêtes SQL paramétrées ou ORM correctement configuré.
    5. Autorisations vérifiées côté serveur.
    6. SUPER_ADMIN ne contourne pas les protections de l'infrastructure.
    7. Accès aux données personnelles limités aux besoins métier.
    8. Données fictives pendant les premiers développements.
    9. Sauvegardes restaurables et testées.
    10. Pas de production avec de vraies données RH sans validation sécurité.
  - Si Supabase : examiner la RLS. Si Netlify Database : examiner les mécanismes d'accès et la séparation fonctions serveur / navigateur.
- **Agent 6 — QA / Tests** : stratégie, tests unitaires et d'intégration, calculs horaires, règles de repos, permissions, publication, cas limites, mobile, régressions. Scénarios : deux créneaux le même jour ; manager modifiant le rayon d'un autre sans autorisation ; salarié consultant un planning non publié ; créneau déplacé après publication ; deux managers modifiant simultanément ; fin à 20 h et reprise à 6 h le lendemain ; duplication de semaine ; annulation Ctrl+Z. Tester les comportements réels, pas la présence des composants.
- **Agent 7 — Documentation / Accompagnement** : guide d'administration pédagogique.
  - A. Architecture : frontend, backend, où est la BDD, comment ils communiquent, API, variables d'environnement.
  - B. Backend : lancer localement, arrêter, logs, identifier une erreur, redémarrer, déployer, revenir à une version précédente.
  - C. PostgreSQL : accéder, consulter les tables, vérifier les données, migration, sauvegarde, restauration, vérifier la restauration.
  - D. Comptes : créer, désactiver, attribuer un rôle, réinitialiser un accès, récupérer l'accès administrateur.
  - E. Sécurité : protéger les identifiants, gérer les secrets, reconnaître une configuration dangereuse, réagir à une fuite, vérifier les droits, actions à ne jamais faire en production.
  - Format par procédure : objectif, prérequis, étapes, commandes (expliquées), résultat attendu, erreurs courantes, risques, retour arrière. Ne jamais demander de transmettre mots de passe, clés ou secrets.

## 2. Protocole de collaboration

- Périmètres clairs ; pas deux agents sur les mêmes fichiers simultanément ; un responsable principal + revue si besoin.
- Contrats à convenir avant développement dépendant : structures de données, endpoints, types TypeScript, validations, formats de dates/heures, conventions d'erreurs, authentification, autorisations.
- Revues croisées : architecte (cohérence technique), BDD (intégrité), cybersécurité (surfaces d'attaque), QA (comportements, cas limites), documentation (compréhensibilité pour le propriétaire).
- Rapport de fin de phase par agent : travail effectué, fichiers, décisions, tests, risques, questions non résolues. Synthèse unique de l'orchestrateur **sans masquer les désaccords**.

## 3. Fonctionnalités métier

### 3.1 Planning hebdomadaire (ordinateur)
Grille salariés en lignes × jours lundi→dimanche en colonnes ; numéro de semaine ISO ; année et dates ; navigation entre semaines ; créneaux ; couleurs des rayons ; alertes visuelles.
Par salarié : nom, rayon habituel, volume horaire contractuel, total heures planifiées, total pauses. Par jour : heures travaillées et pauses.

### 3.2 Modification des horaires
Modifier début/fin ; redimensionnement vertical ; déplacement et ajustement des blocs selon les interactions retenues ; plusieurs créneaux par jour ; journées coupées ; recalcul immédiat. Le temps entre deux créneaux n'est pas du temps travaillé. Ctrl+Z / Ctrl+Y + commandes visuelles annuler/rétablir.

### 3.3 Calculs horaires
Heures quotidiennes, hebdomadaires, comparaison au contrat, pauses. Règle initiale : **3 minutes de pause par heure travaillée, configurable**. Arrondi et décompte à clarifier.

### 3.4 Brouillons et publication
- **Sauvegarder** : enregistre, reste brouillon, ne publie pas.
- **Publier** : enregistre, publie la version, rend visible aux salariés concernés.
- Duplication d'une semaine. Comportement des modifications après publication à définir.

### 3.5 Rayons
Rayon habituel par salarié, affecté automatiquement au créneau créé ; modifiable par plage horaire sans changer le rayon habituel ; couleur configurable par rayon. Droits des affectations inter-rayons à clarifier.

### 3.6 Rôles et permissions
- **Salarié** : consulte les plannings publiés de son rayon ; ne modifie pas.
- **Manager** : gère les plannings de son rayon ; brouillons ; sauvegarde et publie les plannings autorisés.
- **SUPER_ADMIN** (compte personnel du propriétaire) : tous droits fonctionnels — tous rayons, comptes, paramètres, plannings, outils d'administration, diagnostics autorisés. Fonction **« Voir en tant que… »** : lecture seule, sans usurpation réelle de session, mode aperçu clairement affiché, retour immédiat, réservé au super-admin, contrôlé côté serveur.

### 3.7 Congés et absences
Affichage des congés dans le planning ; vue mensuelle ; navigation mois/années ; personnes absentes ; action rapide « absence maladie » réservée aux responsables autorisés. Informations personnelles au strict nécessaire.

### 3.8 Jours fériés et notes
Jours fériés identifiés. Notes sur journées/événements : survol sur ordinateur, bulle au toucher sur téléphone.

### 3.9 Alertes horaires
Repos quotidien de référence de **11 h consécutives** entre deux périodes de travail, y compris entre deux semaines. Alertes visuelles, non bloquantes. Exceptions et règles configurables et à valider.

### 3.10 Responsive
Une seule application web. Ordinateur : vue hebdomadaire. Téléphone : vue journalière. Même backend, mêmes données, mêmes autorisations. Pas d'application native.

## 4. Fonctionnalités différées (ne pas développer maintenant)
Historique détaillé des modifications ; modèles de journées ; contrôles horaires supplémentaires ; charge de travail selon livraisons ; import Excel ; apps natives ; notifications push ; hiérarchie avancée des droits par échelon. **Exports PDF et Excel** : à anticiper dans l'architecture, sans développement immédiat.

## 5. Sécurité et confidentialité
Authentification sécurisée ; rôles ; contrôle d'accès par rayon ; protection des API ; données en transit ; secrets ; sauvegardes ; traçabilité technique des événements sensibles ; moindre privilège des composants techniques ; séparation dev/prod ; RGPD et durées de conservation. SUPER_ADMIN fonctionnel ≠ accès administrateur technique à la base pour tous les composants. Cybersécurité + BDD produisent conjointement une stratégie de protection des données.

## 6. Livrables de la phase initiale
1. Architecture globale + schéma des interactions frontend / backend / authentification / PostgreSQL.
2. Comparaison Netlify Database / Supabase (forfait gratuit, limitations, sécurité).
3. Schéma relationnel (tables principales et relations).
4. Matrice des autorisations par rôle et par opération.
5. Analyse initiale des risques de sécurité et mesures préventives.
6. Structure du dépôt Git adaptée au multi-agents.
7. Plan de développement par phases (dépendances, critères de validation).
8. Première proposition UI/UX centrée sur la lisibilité du planning.
9. Plan de tests (autorisations et règles horaires notamment).
10. Plan de formation du super-administrateur (backend, PostgreSQL, sauvegardes, déploiements).
11. Liste des décisions métier et techniques ouvertes.

Pour chaque livrable : agent responsable et agents relecteurs.

## 7. Règles finales
Pas de développement avant validation ; ne pas supposer que le propriétaire maîtrise l'administration backend ; rien en production sans autorisation explicite ; pas de vraies données de salariés ; jamais de secrets dans le code ou les rapports ; pas de fonctionnalité « terminée » sans vérification ; ne pas présenter une simulation comme une exécution parallèle ; signaler les désaccords ; expliquer simplement ; architecture simple, sûre, évolutive.

## 8. RÈGLE CRITIQUE — AUCUN SECRET EXPOSÉ

Interdiction absolue d'exposer des clés API, tokens privilégiés, mots de passe ou identifiants de base de données en clair dans le frontend ou dans un dépôt Git. S'applique à tous les agents.

1. Aucun secret dans le frontend (React, TypeScript, HTML, JS envoyé au navigateur).
2. Secrets en variables d'environnement côté serveur ou gestionnaire de secrets. **Jamais de secret dans une variable préfixée `VITE_`** (intégrée au bundle navigateur).
3. `.env`, `.env.local` et fichiers de secrets dans `.gitignore` ; `.env.example` avec valeurs fictives uniquement ; vérifier l'historique Git ; détecteur de secrets avant chaque déploiement.
4. Opérations sensibles : authentification et autorisation vérifiées côté serveur. Une URL difficile à deviner n'est pas une protection.
5. Jamais d'identifiants PostgreSQL ni de clé administrateur au navigateur ; comptes techniques à privilèges minimaux.
6. Mots de passe jamais en clair ; solution d'authentification éprouvée.
7. Jamais de secrets dans les logs, erreurs, captures ou rapports d'agents.
8. Revue sécurité obligatoire avant chaque déploiement (secrets, autorisations, dépendances, configurations publiques).
9. Exposition accidentelle : arrêter le déploiement, révoquer, régénérer, vérifier les accès compromis. Supprimer du code ne suffit pas si déjà publié.
10. Mots de passe faibles uniquement en local isolé avec données fictives.

Responsabilités : Backend implémente les contrôles et protège les secrets ; BDD limite les privilèges et sécurise les connexions ; Frontend vérifie l'absence de secrets dans le bundle ; Cybersécurité audite les trois ; QA teste les accès non autorisés ; Orchestrateur bloque toute livraison exposant un secret. Rien n'est « prêt pour la production » sans ces vérifications.
