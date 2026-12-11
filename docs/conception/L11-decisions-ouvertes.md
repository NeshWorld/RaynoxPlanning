# L11 — Décisions ouvertes

Responsable : **Agent 0 — Orchestrateur**. Relecteurs : tous les agents.

| Version | Date | Changement |
|---|---|---|
| 1 | 2026-10-22 | Fin de l'étape 1 |
| 2 | 2026-10-23 | Fin de l'étape 2 : décisions D-007 à D-021 intégrées ; questions des agents BDD, Cyber, Backend et UI/UX regroupées et reformulées en langage simple |

Les décisions déjà prises sont dans `00-cadrage.md` §6 (D-001 à D-021). Ce document ne liste que ce qui reste ouvert.

## A. Questions pour le propriétaire (fonctionnement du magasin)

Chaque question a une recommandation. Répondre « d'accord » valide la recommandation.

| # | Question, avec un exemple | Recommandation | Posée par |
|---|---|---|---|
| Q1 | **Double placement** : Théo est placé de 9 h à 12 h aux Caisses, et quelqu'un le place aussi de 10 h à 11 h aux Caisses. | **Refuser** quand c'est dans le même rayon. **Alerte** (non bloquante) quand ce sont deux rayons différents, car deux éditeurs travaillent chacun de leur côté. | BDD, Backend (DM-6) | d'accord
| Q2 | **Pause** : 3 min par heure travaillée. Comment compter ? | Calcul **par jour** (tous rayons confondus), **arrondi à la minute inférieure** : 7 h → 21 min ; 7 h 30 → 22 min. Pause affichée à part, **non déduite** des heures affichées. Le propriétaire vérifie si sa convention collective dit autre chose. | Backend (DM-7) | arrondi à l'entier inférieur par sécurité; les pauses sont en plus des heures travaillées : un contrat à 35h vaut ainsi 36h45 de volumne horaire d'emploi du temps hebodmadaire, car au total sur la semaine, il y aura 1h45 de pauses comprises. par exemple | 6h-12h fait 6h de boulot, mais dedans, il y aura en réalité 18minutes de mauses, et 5h42 de travail effectif. 
| Q3 | **Écart au contrat** une semaine où le salarié a 2 jours de congés : il est planifié 21 h pour un contrat de 35 h. Afficher « −14 h » ? | Ne pas afficher d'écart chiffré une semaine qui contient des congés ou des absences ; afficher « congés / absence cette semaine » à la place. Plus tard, on pourra compter les jours de congé. | Backend, UI (DM-8) | C'est l'daministration qui rajoute informatiquement sur un logiciel dédié les périodes de congés. Sur l'emploi du temps, les lignes devront être vide mais affichées comme "en vacances"
| Q4 | **Absence déclarée** : visible tout de suite par l'équipe, ou seulement au prochain « Publier » ? | **Tout de suite** : une absence est un fait, pas un horaire en préparation. | BDD, Cyber (règle C10) | Si la mise à jour côté back end peut faire cette diticntion sans allourdir le système : oui mise à jour automatique. Sinon non. SUrtout si la personne quié dite les emplois du temps se trompe (pour x ou y raison)
| Q5 | **Lecture seule** : un salarié voit les horaires de son rayon. Voit-il **son propre** écart à son contrat ? | Oui pour **son propre** écart, jamais celui des collègues. | UI/UX | Que veux-tu dire ? Précise
| Q6 | **Téléphone** pour une personne qui a l'édition : consultation + « Déclarer une absence » ; la modification et la publication se font sur ordinateur. | D'accord pour le MVP. | UI/UX | pour l'instant ok. Il sera effectivement peut-être plus simple de directement travailler sur PC. A voir par la suite si on peut l'exporter vers téléphone. 
| Q7 | « **Absent** » et « **Congés** » (catégorie + dates) visibles par toute l'équipe du rayon ? | Oui, uniquement sur les semaines publiées. | UI/UX, Cyber | Oui
| Q8 | **Changement de rayon sur une période** (D-011) : qui peut le faire ? | Toi seul (SUPER_ADMIN). | Cyber | Direction de magasin. on précisera... Pour l'instant on va partir du principe que les managers peuvent aussi le faire. 
| Q9 | Un salarié **en renfort** dans un autre rayon voit-il les notes des journées où il y travaille ? | Oui, uniquement pour ces journées. | Cyber | Quelles notes de jourées ? 
| Q10 | **Conflit** : deux personnes modifient le même planning ; la seconde qui sauvegarde est refusée. Faut-il un bouton « Écraser quand même » ? | **Non** : on recharge et on refait ses modifications. Plus sûr, et rare avec 3 utilisateurs. | Backend (DM-10) | L'intérêt premier de cette plateforme est de résoudre une problématique majeure : le tableur excel ne peut pas être modifié si quelqu'un est déjà dessus (oui, c'est un tableur excel qui est actuellement en place, ce qui rend à lusure les publication compliquée, surtout qu'il faut ouvrir le fichier, le prendre en photo... pas très pratique). Il doit pouvoir y avoir une synchronisation. En revanche, une seule personne ne va modifier que des éléments pour SON rayon. Il n'y a aucun intérêt à ce que la personne de la boulangerie rentre en conflit avec une seule pesonne : car ses employés de rayon ne seront pas les mêmes que ceux du frais par exemple. 
| Q11 | **Nuits de changement d'heure** (fin mars, fin octobre) : l'heure de 02:00 à 02:59 existe deux fois ou pas du tout. | **Refuser** les horaires entre 02:00 et 02:59 ces deux nuits (un supermarché est fermé à cette heure). | BDD, Backend | Prendre en compte le changement d'heure : La France n'a toujours pas posé de loi la supprimant. 
| Q12 | **Changer le rayon d'un créneau** (renfort) dès le MVP ? | Oui : c'est nécessaire pour les renforts libres (D-010). | Backend | Il faut tout simplement prévoir de pouvoir modifier les informations du créneau directement sur le créneau, par le manager associé
| Q13 | **Phrase de passe** d'un compte de test : affichée une seule fois, à changer à la première connexion. | D'accord. | UI/UX | 
| Q14 | **Notes du jour** (« livraison à 7 h », « inventaire ») : visibles tout de suite, ou seulement au prochain « Publier » comme les horaires ? | Comme les horaires : visibles au prochain « Publier » (L03 v3 le permet avec `day_note_published`). Si Q4 est validée, les absences restent visibles tout de suite et la table `absence_published` est inutile. Toute personne en Lecture voit les notes publiées. | BDD |
| Q15 | **PostgreSQL sur ton PC** (pour développer en local) : installation classique sous Windows, ou Docker ? | **Installation classique** (installateur officiel avec pgAdmin) : Docker Desktop est plus lourd et la documentation consultée ne liste pas Windows 11 Home pour son moteur WSL 2. | Documentation (DT-6) |
| Q16 | **Nuit en deux morceaux** : un créneau 22:00 → 00:00 puis un autre 00:00 → 06:00 le lendemain. Aujourd'hui, le calcul y verrait deux journées et une alerte « repos 0 min ». | Deux créneaux **qui se touchent exactement** (fin de l'un = début de l'autre, à minuit ou à toute autre heure) forment **une seule période de travail** : aucune alerte de repos entre les deux. Avec un écart, même de 15 min, ce sont deux périodes. | QA (Q-QA-1) |
| Q17 | **« Voir en tant que… »** : tu l'as demandée dans ton cahier des charges (§3.6). Dans le MVP de l'alpha, ou juste après ? | **Désaccord** : l'orchestrateur propose **juste après l'alpha** (avec 3 utilisateurs, tu peux vérifier leur écran directement, et le MVP reste minimal) ; la QA rappelle que ton cahier des charges, la matrice des droits, les contrats et les maquettes la prévoient déjà. Le travail de conception est fait dans les deux cas. **À toi de trancher.** | Orchestrateur, QA (C-01) |
| Q18 | **Couleurs des rayons** : libres, ou choisies dans une palette fixe ? | **Palette fixe** de couleurs testées pour les daltoniens, sans l'ambre et le rouge, réservés aux alertes. | UI/UX, BDD |
| Q20 | **Ton de l'application** : les messages disent « tu » ou « vous » aux utilisateurs ? | **« Vous »**, plus courant dans un outil de travail partagé entre collègues et responsables. | UI/UX |
| Q19 | **Délai de l'alerte « modification à court terme »** (D-022) : 7 jours calendaires, ou 10 jours (environ 7 jours ouvrés, comme le délai légal pour les temps partiels) ? | **7 jours calendaires**, comme tu l'as demandé, réglable plus tard dans les paramètres. C'est un avertissement, pas un contrôle juridique. | Backend |

## B. Questions de sécurité (avec recommandation de l'agent Cybersécurité)

| # | Question | Recommandation pour l'alpha |
|---|---|---|
| S1 | Code de sécurité sur téléphone (MFA) obligatoire pour qui ? | **Toi** : obligatoire (non négociable). **Désaccord** pour les comptes de test qui ont le droit d'**Édition** : la Cybersécurité (et les contrats d'API) le veulent **obligatoire**, car une personne qui édite peut publier ; l'orchestrateur proposait facultatif tant que les données sont inventées, puis s'est rangé à l'avis de Cyber : une règle sans exception est plus simple à coder et à tester, et la contrainte est faible pour 3 personnes. Comptes en Lecture : facultatif. **À toi de trancher** (recommandation : obligatoire pour l'Édition). |
| S2 | Et si tu perds ton téléphone ou ton accès ? Faut-il un **second administrateur** ? | **Codes de secours** imprimés et rangés chez toi, puis procédure d'urgence documentée (script exécuté avec l'accès technique à la base). **Pas de second administrateur pour l'alpha** ; à revoir si l'application sert vraiment au magasin. |
| S3 | Durée des connexions | Toi : déconnexion après 15 min d'inactivité, 8 h maximum. Édition : 30 min / 12 h. Lecture : 30 min, ou 7 jours avec « Rester connecté » sur un téléphone personnel. |
| S4 | Longueur des mots de passe | Toi : 15 caractères minimum, générés par un gestionnaire de mots de passe. Comptes de test : **phrase de passe provisoire de 4 mots** tirés au hasard dans une liste de 7 776 mots (environ 51,7 bits, au-dessus du seuil CNIL de 50 bits avec limitation des tentatives), valable 72 h, affichée une seule fois, à changer à la première connexion (règle unique, L05 §4.8 bis). |
| S5 | Durée de conservation des sauvegardes | 30 jours. |
| S6 | Adresse IP dans le journal d'audit : complète ou tronquée ? | Tronquée (ex. `92.184.12.x`), suffisante pour repérer une anomalie. |
| S7 | Les 3 testeurs sont-ils de vraies personnes, avec leur vrai nom comme identifiant ? | Si oui, leurs comptes sont de vraies données personnelles, même si le planning est inventé : identifiants neutres (ex. `testeur1`) recommandés pour l'alpha. |

## C. Points techniques tranchés par les agents (pour information)

- **403 ou 404** : 404 pour un objet invisible (on ne révèle pas qu'il existe), 403 pour une action interdite sur un objet visible, 401 sans connexion (L04).
- **Cookies** : `SameSite=Strict`, jeton CSRF de Django et contrôle de l'origine (L04, L05 v2).
- **Temps** : stockage en heure locale (date + heure de début + heure de fin + « finit le lendemain »), calcul des durées en UTC (L03, `regles-metier.md`). Désaccord avec L01 v1, qui proposait des instants UTC : la position de la BDD est retenue.
- **« Voir en tant que… »** : état stocké dans la session du SUPER_ADMIN, toutes les écritures refusées, expiration au bout de 30 min (Backend ; validation Cyber en cours).
- **RLS** : pas au MVP (BDD). Cyber préférait une défense en profondeur ; la mesure compensatoire est un rôle `raynox_app` sans DDL et des tests automatiques des droits. Désaccord à rediscuter avant de vraies données.

## D. Conditions avant tout usage avec de vraies données

- **RB-17** : le prototype doit prouver que le cookie de connexion traverse le proxy Netlify. Si ce n'est pas le cas, il n'existe pas de solution gratuite équivalente, et le contournement par un jeton stocké en JavaScript est refusé par Cyber.
- **RB-13** : accords de traitement des données (DPA) de Render, Netlify et Neon non vérifiés ; fournisseurs américains (accepté pour l'alpha, D-020) ; avis juridique avant tout usage réel élargi.
- **Juriste ou DPO** : confirmer qu'une absence sans motif n'est pas une donnée de santé ; durées de conservation ; information des salariés.

## E. Points relevés par l'orchestrateur

- Les maquettes v2 ont été vérifiées sur un serveur local (vues ordinateur et téléphone, aucune erreur hormis l'icône d'onglet absente).
- Écarts entre livrables en cours de correction : L03 v2 (table d'idempotence, colonnes manquantes) à la suite des contrats d'API.

## F. Idées à étudier (propriétaire, 2026-11-10)

Notées pendant une discussion, **pas encore décidées**. À trancher avant ou pendant la phase 3.

- **F-1 — Ouverture rapide à toute heure (exigence, voir D-026).** L'ancien fichier Excel mettait 20 à 30 s à s'ouvrir : l'application ne doit pas reproduire ce défaut. Il n'y a pas d'heure fixe de consultation (un salarié peut regarder à 23 h 30). Pistes, combinables :
  - **Afficher tout de suite le dernier planning publié connu** (gardé sur l'appareil), avec sa date (« mis à jour il y a 2 h »), puis rafraîchir en arrière-plan (*stale-while-revalidate*). Points à étudier : effacer ces données à la déconnexion, appareil partagé (Cyber) ; rendre **très visible** un changement arrivé au rafraîchissement, pour qu'un salarié ne garde pas l'ancien horaire en tête (lien avec D-022).
  - Garder l'API éveillée pendant les heures de travail : appel planifié de `/health` (**sans** la base : `/health/db` garderait Neon éveillé et dépasserait son quota de calcul). Planificateur proposé : une fonction planifiée **Netlify**, **pas** GitHub Actions, qui dépasserait le quota gratuit du dépôt privé et bloquerait aussi les sauvegardes. Doute à lever avant la mise en ligne : Render autorise-t-il cet usage ?
  - Changer d'hébergeur pour l'API : étudié le 2026-11-10 (`rapports/etude-hebergement-api.md`). Aucune alternative ne respecte à la fois 0 €, aucune carte bancaire, l'UE et Django + Neon ; **recommandation : rester sur Render Free** et combiner les deux pistes ci-dessus.
- **F-2 — Bouton « Notifications » dans l'application** (pas des notifications *push*, qui restent différées, cahier des charges §4). Une liste des dernières modifications du planning **qui concernent le salarié connecté** (« ton créneau du mercredi 12 est passé à 14:00–21:00 »).
  - Question du propriétaire : pour quelqu'un qui saisit **ses propres horaires**, cela servirait-il d'auto-validation (« c'est bon, mes horaires ont bien été enregistrés ») ? Pertinence réelle à évaluer.
  - Remarque de l'orchestrateur : l'enregistrement affiche déjà une confirmation ; l'intérêt principal semble être pour les salariés qui **subissent** un changement fait par quelqu'un d'autre. Piste liée : un **« J'ai vu »** (accusé de lecture) sur un changement à court terme, utile en cas de désaccord. Sa valeur juridique est à vérifier [Non vérifié].
- **F-3 — Rester connecté si on vient souvent, se reconnecter après une longue absence.** Comme une appli d'achat en ligne : utilisée tous les jours ou tous les deux jours, on reste connecté ; pas ouverte depuis X jours, on redonne son identifiant et son mot de passe.
  - **Déjà prévu dans la conception** : L05 §4.5 propose deux minuteurs, tous contrôlés par le serveur. Le délai d'**inactivité** repart de zéro à chaque visite ; la durée **absolue** oblige à se reconnecter même si on vient tous les jours. Valeurs proposées : salarié 7 jours d'inactivité avec « rester connecté » (30 jours absolus) ; manager 30 min (12 h) ; SUPER_ADMIN 15 min (8 h).
  - **Reste à décider (propriétaire)** : les valeurs exactes, encore au statut « décision à prendre ». Point à rediscuter : 30 min d'inactivité pour un manager qui saisit le planning par petites touches au cours de la journée est peut-être trop court en pratique ; à mettre en balance avec le risque d'un compte qui a le droit d'édition laissé ouvert.
- **F-4 — Connecteur pour assistants IA (idée lointaine, après l'adoption par le magasin).** Permettre à un salarié de demander à son assistant IA (Claude, ChatGPT, Gemini, Cohere, Kimi…) « à quelle heure je travaille demain ? ». L'assistant pourrait aussi en tenir compte de lui-même (« tu es d'après-midi demain, je te propose le rendez-vous le matin »).
  - Piste technique : un serveur **MCP** (Model Context Protocol), standard ouvert de connecteurs pour assistants IA. Sa prise en charge par chaque assistant est à vérifier le moment venu [Non vérifié].
  - Questions de sécurité à traiter **avant** tout développement (Cyber + juriste) :
    - **lecture seule** ;
    - **uniquement le planning de la personne connectée**, jamais celui des collègues ;
    - connexion par autorisation révocable (OAuth), jamais par mot de passe donné à l'IA ;
    - les données partent chez un **fournisseur d'IA tiers** (RGPD : information des salariés, consentement individuel, pays de traitement) ;
    - risque d'**injection de consignes** (*prompt injection*) via le texte des notes du jour ;
    - journal d'audit des accès ;
    - **ne jamais compter sur le bon comportement de l'IA** : un agent IA peut chercher à atteindre son but par un chemin imprévu. L'IA est un client comme un autre, donc non fiable. Les limites doivent être imposées par le serveur : jeton limité à la lecture, aucune route d'écriture exposée au connecteur, limitation de débit, rôle PostgreSQL restreint, et révocation immédiate en cas d'abus.
  - Contexte : l'informatique du magasin est peu avancée ; ce connecteur n'a de sens qu'une fois l'application adoptée.
- **F-5 — Statistiques d'utilisation pour le SUPER_ADMIN.** Une page réservée au propriétaire, avec des chiffres **agrégés** : utilisateurs actifs par jour, connexions par jour, répartition par heure, nombre de réveils du serveur et attente réellement subie.
  - But : dimensionner une éventuelle offre payante **sur des mesures réelles** le jour où le groupe voudra l'adopter (inutile de payer pour 500 connexions par jour si l'usage réel est de 50) ; choisir aussi la plage horaire du réveil automatique (F-1).
  - Sources possibles : le journal d'audit (connexions, conservé 12 mois) et un compteur technique des démarrages à froid.
  - RGPD : des **totaux**, jamais un suivi individuel (« qui s'est connecté à quelle heure ») présenté comme statistique ; information des salariés.
- **F-7 — L'application ne remplace pas l'affichage obligatoire** (recherche du 2026-11-10, `rapports/affichage-horaires-legal.md`, à faire valider par un juriste). Le Code du travail impose d'**afficher** les horaires sur le lieu de travail (L3171-1, D3171-2 : daté, signé, « apposé de façon apparente ») et la convention collective 2216 (art. 5.2) de les afficher **une semaine à l'avance**. Aucun texte trouvé n'autorise à remplacer cet affichage par une application.
  - Conséquence : garder un **affichage papier** (ou, à faire valider, un écran fixe consultable sur place par tous) ; l'appli vient **en plus**.
  - **PRIORITÉ HAUTE (propriétaire, 2026-11-10)** : l'export pour impression est **obligatoire pour respecter la loi**, jusqu'à preuve du contraire. À faire avant toute utilisation réelle, sans attendre les autres fonctions différées (le cahier des charges §4 le classait jusqu'ici parmi les exports « à anticiper »).
  - **Mode « tous rayons » obligatoire (propriétaire, 2026-11-10)** : l'export doit pouvoir sortir le planning de **tout le magasin** en une fois, pas seulement rayon par rayon. Points à trancher :
    - **qui** peut l'exporter : un éditeur ne voit que ses rayons (D-015) ; le mode « tous rayons » serait réservé au SUPER_ADMIN ou à un nouveau droit « direction du magasin » ;
    - chaque rayon publie **séparément** (D-014) : un rayon pas encore publié apparaît « non publié » dans l'export, jamais avec son brouillon ;
    - **mise en page (décidé le 2026-11-11)** : **un seul document** pour tout le magasin, où les salariés sont **groupés par rayon** (un bandeau de titre par rayon, avec son icône et sa couleur). Il sera imprimé sur plusieurs feuilles : un rayon ne doit pas être coupé en bas de page quand c'est évitable, et l'en-tête des jours se répète sur chaque feuille. **Format paysage automatique** (A4 à l'horizontale, `@page { size: A4 landscape }`), sans que l'utilisateur ait à le choisir. Les postes du magasin sont sous **Windows** (pas de Mac) : l'impression se teste sur **Chrome et Edge**. La *consultation* de l'appli, elle, doit rester testée sur iPhone (Safari), car les salariés utilisent leur propre téléphone ;
    - un renfort (salarié placé dans un autre rayon) ne doit apparaître qu'une fois par créneau.
  - À prévoir dans l'appli : **export PDF / impression** du planning publié (daté, avec les pauses, une zone de signature), un historique figé des versions publiées (déjà prévu, L03 §7.1), et une alerte si on publie moins de 7 jours avant la semaine.
- **F-6 — Icônes des rayons à la place des onglets texte** (le nom apparaît au survol). Le propriétaire choisit les icônes sur Flaticon (une par rayon, 10 rayons) ; maquette de départ dessinée : `maquettes/icones-rayons.html`.
  - **Obligatoire avant toute mise en ligne** : la licence gratuite de Flaticon exige de **créditer chaque auteur**. Prévoir une page ou une section « Crédits » (par exemple en bas de l'Administration ou dans « À propos »), avec pour chaque icône : nom de l'auteur, « Flaticon », et le lien demandé par la licence.
  - Prendre les icônes dans un **même style** (même épaisseur de trait) ; format **SVG** (couleur du rayon, thème clair / sombre).
  - **Tailles et disposition (décidé le 2026-11-10)** : ordinateur, icônes de **32 px** dans des boutons ronds, sur une ligne, **nom au survol** ; téléphone, un **menu déroulant « Rayons »** (icône + nom de chaque rayon), à la place d'une rangée d'icônes. Rappel : chacun ne voit que les rayons auxquels il a accès (souvent un seul).
  - Plus tard : animations au survol (idées du propriétaire, 2026-11-10) :

    | Rayon | Animation au survol |
    |---|---|
    | Caisses, Fruits et légumes, Boucherie, Poissonnerie, Boulangerie, Liquides | à définir |
    | Coupe | on croque dans le fromage |
    | Épicerie / sec | le grain de café de derrière passe devant |
    | Bazar | les pages défilent (5 ou 6) |
    | DPH | les bulles montent, presque comme des bulles d'alchimie |

    Animer une partie d'une icône (la bouchée, les pages) suppose de **modifier son SVG** : vérifier que la licence Flaticon le permet [Non vérifié], et désactiver les animations si l'utilisateur a choisi « réduire les animations ».
  - **Pour plus tard (export à tout le groupe)** : certains magasins séparent la **Coupe** en **Fromage** et **Charcuterie**. Dans le magasin du propriétaire, on garde un seul rayon (icône fromage) pour l'instant ; si l'application est proposée à d'autres magasins, prévoir la possibilité de séparer les deux (un rayon de plus, avec sa propre icône de charcuterie). Plus largement : chaque magasin doit pouvoir créer, renommer et choisir l'icône de ses rayons (la table `department` le permet déjà, L03 §2.2 ; l'icône y deviendrait une colonne).
  - Sélection en cours (liens Flaticon, tous gratuits avec attribution, SVG disponible) : pièce € 1071225, bananes 4953069, tête de vache 15197064, fromage 517510, crevette 1380810, croissant 2490819, café 3738041, bouteille 3865098, livre 864685, flacon de savon 273341 (DPH, remplace les bulles 4211128). Bouteille peu lisible à 20 px, encore à remplacer ; styles et épaisseurs de trait mélangés (6 auteurs).
- **F-8 — Permanences du magasin** (propriétaire, 2026-11-11). Un onglet « Permanences » : un calendrier du mois, avec **un responsable le matin et un l'après-midi** pour chaque jour. Aperçu construit sur la branche `feat/edition-planning` (`pages/OnCallPage.tsx`, données simulées).
  - **Qui peut être de permanence** : les responsables uniquement (le propriétaire et toute personne ayant l'Édition sur au moins un rayon).
  - **Format** : un mois affiché en liste, une ligne par jour, lisible sur téléphone. Une demi-journée vide s'affiche « à pourvoir ».
  - **Qui consulte** : tout utilisateur connecté.
  - **Qui modifie** : un **droit dédié « gérer les permanences »**, accordé à **une seule personne** en plus du propriétaire (principe du moindre privilège). En pratique, une seule personne s'en occupe au magasin. Dans la simulation, ce droit est donné à `c.rolland`. Le serveur revérifie ce droit à chaque écriture (403 sinon). La liste des responsables n'est envoyée qu'à qui peut modifier.
  - **Colonne « Responsables absents »** (ajout du 2026-11-11) : pour chaque jour, les responsables en congés ou absents, sous la forme « Hugo Perrin · congés ». Sur téléphone, cette liste passe sous la date.
    - Seuls les responsables qui ont une **fiche salarié** apparaissent : une absence est rattachée à une fiche salarié, et un compte sans fiche (le propriétaire, par exemple) ne peut pas être noté absent.
    - **Confidentialité** : la colonne n'affiche que « congés » ou « absent », comme le planning, jamais le motif (maladie, etc.). Le motif ne doit jamais être stocké dans l'application.
    - **Alerte non bloquante** (décision du propriétaire, 2026-11-11) : quand la personne de permanence est en congés ou absente ce jour-là, la case passe en orange avec le message « ⚠ en congés ce jour-là ». L'enregistrement reste possible, et l'alerte disparaît dès qu'on choisit quelqu'un d'autre.
  - **Horaires** : habituellement **6 h – 14 h** et **14 h – 20 h**, affichés à titre indicatif seulement.
  - **Lien avec le planning** : aucun pour l'instant. Une alerte « personne de permanence sans créneau ce jour-là » reste possible plus tard.
  - **À reporter** :
    - dans les contrats (`GET /api/v1/on-call/{YYYY-MM}`, `PUT /api/v1/on-call/{date}/{slot}` : un PUT, idempotent par nature) ;
    - dans le schéma (une table `on_call` : date, demi-journée, compte, unique sur date + demi-journée ; le droit est un booléen sur le compte ou une ligne de délégation) ;
    - dans les rôles L04.
- **F-9 — Rayon Frais et postes (« casquettes »)** (propriétaire, 2026-11-11).
  - **Rayon Frais ajouté** à l'aperçu, rangé après la Coupe. Couleur provisoire **bleu ciel** (`sky`), à vérifier pour le contraste comme les autres (L08 §13). Pas d'orange : cette couleur est réservée aux alertes.
  - **Icône** : pour l'instant un **cercle pointillé vide**. Icône choisie par le propriétaire le 2026-11-11 : **pot de yaourt 8081902**, auteur affiché « Magnific », style « Super Basic Rounded Lineal » (au trait, comme nos icônes), gratuite avec attribution obligatoire, SVG disponible. Elle n'est **pas encore téléchargée** : ce sera fait avec les autres, après accord. Le Frais n'est pas encore dans le carrousel de la page de connexion : il y entrera avec sa vraie icône.
  - **Surgelés** : aujourd'hui, c'est le responsable de la Boucherie qui s'en occupe. Si l'entreprise grandit, il faudra séparer.
  - **Idée : les postes.** Dans Administration, le responsable de magasin attribue des **postes**, et chaque poste couvre **un ou plusieurs rayons**. Exemple : le poste « Responsable Boucherie » couvre la Boucherie et les Surgelés. Pour un remplacement, la personne reçoit le poste **en plus** du sien : deux casquettes.
    - Modèle envisagé : personne → poste → rayons, avec une table de liaison `poste_rayon`.
    - Cela change le **modèle de droits** (D-015, L04) : à concevoir avant de coder.
    - **Questions ouvertes** : Surgelés en rayon à part dès maintenant, ou rester dans la Boucherie ? Un remplacement doit-il avoir une date de fin automatique, ou être retiré à la main ?
- **F-10 — Logo de l'application** (propriétaire, 2026-11-11). Un **R arrondi** dessiné sur papier par le propriétaire, nettoyé avec ChatGPT, puis redessiné en SVG : `maquettes/logo-r.svg`.
  - Le SVG utilise `currentColor`, donc il suit le thème clair ou sombre, et il reste lisible en 16 px.
  - Côté droits : c'est le dessin du propriétaire, aucun crédit n'est requis. Garder la photo du dessin papier comme preuve.
  - **À traiter plus tard** : où l'utiliser (onglet du navigateur, écran d'accueil du téléphone, page de connexion, en-tête).
- **F-11 — Backend en Rust, pour plus tard** (propriétaire, 2026-11-13).
  - **Décision du jour** : le backend se fait en **Python avec Django**. Le but est d'abord de faire tester l'application par l'équipe.
  - **Plus tard** : remplacer Python par **Rust**, quand le propriétaire sera à l'aise avec le langage (projet OxydeForge).
  - On pourra commencer par **une seule partie**, par exemple le calcul des alertes ou une API en lecture seule.
  - **Ce qui ne change pas** : la base PostgreSQL. Les rôles, schémas, contraintes et triggers restent valables, quel que soit le langage du backend.
- **F-12 — Anniversaire des salariés (petit gâteau)** (propriétaire, 2026-11-13).
  - **Choix du propriétaire** : stocker **le jour et le mois seulement**, jamais l'année. L'âge n'est pas utile, et c'est une donnée sensible (minimisation, L05 §1.1).
  - La donnée est **facultative** : la personne doit **accepter**, et elle peut **retirer** son accord à tout moment.
  - **À trancher avant d'ajouter la colonne** :
    - ~~qui voit l'anniversaire~~ **Tranché le 2026-11-13 : toute l'équipe.** Usage réel dans le magasin : un appel au micro à 6 h 30 pour souhaiter l'anniversaire. Puisque tout le monde le voit, le consentement de la personne est d'autant plus important.
    - **où** le gâteau s'affiche : sur le planning, ou dans Mon planning ?
    - **comment** le stocker : deux nombres (jour, mois) avec des `CHECK`, ou une date à année fixe. Attention au **29 février**.
  - L03 §2.3 et L05 §1.1 seront mis à jour à ce moment-là. L'ajout se fera par `ALTER TABLE raynox.employee ADD COLUMN …`.
  - Avis RGPD donné à titre informatif : à faire relire par la personne RGPD de l'entreprise avant usage réel.
- **F-13 — Habillage par saison** (propriétaire, 2026-11-13). Idée artistique pour le frontend : un affichage qui change avec les saisons.
  - **Plus tard** : le frontend actuel plaît (montré à une personne extérieure), on n'y touche pas pour l'instant.
  - **Garde-fous à respecter** le jour venu : l'orange, l'ambre et le rouge restent réservés aux alertes (L08 §7), même en automne ; le contraste doit rester lisible en clair et en sombre (L08 §13) ; les animations respectent `prefers-reduced-motion`.
  - Proposer des maquettes concrètes avant de coder.
- **F-14 — Export papier des permanences** (propriétaire, 2026-11-14). Même principe que l'export du planning (F-7) : imprimer le mois de permanences pour l'**afficher sur le tableau en liège**.
  - **Document séparé** : il ne se mélange pas avec l'export du planning.
  - On reprend ce qui est déjà décidé pour F-7 : paysage automatique, impression testée sur **Chrome et Edge**.
  - **Confidentialité** : la colonne « Responsables absents » n'affiche que « congés » ou « absent », jamais le motif (comme à l'écran, F-8).
  - **À trancher** : qui peut l'imprimer (tout le monde consulte déjà les permanences, F-8) ; faut-il une date d'impression et une zone de signature, comme pour le planning ?
- **F-15 — Une couleur par responsable sur les permanences** (propriétaire, 2026-11-14). Question d'ergonomie : les responsables aiment avoir leur petite couleur.
  - **Qui choisit** : l'**administrateur du magasin**, en amont. Les droits exacts sont à voir (L04).
  - **Garde-fous** : l'orange, l'ambre et le rouge restent réservés aux alertes (L08 §7). C'est d'autant plus important ici que la case de permanence passe déjà en **orange** quand la personne est en congés (F-8). Contraste lisible en clair et en sombre (L08 §13).
  - **Export papier (F-14)** : le magasin imprime **en couleur** (précisé par le propriétaire, 2026-11-14), donc les couleurs apparaissent sur le tableau en liège. Le **nom** reste quand même écrit, au cas où l'imprimante tombe en panne de couleur.
  - **À trancher** : deux responsables peuvent-ils avoir la même couleur ? La couleur sert-elle aussi ailleurs (planning) ?
- **F-16 — Bouton « Repos » dans le panneau de la journée** (propriétaire, 2026-11-14, pendant le test « directeur »). Écrire **« Repos »** en clair dans la case, plutôt qu'une case vide : c'est plus visible et plus simple à lire.
  - Aujourd'hui, une case vide veut dire à la fois « repos » et « pas encore placé ».
  - **À trancher** :
    - **option 1** : le bouton vide la journée et la case affiche « Repos » (interface seulement) ;
    - **option 2** : un vrai « repos décidé », enregistré, qui permet de voir d'un coup d'œil **qui n'est pas encore placé** (nouvelle donnée dans le schéma, l'API et l'interface).
  - **Pause et journée coupée** (tranché le 2026-11-14) : on garde **une pause calculée par jour** (`PER_DAY_FLOOR`), affichée **une seule fois** pour la journée, même quand elle est coupée en plusieurs morceaux. Calculer morceau par morceau ferait perdre des minutes, à cause de l'arrondi.
  - **Lié** : les arrêts programmés en milieu de semaine, voir F-17.
  - **Décidé le 2026-11-18 : option 1** (affichage seulement, rien d'enregistré). C'est accessoire : beaucoup de salariés travaillent 6 jours sur 7. On verra plus tard s'il faut toucher la base.
- **F-17 — Absence programmée en milieu de semaine : des heures qui comptent, sans dire « viens »** (propriétaire, 2026-11-14, cas réel au magasin). Une personne commence un arrêt programmé en plein milieu de semaine. Pour que le total de la semaine soit juste, elle s'est mis des horaires sur ses jours d'arrêt. Mais dans RaynoxPlanning, des horaires dans une case veulent dire « viens travailler ».
  - **Aujourd'hui** : un créneau sur un jour d'absence s'affiche **barré**, « non compté », et lève l'alerte `SHIFT_DURING_ABSENCE`. Les heures sont **retirées** du total, et le contrôle du contrat est coupé pour la semaine (`ABSENCE_IN_WEEK`).
  - **Idée** : un type de case **« Absent · 7 h comptées »**, sans horaire affiché. Ces heures comptent pour le contrat, sans alerte.
  - **Décidé le 2026-11-14** :
    - on **essaie** la case « Absent · 7 h comptées » ;
    - le **salarié la voit** dans Mon planning ;
    - elle a une **apparence à part** (par exemple une bordure de couleur autour de la case), clairement **séparée des alertes**. Donc ni orange, ni ambre, ni rouge (L08 §7).
  - **Deux cas différents** :

    | Cas | Exemple | Heures dans la case ? |
    |---|---|---|
    | **Absence programmée** | Arrêt décidé à l'avance, médecin déjà vu | **Oui** : « Absent · 7 h comptées » |
    | **Absence imprévue** | « Je ne peux pas venir ce matin, ni pendant x jours » | **Non** : saisir des horaires n'a pas d'intérêt |

  - **Encore à trancher (métier)** : combien d'heures compter (ce qui était prévu, ou contrat ÷ jours travaillés) ? Pour l'absence imprévue, que deviennent les créneaux déjà placés : barrés « non compté » comme aujourd'hui, ou retirés ? *Règles de paie et de convention non vérifiées.*
  - Pas urgent, mais la situation est déjà arrivée : à traiter avant l'usage réel.
  - **Précisé le 2026-11-18** : dans le panneau d'un créneau, une simple **case à cocher « compter cet horaire comme absence »**. Le créneau garde ses heures (elles comptent pour le contrat), mais s'affiche comme une absence, sans dire « viens ». La paie ne dépend pas de l'appli : la **pointeuse**, le système de pointage et l'administration s'en chargent. Le planning sert seulement à prévoir.
- **F-18 — Protéger le projet avant de le présenter à une société** (propriétaire, 2026-11-14). Une protection **d'anticipation**, pas une menace. *Avis donné à titre informatif : à faire valider par un avocat avant la présentation.*
  - **Propriété du code** (le point le plus important) : le propriétaire est salarié de l'entreprise. Un logiciel créé par un salarié dans ses fonctions ou sur instruction de l'employeur appartient à l'employeur (art. L113-9 du Code de la propriété intellectuelle). Ici : son métier n'est pas développeur, personne ne le lui a demandé, et le projet est fait chez lui, sur son PC, hors de ses heures, avec des données fictives. **À garder vrai** : jamais de code au travail, ni sur un poste du magasin.
  - **Preuves** : historique Git daté, matériel personnel, horaires.
  - **Montrer la démo, pas le code** : la démo Netlify (`VITE_API_MODE = "mock"`) oui, le dépôt privé non. Le backend reste sur le serveur du propriétaire.
  - **Accord écrit avant de donner quoi que ce soit** : accord de confidentialité, puis licence ou vente.
  - **Marques pièges** : les données fictives uniques (par exemple « Margaux Delorme ») servent de preuve en cas de copie.
  - **Licence** : **fermée pour l'instant**. Plus tard, au choix du propriétaire : AGPL (partage, mais qui fait tourner l'appli doit partager ses modifications), ou double licence (AGPL + licence payante). On peut ouvrir un code fermé ; refermer un code ouvert est impossible.
  - **Écarté** : une injection de prompt cachée. Elle est peu fiable (les IA récentes y résistent de mieux en mieux), facile à retirer, et nuirait à la confiance. Principe retenu : une protection doit marcher même si l'adversaire sait comment elle fonctionne (principe de Kerckhoffs).
- **F-19 — Tous les magasins du groupe, et leurs particularités** (propriétaire, 2026-11-18). Cible : **Provencia**, franchisé Carrefour, environ 38 magasins en Rhône-Alpes.
  - **Dès maintenant** : prévoir **tous les magasins du groupe** dans les données (table `store`), même si la plupart restent vides au début.
  - **Le jour d'un export au groupe** : préparer un **formulaire d'audit** par magasin, rempli par le propriétaire, pour recenser les particularités de chacun. Claude pourra générer ce formulaire à partir des questions ci-dessous.
  - **Particularités déjà connues** :
    - un responsable peut couvrir **plusieurs rayons** (chez le propriétaire : Boucherie + Surgelés) ; ailleurs, les rayons et les équipes sont séparés (voir F-9, les postes) ;
    - dans certains **petits magasins**, les salariés n'ont que la **Lecture** du planning : la **direction** fait tous les plannings elle-même. Le modèle de droits par rayon (D-015) le permet déjà : personne n'a l'Édition, sauf la direction.
  - **Jours fériés et horaires d'ouverture** : chaque magasin doit pouvoir saisir ses **horaires d'ouverture d'un jour férié** (ouvert, fermé, horaires réduits). La table `public_holiday` dit seulement « ce jour est férié », pas « le magasin est fermé ». Seul le 1er mai est obligatoirement chômé (sauf exceptions), à vérifier avec la convention collective (IDCC 2216).
