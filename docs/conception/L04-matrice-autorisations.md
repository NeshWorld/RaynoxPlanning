# L04 — Matrice des autorisations

| Champ | Valeur |
|---|---|
| Responsable | Agent 5 — Cybersécurité |
| Relecteurs | Backend (Agent 3), BDD (Agent 4), QA (Agent 6) |
| Version | 1.2 — étape 4 (2026-10-23) : codes des écritures sans droit (§4.1, Q-QA-3), AA-06 / AA-08 réécrits (pas de route « contrat »), C2 précisée (rien des autres rayons pour Lecture), tests de l'aperçu renumérotés AV-13 à AV-15, durée de l'aperçu fixée à 30 min. Version 1.1 : étape 3 (aperçu stocké dans la session, C10, Q-09, AT-07 à AT-09). Version 1 : étape 2a (2026-10-22) |
| Décisions intégrées | D-009, D-010, D-011, D-012, D-013, D-014, D-015 (voir `00-cadrage.md` §6) ; stack **proposée** de L01 v2 (Django + Django Ninja derrière un proxy Netlify signé), non encore validée |
| Statut | Proposition. Les cases marquées **[Décision à prendre par le propriétaire]** ou **[Hypothèse]** sont à confirmer. |

> **Ce que contient ce document.** Pour chaque opération de l'application : qui a le droit de la faire. C'est la **référence** que le Backend implémente dans une fonction centrale (§5) et que QA teste (§6). Si l'interface, l'API ou la base de données contredisent cette matrice, c'est un défaut à corriger, ou une décision à remonter à l'orchestrateur.
>
> **Règle d'or.** Toutes ces règles sont appliquées **par le serveur**. L'interface peut cacher un bouton par confort, mais cacher un bouton ne protège rien.

---

## 1. Le modèle de droits (D-015) expliqué simplement

### 1.1 Trois niveaux, par personne et par rayon

Pour chaque **utilisateur** (personne qui se connecte) et chaque **rayon**, le SUPER_ADMIN choisit un niveau :

| Niveau | Ce que ça veut dire |
|---|---|
| **Aucun** (par défaut) | L'utilisateur ne voit pas le planning de ce rayon. Il peut quand même voir **ses propres** créneaux s'il travaille dans ce rayon (renfort), une fois publiés (voir « salarié concerné »). |
| **Lecture** | L'utilisateur voit la **dernière version publiée** du planning de ce rayon. Il ne voit pas le brouillon et ne modifie rien. |
| **Édition** | L'utilisateur voit le **brouillon** et la version publiée, modifie le brouillon, sauvegarde et **publie** (l'édition inclut la publication, D-015). |

Il existe en plus **un rôle global** :

| Rôle global | Ce que ça veut dire |
|---|---|
| **SUPER_ADMIN** | Le propriétaire, **unique**. Il a tous les droits fonctionnels sur tous les rayons. Lui seul attribue les droits, crée les comptes et modifie les paramètres. Il reste soumis aux mêmes contrôles techniques (journalisation, réauthentification, lecture seule en aperçu). Il **ne contourne pas** l'infrastructure (exigence n° 6 du cahier des charges). |

### 1.2 Les « profils types »

Les rôles « Salarié » et « Manager » du cahier des charges deviennent des **modèles** proposés au SUPER_ADMIN quand il crée un compte. Il peut ensuite les ajuster rayon par rayon.

| Profil type | Droits proposés par défaut |
|---|---|
| Salarié | **Lecture** sur son rayon habituel, **Aucun** ailleurs |
| Manager d'un rayon | **Édition** sur ce rayon, **Aucun** (ou Lecture, au choix) ailleurs |
| Responsable de plusieurs rayons | **Édition** sur chacun de ces rayons |

**[Recommandation]** Le serveur ne déduit **aucun** droit implicite du rayon habituel. Les droits sur les rayons sont toujours **explicites**, enregistrés en base et attribués par le SUPER_ADMIN. Seule exception : le **salarié concerné**, qui voit toujours ses propres créneaux publiés (§1.3). Pourquoi ? Un droit implicite (« tu es rattaché à la boucherie, donc tu la vois ») change sans que personne ne le décide quand le rayon habituel change, et ce genre de changement silencieux est difficile à auditer.

### 1.3 La notion de « salarié concerné »

Un utilisateur **lié à une fiche salarié** est le « salarié concerné » pour tout ce qui porte sur **sa** fiche : ses créneaux, ses absences et congés, son contrat, ses totaux d'heures. Ce droit ne dépend pas des niveaux par rayon. Il ne donne accès **qu'aux versions publiées**, conformément à D-009 : un salarié ne voit jamais un brouillon, même s'il le concerne.

### 1.4 Le mode aperçu « Voir en tant que… »

C'est le SUPER_ADMIN qui regarde l'application **avec les droits de lecture** d'un utilisateur cible. La session reste celle du SUPER_ADMIN. Le serveur calcule les lectures comme si c'était la cible et **refuse toute écriture** (voir L05, T-05).

**v1.1 (étape 3)** : l'aperçu est un **état stocké dans la session serveur** du SUPER_ADMIN, démarré par `POST /api/v1/admin/preview` et terminé par `DELETE` ou après 30 min (`contrats-api.md` §3.10). Ce n'est pas un paramètre ajouté à chaque requête. Validé par Cyber : `strategie-protection-donnees.md` §11 bis.1.

### 1.5 À qui appartient une ressource (rattachement à un rayon)

Pour savoir quel niveau de droit s'applique, chaque ressource est rattachée à un rayon :

| Ressource | Rayon qui détermine le droit |
|---|---|
| Planning (semaine × rayon, D-014) | Le rayon du planning |
| Créneau | Le rayon d'**affectation** du créneau, c'est-à-dire le planning qui le contient, et non le rayon habituel du salarié |
| Note de journée ou d'événement | Le rayon du planning qui la contient (**[Hypothèse]** : les notes appartiennent au planning d'un rayon) |
| Absence, congé, contrat, fiche salarié | Le rayon **de rattachement en vigueur** du salarié à la date concernée : son rayon habituel, ou le rayon de la période fixe de D-011 |
| Paramètres, rayons, comptes, droits, journal d'audit | Aucun rayon : ressources **globales**, réservées au SUPER_ADMIN (sauf lecture des paramètres, §3.7) |

---

## 2. Légende de la matrice

| Code | Signification |
|---|---|
| **Oui** | Autorisé |
| **Non** | Refusé (code HTTP selon §4) |
| **Cond. (Cx)** | Autorisé si la condition Cx du §3.10 est remplie |
| **Lect.** | Autorisé en lecture seulement (pour une ligne qui regroupe lecture et écriture) |
| — | Sans objet |

Colonnes, toujours **pour le rayon R** auquel la ressource est rattachée (§1.5) :

| Colonne | Qui |
|---|---|
| **SA** | SUPER_ADMIN (hors mode aperçu) |
| **Éd(R)** | Utilisateur avec **Édition** sur R |
| **Lec(R)** | Utilisateur avec **Lecture** sur R |
| **Auc(R)** | Utilisateur sans droit sur R |
| **Conc.** | Salarié concerné (la ressource porte sur sa propre fiche), quel que soit son niveau sur R |
| **Aperçu** | SUPER_ADMIN en mode « Voir en tant que… » |

Quand un utilisateur appartient à plusieurs colonnes, par exemple Lec(R) **et** salarié concerné, ses droits **s'additionnent**. Le mode aperçu est l'exception : il **retire** toute écriture.

---

## 3. Matrice opération × niveau de droit

### 3.1 Planning (semaine × rayon)

| # | Opération | SA | Éd(R) | Lec(R) | Auc(R) | Conc. | Aperçu |
|---|---|---|---|---|---|---|---|
| P-01 | Voir la **liste des rayons** (nom, couleur) | Oui | Oui | Oui | Oui | Oui | Oui |
| P-02 | Voir le **planning publié** de R (tous les salariés du rayon) | Oui | Oui | Oui | Non | Cond. (C1) | Cond. (C9) |
| P-03 | Voir le **brouillon** de R | Oui | Oui | Non | Non | Non | Cond. (C9) |
| P-04 | Savoir qu'un brouillon de R contient des **modifications non publiées** (indicateur) | Oui | Oui | Non | Non | Non | Cond. (C9) |
| P-05 | **Sauvegarder** le brouillon de R | Oui | Oui | Non | Non | Non | Non |
| P-06 | **Publier** le planning de R (D-014, D-015) | Oui (C6) | Oui (C6) | Non | Non | Non | Non |
| P-07 | **Dupliquer** une semaine de R vers une autre semaine de R | Oui (C7) | Oui (C7) | Non | Non | Non | Non |
| P-08 | Dupliquer une semaine de R vers **un autre rayon** R2 | Non (hors MVP) | Non | Non | Non | Non | Non |
| P-09 | Voir les **totaux et alertes** (heures, pauses, repos de 11 h) de la version publiée de R | Oui | Oui | Cond. (C2) | Non | Cond. (C2) | Cond. (C9) |
| P-10 | Voir les totaux et alertes du **brouillon** de R | Oui | Oui | Non | Non | Non | Cond. (C9) |
| P-11 | Voir l'**historique des publications** de R (qui, quand, quelle version) | Oui | Oui | Non | Non | Non | Cond. (C9) |

### 3.2 Créneaux (dans le brouillon du rayon d'affectation R)

| # | Opération | SA | Éd(R) | Lec(R) | Auc(R) | Conc. | Aperçu |
|---|---|---|---|---|---|---|---|
| S-01 | **Créer** un créneau dans R pour un salarié **dont le rayon de rattachement est R** | Oui (C3) | Oui (C3) | Non | Non | Non | Non |
| S-02 | **Placer un renfort** : créer un créneau dans R pour un salarié d'un **autre** rayon (D-010, D-015) | Oui (C3) | Oui (C3, C4) | Non | Non | Non | Non |
| S-03 | **Modifier** un créneau de R (début, fin, salarié) | Oui (C3) | Oui (C3) | Non | Non | Non | Non |
| S-04 | **Changer le rayon d'affectation** d'un créneau, de R vers R2 | Oui (C3) | Cond. (C5) | Non | Non | Non | Non |
| S-05 | **Supprimer** un créneau de R | Oui | Oui | Non | Non | Non | Non |
| S-06 | Voir un créneau **publié** de R | Oui | Oui | Oui | Non | Oui (le sien) | Cond. (C9) |
| S-07 | Voir les **autres créneaux** d'un salarié placé en renfort dans R, c'est-à-dire ses créneaux dans d'autres rayons (pour éviter les doubles affectations) | Oui | Cond. (C4) | Non | Non | Oui (les siens) | Cond. (C9) |
| S-08 | Annuler / rétablir (Ctrl+Z / Ctrl+Y) | — | — | — | — | — | — |

S-08 n'est pas une opération serveur. L'annulation agit dans le navigateur ; ce qui compte, c'est la **sauvegarde** suivante (S-01 à S-05 et P-05), qui reste contrôlée.

### 3.3 Absences et congés (D-012 : aucun motif médical)

Une absence n'a que trois informations : une **catégorie** (« Absent » ou « Congés »), des **dates** (et éventuellement des demi-journées, à décider par la BDD) et l'**auteur**. Aucun motif, **aucun champ de texte libre** (L05, T-04).

| # | Opération | SA | Éd(R) | Lec(R) | Auc(R) | Conc. | Aperçu |
|---|---|---|---|---|---|---|---|
| A-01 | **Déclarer une absence** (« Absent ») pour un salarié rattaché à R | Oui | Oui | Non | Non | Non (C8) | Non |
| A-02 | **Saisir des congés** pour un salarié rattaché à R | Oui | Oui | Non | Non | Non (C8) | Non |
| A-03 | Modifier ou supprimer une absence ou des congés d'un salarié rattaché à R | Oui | Oui | Non | Non | Non | Non |
| A-04 | Voir les absences et congés (catégorie et dates) des salariés rattachés à R | Oui | Oui | Cond. (C10) | Non | Oui (les siens) | Cond. (C9) |
| A-05 | Voir qu'un salarié placé en **renfort** dans R est absent ou en congé à la date du créneau | Oui | Oui | Cond. (C10) | Non | — | Cond. (C9) |
| A-06 | Vue mensuelle des absences de R | Oui | Oui | Cond. (C10) | Non | Oui (les siennes) | Cond. (C9) |

### 3.4 Salariés et contrats

| # | Opération | SA | Éd(R) | Lec(R) | Auc(R) | Conc. | Aperçu |
|---|---|---|---|---|---|---|---|
| E-01 | Voir **l'identité minimale** (nom affiché, rayon habituel) des salariés rattachés à R | Oui | Oui | Oui | Non | Oui (la sienne) | Cond. (C9) |
| E-02 | Chercher un salarié **de n'importe quel rayon** pour placer un renfort (identité minimale seulement) | Oui | Oui (C4) | Non | Non | — | Non (lecture inutile en aperçu) |
| E-03 | **Créer**, modifier ou désactiver une fiche salarié | Oui | Non | Non | Non | Non | Non |
| E-04 | **Rattacher un salarié à un autre rayon pour une période fixe** (D-011) | Oui | Non **[Décision à prendre par le propriétaire]** | Non | Non | Non | Non |
| E-05 | Voir le **contrat** (volume horaire) d'un salarié rattaché à R | Oui | Oui | Non | Non | Oui (le sien) | Cond. (C9) |
| E-06 | Voir le contrat d'un salarié **placé en renfort** dans R | Oui | Non **[Recommandation]** (C4) | Non | Non | — | Non |
| E-07 | **Modifier** un contrat | Oui (réauth.) | Non | Non | Non | Non | Non |
| E-08 | Anonymiser ou supprimer un salarié (RGPD, après son départ) | Oui (réauth.) | Non | Non | Non | Non | Non |
| E-09 | Exporter toutes les données d'un salarié (droit d'accès RGPD) | Oui (réauth.) | Non | Non | Non | **[Décision à prendre par le propriétaire]** : en libre-service ou sur demande | Non |

### 3.5 Notes (journée ou événement d'un planning)

| # | Opération | SA | Éd(R) | Lec(R) | Auc(R) | Conc. | Aperçu |
|---|---|---|---|---|---|---|---|
| N-01 | Créer, modifier ou supprimer une note dans le brouillon de R | Oui | Oui | Non | Non | Non | Non |
| N-02 | Voir les notes de la **version publiée** de R | Oui | Oui | Oui | Non | Cond. (C1) | Cond. (C9) |
| N-03 | Voir les notes du **brouillon** de R | Oui | Oui | Non | Non | Non | Cond. (C9) |
| N-04 | Note attachée à **une personne** (« note sur un salarié ») | Non : **hors MVP** **[Recommandation]**, à réétudier avec Cyber (risque de commentaires excessifs) | | | | | |

Les notes sont en texte brut, de longueur limitée, et ne doivent jamais contenir d'information médicale (L05, T-04 et T-11).

### 3.6 Comptes, droits et sessions

| # | Opération | SA | Éd(R) | Lec(R) | Auc(R) | Conc. (soi-même) | Aperçu |
|---|---|---|---|---|---|---|---|
| U-01 | **Créer** un compte utilisateur, éventuellement lié à une fiche salarié | Oui | Non | Non | Non | — | Non |
| U-02 | **Désactiver** ou réactiver un compte (révoque toutes ses sessions) | Oui (C11) | Non | Non | Non | Non | Non |
| U-03 | **Attribuer ou modifier un niveau de droit** (Aucun / Lecture / Édition) sur un rayon | Oui (réauth., C12) | Non | Non | Non | Non | Non |
| U-04 | Attribuer ou retirer le rôle **SUPER_ADMIN** | Non par l'API : procédure hors application seulement (L05 §4.9) | Non | Non | Non | Non | Non |
| U-05 | Voir **qui a accès à quoi** (tableau récapitulatif des droits) | Oui | Non | Non | Non | Oui (ses propres droits) | Non |
| U-06 | **Réinitialiser le mot de passe** d'un utilisateur (mot de passe temporaire à usage unique) | Oui (réauth., C11) | Non **[Décision DS-5]** | Non | Non | — | Non |
| U-07 | Réinitialiser le **MFA** d'un utilisateur | Oui (réauth., C11) | Non | Non | Non | — | Non |
| U-08 | Changer **son propre** mot de passe, gérer **son propre** MFA | Oui | Oui | Oui | Oui | Oui | Non |
| U-09 | Voir et révoquer **ses propres** sessions | Oui | Oui | Oui | Oui | Oui | Non |
| U-10 | Révoquer les sessions d'un **autre** utilisateur | Oui | Non | Non | Non | — | Non |
| U-11 | **Démarrer** « Voir en tant que… » | Oui (C9) | Non | Non | Non | Non | — |
| U-12 | **Quitter** l'aperçu | — | — | — | — | — | Oui (toujours) |
| U-13 | Créer son propre compte (inscription publique) | **Non pour tout le monde** : inscription publique désactivée | | | | | |

### 3.7 Paramètres et référentiels

| # | Opération | SA | Éd(R) | Lec(R) | Auc(R) | Conc. | Aperçu |
|---|---|---|---|---|---|---|---|
| C-01 | Lire les paramètres métier utiles à l'affichage (règle de pause, repos de 11 h, jours fériés, couleurs) | Oui | Oui | Oui | Oui | Oui | Oui |
| C-02 | Modifier les paramètres métier | Oui (réauth.) | Non | Non | Non | Non | Non |
| C-03 | Créer, renommer, désactiver un **rayon** ; changer sa couleur | Oui | Non | Non | Non | Non | Non |
| C-04 | Gérer les jours fériés | Oui | Non | Non | Non | Non | Non |
| C-05 | Accéder aux **diagnostics** de l'application (état de santé de l'API, version) | Oui (sans données personnelles) | Non | Non | Non | Non | Non |

### 3.8 Journal d'audit

| # | Opération | SA | Éd(R) | Lec(R) | Auc(R) | Conc. | Aperçu |
|---|---|---|---|---|---|---|---|
| J-01 | Consulter le journal d'audit complet | Oui | Non | Non | Non | Non | Non |
| J-02 | Consulter **son propre** historique de connexions | Oui | Oui | Oui | Oui | Oui | Non |
| J-03 | Modifier ou supprimer une entrée du journal | **Non pour tout le monde**, y compris SA. La purge automatique à expiration (L05 §6.3) est faite par un mécanisme technique, pas par l'API | | | | | |

### 3.9 Exports (fonctionnalité future, à anticiper)

| # | Opération | SA | Éd(R) | Lec(R) | Auc(R) | Conc. | Aperçu |
|---|---|---|---|---|---|---|---|
| X-01 | Exporter (PDF ou Excel) le planning **publié** de R | Oui | Oui | Cond. (C13) | Non | Oui (son planning personnel) | Non |
| X-02 | Exporter le **brouillon** de R | Oui | Oui | Non | Non | Non | Non |
| X-03 | Exporter les **contrats** ou les totaux comparés au contrat | Oui (réauth.) | Cond. (salariés rattachés à R) | Non | Non | Oui (les siens) | Non |
| X-04 | Exporter les absences | Oui (réauth.) | Cond. (salariés rattachés à R) | Non | Non | Oui (les siennes) | Non |

Chaque export est journalisé (L05 §6). Un export n'ajoute aucune donnée que l'utilisateur ne pourrait pas déjà voir à l'écran.

### 3.10 Conditions

| Code | Condition |
|---|---|
| **C1** | Le salarié concerné voit **ses propres créneaux** publiés dans R, même sans droit sur R, par exemple quand il est en renfort. **[Recommandation]** Il ne voit **pas** les créneaux de ses collègues de R s'il n'a pas Lecture sur R. Il voit les notes publiées **des journées où il travaille dans R** (**[Décision à prendre par le propriétaire]** : oui ou non). |
| **C2** | Avec Lecture seulement, l'utilisateur voit les heures planifiées de chacun **dans R** (somme visible dans la grille), mais **pas** la comparaison au volume contractuel des collègues (le contrat est une donnée S3). Le salarié concerné voit **ses propres** totaux et sa comparaison au contrat. (v1.2) Avec Lecture seulement, l'utilisateur **ne reçoit pas** les créneaux des collègues dans **d'autres** rayons (S-07 : Non), même publiés et anonymisés en « autre rayon », ni les **alertes** qui portent sur les collègues (repos, chevauchement entre rayons, écart au contrat) : ce sont des informations de gestion, qui révéleraient indirectement leurs horaires ailleurs. Il reçoit ses **propres** alertes. |
| **C3** | Le salarié visé est **actif** (fiche non désactivée) à la date du créneau, et les valeurs envoyées sont valides (fin après début, semaine existante, etc.). L'écriture vise le **brouillon** et précise la **version** lue (verrouillage optimiste ; conflit → 409, L05 T-17). |
| **C4** | **Renfort (D-010, D-015, hypothèse de travail)** : avec Édition sur R, on peut placer **n'importe quel salarié actif** de n'importe quel rayon. Pour cela on voit seulement : son identité minimale (E-02) ; **ses créneaux publiés dans les autres rayons**, qu'on peut afficher comme « Occupé (autre rayon) » avec les horaires ; le fait qu'il soit « Absent » ou « Congés » ces jours-là ; les alertes de repos calculées par le serveur. On ne voit **pas** son contrat, ni les brouillons des autres rayons, ni ses notes. |
| **C5** | Déplacer un créneau de R vers R2 retire un créneau du planning de R et en ajoute un à celui de R2 : il faut **Édition sur R et sur R2**. Sinon, il faut supprimer le créneau dans R ; c'est l'éditeur de R2 qui place le renfort. |
| **C6** | La publication porte sur **la dernière version sauvegardée** du brouillon, avec numéro de version (409 si un autre éditeur a sauvegardé entre-temps). Elle est **idempotente** : un double clic ne crée pas deux publications. Elle est journalisée. Les salariés ne voient le changement qu'après cette action (D-009). |
| **C7** | Source et destination dans le **même rayon** R. La destination est un **brouillon** : dupliquer ne publie jamais. Les créneaux de salariés désactivés ne sont pas copiés ; les renforts copiés sont revérifiés (C3). |
| **C8** | Dans le MVP, un salarié **ne déclare pas** lui-même ses absences ni ses congés (cahier des charges §3.7 : action réservée aux responsables autorisés). Une demande de congés en libre-service est une évolution future, à repasser en revue Cyber. |
| **C9** | **Aperçu** (état stocké dans la session serveur du SUPER_ADMIN, v1.1) : réservé au SUPER_ADMIN ; refusé si un aperçu est déjà actif ; effacé à toute nouvelle connexion ou réauthentification ; la cible est un utilisateur **actif**, **différent** de lui-même et **non SUPER_ADMIN**. Le serveur répond **exactement** ce que la cible recevrait : mêmes droits, publié seulement si la cible n'a pas Édition, mêmes champs masqués. Toute écriture, y compris sur le propre compte du SUPER_ADMIN, est refusée (`403 PREVIEW_READ_ONLY`). L'aperçu expire au bout de 30 min (**[Recommandation]**). Début et fin sont journalisés. |
| **C10** | (v1.1, confirmée par Cyber à l'étape 3) Avec Lecture sur R, l'utilisateur voit la **catégorie** (« Absent » ou « Congés ») et les dates des absences des salariés rattachés à R, **pour les semaines dont au moins une version a été publiée**, **dès leur enregistrement**, y compris quand l'absence a été ajoutée après la dernière publication (l'absence est un fait non versionné : D-009 ne vise que les créneaux). Il ne voit ni l'auteur de la saisie, ni les absences des semaines jamais publiées. **[Décision à prendre par le propriétaire]** s'il préfère l'inverse (voir `strategie-protection-donnees.md` §11 bis.2). |
| **C11** | Le SUPER_ADMIN ne peut **ni se désactiver lui-même, ni réinitialiser son propre MFA par l'application** : cela éviterait de se retrouver enfermé dehors. La récupération de son propre compte passe par la procédure « break-glass » (L05 §4.9). |
| **C12** | Toute modification de droit **révoque ou rafraîchit immédiatement** les droits de l'utilisateur visé : ils sont relus en base à chaque requête (L05, T-06). Elle est journalisée avec l'ancienne et la nouvelle valeur. |
| **C13** | Export du planning publié avec Lecture : **[Décision à prendre par le propriétaire]**. Recommandation : Non dans un premier temps, car la consultation à l'écran suffit et un fichier exporté échappe à tout contrôle. |

---

## 4. Décisions transverses

### 4.1 Ressource hors périmètre : 403 ou 404 ?

**Rappel des codes HTTP** (réponses standard d'une API) : **401** = « tu n'es pas connecté » ; **403** = « je sais qui tu es, et tu n'as pas le droit » ; **404** = « cette ressource n'existe pas » (ou, ici, « elle n'existe pas pour toi »).

**Décision de l'Agent 5 [Recommandation, à valider par l'orchestrateur] : la règle « peut-il la voir ? ».**

| Cas | Code | Exemple |
|---|---|---|
| Pas de session valide | **401** | Cookie absent ou expiré |
| L'utilisateur **peut voir** la ressource mais n'a pas le droit de faire **cette action** dessus | **403** | Lecture sur R qui tente de modifier un créneau publié de R ; écriture en mode aperçu (`PREVIEW_READ_ONLY`) |
| L'utilisateur demande une **collection d'un rayon** sans droit dessus. Le rayon lui-même n'est pas secret : la liste des rayons est visible de tous (P-01). | **403** | Salarié qui ouvre le planning de la boucherie : « Vous n'avez pas accès au planning de ce rayon » (message déjà prévu par L08) |
| L'utilisateur désigne **un objet précis par son identifiant** (créneau, salarié, contrat, absence, note, compte) **qu'il n'a pas le droit de voir** | **404** | `PATCH /api/v1/notes/{id}` ou `DELETE /api/v1/absences/{id}` d'un rayon sans droit ; salarié non visible dans `POST /api/v1/absences` |
| L'objet n'existe pas du tout | **404** | Identifiant inventé |
| Opération réservée au SUPER_ADMIN, demandée par un autre utilisateur (gestion des comptes, droits, paramètres, audit) | **403** | La **liste** des routes d'administration n'est pas un secret ; ce qui est protégé, c'est leur usage |

**v1.2 (étape 4, question QA Q-QA-3) — écritures sur un rayon sans le droit d'Édition** :

| Cas | Code | Exemples (`contrats-api.md`) |
|---|---|---|
| **Écriture sur la collection d'un rayon** (sauvegarde du brouillon, publication, création d'une note) avec **Lecture** sur ce rayon | **403 `FORBIDDEN`** | Lec(R1) → `POST …/departments/R1/weeks/…/draft/save` |
| Même écriture **sans aucun droit** sur ce rayon | **403 `FORBIDDEN_DEPARTMENT`** | E1 (Édition R1 seulement) → `POST …/departments/R2/weeks/…/publications` |
| Transfert d'un créneau de R1 vers R2 sans Édition sur R2 (C5) | **403 `FORBIDDEN_DEPARTMENT`** (sur R2) | `draft/save` de R1 contenant une opération `transfer` vers R2 |
| Écriture sur un **objet précis** non visible (identifiant dans l'URL ou dans le corps) | **404 `NOT_FOUND`** | `PATCH /notes/{id}` d'une note de R2 ; `employeeId` d'un salarié non visible dans `POST /absences` |
| Écriture sur un objet **visible** sans le droit d'action | **403 `FORBIDDEN`** | Lec(R1) → `DELETE /absences/{id}` d'une absence de R1 qu'il voit |

Dans tous les cas, l'écriture n'a **aucun effet** en base, le corps de réponse est celui du catalogue (`contrats-api.md` §1.6) et le refus est journalisé.

**Pourquoi cette règle :**

1. **Ne rien révéler.** Pour un objet précis, répondre 403 confirmerait à un attaquant qui essaie des identifiants (IDOR, L05 T-02) que l'objet **existe**. Avec 404, un objet interdit et un objet inexistant sont **indiscernables**. C'est la pratique recommandée pour les objets dont l'existence même est une information.
2. **Rester compréhensible.** Pour un rayon, son existence est publique dans l'application : un 404 serait trompeur pour l'utilisateur (« ce rayon n'existe pas » alors qu'il le voit dans la liste) et compliquerait le support. Le 403 permet un message clair.
3. **Simple à appliquer.** Le Backend charge l'objet **avec la condition de visibilité dans la même requête SQL** (L05 T-02). Si rien ne revient, c'est 404, sans branche supplémentaire. Ensuite seulement, il vérifie le droit d'**action** : en cas de refus, c'est 403.
4. **Indiscernable aussi dans le détail.** La réponse 404 « interdit » et la réponse 404 « inexistant » ont **le même corps** (`{"error":{"code":"NOT_FOUND",...}}`), le même code d'erreur et, autant que possible, le même temps de réponse.
5. **Mais tracé.** Côté serveur, le journal distingue les deux cas (`NOT_FOUND` vs `NOT_VISIBLE`), ce qui permet de **détecter** une suite de tentatives (L05 §6).

### 4.2 Cookie de session : SameSite `Lax` ou `Strict` ?

**Rappel.** L'attribut `SameSite` d'un cookie indique au navigateur s'il doit joindre ce cookie aux requêtes **venant d'un autre site**. `Strict` : jamais. `Lax` : seulement lors d'une navigation de premier niveau en `GET` (par exemple un clic sur un lien). Il protège contre le **CSRF** (requête forcée depuis un site piégé, L05 T-10).

**Décision de l'Agent 5 [Recommandation, à valider par l'orchestrateur] : `SameSite=Strict`, en plus (et non à la place) d'une protection CSRF par jeton et d'une vérification de l'origine.**

Cookie de session exigé : `__Host-` (préfixe), `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, sans attribut `Domain`. Si le framework retenu impose un nom de cookie sans le préfixe `__Host-`, c'est acceptable à condition de garder tous les autres attributs, et l'écart doit être documenté.

**Pourquoi `Strict` est possible sans gêne ici :**

1. **Application d'une seule page (SPA) servie par la même origine que l'API** (L01 : le navigateur appelle `https://<site>.netlify.app/api/…`, sans CORS). Les appels de l'API partent **de la page elle-même**, donc du même site : le cookie est toujours envoyé.
2. **Le seul inconvénient connu de `Strict`** est le suivant : quand on arrive depuis un autre site (lien dans un e-mail ou un SMS), la **première** requête de navigation part sans cookie. Pour une SPA, cette première requête ne charge que le HTML et le JavaScript **statiques**, qui ne dépendent pas de la session. Les appels d'API qui suivent sont de même site et portent le cookie. L'utilisateur ne voit donc pas de déconnexion apparente **[Hypothèse forte à vérifier au premier prototype]**.
3. **`netlify.app` figure sur la Public Suffix List** (liste publique des suffixes sous lesquels des tiers indépendants enregistrent des sites). **[Vérifié]** : entrée `netlify.app` présente dans le fichier officiel ([publicsuffix.org/list/public_suffix_list.dat](https://publicsuffix.org/list/public_suffix_list.dat), consulté le 2026-10-22). Conséquence : `autre-site.netlify.app` et `raynox-….netlify.app` sont des **sites différents** pour le navigateur. Les deploy previews (`deploy-preview-N--….netlify.app`) sont eux aussi des sites différents de la production, donc un site Netlify piégé ou une preview **ne reçoit pas** le cookie de production. Sans cela, `SameSite` ne protégerait de rien entre sites Netlify.

**Pourquoi `SameSite` ne suffit pas seul :** l'OWASP considère `SameSite` comme une défense **complémentaire** et recommande un jeton anti-CSRF et/ou la vérification de l'origine **[Vérifié]** ([OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html), consulté le 2026-10-22). D'anciens navigateurs, ou une erreur de configuration future (ajout d'un nom de domaine, changement d'hébergement), peuvent l'affaiblir.

**Protection CSRF exigée (les trois ensemble) :**

1. **Jeton anti-CSRF** sur toute requête qui modifie quelque chose (POST, PUT, PATCH, DELETE), envoyé dans un **en-tête** dédié par le frontend. On utilise le mécanisme intégré du framework retenu, sans en développer un.
2. **Vérification de l'en-tête `Origin`** (et, à défaut, `Referer`) : seule l'origine exacte du site de production est acceptée. Le framework la reçoit de sa configuration (« origines de confiance »), jamais de la requête. Une valeur `null` est refusée.
3. **Aucune modification d'état en `GET`**, y compris la déconnexion : elle se fait en POST.

**Si l'architecture change** (API sur un autre domaine, nom de domaine personnel, sous-domaine), cette décision **doit être réexaminée par Cyber** : un cookie de session entre deux sites différents serait un cookie tiers, et `Strict` ne fonctionnerait plus.

**Mise en œuvre avec la stack proposée (Django derrière le proxy Netlify signé, L01 v2) :** détail dans L05, T-10 et T-28. Points essentiels :

- `SESSION_COOKIE_SAMESITE` et `CSRF_COOKIE_SAMESITE` à `"Strict"` : Django vaut `"Lax"` par défaut.
- Mécanisme CSRF intégré de Django, activé par Django Ninja pour l'authentification par cookie (L01 v2) ; jeton envoyé dans l'en-tête `X-CSRFToken`.
- `CSRF_TRUSTED_ORIGINS` = **l'origine exacte** du site, **jamais** `https://*.netlify.app`.
- Aucun en-tête `X-Forwarded-*` n'est pris en compte avant la vérification de la signature `x-nf-sign`.

Tout cela reste **conditionné au prototype** (L05, RB-17) : si `Set-Cookie` ne traverse pas le proxy intact, la décision et l'architecture sont à revoir.

---

## 5. La fonction centrale `authorize(user, action, resource)`

### 5.1 Principes

1. **Un seul point de décision.** Chaque route de l'API appelle cette fonction (ou le mécanisme équivalent du framework) **avant** toute lecture détaillée ou écriture. Pas de contrôles éparpillés et recopiés.
2. **Refus par défaut** (« deny by default ») : une action qui n'est pas explicitement listée dans la table des règles est **refusée**. Une nouvelle route sans règle échoue, elle ne passe pas.
3. **Données fraîches.** Rôle, niveaux par rayon, statut du compte et statut d'aperçu sont **relus en base** à chaque requête (ou mis en cache quelques secondes au maximum, et invalidés à chaque modification de droit).
4. **Le serveur détermine le rayon** de la ressource à partir de la **base**, jamais à partir d'un paramètre envoyé par le client (§1.5).
5. **Deux temps** pour les écritures : le droit sur l'**état actuel** (l'objet tel qu'il est en base) **et** sur l'**état demandé** (par exemple le nouveau rayon d'affectation, le nouveau salarié).
6. **La lecture filtre aussi.** Pour les listes, `authorize` produit un **filtre** (les rayons autorisés, le mode publié ou brouillon, les champs visibles) appliqué **dans la requête SQL**, et non après coup.

### 5.2 Pseudo-algorithme

Ce n'est pas du code applicatif : c'est une description en pseudo-langage, à traduire par le Backend dans le framework retenu.

```text
FONCTION authorize(requête, action, ressource_demandée) -> Décision

  # 0. Identité
  session ← session valide associée au cookie (vérifiée par le framework)
  SI session absente OU expirée                     → REFUSER 401 UNAUTHENTICATED
  user ← relire l'utilisateur en base (statut, rôle global, niveaux par rayon, fiche salarié liée)
  SI user.statut ≠ ACTIF                             → révoquer la session ; REFUSER 401
  SI MFA exigé pour user ET MFA non vérifié dans cette session
       ET action ∉ {ENROLER_MFA, VERIFIER_MFA, SE_DECONNECTER}
                                                     → REFUSER 403 MFA_REQUIRED

  # 1. Mode aperçu « Voir en tant que… » (v1.1 : état stocké dans la session serveur)
  SI la session contient un aperçu actif :
       SI user.role ≠ SUPER_ADMIN                    → effacer l'aperçu ; journaliser ; traiter sans aperçu
       SI maintenant > aperçu.expire_le (absolu, 30 min après le début)
                                                     → effacer l'aperçu ; journaliser PREVIEW.END (EXPIRED)
                                                       (une ÉCRITURE reçoit quand même 403 PREVIEW_READ_ONLY, details.previewEnded)
       cible ← relire en base l'utilisateur aperçu.cible
       SI cible inexistante, inactive, = user, ou SUPER_ADMIN
                                                     → REFUSER 403 PREVIEW_TARGET_INVALID
       SI action est une ÉCRITURE ET action ∉ {QUITTER_APERCU, SE_DECONNECTER}
                                                     → journaliser ; REFUSER 403 PREVIEW_READ_ONLY
       SI action ∈ ACTIONS_RESERVEES_SA              → REFUSER 403 (la cible ne les a pas)
       sujet ← cible            # les lectures sont évaluées avec les droits de la cible
  SINON
       sujet ← user

  # 2. Règle de l'action
  règle ← TABLE_DES_RÈGLES[action]          # construite d'après la matrice §3
  SI règle absente                                   → REFUSER 403 (refus par défaut ; alerte en journal)

  # 3. Actions globales (comptes, droits, paramètres, audit, rayons)
  SI règle.portée = GLOBALE :
       SI règle.exige_SA ET sujet.role ≠ SUPER_ADMIN → REFUSER 403 FORBIDDEN
       SI règle.exige_réauthentification ET réauth trop ancienne
                                                     → REFUSER 403 REAUTH_REQUIRED
       SI action viole une garde (C11 : se désactiver soi-même, etc.)
                                                     → REFUSER 403 FORBIDDEN
       → AUTORISER

  # 4. Ressource rattachée à un rayon
  SI ressource_demandée désigne un objet précis (identifiant) :
       objet ← charger en base l'objet AVEC le filtre de visibilité de sujet
               (rayons où sujet a Lecture ou Édition,
                OU objet concernant la fiche salarié de sujet,
                ET version publiée seulement si sujet n'a pas Édition sur ce rayon)
       SI objet introuvable                          → REFUSER 404 NOT_FOUND
                                                       (même réponse que « n'existe pas »)
       rayon ← objet.rayon_de_rattachement            # §1.5, lu en base
  SINON (collection d'un rayon, ex. planning de R) :
       rayon ← R, vérifié comme rayon existant
       SI niveau(sujet, R) = AUCUN ET sujet.role ≠ SUPER_ADMIN
            ET action ≠ LIRE_MES_PROPRES_CRENEAUX    → REFUSER 403 FORBIDDEN

  niveau ← SI sujet.role = SUPER_ADMIN ALORS ÉDITION SINON niveau(sujet, rayon)
  concerné ← (ressource porte sur la fiche salarié de sujet)

  SI NON règle.autorise(niveau, concerné)            → REFUSER 403 FORBIDDEN

  # 5. Écritures : vérifier aussi l'état demandé
  SI action est une ÉCRITURE :
       POUR chaque rayon cible dans la modification (ex. nouveau rayon d'affectation, C5) :
            SI sujet n'a pas ÉDITION sur ce rayon (et n'est pas SA)
                                                     → REFUSER 403 FORBIDDEN
       POUR chaque salarié cité (ex. renfort, C3/C4) :
            SI salarié inexistant ou inactif         → REFUSER 422 VALIDATION_ERROR
       SI ressource est un planning publié (et non son brouillon)
                                                     → REFUSER 409 ou 403 (on n'écrit que dans le brouillon)
       SI version envoyée ≠ version en base          → REFUSER 409 VERSION_CONFLICT
       SI règle.exige_réauthentification ET réauth trop ancienne
                                                     → REFUSER 403 REAUTH_REQUIRED

  # 6. Champs visibles (projection)
  champs ← règle.champs_visibles(niveau, concerné)   # ex. pas de contrat pour Lecture ni renfort (C2, C4)

  → AUTORISER avec (filtre SQL, champs)

  # Toujours : journaliser les refus (403/404 « non visible ») et les actions sensibles (L05 §6)
FIN
```

### 5.3 Points d'attention pour le Backend et la BDD

- **`TABLE_DES_RÈGLES`** est une donnée unique, lisible et relue en revue. Elle reprend une ligne par opération du §3 (P-01 … X-04). Toute route doit y correspondre ; un test automatique vérifie que **chaque route** de l'API a une règle (QA, §6).
- La **projection des champs** (§5.2, étape 6) est aussi importante que le refus : renvoyer `contract_hours` dans la réponse d'un utilisateur Lecture, même sans l'afficher, est une fuite (L05 T-04 et T-23).
- **Défense en profondeur [Recommandation]** : la RLS PostgreSQL (si elle est retenue par BDD et Cyber) peut répéter le filtre de rayon de l'étape 4. Elle **ne remplace pas** `authorize`.
- En **aperçu**, la journalisation enregistre le SUPER_ADMIN comme **auteur**, et la cible dans un champ séparé.

### 5.4 Application à la stack proposée (Django + Django Ninja, à valider)

- `authorize` est appelée par une **classe de base ou un décorateur commun** à toutes les routes Ninja, et non dans chaque vue « à la main ». Une route qui ne l'utilise pas fait échouer un test automatique (AD-08).
- Les permissions intégrées de Django (`is_superuser`, `is_staff`, `has_perm`, groupes) **ne servent pas** de modèle de droits : `is_superuser` donne **tous** les droits à travers les mécanismes de Django, ce qui contournerait la table des règles. Le rôle SUPER_ADMIN et les niveaux par rayon sont des **données métier** dans nos tables, lues par `authorize`. Les champs `is_superuser` et `is_staff` restent à `False` pour tous les comptes, et l'admin Django est désactivée (L01 v2, L05 RB-16).
- Le filtre de visibilité (§5.2, étape 4) se traduit par des **QuerySets filtrés** (`filter(rayon_id__in=rayons_visibles, ...)`) construits par une fonction unique, avec des valeurs **jamais** prises en arguments nommés depuis la requête (règles d'usage de l'ORM, L01 v2 §5.3).
- Les erreurs suivent le format du cadrage §3. Pour le 404 « non visible », Django Ninja doit renvoyer **exactement** le même corps qu'un 404 réel.

---

## 6. Cas de test d'autorisation pour QA

Chaque test appelle **directement l'API**, sans passer par l'interface, et vérifie **le code HTTP et le corps brut** de la réponse : aucun champ interdit ne doit être présent, même s'il est vide. Données fictives. Jeu de départ proposé : rayons **R1** (Fruits) et **R2** (Boucherie) ; **SA** ; **E1** (Édition R1) ; **E12** (Édition R1 et R2) ; **L1** (Lecture R1, fiche salarié rattachée à R1) ; **L2** (Lecture R2, fiche salarié rattachée à R2) ; **N** (aucun droit, fiche salarié rattachée à R2) ; **D** (compte désactivé, ancien Édition R1).

### 6.1 Authentification et compte

| # | Cas | Attendu |
|---|---|---|
| AT-01 | Toute route de données sans cookie | 401 |
| AT-02 | D (désactivé) avec une session ouverte avant la désactivation | 401, session révoquée |
| AT-03 | Utilisateur dont le MFA est exigé mais non vérifié appelle une route de données | 403 `MFA_REQUIRED` |
| AT-04 | Requête d'écriture sans jeton CSRF, ou avec un `Origin` étranger ou `null` | 403, rien n'est modifié |
| AT-05 | Déconnexion en `GET` | Refusée (405 ou 403) ; la session reste valide jusqu'à une déconnexion POST |
| AT-06 | Inscription publique | Route inexistante ou 403 |
| AT-07 | Compte avec `must_change_password` (mot de passe temporaire) appelle une route de données | 403 ; seules les routes de changement de mot de passe, `/me` et la déconnexion répondent |
| AT-08 | Rejeu d'une création avec la même `Idempotency-Key` **après** un retrait de droits | Le contrôle d'autorisation passe **avant** la réponse mémorisée : 403 / 404, pas de réponse mémorisée renvoyée |
| AT-09 | Création de compte, puis lecture directe de `api_idempotency` en base (test d'intégration) | Aucun `temporaryPassword` (champ `null`), aucun secret |

### 6.2 Plannings, brouillons, publication

| # | Cas | Attendu |
|---|---|---|
| AP-01 | L1 lit le planning publié de R1 | 200 |
| AP-02 | L1 lit le planning de R2 | 403 |
| AP-03 | L1 demande le **brouillon** de R1 (paramètre, route dédiée, vue mensuelle, totaux, alertes) | 403, ou version publiée seulement ; **aucune** donnée du brouillon dans le corps brut |
| AP-04 | E1 modifie un créneau publié de R1 sans republier ; L1 relit | L1 voit l'**ancienne** version (D-009) |
| AP-05 | E1 publie ; L1 relit | L1 voit la nouvelle version |
| AP-06 | E1 publie R1 ; L2 lit R2 | Aucun effet sur R2 (publication par rayon, D-014) |
| AP-07 | E1 tente de publier R2 | 403 |
| AP-08 | L1 tente de sauvegarder ou publier R1 | 403 |
| AP-09 | Double requête de publication identique et simultanée | Une seule publication enregistrée |
| AP-10 | E1 et SA sauvegardent le même brouillon à partir de la même version | Le second reçoit 409 `VERSION_CONFLICT` ; aucune perte silencieuse |
| AP-11 | E1 duplique une semaine de R1 vers une autre semaine de R1 | Le résultat est un **brouillon**, non visible de L1 |
| AP-12 | E1 duplique une semaine de R1 vers R2 | 403 (ou route inexistante) |

### 6.3 Créneaux, IDOR et renforts

| # | Cas | Attendu |
|---|---|---|
| AC-01 | E1 lit, modifie ou supprime un créneau de R2 par son identifiant | **404** (indiscernable d'un identifiant inexistant) |
| AC-02 | E1 modifie un créneau de R1 en changeant son rayon vers R2 | 403 (C5) |
| AC-03 | E12 fait la même chose | 200 ; le créneau apparaît dans le brouillon de R2 |
| AC-04 | E1 place N (rattaché à R2) en renfort dans R1 | 200 (C4) |
| AC-05 | Après AC-04 et la publication de R1, N lit ses créneaux | N voit son créneau dans R1, et **pas** les créneaux de ses collègues de R1 |
| AC-06 | Après AC-04, E1 consulte N | Identité minimale et créneaux publiés ailleurs (« Occupé ») ; **pas** de volume contractuel ni de brouillon de R2 dans le corps brut |
| AC-07 | E1 place un salarié **désactivé** ou inexistant | 422 / 404 |
| AC-08 | E1 envoie un champ non prévu (`role`, `rayon_habituel`, `published_at`, `author_id`) dans une écriture | Champ ignoré ou 422 ; **jamais pris en compte** |
| AC-09 | Énumération : E1 essaie 100 identifiants de créneaux au hasard | Toutes les réponses 404 identiques ; refus journalisés ; alerte au-delà d'un seuil |
| AC-10 | Créneau envoyé avec `rayon_id=R1` dans le corps alors qu'il appartient à R2 en base | Le serveur utilise le rayon **en base** → 404 |

### 6.4 Absences, contrats, notes

| # | Cas | Attendu |
|---|---|---|
| AA-01 | E1 déclare une absence pour L1 | 200 ; la réponse et la base ne contiennent que catégorie et dates |
| AA-02 | E1 déclare une absence pour L2 (rattaché à R2) | 404 (fiche salarié non visible pour E1, §4.1) |
| AA-03 | Une requête de déclaration d'absence contient un champ `reason`, `motif` ou `comment` | 422, ou champ ignoré **et non stocké** (D-012) |
| AA-04 | L1 déclare sa propre absence | 403 (C8) |
| AA-05 | L1 lit la vue mensuelle de R1 | Seulement les catégories « Absent » / « Congés » et les dates des semaines publiées ; pas d'auteur |
| AA-06 | (v1.2, QA) L1 cherche le contrat d'un collègue de R1. Il n'existe **pas** de route « contrat » hors administration (`contrats-api.md` : le contrat n'apparaît que dans la vue semaine pour SA et Éd(R), dans « Mon planning » pour soi-même, et dans `/admin/employees/{id}/contracts`) | (a) La vue semaine de R1 lue par L1 ne contient **aucun** champ contractuel des collègues (`weeklyContractMinutes`, `contractDeltaMinutes`…) ; (b) `GET /admin/employees/{id}/contracts` → **403** (route d'administration) ; (c) `GET /me/schedule` ne renvoie que **son** contrat |
| AA-07 | L1 lit son propre contrat | 200 |
| AA-08 | E1 consulte N placé en renfort (vue semaine de R1 et `GET …/employees/{N}/context`) | Aucun champ contractuel de N dans les deux réponses (C4, E-06) ; `GET /admin/employees/{N}/contracts` → 403 |
| AA-09 | E1 modifie un contrat | 403 |
| AA-10 | E1 enregistre une note contenant `<script>`, `<img onerror>` ou `javascript:` ; L1 l'affiche | Le texte apparaît tel quel, **aucune exécution** |
| AA-11 | Note dépassant la longueur maximale | 422 |

### 6.5 Comptes, droits, paramètres, audit

| # | Cas | Attendu |
|---|---|---|
| AD-01 | E1 s'attribue (ou attribue à L1) Édition sur R2 | 403 |
| AD-02 | E1 tente toute route de gestion des comptes, des paramètres, des rayons ou du journal d'audit | 403 |
| AD-03 | SA retire Édition R1 à E1 pendant qu'E1 a une session ouverte ; E1 sauvegarde ensuite | 403 dès la requête suivante (C12) |
| AD-04 | SA tente d'attribuer SUPER_ADMIN par l'API | Refusé, aucune route ne le permet |
| AD-05 | SA tente de se désactiver lui-même ou de réinitialiser son propre MFA par l'application | 403 (C11) |
| AD-06 | SA modifie un droit sans réauthentification récente | 403 `REAUTH_REQUIRED` |
| AD-07 | Toute tentative de modifier ou supprimer une entrée du journal d'audit (par l'API, ou avec le rôle de base de l'application) | Refusée |
| AD-08 | Chaque route de l'API a une règle dans `TABLE_DES_RÈGLES` | Test automatique : aucune route sans règle |

### 6.6 « Voir en tant que… »

| # | Cas | Attendu |
|---|---|---|
| AV-01 | SA en aperçu de L1 lit R1 | Même corps de réponse que L1 lui-même : publié seulement, mêmes champs |
| AV-02 | SA en aperçu de L1 lit R2 | 403 (comme L1) |
| AV-03 | SA en aperçu de L1 envoie une écriture quelconque (créneau, publication, absence, paramètre, son propre mot de passe) | 403 `PREVIEW_READ_ONLY` ; rien n'est modifié |
| AV-04 | E1 (non SA) appelle `POST /admin/preview` | 403 ; tentative journalisée |
| AV-05 | SA en aperçu d'un compte désactivé, de lui-même ou d'un autre SUPER_ADMIN | 403 `PREVIEW_TARGET_INVALID` |
| AV-06 | Journal d'audit après un aperçu | Début et fin présents ; auteur = SA, cible = L1 |
| AV-07 | Pendant l'aperçu, le cookie de session est inchangé ; aucun cookie ni jeton au nom de L1 n'est émis | Vérifié sur les en-têtes `Set-Cookie` |
| AV-08 | Aperçu au-delà de la durée maximale | Le serveur sort de l'aperçu |
| AV-13 | Pendant l'aperçu, une écriture envoyée depuis un **autre onglet**, ou par `curl` avec le même cookie | 403 `PREVIEW_READ_ONLY` |
| AV-14 | Le SA se reconnecte (ou se réauthentifie) pendant un aperçu | Plus d'aperçu actif après la connexion |
| AV-15 | SA en aperçu dont le rôle SUPER_ADMIN est retiré ou le compte désactivé (par un script) | L'aperçu s'arrête à la requête suivante |

(v1.2) Numérotation : L09 §3.6 définit déjà AV-08a à AV-12. Les cas ajoutés par Cyber portent donc les numéros AV-13 à AV-15, pour éviter un doublon. **Durée de l'aperçu : 30 min**, valeur de référence (`contrats-api.md`, maquette v2). L08 §11.2 (15 min) est à aligner. Si l'aperçu est reporté après l'alpha (L07), ces tests le sont aussi, et **aucune** route d'aperçu ne doit être montée en production avant.

### 6.7 Fuites indirectes

| # | Cas | Attendu |
|---|---|---|
| AF-01 | Deux utilisateurs différents appellent la même URL d'API | Réponses différentes selon les droits ; en-tête `Cache-Control: private, no-store` présent |
| AF-02 | Message d'erreur 500 provoqué volontairement (donnée invalide) | Corps générique, sans trace, SQL ni nom d'hôte |
| AF-03 | Recherche de salariés (E-02) par L1 | 403 |
| AF-04 | Recherche de salariés par E1 | Identité minimale seulement (pas de contrat, pas d'e-mail) |

---

## 7. Questions ouvertes liées à la matrice

| # | Question | Recommandation de l'Agent 5 | Qui décide |
|---|---|---|---|
| Q-01 | E-04 : qui peut rattacher un salarié à un autre rayon pour une période (D-011) ? | SUPER_ADMIN seul dans le MVP, car cela change le périmètre de droits des éditeurs | Propriétaire |
| Q-02 | C1 : un salarié en renfort voit-il les notes publiées des journées où il travaille dans un rayon où il n'a pas Lecture ? | Oui, pour les seules journées où il y travaille | Propriétaire |
| Q-03 | C10 : les collègues avec Lecture voient-ils « Absent » / « Congés » ? | Oui, catégorie et dates seulement, semaines publiées seulement | Propriétaire |
| Q-04 | C2 : avec Lecture, l'utilisateur voit-il les totaux d'heures des collègues ? | Totaux oui ; comparaison au contrat non | Propriétaire |
| Q-05 | C13 : export du planning publié avec Lecture ? | Non au début | Propriétaire |
| Q-06 | E-09 : export de ses propres données en libre-service ? | Sur demande au SUPER_ADMIN dans le MVP | Propriétaire (+ juriste) |
| Q-07 | Lecture voit-il un brouillon ? Faut-il un niveau « Lecture du brouillon » (manager en formation) ? | Non dans le MVP (D-015 ne prévoit que trois niveaux) | Propriétaire |
| Q-08 | Faut-il une **validation à deux personnes** pour la publication ? | Non : D-015 dit qu'Édition inclut la publication. Le risque est compensé par la journalisation (L05 T-27) | Décidé (D-015) |
| Q-09 | Absences ajoutées après la publication : visibles en Lecture tout de suite, ou à la republication ? | **v1.1** : tout de suite, pour les semaines déjà publiées (C10 confirmée). La recommandation v1 « à la publication » est retirée : `strategie-protection-donnees.md` §11 bis.2 | Propriétaire |
