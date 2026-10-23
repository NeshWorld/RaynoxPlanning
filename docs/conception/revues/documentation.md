# Revue croisée — Agent 7 (Documentation) — Étape 4

Date : 2026-10-23. Point de vue : **ce que le propriétaire, débutant en administration backend, comprend en lisant seul**. Je n'évalue pas la justesse technique, sauf quand une ambiguïté peut l'amener à faire une erreur.

Documents relus : `L07-plan-developpement.md` v1 ; `L11-decisions-ouvertes.md` v2 ; `strategie-protection-donnees.md` v1 ; `L01-architecture.md` v2 (survol).

Gravité : **Bloquant pour la compréhension** (le propriétaire risque de mal décider ou de mal agir) · **Important** (il devra demander de l'aide) · **Mineur** (confort de lecture).

---

## 1. `L07-plan-developpement.md`

Points forts : court, une vue d'ensemble claire, une règle générale explicite (« aucune phase ne démarre sans ton accord »), des critères de validation cochables, une ligne « Formation » par phase.

| # | Gravité | Constat | Proposition |
|---|---|---|---|
| L07-1 | **Bloquant** | **Le rôle du propriétaire n'apparaît pas phase par phase.** Les tableaux disent ce que font les agents, pas ce qu'il doit faire lui : quels comptes créer (phase 0), quelles approbations donner (job de migration, fusion des PR), quels tests faire lui-même (déchiffrer une sauvegarde en phase 1), quelles décisions de L11 doivent être prises avant la phase. | Ajouter à chaque phase un encadré « **Ce que tu fais, toi** » : décisions de L11 à prendre avant de démarrer, actions, temps estimé de formation (modules L10 §5). |
| L07-2 | **Bloquant** | **Le break-glass et la création du premier SUPER_ADMIN n'ont pas de phase.** L05 §4.9 point 4 et §4.10 exigent une commande dédiée, lancée par un job GitHub approuvé. Ni la phase 1 (MFA du SUPER_ADMIN) ni le critère de la phase 5 ne les citent. Or ce sont les deux gestes qui permettent au propriétaire de ne pas se retrouver enfermé dehors. | Phase 1 : « commande de création du premier SUPER_ADMIN et commande break-glass, avec leur job GitHub protégé ». Phase 5 : « répétition du break-glass en préproduction ». |
| L07-3 | **Important** | **Incohérence avec la formation de la phase 1.** Un critère de la phase 1 est « le propriétaire a déchiffré lui-même une sauvegarde (module G) », mais la ligne « Formation pendant la phase » cite C, D et E, pas G. | Ajouter G à la formation de la phase 1. **Corrigé dans L10 §5.** |
| L07-4 | **Important** | **« Voir en tant que… » passe après l'alpha** (liste « Après l'alpha », point 1). C'est un changement de périmètre par rapport au cahier des charges (§3.6), qui le décrit comme une fonction du SUPER_ADMIN. Aucune décision D-xxx ni question de L11 ne le dit. Le propriétaire pourrait ne pas le remarquer. | Inscrire la question dans L11 (« d'accord pour reporter "Voir en tant que…" après l'alpha ? »). En attendant, L10 traite cette fonction comme « après l'alpha ». |
| L07-5 | **Important** | **Jargon non expliqué** dans un document destiné à être validé par le propriétaire : `RB-17`, `x-nf-sign`, `btree_gist`, `CONNECTION LIMIT`, `ALTER ROLE … SET`, « DDL refusé », `RunSQL`, `headless`, « idempotence », « corps brut des réponses », Playwright, « option A » (panneau journée), « les 41 cas de test ». | Une phrase simple à la première occurrence, ou un renvoi au glossaire de L10 §4 (qui couvre déjà la plupart de ces termes ; j'y ajoute DDL, idempotence, Playwright). Exemple : « RB-17 : vérifier que la connexion fonctionne à travers Netlify ; sinon, l'architecture gratuite ne tient pas ». |
| L07-6 | Important | **Aucune durée, même en ordre de grandeur.** Le choix est justifié (« le rythme dépend du propriétaire »), mais le propriétaire ne peut alors pas planifier ses 35 à 45 h de formation, ni savoir si une phase « traîne ». | Donner le **temps du propriétaire** par phase (formation + validations), même approximatif, sans engager le temps des agents. L10 §5 le fait pour la formation. |
| L07-7 | Mineur | « Le prototype est **jeté** ensuite » : un débutant peut trouver cela du gaspillage. | Une phrase : « il a été écrit vite, sans les protections : le garder ferait entrer des raccourcis dans le vrai code ». |
| L07-8 | Mineur | Les phases 3 et 4 « en parallèle » : on ne dit pas ce que cela change pour le propriétaire (deux séries de PR à relire en même temps). | Le préciser dans l'encadré L07-1. |
| L07-9 | Mineur | Le schéma est en Mermaid. Ouvert dans le Bloc-notes, c'est du code illisible. | Rappeler une fois, en tête des livrables, où les lire rendus (GitHub ou le portail `docs/portail/`, non publié). |
| L07-10 | Mineur | Comment donner son « accord explicite » n'est pas dit (message, case cochée, date ?). | Proposer un format : une ligne datée dans le journal des décisions de `00-cadrage.md`, recopiée par l'orchestrateur. |

## 2. `L11-decisions-ouvertes.md` v2

Points forts : questions reformulées en langage simple, avec un exemple concret et une recommandation ; « répondre "d'accord" valide la recommandation » est une excellente règle pour un débutant.

| # | Gravité | Constat | Proposition |
|---|---|---|---|
| L11-1 | **Bloquant** (forme) | **Le tableau A est cassé.** Une ligne vide sépare Q13 de Q16 : en Markdown, les lignes Q16 et Q15 sortent du tableau et s'affichent comme du texte plein de barres verticales, sans en-tête. Le propriétaire risque de ne pas les voir comme des questions. | Supprimer la ligne vide. |
| L11-2 | Important | **Ordre des questions** : Q12, Q14, Q13, Q16, Q15. Quand le propriétaire répond « Q13 d'accord, Q14 non », il cherche. | Remettre dans l'ordre numérique. |
| L11-3 | Important | **Le tableau de versions n'a pas suivi** : la v2 est datée « fin de l'étape 2 », mais Q14 à Q16, S6 et S7 ont été ajoutées ensuite. Le propriétaire ne sait pas ce qui est nouveau depuis sa dernière lecture. | Ajouter une v3 et marquer les questions nouvelles (« nouveau »). |
| L11-4 | Important | **Q14 est formulée en termes de tables** (`day_note_published`, `absence_published`). Le propriétaire n'a pas à connaître le schéma pour répondre. | « Une note du jour écrite par un manager : visible tout de suite par l'équipe, ou seulement quand il clique sur "Publier" ? » ; détails techniques en note. |
| L11-5 | Important | **S2 est ambiguë** : « procédure d'urgence documentée (script exécuté avec l'accès technique à la base) ». Un débutant comprend « je tape un script dans la console de la base ». La procédure retenue (L05 §4.10) passe par un **job GitHub** approuvé : c'est le compte GitHub qui est la clé de secours. | « … lancée depuis GitHub, avec ton compte GitHub protégé par MFA ; garde aussi tes codes de secours GitHub ». |
| L11-6 | Important | **Décisions ouvertes absentes de L11** alors que d'autres livrables les marquent « à prendre par le propriétaire » : report de « Voir en tant que… » (L07, voir L07-4) ; second compte SUPER_ADMIN de secours (L03 §2.4, DS-6 ; S2 y répond en partie) ; audience des notes (L08 q. 18, citée par L03 §2.13) ; palette de couleurs fermée (L08 q. 14) ; lecture conservée par le manager habituel pendant un rattachement daté (L03 §2.8). | Les ajouter ou indiquer qu'elles sont tranchées. Un propriétaire qui « valide L11 » croit avoir tout décidé. |
| L11-7 | Mineur | La colonne « Posée par » mélange des codes (DM-6, DM-7, C10, Q-QA-1, DT-6) que le propriétaire ne connaît pas. | Garder les codes, mais en petit à la fin : ils servent aux agents, pas à lui. |
| L11-8 | Mineur | Q16 : la conséquence sur la **pause** n'est pas dite (une nuit 22:00 → 06:00 en deux créneaux : une pause calculée par jour ou sur la période ?). | Une demi-phrase, ou un renvoi à Q2. |
| L11-9 | Mineur | Q15 (DT-6) : la recommandation est conforme à L10. Elle pourrait ajouter l'argument le plus parlant : « une seule chose à installer et à comprendre ». | Facultatif. |

## 3. `strategie-protection-donnees.md`

Points forts : le §0 (« quelles données sont réelles même pendant l'alpha ») est très clair et utile ; la règle « un mot de passe unique pour RaynoxPlanning, à dire aux testeurs » est concrète ; le §5.6 (perte de la clé privée) et le §9 (incidents) sont directement utilisables pour le guide.

| # | Gravité | Constat | Proposition |
|---|---|---|---|
| SPD-1 | **Bloquant** (procédure) | **§5.4, étape 4** : « Restaurer dans le PostgreSQL local » ne dit pas qu'il faut **d'abord recréer les rôles** (L03 §5.5 : les rôles ne sont pas dans `pg_dump`). Le §6.2 point 4 le dit, mais un propriétaire qui suit le résumé mensuel du §5.4 verra `pg_restore` échouer le premier mois et pourra conclure que la sauvegarde est mauvaise. | Ajouter au §5.4 : « 4 a. exécuter le script des rôles (`backend/db/roles/`) dans la base vide ». C'est ce que fait L10 module G, étape 3. |
| SPD-2 | Important | **§5.4 point 3** : « le propriétaire travaille dans un dossier OneDrive ». C'est vrai pour ses documents, mais le dépôt est dans `D:\RaynoxPlanning`. Dit ainsi, il ne sait pas quel dossier est le bon. | « Choisis un dossier hors OneDrive, par exemple `C:\RaynoxRestauration` ; vérifie qu'il n'a pas l'icône de nuage dans l'Explorateur. » |
| SPD-3 | Important | **Rotation d'un mot de passe de rôle (§4.3, §9.1)** : « changer le mot de passe de `raynox_app` sur Neon » ne dit pas **comment**. Le geste naturel d'un débutant serait `ALTER ROLE … PASSWORD '…'` dans l'éditeur SQL de la console, qui garde **l'historique des requêtes** [Vérifié par l'Agent 7 : https://neon.com/docs/get-started/query-with-neon-sql-editor, 2026-10-23]. Le mot de passe resterait alors en clair dans l'historique. | Préciser : `\password raynox_app` dans `psql` (L10 procédure C-12 et §3.3), jamais dans l'éditeur. |
| SPD-4 | Important | **Cotes S1 à S4 et codes L04** (P-03, E-05, C10, U-*) : sans L05 et L04 ouverts à côté, la colonne « Accès par l'API » est illisible. | En tête du §1 : « S4 = la fuite donne un accès ; S3 = sensible ; S2 = interne ; S1 = faible » (déjà là) **et** un exemple de lecture d'une ligne. |
| SPD-5 | Important | **Rétention des copies hors ligne** : « les 3 dernières copies mensuelles » (§5.1). L10 v1 disait seulement « garder le fichier chiffré ». | **Corrigé dans L10** (module G, étape 7). |
| SPD-6 | Mineur | §5.6 : la protection de la clé privée par une phrase de passe est marquée [Non vérifié]. `age` sait chiffrer un fichier avec une phrase de passe (`-p`) ; on peut donc chiffrer le fichier de clé lui-même. | À faire vérifier par Cyber : ce serait une protection utile pour la copie sur clé USB. |
| SPD-7 | Mineur | Document long (près de 600 lignes) et dense. | Ajouter en tête un encadré « **Les 10 règles que tu dois retenir** », qui renvoie aux sections. Je peux le reprendre tel quel dans `docs/admin/README.md`. |
| SPD-8 | Mineur | « RPO » (§6.1) est expliqué, mais le terme n'apporte rien au propriétaire. | Garder « perte maximale admise » seul. |

## 4. `L01-architecture.md` v2 (survol)

| # | Gravité | Constat | Proposition |
|---|---|---|---|
| L01-1 | **Important** | **Statut périmé.** L'en-tête dit « proposition à valider par le propriétaire », et le §16 liste 9 « décisions à soumettre », alors que plusieurs sont prises : Django (D-016), hébergement (D-017), réveil (D-018), pas d'e-mail (D-019), fournisseurs américains (D-020). Le point 8 est devenu Q15 de L11. Le propriétaire ne sait plus ce qui reste ouvert. | Mettre le statut à jour, et marquer au §16 chaque point « décidé (D-0xx) » ou « ouvert (L11 Qxx) ». |
| L01-2 | Important | **La moitié du fichier (annexe A) décrit l'ancienne architecture TypeScript.** Un débutant qui fait une recherche (« où est la base ? ») peut tomber sur la réponse de la v1 (Supabase, Netlify Functions). | Un bandeau très visible en tête de l'annexe (« ANCIENNE VERSION, NE PAS SUIVRE »), ou le déplacement dans un fichier d'archive. |
| L01-3 | Important | **§6 : retour arrière Render « en un clic »**. Sur l'offre gratuite, il est limité aux **deux déploiements précédents**, et fait depuis le tableau de bord il **désactive le déploiement automatique** [Vérifié par l'Agent 7 : https://render.com/docs/free et https://render.com/docs/rollbacks, 2026-10-23]. | Compléter la phrase. Pris en compte dans L10 module F. |
| L01-4 | Mineur | Le §4 (avis de sécurité, liste de CVE) inquiète sans dire ce que le propriétaire doit faire. | Ajouter : « Pour toi : t'abonner à django-announce et appliquer un correctif dans la semaine (L10, procédure B-09) ». |
| L01-5 | Mineur | Le §1 « Résumé en une page » est bon. Le §2, schéma Mermaid, est très chargé pour un premier contact. | Renvoyer au schéma simplifié de L10 module A pour une première lecture. |

## 5. Ce que j'ai corrigé dans mes propres fichiers

Dans `L10-plan-formation-superadmin.md` (passé en v2) :
- calendrier (§2 et §5) aligné sur les **phases 0 à 5 de L07**. Le module G est avancé à la phase 1 (critère de L07). Le module E est coupé en deux : E1 (ton compte : MFA, codes, break-glass) en phase 1, E2 (comptes de test et droits) en phase 4, quand l'administration arrive. La colonne « Phase » du sommaire du guide est recalée ;
- **nouvelle procédure E-00** « Créer ses comptes techniques » (phase 0, que L07 confie à la Documentation) ;
- script SQL d'exemple (§3.2) aligné sur **L03 v2** : `planning_week.notes_version` fourni explicitement, ajout d'une **note de rayon** (`day_note`) avec incrément de `notes_version`, explication de `day_note_published` (alimentée uniquement par « Publier », jamais à la main), mention de `must_change_password`, liste des 19 tables, contrôle par `diag.v_table_sizes` ;
- DT-6 rattachée à **Q15 de L11**, toujours soumise au propriétaire ;
- « Voir en tant que… » traité comme « après l'alpha » (L07), sous réserve de la question L07-4 ;
- rétention des copies hors ligne (3 dernières, SPD-5) ; liste « avant la mise en ligne » alignée sur les **cinq gestes** de L07 phase 5, avec les autres cases en recommandations ;
- glossaire complété (DDL, idempotence, Playwright).

## 6. Synthèse pour l'orchestrateur

Trois points empêchent le propriétaire de bien comprendre ou de bien agir :
1. **L11 : tableau A cassé** (Q15 et Q16 invisibles comme questions) et **décisions absentes** (report de « Voir en tant que… », audience des notes, palette, second administrateur).
2. **L07 : le rôle du propriétaire et le break-glass ne sont pas placés dans les phases.**
3. **Stratégie §5.4 : le test mensuel oublie la recréation des rôles avant `pg_restore`.** Le premier test échouerait sans que la sauvegarde soit en cause.

Aucun désaccord de fond avec les auteurs.

## 7. Compléments intégrés à L10 (v2.1), à la demande de l'orchestrateur

- **L03 v3** (revue BDD §6) : `shift_draft.department_id` recopié depuis le planning ; colonne `audience` retirée ; couleur `amber` remplacée par `slate` [Hypothèse], avec la liste des teintes interdites ; jointures sur prénom **et** nom ; explication de `db_default` ; notes du magasin versionnées ; `diag.v_planning_status` avec les compteurs de notes ; nouveaux messages d'erreur.
- **Cybersécurité** : la clé privée `age` est chiffrée par une phrase de passe (`age-keygen | age -p`), vérifié dans la documentation d'`age` le 2026-10-23. La recréation des rôles avant `pg_restore` figurait déjà au test mensuel (module G, étape 3).
- **Architecte A-01** : le proxy signé est décrit dans `netlify.toml`, avec un secret par contexte (module F, A-03, fuite de secret).
- **Architecte A-07** : il ne faut jamais revenir à un déploiement Render antérieur à une rotation de secret (module F, B-08, §3.3).
