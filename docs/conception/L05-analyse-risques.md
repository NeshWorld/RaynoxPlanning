# L05 — Analyse initiale des risques de sécurité et mesures préventives

| Champ | Valeur |
|---|---|
| Responsable | Agent 5 — Cybersécurité |
| Relecteurs | Architecte (Agent 1), BDD (Agent 4), Backend (Agent 3) |
| Version | **1 — partie indépendante de la stack** (étape 1) |
| Date | 2026-10-22 |
| Statut | Proposition, à relire. Rien n'est validé tant que le propriétaire et l'orchestrateur ne l'ont pas accepté. |

> **Comment lire ce document.** Chaque affirmation est marquée :
> **[Vérifié]** (source consultée, lien et date donnés), **[Hypothèse]** (supposition à confirmer), **[Recommandation]** (ce que l'Agent 5 propose), **[Décision à prendre par le propriétaire]**, **[Non vérifié]** (fait externe non contrôlé), **[Juriste/DPO]** (question juridique qui ne relève pas de l'Agent 5).
>
> **Avertissement.** Aucune mesure décrite ici, ni aucun audit (manuel ou automatique), ne garantit une sécurité absolue. Les mesures réduisent la probabilité et l'impact des incidents ; elles ne les rendent pas impossibles.

---

## Sommaire

0. [Vocabulaire de base](#0-vocabulaire-de-base)
1. [Actifs à protéger](#1-actifs-à-protéger)
2. [Acteurs et menaces](#2-acteurs-et-menaces)
3. [Analyse des menaces (STRIDE)](#3-analyse-des-menaces-stride)
4. [Exigences pour la solution d'authentification](#4-exigences-pour-la-solution-dauthentification)
5. [Moindre privilège technique et rôles PostgreSQL](#5-moindre-privilège-technique-et-rôles-postgresql)
6. [Traçabilité (journal d'audit)](#6-traçabilité-journal-daudit)
7. [RGPD : premières pistes](#7-rgpd--premières-pistes)
8. [Risques bloquants](#8-risques-bloquants)
9. [Checklist de sécurité avant déploiement (v1)](#9-checklist-de-sécurité-avant-déploiement-v1)
10. [À compléter à l'étape 2](#10-à-compléter-à-létape-2)
11. [Sources consultées](#11-sources-consultées)

---

## 0. Vocabulaire de base

| Terme | Explication simple |
|---|---|
| **Actif** | Ce qui a de la valeur et qu'on veut protéger (des données, un compte, une sauvegarde, un secret). |
| **Menace** | Ce qui peut arriver de mal à un actif (vol, modification, destruction, indisponibilité). |
| **Risque** | Combinaison de la **probabilité** qu'une menace se réalise et de son **impact**. |
| **Mesure préventive** | Ce qu'on met en place pour empêcher l'incident. |
| **Mesure de détection** | Ce qui permet de s'apercevoir que l'incident a eu lieu (ou est en cours). |
| **Côté serveur / côté client** | Le **client** est le navigateur de l'utilisateur : tout ce qui s'y exécute peut être lu et modifié par l'utilisateur. Le **serveur** (les fonctions backend) est le seul endroit où une règle de sécurité peut être réellement appliquée. |
| **Secret** | Information qui donne un accès : mot de passe, chaîne de connexion à la base, clé d'API privée, clé de signature de session. |
| **Bundle** | Le fichier JavaScript produit par la compilation du frontend et envoyé à **tous** les visiteurs. Tout ce qu'il contient est public. |

Échelles qualitatives utilisées dans ce document :

- **Probabilité** : Faible / Moyenne / Élevée (estimation de l'Agent 5, **[Hypothèse]** en l'absence d'historique).
- **Impact** : Faible (gêne) / Moyen (données d'un petit nombre de personnes, ou indisponibilité courte) / Élevé (données sensibles, nombreux salariés, perte de données, atteinte à la confiance) / Critique (compromission totale, données de santé divulguées, perte définitive).

---

## 1. Actifs à protéger

### 1.1 Classement des données par sensibilité

| Niveau | Actif | Exemples | Qui en a besoin (proposition) |
|---|---|---|---|
| **S4 — Très sensible** | **Motif d'absence de nature médicale** | « Absence maladie », arrêt de travail, accident du travail | Le salarié concerné ; les responsables autorisés (voir §1.2) ; SUPER_ADMIN |
| **S4 — Très sensible** | Secrets techniques | Chaîne de connexion PostgreSQL, clé de signature des sessions, clés d'API privées | Uniquement les fonctions serveur et le propriétaire (dans un gestionnaire de secrets) |
| **S4 — Très sensible** | Facteurs d'authentification | Empreintes (« hash ») de mots de passe, secrets TOTP, codes de récupération, jetons de réinitialisation | Personne en lecture humaine ; seulement le module d'authentification |
| **S3 — Sensible** | Contrats | Volume horaire contractuel, type de contrat, dates de contrat | Manager du rayon, SUPER_ADMIN, le salarié lui-même |
| **S3 — Sensible** | Congés et autres absences (motif non médical) | Congés payés, RTT, formation | Le salarié, son manager, SUPER_ADMIN ; les collègues voient seulement « Absent » / « En congé » (à décider) |
| **S3 — Sensible** | Notes libres | Commentaire sur une journée ou un salarié | Selon la portée de la note ; **risque de contenu inapproprié** (voir §1.3) |
| **S3 — Sensible** | Sessions actives | Cookie de session | L'utilisateur seul |
| **S3 — Sensible** | Sauvegardes de la base | Fichiers de sauvegarde (« dumps ») | Propriétaire, stockage chiffré |
| **S3 — Sensible** | Journaux d'audit | Qui a fait quoi, quand | SUPER_ADMIN (lecture), personne en modification |
| **S2 — Interne** | Identité professionnelle | Nom, prénom, rayon habituel | Collègues du même rayon, managers concernés |
| **S2 — Interne** | Coordonnées éventuelles | Adresse e-mail (pour la connexion et la réinitialisation), téléphone | Le salarié, SUPER_ADMIN ; **[Recommandation]** ne pas collecter de téléphone ni d'adresse postale tant qu'aucun besoin métier n'est démontré (minimisation) |
| **S2 — Interne** | Plannings **non publiés** (brouillons) | Créneaux en préparation | Managers du rayon, SUPER_ADMIN — **jamais les salariés** |
| **S2 — Interne** | Plannings publiés | Créneaux d'une semaine publiée | Salariés du rayon concerné, managers concernés |
| **S1 — Faible** | Paramètres métier | Règle de pause (3 min/h), couleurs des rayons, jours fériés | Tous les utilisateurs connectés en lecture ; SUPER_ADMIN en écriture |

Remarque : un planning publié n'est **pas** une donnée publique. Il révèle la présence d'une personne à un endroit à une heure donnée (risque d'atteinte à la sécurité physique, par exemple un ex-conjoint violent). **[Recommandation]** aucun planning n'est accessible sans être connecté, aucun lien de partage public.

### 1.2 Question RGPD : une « absence maladie » est-elle une donnée de santé ?

**Ce que disent les textes :**

- Le RGPD (art. 9.1) interdit par principe le traitement de catégories particulières de données, dont les **données concernant la santé**, sauf exceptions ; l'exception de l'art. 9.2.b vise les traitements nécessaires aux obligations et droits en matière de **droit du travail**, s'ils sont autorisés par le droit et entourés de garanties appropriées. **[Vérifié]** — [CNIL, texte du RGPD, chapitre 2](https://www.cnil.fr/fr/reglement-europeen-protection-donnees/chapitre2), consulté le 2026-10-22.
- La CNIL définit les données de santé de façon **large** : données relatives à la santé physique ou mentale, passée, présente ou future, y compris l'information sur une maladie ; la qualification se fait au cas par cas selon la nature de la donnée. La page ne mentionne pas explicitement l'arrêt maladie. **[Vérifié]** — [CNIL, « Qu'est-ce qu'une donnée de santé ? »](https://www.cnil.fr/fr/quest-ce-ce-quune-donnee-de-sante), consulté le 2026-10-22.

**Analyse de l'Agent 5 [Hypothèse — à confirmer par un juriste/DPO] :** l'information « telle personne est absente pour maladie du X au Y » révèle un état de santé (elle est malade). Elle doit être traitée **comme une donnée de santé** par prudence, même sans diagnostic. Le fait qu'elle soit visible par des collègues serait très difficile à justifier au regard du principe de minimisation : les collègues ont besoin de savoir que la personne **n'est pas là**, pas **pourquoi**.

**Règle proposée [Recommandation] :**

| Qui regarde | Ce qu'il voit pour une absence maladie |
|---|---|
| Collègue (salarié du même rayon) | « **Absent** » — même libellé et même couleur que toute autre absence non détaillée. Rien ne doit permettre de déduire le motif (ni couleur, ni icône, ni info-bulle, ni champ caché dans la réponse de l'API). |
| Manager d'un **autre** rayon | « Absent » s'il a légitimement accès au planning concerné (affectation temporaire), sinon rien. |
| Manager du rayon habituel du salarié | « Absent — maladie » + dates. **[Décision à prendre par le propriétaire]** : les managers ont-ils besoin du motif, ou « Absent » suffit-il, le motif n'étant visible que du SUPER_ADMIN (qui gère la paie / les RH) ? |
| SUPER_ADMIN | Motif + dates. |
| Le salarié lui-même | Son propre motif + dates. |

Garanties associées :

1. **Jamais de diagnostic, jamais de pièce justificative** (arrêt de travail scanné) dans RaynoxPlanning. **[Recommandation]** — Le volet transmis à l'employeur ne contient normalement pas le motif médical **[Non vérifié — à confirmer par le juriste]**, mais l'application n'a de toute façon pas à stocker de pièce.
2. **Pas de note libre attachée à une absence maladie** (le champ de note est désactivé pour ce type d'absence), pour éviter que quelqu'un écrive « grippe », « dépression », etc.
3. Le filtrage du motif est fait **côté serveur** : l'API renvoie `"kind": "ABSENT"` aux personnes non autorisées, et **ne renvoie pas** le champ motif. Masquer en CSS ou dans React ne suffit pas (le champ resterait lisible dans les outils de développement du navigateur).
4. Les **exports** futurs (PDF/Excel) n'incluent pas le motif par défaut.
5. Chaque création, modification, suppression ou **consultation détaillée** d'une absence maladie est journalisée (§6).
6. Le rôle PostgreSQL de lecture seule (diagnostics) ne voit pas le motif (vue masquée, §5).

### 1.3 Autres actifs

| Actif | Risques principaux | Remarque |
|---|---|---|
| **Comptes utilisateurs** | Usurpation, compte d'ex-salarié actif, partage de mot de passe entre collègues | Le compte SUPER_ADMIN est l'actif le plus critique : sa compromission = accès à tout. |
| **Sessions** | Vol de cookie, session restée ouverte sur un poste partagé (salle de pause, PC du bureau) | Les supermarchés ont souvent des **postes partagés** **[Hypothèse]** : à intégrer dans les durées de session. |
| **Sauvegardes** | Copie complète de toutes les données, souvent oubliée et mal protégée | Une sauvegarde volée = fuite totale. Une sauvegarde non testée = pas de sauvegarde. |
| **Journaux (logs)** | Contiennent souvent sans le vouloir des données personnelles ou des secrets | Deux types : journaux techniques (erreurs) et journal d'audit (événements métier sensibles). |
| **Secrets** | Exposés dans le bundle, dans Git, dans une capture d'écran, dans un message d'erreur | Voir §8 du cahier des charges : règle critique. |
| **Notes libres** | Peuvent contenir des données excessives ou sensibles (santé, vie privée, jugements), et du code malveillant (XSS) | **[Recommandation]** afficher sous le champ : « Ne notez jamais d'information médicale ou personnelle. » ; limiter la longueur ; texte brut uniquement. |
| **Code source et dépendances** | Une dépendance npm compromise peut voler les secrets à la compilation ou les données dans le navigateur | Voir menace T-21. |

---

## 2. Acteurs et menaces

Un « acteur de menace » est une personne (ou un programme) qui peut, volontairement ou non, causer un incident.

| # | Acteur | Motivation / situation | Accès de départ | Ce qu'il peut tenter |
|---|---|---|---|---|
| A1 | **Salarié curieux** | Voir le planning des autres, savoir qui est malade, voir le planning de la semaine prochaine avant publication | Compte salarié valide | Changer un identifiant dans l'URL (IDOR), appeler l'API directement, lire les réponses de l'API dans le navigateur |
| A2 | **Manager d'un autre rayon** | Voir ou modifier le planning d'un autre rayon, « emprunter » du personnel | Compte manager valide | Appeler les endpoints d'écriture avec un `rayonId` qui n'est pas le sien |
| A3 | **Ex-salarié dont le compte n'est pas désactivé** | Rancune, curiosité | Ancien mot de passe ou session encore ouverte | Se connecter, consulter, si c'était un manager : modifier |
| A4 | **Attaquant externe** | Vol de données, rançon, vandalisme, utilisation du serveur | Rien, ou des mots de passe fuités ailleurs | Bourrage d'identifiants, force brute, recherche de secrets exposés, injection, saturation |
| A5 | **Compromission du compte SUPER_ADMIN** | (Conséquence d'A4 ou d'hameçonnage) | Mot de passe du propriétaire volé, ordinateur infecté, téléphone perdu | Tout ce que le SUPER_ADMIN peut faire : lire toutes les données, changer les rôles, effacer |
| A6 | **Erreur de manipulation du propriétaire en production** | Aucune malveillance : fatigue, confusion entre environnements, apprentissage | Accès légitime élevé (console de la base, déploiement) | `DELETE` sans `WHERE`, migration mal testée, restauration sur la mauvaise base, secret collé dans un ticket ou une capture |
| A7 | **Fournisseur compromis** | Attaque de la chaîne d'approvisionnement logicielle | Une dépendance npm (ou une extension, une action CI) rachetée ou piratée | Code malveillant exécuté à l'installation, à la compilation ou dans le navigateur |
| A8 | **Utilisateur suivant sur un poste partagé** [ajout de l'Agent 5] | Opportunisme | Session laissée ouverte | Consulter ou modifier avec la session d'un autre |

**Remarque sur A6 [Recommandation] :** dans un petit projet administré par une personne qui apprend, l'**erreur de manipulation** est statistiquement l'une des causes les plus probables de perte de données **[Hypothèse]**. Les mesures « anti-erreur » (sauvegardes testées, environnements séparés, droits limités par défaut) sont donc aussi importantes que les mesures « anti-pirate ».

---

## 3. Analyse des menaces (STRIDE)

### 3.1 La méthode STRIDE en deux minutes

STRIDE est une grille mnémotechnique (inventée chez Microsoft) qui aide à ne rien oublier. Chaque lettre est une famille de menaces :

| Lettre | Anglais | En français | Question à se poser | Propriété protégée |
|---|---|---|---|---|
| **S** | Spoofing | Usurpation d'identité | Quelqu'un peut-il se faire passer pour un autre ? | Authentification |
| **T** | Tampering | Altération | Quelqu'un peut-il modifier des données sans en avoir le droit ? | Intégrité |
| **R** | Repudiation | Répudiation | Quelqu'un peut-il nier avoir fait une action, faute de trace ? | Traçabilité |
| **I** | Information disclosure | Fuite d'information | Quelqu'un peut-il lire ce qu'il ne devrait pas ? | Confidentialité |
| **D** | Denial of service | Déni de service | Quelqu'un peut-il rendre l'application indisponible ? | Disponibilité |
| **E** | Elevation of privilege | Élévation de privilèges | Quelqu'un peut-il obtenir plus de droits que prévu ? | Autorisation |

On complète avec le référentiel **OWASP Top 10** (liste des dix familles de failles web les plus fréquentes publiée par la fondation OWASP). Dans l'édition 2025, la première famille reste le **contrôle d'accès défaillant** (« Broken Access Control »), et la chaîne d'approvisionnement logicielle y figure en 3ᵉ position. **[Vérifié]** — [OWASP Top 10:2025](https://top10.owasp.org/2025), consulté le 2026-10-22 (la page ne précise pas de date de publication).

### 3.2 Vue d'ensemble

| ID | Menace | STRIDE | Impact | Probabilité | Responsable principal |
|---|---|---|---|---|---|
| T-01 | Accès aux plannings d'autres rayons | I, E | Moyen | Élevée | Backend |
| T-02 | IDOR (manipulation d'identifiants) | I, T, E | Élevé | Élevée | Backend |
| T-03 | Fuite de plannings non publiés | I | Moyen | Élevée | Backend |
| T-04 | Fuite du motif d'absence maladie | I | Critique | Moyenne | Backend + BDD |
| T-05 | Abus ou contournement de « Voir en tant que… » | S, E, T, R | Élevé | Moyenne | Backend |
| T-06 | Élévation de privilèges (rôles) | E | Critique | Moyenne | Backend + BDD |
| T-07 | Force brute et bourrage d'identifiants | S | Élevé | Élevée | Architecte (choix auth) + Backend |
| T-08 | Vol de session | S | Élevé | Moyenne | Backend |
| T-09 | Session laissée ouverte sur poste partagé | S | Moyen | Élevée | Backend + Frontend |
| T-10 | CSRF | T, E | Élevé | Moyenne | Backend |
| T-11 | XSS via les notes (ou noms) | I, T, S | Élevé | Moyenne | Frontend + Backend |
| T-12 | Injection SQL | I, T, E | Critique | Faible à Moyenne | Backend + BDD |
| T-13 | Exposition de secrets | I, E | Critique | Moyenne | Tous (audit : Cyber) |
| T-14 | Previews de déploiement branchés sur la production | I, T | Critique | Moyenne | Architecte |
| T-15 | Sauvegardes absentes, non chiffrées ou non testées | I, D | Critique | Élevée | BDD + Documentation |
| T-16 | Journaux contenant des données personnelles ou des secrets | I | Élevé | Élevée | Backend |
| T-17 | Modifications concurrentes et perte de données | T | Moyen | Élevée | Backend + BDD |
| T-18 | Déni de service / épuisement du forfait gratuit | D | Moyen | Moyenne | Architecte + Backend |
| T-19 | Compte d'ex-salarié actif | S, I | Moyen à Élevé | Élevée | Backend + Documentation |
| T-20 | Compromission du compte SUPER_ADMIN | S, E | Critique | Faible à Moyenne | Architecte + Cyber |
| T-21 | Dépendance npm compromise | T, I, E | Critique | Faible à Moyenne | Architecte + Frontend |
| T-22 | Erreur de manipulation en production | T, D | Élevé à Critique | Élevée | BDD + Documentation |
| T-23 | Réponses API mises en cache (CDN, navigateur) | I | Élevé | Moyenne | Backend + Architecte |
| T-24 | Énumération de comptes et abus de la réinitialisation de mot de passe | S, I | Moyen | Moyenne | Backend |
| T-25 | Clickjacking et absence d'en-têtes de sécurité | T, I | Moyen | Faible | Architecte + Frontend |
| T-26 | Absence de traces (répudiation) | R | Moyen | Élevée | Backend + BDD |

### 3.3 Fiches détaillées

> Dans chaque fiche, « Responsable » désigne l'agent qui **conçoit et met en place** la mesure ; l'Agent 5 la vérifie en revue, l'Agent 6 (QA) la teste.

#### T-01 — Accès aux plannings d'autres rayons
- **Scénario.** Un salarié de la boucherie ouvre l'écran planning puis choisit « Caisse » dans un menu, ou appelle `GET /api/plannings?rayon=caisse`. Si seul le menu est filtré dans l'interface, il obtient les données.
- **Impact.** Moyen : divulgation d'horaires et de présences d'autres équipes.
- **Probabilité.** Élevée (curiosité naturelle, très facile).
- **Prévention [Recommandation].** Chaque endpoint de lecture détermine le **périmètre autorisé côté serveur** à partir de l'utilisateur authentifié (et non d'un paramètre envoyé par le client) : salarié → plannings publiés de son rayon (et des créneaux qui le concernent s'il est affecté temporairement ailleurs — **[Décision à prendre par le propriétaire]**) ; manager → rayons qui lui sont attribués ; SUPER_ADMIN → tout. Le filtrage par rayon est appliqué **dans la requête SQL** (`WHERE rayon_id = ANY(:rayons_autorises)`), pas après coup en JavaScript. Les droits sont relus en base à chaque requête (ou cache très court), pour qu'un changement de rayon soit pris en compte immédiatement. Défense en profondeur possible en base (RLS, à étudier à l'étape 2).
- **Détection.** Journaliser les refus 403 (accès interdit) ; alerte si un même compte cumule des refus.
- **Responsable.** Backend (Agent 3) ; matrice des droits : Cyber (L04) ; tests : QA.

#### T-02 — IDOR (Insecure Direct Object Reference)
- **Explication.** Une **IDOR** (« référence directe non sécurisée à un objet ») survient quand l'application utilise un identifiant fourni par l'utilisateur (`/api/employees/1234`, `/api/shifts/abcd`) sans vérifier que **cet** utilisateur a le droit d'accéder à **cet** objet.
- **Scénario.** Un manager du rayon fruits modifie `PATCH /api/shifts/{id}` en remplaçant l'identifiant par celui d'un créneau du rayon boucherie ; ou un salarié appelle `GET /api/employees/{id}/contract` pour lire le contrat d'un collègue.
- **Impact.** Élevé (lecture de contrats, modification de plannings d'autrui).
- **Probabilité.** Élevée : c'est l'une des failles les plus courantes (famille A01 de l'OWASP, voir §3.1).
- **Prévention [Recommandation].**
  - Pour **chaque** opération : charger l'objet **avec la condition d'autorisation dans la même requête** (`WHERE id = :id AND rayon_id = ANY(:rayons_autorises)`) ; si rien n'est trouvé, répondre 404 (ne pas révéler l'existence de l'objet) ou 403 selon la convention retenue par le Backend.
  - Pour une écriture : vérifier le droit sur l'objet **avant** modification **et** sur la nouvelle valeur (un manager ne doit pas pouvoir déplacer un créneau **vers** un rayon qui n'est pas le sien, ni changer le `employee_id` vers un salarié hors périmètre).
  - Les UUID (convention §3 du cadrage) rendent les identifiants difficiles à deviner, mais **ce n'est pas une protection** (cahier des charges §8.4) : la vérification d'autorisation reste obligatoire.
  - Un point d'entrée unique pour les contrôles (fonction `authorize(utilisateur, action, ressource)`) plutôt que des contrôles éparpillés.
  - Interdire l'« affectation de masse » : l'API n'accepte que les champs explicitement autorisés (un salarié qui envoie `"role": "SUPER_ADMIN"` dans son profil doit être ignoré ou refusé).
- **Détection.** Journal des 403/404 sur des identifiants existants ; tests automatisés d'IDOR (QA) pour chaque endpoint.
- **Responsable.** Backend ; tests : QA.

#### T-03 — Fuite de plannings non publiés
- **Scénario.** Un salarié voit le brouillon de la semaine prochaine : (a) l'API renvoie le brouillon et l'interface le cache ; (b) l'API renvoie la version publiée **et** les modifications en cours dans le même objet ; (c) un brouillon est visible via un endpoint secondaire (totaux d'heures, alertes, export, vue mensuelle, vue « absents ») ; (d) une réponse mise en cache par le CDN (voir T-23).
- **Impact.** Moyen (tensions sociales, salariés qui s'organisent sur un horaire qui changera).
- **Probabilité.** Élevée si le modèle de données mélange brouillon et publié.
- **Prévention [Recommandation].** Séparer clairement en base la **version publiée** et le **brouillon** (décision BDD) ; tout endpoint accessible à un salarié ne lit que la version publiée, par construction (requête dédiée), y compris les endpoints de totaux, d'alertes et les futures exports. Revoir la règle quand un créneau est modifié après publication : le salarié continue de voir l'ancienne version publiée jusqu'à la republication (comportement à confirmer : cahier des charges §3.4, **[Décision à prendre par le propriétaire]**).
- **Détection.** Tests QA « salarié consultant un planning non publié » sur **tous** les endpoints lisibles par un salarié.
- **Responsable.** Backend + BDD ; tests : QA.

#### T-04 — Fuite du motif d'absence maladie
- **Scénario.** La réponse de l'API pour la vue mensuelle contient `"reason": "SICK"` pour tout le monde ; l'interface affiche « Absent » mais le motif est visible dans l'onglet réseau du navigateur. Ou la couleur rouge est réservée aux maladies, ce qui révèle le motif.
- **Impact.** Critique (donnée de santé, §1.2).
- **Probabilité.** Moyenne.
- **Prévention.** Règle du §1.2 ; projection différente selon le rôle **côté serveur** ; pas de note libre sur les absences maladie ; vue PostgreSQL masquée pour les diagnostics.
- **Détection.** Test QA : pour chaque rôle, vérifier que le **corps brut** de la réponse API ne contient pas le motif ; journal des consultations détaillées.
- **Responsable.** Backend + BDD ; tests : QA.

#### T-05 — Abus ou contournement de « Voir en tant que… »
- **Explication.** Cette fonction permet au SUPER_ADMIN de voir l'écran tel qu'un autre utilisateur le voit. Mal conçue, elle devient une « usurpation d'identité officielle ».
- **Scénarios.** (a) La fonction remplace la session du SUPER_ADMIN par celle du salarié : toutes les actions sont alors attribuées au salarié dans les journaux. (b) Le mode aperçu est seulement un drapeau côté navigateur : en appelant l'API directement, le SUPER_ADMIN (ou un attaquant ayant volé sa session) peut **écrire** au nom d'autrui. (c) Un manager ajoute un paramètre `?viewAs=<id>` ou un en-tête `X-View-As` et obtient la vue d'un autre. (d) Le mode reste actif sans que l'administrateur s'en rende compte et il croit modifier en tant que lui-même.
- **Impact.** Élevé (actions non attribuables, contournement des droits, traces faussées).
- **Probabilité.** Moyenne.
- **Prévention [Recommandation — exigences non négociables].**
  1. **La session reste celle du SUPER_ADMIN.** Aucun jeton ou cookie au nom de l'utilisateur cible n'est créé. L'identifiant de l'utilisateur cible est un **paramètre de lecture** traité par le serveur.
  2. Le serveur vérifie à **chaque requête** que l'appelant est SUPER_ADMIN avant d'accepter le paramètre « voir en tant que » ; pour tout autre rôle, le paramètre est **refusé** (403) et journalisé.
  3. En mode aperçu, **toute requête d'écriture est refusée côté serveur** (méthodes POST/PUT/PATCH/DELETE → 403 avec code d'erreur explicite, par ex. `PREVIEW_READ_ONLY`), quelle que soit l'interface.
  4. Le serveur calcule les données « comme si » il s'agissait de l'utilisateur cible (même filtrage : publié seulement, rayon, motif masqué) — c'est l'intérêt de la fonction : vérifier ce que voit réellement la personne.
  5. Début et fin d'aperçu journalisés (qui, quelle cible, quand).
  6. Bandeau permanent et très visible dans l'interface, bouton de sortie toujours accessible, sortie automatique à l'expiration (par ex. 30 min) — **[Recommandation]** côté Frontend, mais la sécurité repose sur les points 1 à 3.
  7. Pas d'aperçu d'un autre compte SUPER_ADMIN (il n'y en a qu'un, mais la règle évite les surprises futures).
- **Détection.** Journal d'audit ; test QA : en mode aperçu, une écriture directe sur l'API échoue.
- **Responsable.** Backend ; interface : Frontend ; tests : QA.

#### T-06 — Élévation de privilèges
- **Explication.** Obtenir plus de droits que ceux attribués (salarié → manager, manager → SUPER_ADMIN).
- **Scénarios.** Le rôle est stocké dans un jeton (JWT, jeton signé contenant des informations) ou dans le stockage local du navigateur et l'API lui fait confiance ; un endpoint d'administration (`/api/admin/...`) n'est protégé que par l'absence de lien dans le menu ; un manager peut s'attribuer un rayon supplémentaire ; un manager peut promouvoir un salarié manager ; le premier compte créé devient automatiquement administrateur (route d'initialisation laissée ouverte).
- **Impact.** Critique.
- **Probabilité.** Moyenne.
- **Prévention [Recommandation].** Rôles et rayons attribués lus **en base** côté serveur à chaque requête (un jeton éventuel ne contient que l'identité, ou alors il est de très courte durée et le rôle est revérifié pour les actions sensibles) ; seules les actions SUPER_ADMIN peuvent modifier un rôle ou un rattachement de rayon ; refus par défaut (« deny by default ») : toute route sans règle d'autorisation explicite est refusée ; **aucune route d'initialisation** accessible en production (le compte SUPER_ADMIN initial est créé par une procédure manuelle documentée, voir §4.9) ; le rôle SUPER_ADMIN ne peut être attribué que par un SUPER_ADMIN avec réauthentification + MFA.
- **Détection.** Journal « changement de rôle » avec alerte (e-mail au propriétaire) ; revue mensuelle de la liste des managers et SUPER_ADMIN.
- **Responsable.** Backend + BDD.

#### T-07 — Force brute et bourrage d'identifiants
- **Explication.** La **force brute** consiste à essayer beaucoup de mots de passe sur un compte. Le **bourrage d'identifiants** (« credential stuffing ») consiste à réessayer des couples e-mail / mot de passe volés sur d'autres sites, en espérant que la personne réutilise le même mot de passe.
- **Scénario.** Un robot teste les 10 000 mots de passe les plus courants sur l'adresse du propriétaire ; ou une liste de fuites contient l'adresse personnelle d'un manager avec son mot de passe habituel.
- **Impact.** Élevé (Critique si le compte visé est SUPER_ADMIN).
- **Probabilité.** Élevée (attaques automatisées permanentes sur Internet).
- **Prévention.** Exigences §4 : MFA pour SUPER_ADMIN (et managers, à décider), liste de mots de passe interdits, ralentissement progressif et verrouillage temporaire, limitation par compte **et** par adresse IP, messages d'erreur identiques (« Identifiants incorrects »).
- **Détection.** Journal des échecs de connexion ; alerte si > N échecs sur un compte ou depuis une IP ; notification au propriétaire en cas d'échec sur le compte SUPER_ADMIN.
- **Responsable.** Architecte (choix du produit d'authentification) + Backend.

#### T-08 — Vol de session
- **Explication.** Après connexion, le navigateur garde un **jeton de session** (souvent un cookie). Qui vole ce jeton est connecté à la place de l'utilisateur, **sans connaître le mot de passe ni le MFA**.
- **Scénarios.** Vol du cookie par XSS (T-11) si le cookie est lisible en JavaScript ; jeton stocké dans `localStorage` ; jeton présent dans une URL (historique, journaux, en-tête Referer) ; logiciel malveillant sur l'ordinateur ; fixation de session (l'attaquant impose un identifiant de session avant la connexion).
- **Impact.** Élevé.
- **Probabilité.** Moyenne.
- **Prévention.** Exigences §4.4 à §4.6 : cookie `HttpOnly`, `Secure`, `SameSite`, préfixe `__Host-` ; jamais de jeton dans l'URL ni dans `localStorage` **[Recommandation]** ; nouvel identifiant de session après connexion et après changement de droits ; expiration et révocation côté serveur ; HTTPS partout.
- **Détection.** Liste des sessions actives visible par l'utilisateur et le SUPER_ADMIN, avec bouton « déconnecter partout » **[Recommandation]** ; journal des connexions (date, appareil approximatif).
- **Responsable.** Backend (+ choix du produit par l'Architecte).

#### T-09 — Session laissée ouverte sur un poste partagé
- **Scénario.** Un manager consulte le planning sur le PC du bureau ou de la salle de pause et part sans se déconnecter ; le suivant modifie des horaires ou lit des absences.
- **Impact.** Moyen.
- **Probabilité.** Élevée **[Hypothèse]** en magasin.
- **Prévention.** Délais d'inactivité courts pour les rôles qui écrivent (§4.5) ; bouton « Se déconnecter » visible partout ; case « Rester connecté » **désactivée par défaut**, et **[Décision à prendre par le propriétaire]** : interdite pour managers et SUPER_ADMIN ; réauthentification pour les actions sensibles (publication ? changement de rôle, saisie d'absence maladie).
- **Détection.** Journal des actions (permet au moins de reconstituer après coup).
- **Responsable.** Backend + Frontend ; consignes : Documentation.

#### T-10 — CSRF (Cross-Site Request Forgery)
- **Explication.** **CSRF** (« falsification de requête intersite ») : un site piégé fait envoyer par le navigateur de la victime, connectée à RaynoxPlanning, une requête que la victime n'a pas voulue (par ex. « publier le planning » ou « passer X manager »). Le navigateur joint automatiquement le cookie de session.
- **Impact.** Élevé (actions à l'insu de l'utilisateur).
- **Probabilité.** Moyenne (réduite par les navigateurs modernes, mais pas nulle).
- **Prévention [Recommandation, appuyée sur OWASP].** L'OWASP recommande un jeton anti-CSRF (jeton synchronisé côté serveur, ou « double soumission signée ») et/ou la vérification des en-têtes `Origin` / `Sec-Fetch-Site` pour rejeter les requêtes intersites, et considère `SameSite` comme une **défense complémentaire** et non suffisante ; aucune modification d'état ne doit passer par une requête `GET`. **[Vérifié]** — [OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html), consulté le 2026-10-22. Pour RaynoxPlanning : `SameSite=Lax` ou `Strict` **+** vérification de `Origin` sur toutes les requêtes d'écriture **+** jeton anti-CSRF ou en-tête personnalisé obligatoire ; CORS (règle du navigateur qui décide quels sites peuvent appeler l'API) restreint à l'origine exacte de l'application, jamais `*` avec les cookies.
- **Détection.** Journaliser les requêtes rejetées pour origine invalide.
- **Responsable.** Backend.

#### T-11 — XSS via les notes (ou les noms)
- **Explication.** **XSS** (« Cross-Site Scripting », injection de script) : un utilisateur saisit du texte contenant du code (par ex. `<img src=x onerror=...>`) ; si l'application l'insère tel quel dans la page, ce code s'exécute dans le navigateur des autres utilisateurs et peut agir en leur nom ou voler des données.
- **Scénario.** Un salarié (ou un manager) écrit une note contenant un script ; quand le SUPER_ADMIN survole la note, le script envoie toutes les données affichées vers un serveur externe ou déclenche des requêtes API.
- **Impact.** Élevé (Critique si cela touche le SUPER_ADMIN).
- **Probabilité.** Moyenne. React échappe le texte par défaut **[Non vérifié pour la version retenue — à vérifier à l'étape 2]**, mais l'usage de `dangerouslySetInnerHTML`, de bibliothèques d'info-bulles qui interprètent du HTML, ou de liens `javascript:` réintroduit le risque.
- **Prévention [Recommandation].** Notes en **texte brut** uniquement (pas de HTML, pas de Markdown dans la v1) ; affichage toujours échappé ; interdiction de `dangerouslySetInnerHTML` (règle de lint) ; limite de longueur côté serveur ; politique **CSP** (Content Security Policy : en-tête HTTP qui indique au navigateur quels scripts il a le droit d'exécuter) stricte, sans `unsafe-inline` pour les scripts ; les futurs exports PDF/Excel doivent aussi neutraliser les contenus (formules Excel commençant par `=`, `+`, `-`, `@` : « injection CSV »).
- **Détection.** En-tête CSP en mode rapport (`report-to`) pour remonter les violations ; tests QA avec charges XSS classiques dans les notes, noms et libellés.
- **Responsable.** Frontend + Backend.

#### T-12 — Injection SQL
- **Explication.** L'**injection SQL** survient quand un texte saisi par l'utilisateur est collé dans une requête SQL et interprété comme du code (par ex. un nom `x'; DROP TABLE shift; --`).
- **Impact.** Critique (lecture ou destruction de toute la base).
- **Probabilité.** Faible si la règle ci-dessous est respectée ; Moyenne sinon (requêtes de recherche, de tri ou de filtre construites « à la main »).
- **Prévention.** Exigence impérative n° 4 du cahier des charges : requêtes **paramétrées** ou ORM (outil qui génère le SQL) correctement utilisé ; jamais de concaténation de texte dans du SQL, y compris pour `ORDER BY` et les noms de colonnes (liste blanche) ; rôle applicatif sans droit de modifier le schéma (§5), ce qui limite les dégâts.
- **Détection.** Revue de code ciblée (recherche de concaténations dans les requêtes) ; outils d'analyse statique **[Recommandation]** ; erreurs SQL inattendues journalisées (sans la requête complète si elle contient des données).
- **Responsable.** Backend + BDD.

#### T-13 — Exposition de secrets
- **Scénarios.**
  - **Variables `VITE_*`** : Vite intègre dans le code envoyé au navigateur toute variable préfixée `VITE_` et sa documentation précise qu'elles ne doivent pas contenir d'informations sensibles comme des clés d'API. **[Vérifié]** — [Vite, « Env Variables and Modes »](https://vite.dev/guide/env-and-mode), consulté le 2026-10-22.
  - **Bundle** : un secret importé par erreur dans un fichier partagé front/back finit dans le JavaScript public.
  - **Historique Git** : un `.env` commité puis supprimé reste dans l'historique ; un dépôt rendu public plus tard expose tout.
  - **Logs** : la chaîne de connexion affichée au démarrage ou dans une trace d'erreur.
  - **Messages d'erreur** : une erreur 500 qui renvoie au navigateur la requête SQL, le nom d'hôte de la base ou une trace complète.
  - **Captures d'écran, tickets, messages à un assistant IA** : le propriétaire colle un message d'erreur contenant un secret.
- **Impact.** Critique (accès complet à la base).
- **Probabilité.** Moyenne.
- **Prévention.** Cahier des charges §8 (intégralement applicable) ; en plus **[Recommandation]** : détecteur de secrets en local (avant commit) **et** dans la chaîne de déploiement ; analyse de l'historique Git complet avant tout passage du dépôt en public ; recherche automatique, sur le bundle compilé, de motifs sensibles (`postgres://`, `password`, noms des variables serveur) ; messages d'erreur génériques vers le client (format d'erreur du cadrage §3) et détails uniquement dans les journaux serveur, eux-mêmes expurgés ; variables d'environnement marquées « secret » dans l'hébergeur quand c'est possible.
- **Détection.** Détecteurs de secrets ; alertes des hébergeurs de code (analyse de secrets) **[Non vérifié pour le service retenu]**.
- **Réaction.** Procédure §8.9 du cahier des charges : arrêter le déploiement, **révoquer et régénérer** le secret (le supprimer du code ne suffit pas), vérifier les accès, documenter l'incident.
- **Responsable.** Tous ; audit : Cyber ; vérification du bundle : Frontend ; procédure : Documentation.

#### T-14 — Previews de déploiement branchés sur des données de production
- **Explication.** Les hébergeurs comme Netlify créent automatiquement une version de test du site pour chaque branche ou demande de fusion (« deploy preview »), à une adresse distincte.
- **Constat.** Par défaut sur Netlify, une variable d'environnement a **une seule valeur pour tous les contextes de déploiement** (production, deploy previews, branches) ; il faut définir explicitement une valeur par contexte pour que les previews utilisent autre chose. **[Vérifié]** — [Netlify Docs, « Environment variables overview »](https://docs.netlify.com/build/environment-variables/overview/), consulté le 2026-10-22.
- **Scénario.** Une branche expérimentale (code non relu, contrôles d'accès incomplets, migration destructive) est déployée en preview **avec la chaîne de connexion de production** : elle lit ou modifie les vraies données, à une URL que personne ne surveille.
- **Impact.** Critique.
- **Probabilité.** Moyenne (c'est le comportement par défaut).
- **Prévention [Recommandation — exigence non négociable].** Trois environnements distincts : **local** (données fictives), **préproduction/preview** (base séparée, données fictives), **production**. Les secrets de production ne sont définis **que** pour le contexte « Production ». Les previews pointent vers une base de test ou n'ont **pas** de base. Les previews sont protégées (mot de passe ou accès restreint de l'hébergeur) **[Non vérifié : disponibilité selon le forfait]**. Les migrations ne s'exécutent jamais automatiquement en production depuis une preview.
- **Détection.** Revue de la configuration des variables par contexte dans la checklist de déploiement (§9).
- **Responsable.** Architecte ; vérification : Cyber ; procédure : Documentation.

#### T-15 — Sauvegardes absentes, non chiffrées ou non testées
- **Scénarios.** Le forfait gratuit ne fait pas de sauvegarde (ou les conserve peu de temps) **[Non vérifié — étape 2]** ; le propriétaire télécharge une sauvegarde sur son ordinateur ou sur une clé USB non chiffrée, puis la perd ; la sauvegarde existe mais n'a jamais été restaurée et s'avère inutilisable le jour J ; la sauvegarde est sur le même compte que la base et disparaît avec lui.
- **Impact.** Critique (perte définitive ou fuite totale).
- **Probabilité.** Élevée (problème très courant dans les petits projets **[Hypothèse]**).
- **Prévention [Recommandation].** Exigence impérative n° 9 : sauvegardes **restaurables et testées**. Sauvegarde automatique quotidienne (au minimum) + sauvegarde manuelle avant chaque migration ; au moins une copie hors du fournisseur principal ; copies **chiffrées** (avec une clé ou phrase de passe conservée hors du même support) ; test de restauration **sur une base séparée**, au moins une fois par trimestre et après chaque changement d'infrastructure, avec vérification documentée (nombre de lignes, dernières modifications) ; durée de conservation des sauvegardes cohérente avec le RGPD (une donnée supprimée de la base subsiste dans les sauvegardes jusqu'à leur expiration — à documenter dans le registre).
- **Détection.** Contrôle que la dernière sauvegarde a moins de 24 h ; journal des tests de restauration.
- **Responsable.** BDD (stratégie) ; Documentation (procédure pas à pas) ; vérification : Cyber.

#### T-16 — Journaux contenant des données personnelles ou des secrets
- **Scénario.** Le backend journalise le corps complet des requêtes (dont le mot de passe saisi à la connexion, ou une note), les en-têtes (dont le cookie de session), ou les objets renvoyés (dont des absences maladie). Les journaux sont conservés chez l'hébergeur, lisibles par d'autres personnes, sans durée limite.
- **Impact.** Élevé.
- **Probabilité.** Élevée (c'est le comportement par défaut de beaucoup de bibliothèques en mode « debug »).
- **Prévention.** Règles du §6.2 (liste de ce qu'on n'écrit jamais) ; journalisation **structurée** avec une liste blanche de champs ; masquage automatique des champs sensibles ; mode « debug » interdit en production.
- **Détection.** Revue périodique d'un échantillon de journaux (checklist §9).
- **Responsable.** Backend.

#### T-17 — Modifications concurrentes et perte de données (intégrité)
- **Scénario.** Deux managers (ou un manager et le SUPER_ADMIN) ouvrent la même semaine ; chacun modifie des créneaux ; le second qui sauvegarde écrase silencieusement le travail du premier. Variante : double clic sur « Publier » → deux publications ; un onglet ancien resté ouvert republie une version obsolète.
- **Impact.** Moyen (perte de travail, planning faux publié).
- **Probabilité.** Élevée (scénario explicitement listé par le cahier des charges, §1 Agent 6).
- **Prévention [Recommandation].** Verrouillage optimiste (cadrage §3) : chaque planning a un numéro de version ; l'écriture précise la version lue ; si la version a changé, le serveur répond **409 Conflict** et l'interface propose de recharger ; publications **idempotentes** (rejouer la même requête ne crée pas de doublon) ; transactions pour les opérations multi-lignes (duplication de semaine, publication) ; contraintes d'intégrité en base (pas de créneau sans salarié, fin > début, etc. — à définir par la BDD).
- **Détection.** Journal des conflits 409 ; journal de publication (qui, quand, quelle version).
- **Responsable.** Backend + BDD ; tests : QA.

#### T-18 — Déni de service ou épuisement du forfait gratuit
- **Explication.** Le **déni de service** consiste à rendre l'application indisponible, par saturation volontaire ou accidentelle. Avec un forfait gratuit, il suffit parfois d'atteindre le quota mensuel (nombre d'appels de fonctions, temps de calcul, bande passante, stockage, connexions à la base) pour que le service soit coupé ou facturé.
- **Scénarios.** Un robot appelle l'API de connexion en boucle ; un bogue dans l'interface déclenche une requête à chaque rendu ; une requête sans pagination charge des années de créneaux ; un calcul d'alertes coûteux sur toute l'année à chaque affichage.
- **Impact.** Moyen (indisponibilité du planning, éventuelle facturation surprise).
- **Probabilité.** Moyenne.
- **Prévention [Recommandation].** Limitation du débit (« rate limiting ») au moins sur la connexion, la réinitialisation et les écritures ; pagination et plafonds de période (ex. max 6 semaines par requête) ; taille maximale des corps de requête ; délais d'exécution courts ; connaître les quotas du forfait et activer les alertes de consommation et, si possible, un plafond de dépenses **[Non vérifié — étape 2]** ; pas de fonctionnalité qui dépend d'un service payant à l'usage sans plafond.
- **Détection.** Tableau de bord de consommation consulté chaque semaine au début (à mettre dans la formation) ; alertes de quota.
- **Responsable.** Architecte (quotas, choix) + Backend (limitations).

#### T-19 — Compte d'ex-salarié encore actif
- **Scénario.** Un manager quitte l'entreprise ; son compte reste actif et sa session reste ouverte sur son téléphone personnel ; il continue à consulter, voire à modifier les plannings.
- **Impact.** Moyen à Élevé.
- **Probabilité.** Élevée (oubli classique).
- **Prévention [Recommandation].** Fonction « Désactiver le compte » (pas de suppression immédiate, pour garder l'historique) qui **révoque toutes les sessions** immédiatement ; date de fin de contrat → désactivation automatique proposée ou rappel au SUPER_ADMIN ; procédure de départ dans le guide d'administration ; revue trimestrielle des comptes actifs vs. salariés présents.
- **Détection.** Rapport « comptes actifs sans contrat en cours » ; journal des connexions de comptes dont le contrat est terminé.
- **Responsable.** Backend (fonction) + Documentation (procédure) ; BDD (lien compte ↔ contrat).

#### T-20 — Compromission du compte SUPER_ADMIN
- **Scénario.** Hameçonnage (faux e-mail « votre compte Netlify va être suspendu »), mot de passe réutilisé ailleurs, ordinateur infecté, téléphone volé avec l'application d'authentification déverrouillée.
- **Impact.** Critique : accès fonctionnel à tout ; si le même mot de passe protège aussi l'hébergeur ou la console de la base, **compromission totale**.
- **Probabilité.** Faible à Moyenne.
- **Prévention [Recommandation].** MFA obligatoire (§4.3), idéalement résistant à l'hameçonnage (clé de sécurité / passkey) ; mot de passe unique, long, dans un gestionnaire de mots de passe ; **MFA aussi sur tous les comptes techniques** (hébergeur, fournisseur de base de données, dépôt Git, messagerie de récupération) — ce sont souvent les vrais maillons faibles ; le compte SUPER_ADMIN de l'application n'est **pas** le même identifiant que les comptes techniques ; réauthentification pour les actions critiques ; codes de récupération imprimés et rangés hors ligne ; ordinateur et téléphone à jour.
- **Détection.** Notification au propriétaire à chaque connexion SUPER_ADMIN depuis un nouvel appareil et à chaque changement de rôle, de mot de passe ou de MFA **[Recommandation]**.
- **Responsable.** Architecte (capacités du produit d'authentification) ; Cyber ; Documentation (hygiène du propriétaire).

#### T-21 — Fournisseur compromis (dépendance npm)
- **Explication.** Une application moderne embarque des centaines de bibliothèques tierces (dépendances). Si l'une d'elles est piratée ou remplacée par une version malveillante, son code s'exécute chez nous : à l'installation (`postinstall`), à la compilation (accès aux variables d'environnement, donc aux secrets de build) ou dans le navigateur des utilisateurs. Les défaillances de la chaîne d'approvisionnement logicielle figurent dans l'OWASP Top 10:2025 (A03) **[Vérifié]** — [OWASP Top 10:2025](https://top10.owasp.org/2025), consulté le 2026-10-22.
- **Impact.** Critique.
- **Probabilité.** Faible à Moyenne.
- **Prévention [Recommandation].** Peu de dépendances, choisies pour leur maintenance et leur popularité ; fichier de verrouillage (`package-lock.json` ou équivalent) commité et installation reproductible (`npm ci`) ; mises à jour regroupées et relues plutôt qu'automatiques sans contrôle ; outil d'alerte de vulnérabilités (audit des dépendances) ; méfiance envers les noms proches de paquets connus (« typosquatting ») ; les secrets de **production** ne sont pas disponibles à l'étape de build si le backend n'en a besoin qu'à l'exécution (portée des variables, à vérifier à l'étape 2) ; pas de script tiers chargé depuis un CDN sans vérification d'intégrité (SRI).
- **Détection.** Alertes d'audit des dépendances ; revue des changements du fichier de verrouillage.
- **Responsable.** Architecte (politique) + Frontend/Backend (application).

#### T-22 — Erreur de manipulation du propriétaire en production
- **Scénarios.** Requête `UPDATE`/`DELETE` sans `WHERE` dans la console de la base de production ; restauration d'une sauvegarde sur la mauvaise base ; migration lancée sur la production au lieu de la préproduction ; suppression d'un rayon qui supprime en cascade tous ses plannings ; secret collé dans une capture d'écran partagée.
- **Impact.** Élevé à Critique.
- **Probabilité.** Élevée **[Hypothèse]** (propriétaire débutant en administration).
- **Prévention [Recommandation].** Au quotidien, le propriétaire utilise le **rôle lecture seule** pour consulter la base (§5) ; les écritures en production passent par l'application ou par des scripts relus et testés en préproduction ; sauvegarde manuelle avant toute intervention ; environnements visuellement différents (bandeau rouge « PRODUCTION » dans l'application et, si possible, dans l'outil de base) ; suppressions « douces » (désactivation) plutôt que suppressions physiques pour salariés et rayons ; pas de `ON DELETE CASCADE` sur les données métier importantes sans décision explicite (BDD) ; procédures du guide avec étape « retour arrière ».
- **Détection.** Journal d'audit ; journaux de la base (si disponibles) ; contrôles de cohérence après intervention.
- **Responsable.** BDD + Documentation ; Cyber (revue des procédures).

#### T-23 — Réponses API mises en cache
- **Scénario.** Une réponse contenant le planning d'un manager (brouillons inclus) est mise en cache par le CDN (réseau de serveurs de l'hébergeur qui garde des copies pour accélérer) ou par un proxy, puis servie à un salarié qui appelle la même URL. Ou le navigateur d'un poste partagé garde en cache des pages personnelles.
- **Impact.** Élevé.
- **Probabilité.** Moyenne (dépend de la configuration par défaut de l'hébergeur **[Non vérifié — étape 2]**).
- **Prévention [Recommandation].** Toutes les réponses d'API authentifiées portent `Cache-Control: private, no-store` ; jamais de cache partagé sur des réponses dépendant de l'utilisateur ; vérifier le comportement du CDN.
- **Détection.** Test QA : deux utilisateurs différents, même URL, réponses différentes ; vérification des en-têtes dans la checklist.
- **Responsable.** Backend + Architecte.

#### T-24 — Énumération de comptes et abus de la réinitialisation
- **Scénario.** Le formulaire « mot de passe oublié » répond « adresse inconnue » ou « e-mail envoyé » selon le cas : un attaquant sait quelles adresses existent. Ou le lien de réinitialisation n'expire jamais, est réutilisable, ou est prévisible.
- **Impact.** Moyen (Élevé si la réinitialisation permet de prendre le contrôle d'un compte).
- **Probabilité.** Moyenne.
- **Prévention.** Exigences §4.8.
- **Responsable.** Backend.

#### T-25 — Clickjacking et en-têtes de sécurité
- **Explication.** Le **clickjacking** consiste à afficher l'application dans un cadre invisible sur un site piégé pour faire cliquer l'utilisateur sur « Publier » à son insu.
- **Prévention [Recommandation].** En-têtes HTTP : `Content-Security-Policy` avec `frame-ancestors 'none'`, `Strict-Transport-Security` (forcer HTTPS), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` ou plus strict, `Permissions-Policy` restrictive.
- **Responsable.** Architecte + Frontend ; vérification : Cyber.

#### T-26 — Absence de traces (répudiation)
- **Scénario.** Un planning publié a été modifié, un salarié conteste ; personne ne peut dire qui a changé quoi. Ou un administrateur malveillant efface les traces.
- **Prévention.** Journal d'audit du §6, en **ajout seul** (le rôle applicatif peut insérer mais ni modifier ni supprimer les lignes, §5).
- **Responsable.** Backend + BDD.

---

## 4. Exigences pour la solution d'authentification

Ces exigences s'appliquent **quel que soit le produit choisi** par l'Architecte (bibliothèque intégrée, Supabase Auth, service tiers…). Exigence impérative du cahier des charges : solution d'authentification **éprouvée** (§8.6) — **[Recommandation]** ne pas développer soi-même la cryptographie, le stockage des mots de passe ou le MFA.

### 4.1 Stockage des mots de passe

- **Jamais en clair**, jamais chiffrés de façon réversible : on stocke une **empreinte** (« hash ») calculée par un algorithme volontairement lent, avec un **sel** (valeur aléatoire propre à chaque mot de passe).
- Paramètres minimaux recommandés par l'OWASP **[Vérifié]** — [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), consulté le 2026-10-22 :

| Algorithme | Paramètres minimaux OWASP | Remarque |
|---|---|---|
| **Argon2id** (préféré) | mémoire 19 MiB (`m=19456`), 2 itérations (`t=2`), parallélisme 1 (`p=1`) | Configurations équivalentes proposées, ex. `m=12288, t=3, p=1` |
| scrypt | `N=2^17`, `r=8`, `p=1` | Si Argon2id indisponible |
| bcrypt | facteur de coût ≥ 10 | Limite d'entrée de **72 octets** : imposer une longueur maximale cohérente |
| PBKDF2 | HMAC-SHA256, 600 000 itérations | Seulement si une conformité FIPS l'impose |

- La CNIL recommande également une fonction non réversible avec sel ou clé et cite scrypt et Argon2 **[Vérifié]** — [CNIL, « Mots de passe : recommandations pour maîtriser sa sécurité »](https://cnil.fr/mot-de-passe), consulté le 2026-10-22.
- **[Recommandation]** Argon2id, paramètres OWASP minimaux ou supérieurs, à ajuster pour que le calcul reste compatible avec la mémoire et le temps d'exécution des fonctions serveur (à vérifier à l'étape 2). Si le produit d'authentification impose bcrypt, c'est acceptable avec un coût ≥ 10 (12 de préférence **[Recommandation]**).

### 4.2 Politique de mots de passe

Ce que disent les références :

- **NIST SP 800-63B (révision 4)** **[Vérifié]** — [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html), consulté le 2026-10-22 (§3.1.1.2 et §3.2.2) :
  - longueur minimale **15 caractères** si le mot de passe est le seul facteur ; **8 caractères** s'il est utilisé avec un second facteur ;
  - accepter au moins **64 caractères** ;
  - **pas de règles de composition** imposées (« une majuscule, un chiffre… ») ;
  - **pas de changement périodique forcé**, seulement en cas de compromission ;
  - vérification contre une **liste de mots de passe interdits** (courants, devinables, ayant fuité) ;
  - limiter les échecs consécutifs à **100 au maximum** par compte (des limites plus basses sont permises).
- **CNIL (délibération 2022-100)** **[Vérifié]** — [CNIL, recommandations mots de passe](https://cnil.fr/mot-de-passe), consulté le 2026-10-22 :
  - mot de passe seul : entropie d'au moins **80 bits** (par ex. 12 caractères mêlant 4 types, ou 14 caractères sans caractère spécial, ou une phrase de passe d'au moins 7 mots) ;
  - avec restriction d'accès (temporisation, limitation des tentatives, blocage après 10 échecs…) : **50 bits** ;
  - renouvellement périodique non recommandé pour les comptes standards, mais **recommandé pour les comptes à privilèges** ;
  - double authentification jugée plus sûre ; renvoi vers le guide ANSSI pour les besoins plus forts.
- **ANSSI**, « Recommandations relatives à l'authentification multifacteur et aux mots de passe », v2.0 du 8 octobre 2021, cosigné par la CNIL : **[Non vérifié en détail]** — la page officielle [cyber.gouv.fr](https://cyber.gouv.fr/publications/recommandations-relatives-lauthentification-multifacteur-et-aux-mots-de-passe) n'a pas pu être lue par l'outil le 2026-10-22, et une source secondaire signale une possible mise à jour en 2026. **Action** : l'Agent 5 (ou le propriétaire) doit lire la version en vigueur avant validation définitive de la politique.

**Politique proposée [Recommandation] :**

| Règle | Salarié | Manager | SUPER_ADMIN |
|---|---|---|---|
| Longueur minimale | 12 caractères (phrase de passe encouragée) — **[Décision à prendre par le propriétaire]** : 15 pour s'aligner sur le NIST « facteur unique » au prix d'une ergonomie moindre | 12 (avec MFA) / 15 (sans MFA) | 15 minimum, généré par un gestionnaire de mots de passe |
| Longueur maximale acceptée | ≥ 64 (dans la limite de l'algorithme, cf. bcrypt 72 octets) | idem | idem |
| Règles de composition | Aucune imposée ; indicateur de robustesse | idem | idem |
| Liste de mots de passe interdits | Oui (courants, fuités, contexte : « raynox », nom du magasin, prénom, « planning ») | Oui | Oui |
| Changement périodique | Non (sauf compromission) | Non | **[Décision à prendre par le propriétaire]** : non si MFA résistant à l'hameçonnage, sinon annuel (CNIL : recommandé pour comptes à privilèges) |
| Vérification contre les fuites connues | **[Recommandation]** via un service de type « k-anonymat » (seul un préfixe d'empreinte est envoyé) — à valider à l'étape 2 | idem | idem |

### 4.3 MFA (authentification multifacteur)

- **Explication.** Le **MFA** exige, en plus du mot de passe, une seconde preuve d'une autre nature : un code à usage unique généré par une application (**TOTP**), une clé de sécurité physique ou une **passkey** (clé d'accès liée à l'appareil, standard WebAuthn/FIDO2).
- **SUPER_ADMIN : MFA obligatoire. Non négociable [Recommandation — exigence bloquante].** Méthode : passkey ou clé de sécurité de préférence (résistantes à l'hameçonnage), TOTP acceptable ; **pas de SMS** comme facteur principal (risque de détournement de numéro, « SIM swapping », signalé par l'ANSSI selon des sources secondaires **[Non vérifié en source primaire]**).
- **Managers : [Recommandation] MFA fortement recommandé**, car ils accèdent aux contrats et aux absences (dont maladie selon la décision §1.2) et peuvent modifier/publier. **[Décision à prendre par le propriétaire]** : obligatoire (recommandé par l'Agent 5) ou optionnel. Si les managers voient le motif maladie, l'Agent 5 considère le MFA comme **obligatoire** pour eux.
- **Salariés : optionnel**, proposé.
- Codes de récupération à usage unique fournis à l'activation du MFA, stockés hachés.
- Toute modification du MFA (ajout, suppression, réinitialisation) exige une réauthentification et est journalisée et notifiée.

### 4.4 Cookies de session

Recommandations OWASP **[Vérifié]** — [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), consulté le 2026-10-22 :

| Attribut | Rôle | Valeur exigée |
|---|---|---|
| `HttpOnly` | Le JavaScript de la page ne peut pas lire le cookie (limite le vol par XSS) | Obligatoire |
| `Secure` | Le cookie n'est envoyé qu'en HTTPS | Obligatoire |
| `SameSite` | Le cookie n'est pas envoyé (ou moins) lors de requêtes venant d'autres sites (limite le CSRF) | `Lax` minimum, `Strict` si l'ergonomie le permet ; jamais `None` |
| Préfixe `__Host-` | Garantit `Secure`, pas d'attribut `Domain`, `Path=/` : le cookie ne peut pas être posé par un sous-domaine | **[Recommandation]** obligatoire si le produit le permet |
| Identifiant de session | Aléatoire cryptographique, au moins 64 bits d'entropie (128 bits si généré soi-même) | Obligatoire |
| Régénération | Nouvel identifiant après connexion et changement de privilèges | Obligatoire |

**[Recommandation]** Si le produit d'authentification utilise des jetons JWT, ils ne doivent pas être stockés dans `localStorage` ; préférer un cookie `HttpOnly` ; durée de vie courte + jeton de rafraîchissement révocable ; et les droits (rôle, rayons) relus en base pour les opérations sensibles (voir T-06).

### 4.5 Durée de session

Références : OWASP suggère 15–30 min d'inactivité pour une application à faible risque, 2–5 min pour une application à forte valeur, et donne 4–8 h comme exemple de durée absolue pour une application utilisée sur une journée de travail **[Vérifié]** (même source qu'au §4.4). Le NIST, pour le niveau AAL2 (authentification à deux facteurs), indique une réauthentification au plus toutes les 24 h et après au plus 1 h d'inactivité **[Vérifié]** ([NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html), consulté le 2026-10-22).

**Proposition [Recommandation] — [Décision à prendre par le propriétaire] sur les valeurs exactes :**

| Rôle | Inactivité max | Durée absolue max | Remarque |
|---|---|---|---|
| Salarié (lecture seule) | 7 jours sur appareil personnel avec « rester connecté » ; 30 min sinon | 30 jours | Compromis ergonomie : consultation sur téléphone personnel. À baisser si les postes partagés sont fréquents. |
| Manager | 30 min | 12 h | Pas de « rester connecté » |
| SUPER_ADMIN | 15 min | 8 h | Réauthentification (mot de passe + MFA) pour les actions critiques : changement de rôle, attribution de rayon, suppression, export, réinitialisation d'un compte |

Les délais sont **contrôlés côté serveur** ; un minuteur dans l'interface n'est qu'un confort.

### 4.6 Révocation

- Déconnexion = invalidation **côté serveur** (supprimer le cookie ne suffit pas, OWASP §4.4).
- Révocation de **toutes** les sessions d'un utilisateur : à sa désactivation, à un changement de mot de passe, à un changement de rôle ou de rayon, à la réinitialisation du MFA, et à la demande (« déconnecter tous mes appareils »).
- Le SUPER_ADMIN peut révoquer les sessions de n'importe quel utilisateur.
- **[Recommandation à vérifier à l'étape 2]** : si le produit utilise des JWT non révocables, la révocation n'est effective qu'à leur expiration : leur durée doit alors être très courte (quelques minutes).

### 4.7 Verrouillage et ralentissement après échecs

**[Recommandation]**, compatible NIST (≤ 100 échecs) et CNIL (temporisation, limitation, blocage après 10 échecs avec procédure de déblocage adaptée) :

- ralentissement progressif dès le 3ᵉ échec consécutif sur un compte (délai croissant) ;
- verrouillage **temporaire** (ex. 15 min) après 10 échecs, puis déblocage par réinitialisation par e-mail ou par le SUPER_ADMIN ; pas de verrouillage définitif automatique (sinon un attaquant peut bloquer volontairement tous les comptes : déni de service) ;
- limitation par adresse IP en parallèle (contre le bourrage d'identifiants qui teste un mot de passe par compte) ;
- même message et même temps de réponse que le compte existe ou non ;
- notification au propriétaire après N échecs sur le compte SUPER_ADMIN.

### 4.8 Réinitialisation du mot de passe

- Message identique que l'adresse existe ou non (« Si un compte correspond, un e-mail a été envoyé »).
- Lien contenant un jeton **aléatoire**, à **usage unique**, valable **courte durée** (ex. 30 min) **[Recommandation]**, stocké haché en base.
- La réinitialisation ne contourne **pas** le MFA : pour un compte avec MFA, il faut toujours le second facteur (ou un code de récupération).
- Après réinitialisation : révocation de toutes les sessions, notification à l'utilisateur.
- **[Hypothèse]** : certains salariés n'ont pas d'e-mail ou ne souhaitent pas en donner un ; alternative : réinitialisation par le SUPER_ADMIN (ou le manager ?) qui génère un **mot de passe temporaire à usage unique** à changer à la première connexion, remis en main propre. **[Décision à prendre par le propriétaire]** : qui peut réinitialiser le mot de passe d'un salarié ?
- Le manager **ne peut pas** réinitialiser le mot de passe d'un autre manager ni du SUPER_ADMIN.

### 4.9 Récupération du compte SUPER_ADMIN (« break-glass »)

« Break-glass » (« briser la vitre ») désigne une procédure d'urgence pour retrouver l'accès quand tous les moyens normaux ont échoué (téléphone perdu, MFA cassé, mot de passe oublié). Le danger : créer en voulant bien faire une **porte dérobée** (mot de passe maître dans le code, variable `ADMIN_BYPASS`, route secrète) qu'un attaquant pourrait utiliser.

**Proposition [Recommandation] :**

1. **Premier niveau (normal)** : codes de récupération MFA imprimés, rangés dans un lieu physique sûr (coffre, enveloppe scellée) + éventuellement un second facteur de secours enregistré (deuxième clé de sécurité ou passkey sur un second appareil).
2. **Deuxième niveau (break-glass)** : un **script d'administration** versionné, relu, testé en préproduction, qui :
   - ne peut être exécuté **qu'avec le rôle PostgreSQL propriétaire du schéma** (§5), c'est-à-dire avec un accès technique à la base que seul le propriétaire possède (lui-même protégé par le MFA du compte de l'hébergeur de la base) ;
   - réinitialise **uniquement** le MFA et/ou force un changement de mot de passe du compte SUPER_ADMIN désigné, révoque toutes ses sessions ;
   - écrit une entrée dans le journal d'audit (`BREAK_GLASS_USED`) ;
   - est suivi d'une vérification : changement immédiat du mot de passe, réenregistrement du MFA, revue du journal d'audit.
3. **Interdits** : aucun identifiant ou mot de passe maître dans le code, dans une variable d'environnement ou dans la base ; aucune route HTTP de récupération spéciale ; aucune exception « SUPER_ADMIN » dans la vérification du MFA.
4. **Création du premier SUPER_ADMIN** : même mécanisme (script exécuté une fois avec le rôle propriétaire), pas de page « créer le premier administrateur » laissée accessible.
5. **[Décision à prendre par le propriétaire]** : en cas d'indisponibilité du propriétaire (maladie, accident), qui peut reprendre l'administration ? Un second compte SUPER_ADMIN « de secours » désactivé, ou une enveloppe scellée confiée à une personne de confiance de l'entreprise ? Le cahier des charges prévoit un SUPER_ADMIN unique : c'est un **risque de continuité** à accepter consciemment ou à traiter.
6. La récupération des **comptes techniques** (hébergeur, fournisseur de base, dépôt Git, e-mail de récupération) doit aussi être documentée : perdre l'accès à l'e-mail de récupération peut faire perdre tout le reste.

---

## 5. Moindre privilège technique et rôles PostgreSQL

### 5.1 Principe

Le **moindre privilège** consiste à donner à chaque composant **uniquement** les droits nécessaires à sa tâche. Le cahier des charges (§5) distingue :

- **SUPER_ADMIN fonctionnel** : un rôle **dans l'application**. Il passe par l'API comme tout le monde, avec les mêmes contrôles, la même journalisation. Il ne contourne ni la sécurité de l'infrastructure ni les contraintes de la base (exigence impérative n° 6).
- **Accès administrateur technique à la base** : un rôle **PostgreSQL** qui peut modifier le schéma, lire toutes les tables, contourner les politiques. Il ne doit être utilisé que rarement, pour les migrations et les urgences, jamais par l'application au quotidien.

Autrement dit : être SUPER_ADMIN dans RaynoxPlanning **ne donne pas** le mot de passe de la base, et la fonction serveur qui sert les requêtes **n'utilise pas** un compte capable de détruire le schéma.

### 5.2 Rôles PostgreSQL proposés (à valider par l'Agent 4 — BDD)

Un **rôle PostgreSQL** est un compte de connexion à la base, avec des droits précis (lire, écrire, créer des tables…). Noms indicatifs :

| Rôle | Usage | Droits proposés | Interdits | Qui détient la connexion |
|---|---|---|---|---|
| `raynox_owner` | Propriétaire du schéma ; **migrations** ; break-glass | Propriétaire des tables, vues, fonctions ; DDL (CREATE/ALTER/DROP) | Pas superutilisateur PostgreSQL si l'hébergeur le permet ; pas utilisé par l'application ; idéalement `NOLOGIN` en temps normal ou mot de passe distinct conservé hors de l'hébergeur de l'application | Le propriétaire, uniquement pour migrations et urgences ; ou la chaîne de déploiement des migrations (à décider étape 2) |
| `raynox_app` | Rôle **applicatif** utilisé par les fonctions serveur | `SELECT/INSERT/UPDATE/DELETE` sur les tables métier nécessaires ; `INSERT` seulement sur la table d'audit ; `USAGE` sur les séquences | **Aucun DDL**, pas de `TRUNCATE`, pas de `UPDATE/DELETE` sur l'audit, pas `SUPERUSER`, pas `CREATEROLE`, pas `BYPASSRLS`, pas de propriété d'objets | Variable d'environnement serveur, contexte Production uniquement |
| `raynox_readonly` | **Diagnostics** par le propriétaire ou un outil de supervision | `SELECT` sur des **vues** de diagnostic ; motifs d'absence et facteurs d'authentification **masqués** | Aucune écriture ; pas d'accès aux tables d'authentification (empreintes, secrets MFA, jetons) | Le propriétaire, pour consulter la base au quotidien |
| (optionnel) `raynox_backup` | Sauvegardes logiques | Lecture complète nécessaire au dump | Aucune écriture | Mécanisme de sauvegarde |

Points à trancher par la BDD :

- `REVOKE ALL ON SCHEMA public FROM PUBLIC` et schéma applicatif dédié **[Recommandation]**.
- Les tables d'authentification (si l'authentification est gérée dans la même base) dans un schéma séparé, inaccessible à `raynox_readonly`.
- Droits par défaut (`ALTER DEFAULT PRIVILEGES`) pour que les futures tables créées par `raynox_owner` soient accessibles à `raynox_app` uniquement selon la politique.
- Connexion **chiffrée** (TLS) obligatoire entre les fonctions serveur et la base.
- Limite du nombre de connexions par rôle (protège contre l'épuisement de connexions, T-18).
- Selon la stack (étape 2), certaines plateformes imposent leurs propres rôles (ex. rôles prédéfinis de Supabase) : le tableau devra être adapté **[Hypothèse]**.

---

## 6. Traçabilité (journal d'audit)

### 6.1 Événements à journaliser [Recommandation]

Le **journal d'audit** est une table (ou un service) qui enregistre les événements sensibles : **qui** (identifiant utilisateur, et si aperçu : SUPER_ADMIN + cible), **quoi** (type d'événement), **sur quoi** (identifiant de la ressource), **quand** (`timestamptz` UTC), **d'où** (adresse IP éventuellement tronquée **[Décision à prendre]** et type d'appareil), **résultat** (succès/échec).

| Catégorie | Événements |
|---|---|
| Authentification | Connexion réussie ; échec de connexion ; verrouillage ; déconnexion ; demande et utilisation de réinitialisation ; activation/désactivation/réinitialisation du MFA ; utilisation d'un code de récupération ; **break-glass** |
| Comptes et droits | Création, désactivation, réactivation de compte ; **changement de rôle** ; attribution/retrait de rayon à un manager ; révocation de sessions |
| Planning | **Publication** (semaine, rayon, version) ; dépublication éventuelle ; modification d'un planning déjà publié ; duplication de semaine ; conflit 409 |
| Absences | Création, modification, suppression d'une **absence maladie** (sans motif détaillé dans le journal, seulement « type = maladie ») ; consultation détaillée d'un motif par un responsable **[Recommandation]** |
| Administration | Modification des paramètres métier (règle de pause, repos) ; **« Voir en tant que… »** début et fin (avec cible) ; tentative d'écriture refusée en mode aperçu |
| Données | **Export** (futur : qui, quel périmètre, quel format) ; suppression ou anonymisation d'un salarié |
| Sécurité | Refus d'autorisation (403) répétés ; requêtes rejetées pour origine invalide (CSRF) ; dépassement de limites de débit |

### 6.2 Ce qu'on n'écrit **jamais** dans aucun journal (technique ou audit)

- Mots de passe (même erronés : une faute de frappe est souvent le vrai mot de passe à un caractère près), empreintes de mots de passe.
- Cookies de session, jetons (session, rafraîchissement, réinitialisation, CSRF), codes MFA, codes de récupération, secrets TOTP.
- Chaînes de connexion, clés d'API, en-têtes `Authorization` et `Cookie`.
- Motif médical, diagnostic, contenu des notes libres.
- Corps complets de requêtes ou de réponses contenant des données personnelles.
- Requêtes SQL complètes avec leurs valeurs.

### 6.3 Conservation et protection

- La CNIL recommande, dans la plupart des cas, une conservation des journaux de **6 mois à 1 an** (glissante), sauf obligation légale ou contrôle interne justifié (jusqu'à 3 ans dans certains cas). **[Vérifié]** — [CNIL, « La CNIL publie une recommandation relative aux mesures de journalisation »](https://cnil.fr/la-cnil-publie-une-recommandation-relative-aux-mesures-de-journalisation) et [recommandation (PDF)](https://www.cnil.fr/sites/cnil/files/atoms/files/recommandation_-_journalisation.pdf), consultés le 2026-10-22 (via résultats de recherche ; lecture intégrale du PDF à faire).
- **[Recommandation]** journal d'audit : **12 mois** puis purge automatique ; journaux techniques (erreurs) : durée de l'hébergeur si inférieure, sinon 3 mois. **[Juriste/DPO]** à confirmer.
- Le journal d'audit est en **ajout seul** pour `raynox_app` (§5) ; lisible par le SUPER_ADMIN dans l'application ; les journaux eux-mêmes contiennent des données personnelles et sont soumis au RGPD.

---

## 7. RGPD : premières pistes

> **Avertissement.** L'Agent 5 n'est ni juriste ni DPO (délégué à la protection des données). Cette section liste des **pistes et questions**. Tout point marqué **[Juriste/DPO]** doit être validé par un professionnel du droit avant la mise en production avec de vraies données.

| Sujet | Piste | Statut |
|---|---|---|
| **Responsable du traitement** | L'entreprise qui emploie les salariés (le supermarché), pas le développeur. | [Juriste/DPO] |
| **Base légale** (planning, contrats, congés) | Exécution du contrat de travail et obligations légales de l'employeur (durée du travail, repos) — art. 6.1.b et 6.1.c RGPD. | [Hypothèse] [Juriste/DPO] |
| **Base légale** (absence maladie) | Donnée de santé (§1.2) : exception de l'art. 9.2.b (obligations en droit du travail) **[Vérifié pour le texte]** ; reste à vérifier que la saisie dans un outil de planning est « nécessaire » et entourée de garanties appropriées. | [Juriste/DPO] |
| **Minimisation** | Pas de diagnostic, pas de pièce justificative, pas de téléphone ni d'adresse personnelle sauf besoin démontré ; motif masqué aux collègues ; notes encadrées. | [Recommandation] |
| **Durées de conservation** | La CNIL a publié le 2 avril 2026 un référentiel de durées de conservation pour la gestion des ressources humaines (droit souple, sauf durées imposées par un texte). **[Vérifié]** — [CNIL, référentiel durées de conservation RH](https://cnil.fr/fr/referentiel-durees-conservation-donnees-rh), consulté le 2026-10-22. Les durées applicables aux plannings, horaires, congés et absences n'ont **pas** été lues dans le PDF à ce stade. | **[Non vérifié]** pour les durées précises — à lire dans le [PDF du référentiel](https://www.cnil.fr/sites/default/files/2026-04/referentiel_durees_de_conservation_gestion_des_ressources_humaines.pdf) ; [Juriste/DPO] |
| Durées proposées en attendant | Plannings publiés et heures : durée liée aux obligations de preuve du temps de travail et de paie **[Non vérifié]** ; absences maladie : la plus courte compatible avec la paie et les obligations légales ; comptes : désactivation au départ, suppression/anonymisation après un délai à définir ; journaux : §6.3. Purge **automatique** à prévoir dans le schéma (BDD). | [Hypothèse] [Juriste/DPO] |
| **Registre des traitements** | Même sous 250 salariés, le registre est requis pour les traitements non occasionnels (comme la gestion du personnel) et pour ceux portant sur des données sensibles (santé). **[Vérifié]** — [CNIL, « Le registre des activités de traitement »](https://www.cnil.fr/fr/RGDP-le-registre-des-activites-de-traitement), consulté le 2026-10-22. | [Recommandation] le tenir ; [Juriste/DPO] pour le contenu |
| **AIPD** (analyse d'impact) | À évaluer : données de santé de salariés (personnes vulnérables au sens du lien de subordination). | [Juriste/DPO] |
| **Information des salariés** | Mention d'information (finalités, destinataires, durées, droits) avant la mise en service. Consultation éventuelle des représentants du personnel (CSE) lors de l'introduction d'un outil de gestion du personnel **[Non vérifié]**. | [Juriste/DPO] |
| **Droits des personnes** | Accès, rectification, effacement (limité par les obligations légales), limitation, opposition. **[Recommandation]** prévoir dès la conception un **export des données d'un salarié** et une **anonymisation** (remplacer le nom par « Salarié supprimé n° X » en gardant les heures pour les statistiques si légitime). | [Recommandation] |
| **Hébergement UE et transferts** | Vérifier la région d'hébergement de la base **et** des fonctions serveur, ainsi que la nationalité des fournisseurs (Netlify et ses sous-traitants sont-ils soumis à des lois extra-européennes ? clauses contractuelles, DPA). **[Recommandation]** base de données en région UE. | [Non vérifié — étape 2] [Juriste/DPO] |
| **Sous-traitants** | Hébergeur, fournisseur de base, éventuel service d'authentification et d'e-mail : contrats de sous-traitance (DPA) à vérifier. | [Juriste/DPO] |
| **Violation de données** | Notification à la CNIL sous **72 h** après en avoir pris connaissance (rappelé par la CNIL pour les fuites de mots de passe) **[Vérifié]** — [CNIL, mots de passe](https://cnil.fr/mot-de-passe), consulté le 2026-10-22 ; information des personnes si risque élevé. Procédure à rédiger (Documentation). | [Recommandation] [Juriste/DPO] |
| **Données fictives en développement** | Exigence impérative n° 8 ; jamais de copie de la production vers le local ou la préproduction sans anonymisation. | [Recommandation] |

---

## 8. Risques bloquants

Un **risque bloquant** est une condition qui doit **empêcher toute mise en production** (et, a fortiori, toute utilisation avec de vraies données RH) tant qu'elle n'est pas levée. L'Agent 5 signale ; la levée est validée par l'orchestrateur et le propriétaire.

| # | Condition bloquante |
|---|---|
| RB-01 | Un secret (chaîne de connexion, clé de service, clé de signature) est présent dans le frontend, le bundle, une variable `VITE_*`, le dépôt Git **ou son historique**, un journal ou un rapport. |
| RB-02 | Le navigateur peut accéder directement à PostgreSQL avec un rôle privilégié, ou une clé « service / admin » est accessible côté client. |
| RB-03 | Une règle d'autorisation (rayon, rôle, publication, motif maladie, aperçu) n'est appliquée que dans l'interface. |
| RB-04 | Les tests d'autorisation (IDOR, autre rayon, brouillon non publié, motif maladie, écriture en mode aperçu) ne passent pas tous, ou n'existent pas. |
| RB-05 | Le compte SUPER_ADMIN n'a pas de MFA actif, ou les comptes techniques (hébergeur, base, Git, e-mail de récupération) n'ont pas de MFA. |
| RB-06 | Mots de passe stockés autrement qu'avec un algorithme de hachage adapté (§4.1). |
| RB-07 | Aucune sauvegarde automatique, ou **aucun test de restauration réussi et documenté**. |
| RB-08 | Les deploy previews ou branches ont accès à la base ou aux secrets de production. |
| RB-09 | « Voir en tant que… » permet une écriture, ou crée une session au nom de l'utilisateur cible. |
| RB-10 | Le rôle de base utilisé par l'application possède des droits DDL, superutilisateur, ou de contournement des politiques (`BYPASSRLS` ou équivalent). |
| RB-11 | Requêtes SQL construites par concaténation de données utilisateur. |
| RB-12 | Réponses d'API authentifiées pouvant être mises en cache partagé. |
| RB-13 | Données réelles de salariés utilisées avant la validation sécurité finale (exigence n° 10) et sans validation des points RGPD bloquants : mention d'information, registre, décision sur la visibilité du motif maladie, région d'hébergement. |
| RB-14 | Journaux contenant des mots de passe, jetons, cookies ou motifs médicaux. |
| RB-15 | Vulnérabilité connue de gravité critique ou élevée dans une dépendance, sans correctif ni justification écrite. |
| RB-16 | Route d'initialisation, compte de test, mot de passe par défaut ou mode debug actif en production. |

---

## 9. Checklist de sécurité avant déploiement (v1)

À dérouler **avant chaque déploiement en production** (version courte) et **avant la première mise en production** (version complète). Chaque case non cochée doit être justifiée par écrit. Une checklist cochée **n'est pas une garantie** : elle réduit le risque d'oubli.

**Secrets**
- [ ] Détecteur de secrets exécuté sur le code **et l'historique Git complet** : aucun résultat non expliqué.
- [ ] Aucune variable `VITE_*` (ou équivalent public) ne contient de secret ; liste des variables publiques relue.
- [ ] Recherche dans le bundle compilé de motifs sensibles (`postgres://`, noms des variables serveur, `password`, `secret`) : rien.
- [ ] `.env*` ignorés par Git ; `.env.example` ne contient que des valeurs `CHANGE_ME`.
- [ ] Secrets de production définis **uniquement** pour le contexte Production ; previews/branches sur base de test ou sans base.

**Authentification et sessions**
- [ ] MFA actif sur le compte SUPER_ADMIN et sur tous les comptes techniques.
- [ ] Cookies : `HttpOnly`, `Secure`, `SameSite`, `__Host-` vérifiés dans le navigateur.
- [ ] Délais d'inactivité et absolus vérifiés côté serveur.
- [ ] Ralentissement/verrouillage testé ; message d'erreur identique compte existant / inexistant.
- [ ] Aucun compte de test, aucun mot de passe par défaut, aucune route d'initialisation en production.

**Autorisations**
- [ ] Matrice des autorisations (L04) à jour et tests associés au vert : autre rayon, IDOR, brouillon, motif maladie, écriture en aperçu, élévation de rôle.
- [ ] Toute nouvelle route a une règle d'autorisation explicite (refus par défaut).

**Application web**
- [ ] En-têtes : CSP, `frame-ancestors 'none'`, HSTS, `X-Content-Type-Options`, `Referrer-Policy`.
- [ ] Réponses d'API authentifiées : `Cache-Control: private, no-store`.
- [ ] Protection CSRF active sur les écritures ; CORS limité à l'origine de l'application.
- [ ] Pas de `dangerouslySetInnerHTML` ni de rendu HTML des notes.
- [ ] Erreurs 500 génériques côté client (aucune trace, aucune requête SQL, aucun nom d'hôte).

**Base de données**
- [ ] L'application se connecte avec `raynox_app` (vérifier : pas de DDL, pas de superutilisateur, pas de contournement de politiques).
- [ ] Connexion chiffrée (TLS) vers la base.
- [ ] Sauvegarde faite juste avant la mise en production / la migration.
- [ ] Dernier test de restauration réussi daté de moins de 3 mois.
- [ ] Migration testée en préproduction et plan de retour arrière écrit.

**Dépendances**
- [ ] Fichier de verrouillage commité ; installation reproductible.
- [ ] Audit des dépendances : aucune vulnérabilité critique/élevée non traitée.
- [ ] Changements du fichier de verrouillage relus.

**Journaux et RGPD**
- [ ] Échantillon de journaux relu : aucun mot de passe, jeton, cookie, motif médical, note.
- [ ] Journal d'audit fonctionne (connexion, publication, changement de rôle, aperçu).
- [ ] Durées de conservation et purges configurées.
- [ ] (Première mise en production) Registre, mention d'information, décisions RGPD validées par le juriste/DPO.

**Exploitation**
- [ ] Alertes de quota / consommation actives.
- [ ] Procédure de retour à la version précédente connue et testée.
- [ ] Procédure en cas de fuite de secret connue (révoquer, régénérer, vérifier).

---

## 10. À compléter à l'étape 2

Une fois la stack connue (L01, L02), l'Agent 5 devra vérifier sur la documentation officielle (avec lien et date) :

**Si Supabase est retenu**
- [ ] Le navigateur parle-t-il directement à la base (via l'API automatique) ? Si oui : **RLS** (Row Level Security, règles de filtrage par ligne exécutées dans PostgreSQL) activée sur **toutes** les tables exposées, politiques relues une par une, tests de non-régression ; risque d'une table créée sans RLS.
- [ ] Nature exacte des clés : la clé « publique/anon » est publique par conception ; la clé « service_role » (ou équivalent) contourne la RLS et ne doit **jamais** quitter le serveur.
- [ ] Rôles prédéfinis de Supabase vs. rôles proposés au §5 ; propriétaire des tables ; vues `security definer` / `security invoker`.
- [ ] Supabase Auth : algorithme de hachage, MFA (TOTP, WebAuthn ?), durée et révocation des JWT, stockage des jetons côté client (cookie vs. `localStorage`), protection contre la force brute, modèles d'e-mail.
- [ ] Sauvegardes du forfait gratuit (fréquence, rétention, restauration possible ?), mise en pause des projets inactifs.
- [ ] Région d'hébergement UE disponible ; sous-traitants.

**Si Netlify Database (ou une autre base PostgreSQL managée) est retenu**
- [ ] Mécanisme d'injection de la chaîne de connexion dans les fonctions ; est-elle aussi disponible au **build** (risque d'intégration au bundle ou d'exposition à une dépendance malveillante) ?
- [ ] Séparation stricte fonctions serveur / navigateur : aucune connexion possible depuis le client.
- [ ] Possibilité de créer plusieurs rôles PostgreSQL (§5) ; sinon, mesures compensatoires.
- [ ] Bases distinctes par contexte (production, preview, branche) ; comportement par défaut pour les deploy previews.
- [ ] Sauvegardes, restauration à un instant donné, export ; région ; limites du forfait.

**Netlify (dans tous les cas)**
- [ ] Portée des variables d'environnement (contexte, scope « Functions » vs. « Builds » — selon le forfait), variables marquées « secret », politique des variables sensibles pour les dépôts publics.
- [ ] Protection d'accès des deploy previews sur le forfait retenu.
- [ ] Comportement du CDN vis-à-vis des réponses des fonctions (cache par défaut ?).
- [ ] Configuration des en-têtes de sécurité (`_headers` ou `netlify.toml`).
- [ ] Limites du forfait gratuit (appels de fonctions, durée, bande passante) et alertes ; durée de conservation des journaux des fonctions.
- [ ] Mécanisme de limitation de débit disponible (natif ou à implémenter).

**Application**
- [ ] Bibliothèque d'authentification ou service retenu : conformité au §4 point par point.
- [ ] Méthode de protection CSRF compatible avec le mode de session retenu.
- [ ] ORM / client SQL retenu : usage paramétré par défaut, pièges connus (requêtes brutes).
- [ ] Outils : détecteur de secrets, audit de dépendances, règle de lint interdisant `dangerouslySetInnerHTML`.
- [ ] Rédaction de la matrice des autorisations `L04-matrice-autorisations.md` et de `strategie-protection-donnees.md` (avec la BDD).
- [ ] Lecture du guide ANSSI en vigueur, du référentiel CNIL RH (durées), de la recommandation CNIL journalisation et de la recommandation CNIL MFA (2025) en version intégrale.

---

## 11. Sources consultées

Toutes consultées le **2026-10-22**.

| Source | Utilisée pour | Statut |
|---|---|---|
| [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) | Paramètres Argon2id, scrypt, bcrypt, PBKDF2 | Lu |
| [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html) | Politique de mots de passe, limitation des échecs, durées de réauthentification AAL2 | Lu partiellement (premier tiers du document) |
| [CNIL — Mots de passe : recommandations](https://cnil.fr/mot-de-passe) | Entropie, restrictions d'accès, stockage, renouvellement, 72 h | Lu |
| [CNIL — délibération 2022-100 (PDF)](https://cnil.fr/sites/cnil/files/atoms/files/deliberation-2022-100-du-21-juillet-2022_recommandation-aux-mots-de-passe.pdf) | Référence de la recommandation mots de passe | Identifiée, non lue intégralement |
| [ANSSI — Recommandations relatives à l'authentification multifacteur et aux mots de passe](https://cyber.gouv.fr/publications/recommandations-relatives-lauthentification-multifacteur-et-aux-mots-de-passe) | Politique MFA | **Non lisible par l'outil** — [Non vérifié] |
| [CNIL — Recommandation relative à l'authentification multifacteur (PDF, 2025)](https://cnil.fr/sites/cnil/files/2025-05/recommandation_relative_a_l_authentification_multifacteur.pdf) | MFA | **Non lisible par l'outil** — [Non vérifié] |
| [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) | Cookies, entropie, durées, révocation | Lu |
| [OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) | Défenses CSRF | Lu |
| [OWASP Top 10:2025](https://top10.owasp.org/2025) | Catégories de failles | Lu (date de publication non indiquée) |
| [Vite — Env Variables and Modes](https://vite.dev/guide/env-and-mode) | Exposition des variables `VITE_*` | Lu |
| [Netlify — Environment variables overview](https://docs.netlify.com/build/environment-variables/overview/) | Contextes de déploiement, valeur par défaut partagée | Lu |
| [CNIL — RGPD chapitre 2 (art. 9)](https://www.cnil.fr/fr/reglement-europeen-protection-donnees/chapitre2) | Données de santé, exception droit du travail | Lu |
| [CNIL — Qu'est-ce qu'une donnée de santé ?](https://www.cnil.fr/fr/quest-ce-ce-quune-donnee-de-sante) | Définition large | Lu |
| [CNIL — Référentiel durées de conservation RH (2026)](https://cnil.fr/fr/referentiel-durees-conservation-donnees-rh) | Existence et nature du référentiel | Page lue ; **PDF non lu** |
| [CNIL — Recommandation journalisation](https://cnil.fr/la-cnil-publie-une-recommandation-relative-aux-mesures-de-journalisation) | Durée 6 mois – 1 an | Via résultats de recherche ; PDF à lire |
| [CNIL — Registre des activités de traitement](https://www.cnil.fr/fr/RGDP-le-registre-des-activites-de-traitement) | Obligation de registre < 250 salariés | Lu |
