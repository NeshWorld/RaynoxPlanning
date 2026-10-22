# L11 — Décisions ouvertes

Responsable : **Agent 0 — Orchestrateur**. Relecteurs : tous les agents.
Version 1 — fin de l'étape 1 (2026-10-22).

Chaque décision indique la recommandation des agents, qui la porte, et si elle **bloque l'étape 2** (schéma de base de données, contrats API, matrice des autorisations). Les décisions non bloquantes peuvent attendre : les agents travailleront avec l'hypothèse indiquée, clairement marquée.

## Vérifications de l'orchestrateur

J'ai revérifié moi-même deux faits qui pèsent sur le budget, sur les pages officielles, le 2026-10-22 :
- **Netlify** : le choix de la région des fonctions est « disponible sur tous les forfaits Pro et Enterprise ». Région par défaut : Ohio (États-Unis). Source : [docs.netlify.com — Optional configuration for functions](https://docs.netlify.com/build/functions/optional-configuration/).
- **Supabase** : les sauvegardes automatiques ne sont pas incluses dans le forfait gratuit. Le forfait Pro (à partir de 25 $/mois) inclut 7 jours de sauvegardes quotidiennes, et les projets gratuits se mettent en pause après une semaine d'inactivité. Sources : [supabase.com/docs/pricing](https://supabase.com/docs/pricing), [supabase.com/pricing](https://supabase.com/pricing).

## Décisions prises depuis la version 1 (voir `00-cadrage.md` §6)

- **D-007** Backend en Python, PHP exclu → DT-2 tranchée.
- **D-008** Budget de 0 € → DT-4 tranchée (aucun forfait payant) ; DT-1 à réétudier par l'Architecte dans les forfaits gratuits.
- **D-009** Modifications après publication invisibles jusqu'à la republication → DM-2 tranchée.
- **D-010 / D-011** Renforts libres entre rayons ; changement de rayon pour une période fixe → DM-3 partiellement tranchée.
- **D-012** Aucun motif médical stocké ; « Absent » et « Congés » affichés séparément → DS-1 tranchée. Conséquence : la menace T-04 de L05 disparaît en grande partie, il n'y a plus de donnée de santé.

Questions encore ouvertes ici : **DM-1** (publication par rayon ou pour tout le magasin) et le détail de DM-3 (qui peut placer un renfort).

## A. Décisions qui bloquent l'étape 2 (état de la version 1)

| # | Question | Recommandation | Porté par |
|---|---|---|---|
| **DT-1** | Quelle base de données ? | **Option B′** : Supabase en région Paris, joint **uniquement par les fonctions serveur**. L'API de données est désactivée et les fonctions se connectent avec un rôle limité. Alternative crédible : Neon direct. Netlify Database est écartée pour la production en l'état : région non documentée, et les previews reçoivent une copie des données de production. | Architecte (L02), validé sur le fond par Cyber (L05) |
| **DT-2** | Backend en TypeScript ? | **Oui.** Python n'est pas pris en charge par Netlify Functions (seuls TS, JS et Go le sont). Python reste utile pour les scripts d'administration et pour ton apprentissage du SQL. | Architecte |
| **DT-3** | Outil d'authentification ? | **Désaccord à arbitrer à l'étape 2.** L'Architecte propose Better Auth (bibliothèque dans nos fonctions, sessions en base) et garde Supabase Auth en repli. Cyber exige une solution éprouvée : l'agent Cyber tranchera avec une analyse comparative. Tu valides le résultat. | Architecte ↔ Cyber |
| **DM-1** | Périmètre d'un planning : **par rayon** ou pour **tout le magasin** ? | Par rayon et par semaine : chaque rayon a son brouillon et sa publication. C'est l'hypothèse de la maquette. | Frontend |
| **DM-2** | Que se passe-t-il quand on modifie un planning **déjà publié** ? | À proposer à l'étape 2 par Backend + BDD : par exemple, un nouveau brouillon par-dessus la version publiée, qui reste visible jusqu'à la republication. | Backend, BDD |
| **DM-3** | Renforts entre rayons : un manager peut-il placer un salarié d'un autre rayon ? Le salarié voit-il ce créneau ? Le manager de l'autre rayon le voit-il ? | À choisir. Une proposition sera faite dans la matrice des autorisations (L04). | Cyber, Frontend |
| **DS-1** | Les managers voient-ils le **motif** « maladie » ? | Les collègues voient seulement « Absent ». Pour les managers, c'est à toi de choisir ; Cyber recommande le strict nécessaire. Le motif est traité comme une donnée de santé (RGPD art. 9). | Cyber |

## B. Décisions qui peuvent attendre (hypothèse de travail entre parenthèses)

### Budget et hébergement
- **DT-4** Budget de production d'environ 45 $/mois (Netlify Pro + Supabase Pro), payé **seulement** avant l'arrivée de vraies données. Le développement reste gratuit. *(Hypothèse : accepté plus tard.)*
- **DT-5** Hébergeurs américains avec une région UE : acceptable ? Le CLOUD Act relève d'un juriste. *(Hypothèse : acceptable, sous réserve juridique.)*
- **DT-6** PostgreSQL local : Docker Desktop ou installation Windows native. *(À décider avant la phase de développement.)*
- **DT-7** Dépôt GitHub privé. *(Recommandé.)*

### Sécurité des comptes
- **DS-2** Double authentification (MFA) obligatoire pour les managers ? *(Recommandé : oui. Elle est déjà obligatoire pour le SUPER_ADMIN.)*
- **DS-3** Longueur minimale des mots de passe des salariés : 12 ou 15 caractères.
- **DS-4** Durée des sessions, et case « Rester connecté » autorisée ou non.
- **DS-5** Réinitialisation des mots de passe par l'admin seulement en v1 (recommandé), ou par e-mail (il faut alors un fournisseur d'e-mails).
- **DS-6** Que faire si le seul SUPER_ADMIN est indisponible ou perd son accès ? (Procédure de secours, sans porte dérobée.)

### Planning et calculs
- **DM-4** Mode d'édition : **option A** recommandée. La grille semaine reste compacte ; un clic sur une cellule ouvre un panneau « journée » avec un axe vertical du temps pour redimensionner. La vue « jour du rayon » viendra plus tard. *(Hypothèse : A.)*
- **DM-5** Pas du magnétisme : 15 min par défaut (5 min avec Alt), saisie libre au clavier. *(Recommandé.)*
- **DM-6** Chevauchement de deux créneaux d'un même salarié : **refusé** à la sauvegarde (recommandation Frontend), ou seulement signalé ? Le cahier des charges veut des alertes non bloquantes pour le repos de 11 h ; un chevauchement est plutôt une erreur de saisie.
- **DM-7** Pauses : arrondi, calcul par créneau ou par jour, déduites ou non des heures payées.
- **DM-8** Les congés comptent-ils dans l'écart au contrat ?
- **DM-9** Sauvegarde automatique du brouillon, ou seulement manuelle ?
- **DM-10** Le SUPER_ADMIN peut-il forcer l'écrasement en cas de conflit entre deux managers ?
- **DM-11** Téléphone en lecture seule, sauf l'action « absence maladie » ? *(Recommandé.)*

### Juridique (hors compétence des agents)
- **DJ-1** Base légale, durées de conservation, AIPD, information des salariés, consultation du CSE, registre des traitements : à voir avec un juriste ou un DPO avant toute donnée réelle.

## C. Désaccords techniques entre agents (non masqués)

| Sujet | Position A | Position B | Qui tranche |
|---|---|---|---|
| Authentification | Architecte : Better Auth (portable, tout sous nos sauvegardes) | Cyber : préférence probable pour un service géré (moins de configuration à notre charge) | Cyber à l'étape 2, puis toi |
| RLS (filtrage par ligne dans PostgreSQL) | Architecte : seulement sur les tables sensibles, car délicat avec le pooler | Cyber : défense en profondeur sur toutes les tables si possible | BDD + Cyber à l'étape 2 |
| Netlify Database | Architecte : acceptable pour le développement seulement | Cyber : RB-08, aucune preview ne doit toucher la production | Étape 2 (pour le développement uniquement) |
| Chevauchement | Frontend : refus à la sauvegarde | Cahier des charges : alertes non bloquantes | Toi (DM-6) |
| Copie locale du brouillon dans le navigateur | Frontend : utile en cas de coupure | Cyber (anticipé) : données de planning sur un poste partagé | Cyber à l'étape 2 |
| 403 ou 404 pour une ressource hors périmètre ; SameSite `Lax` ou `Strict` | Architecte : à trancher | — | Cyber (L04) |

## D. Points techniques relevés par l'orchestrateur

- **Couleurs** : selon la simulation de l'agent Frontend, le vert « Fruits et légumes » se confond avec l'ambre des alertes pour une personne protanope (une forme de daltonisme). La palette doit être corrigée à l'étape 2.
- **Maquette** : l'agent Frontend n'a pas pu la voir dans un navigateur. Je l'ai vérifiée sur un serveur local (127.0.0.1) : vue ordinateur en mode clair et vue téléphone en mode sombre, sans erreur dans la console. Défaut relevé : en vue téléphone, deux créneaux qui se suivent sans interruption (07:00–10:00 puis 10:00–14:00, changement de rayon) affichent « coupure 0 h ». Il ne faut pas afficher de coupure dans ce cas. À corriger à la prochaine itération de la maquette.
