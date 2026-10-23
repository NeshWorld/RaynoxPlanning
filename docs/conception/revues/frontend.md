# Revue croisée — Étape 4 — Agent 2 (Frontend / UI-UX)

Date : 2026-10-23. Relus du point de vue de l'interface : `contrats-api.md` v1, `regles-metier.md`, `L09-plan-tests.md` (parcours Playwright), `L11-decisions-ouvertes.md` v2, et L04 pour la durée de l'aperçu. Chaque constat est confronté aux maquettes v2.

Gravité : **Majeur** (bloque un écran ou crée une incohérence entre livrables) · **Moyen** (l'écran fonctionne, mais mal ou au prix de requêtes en trop) · **Mineur** (précision ou cohérence de forme).

## 1. Verdict

Les contrats couvrent tous les écrans des maquettes v2, presque toujours en **une seule requête** : vue semaine, vue Jour sur téléphone, Mon planning, absences du mois, droits. Le 409 qui renvoie le brouillon actuel complet est **exploitable** : il suffit pour l'écran « Recharger et réappliquer » sans table d'historique. `regles-metier.md` et les données des maquettes concordent (pause par jour arrondie à la minute inférieure, coupure jamais affichée entre deux créneaux qui se touchent). Il reste trois incohérences entre livrables et deux champs à ajouter à l'API.

## 2. Constats

### Majeurs

| # | Constat | Livrables | Proposition |
|---|---|---|---|
| F-1 | **Mot de passe provisoire : trois versions différentes.** `contrats-api.md` §3.9.3 : « au moins 16 caractères aléatoires ». L11 S4 et Q13, L10 : phrase de passe de **4 mots**. L05 §4 : 80 bits d'entropie, soit une phrase d'au moins **7 mots**. La maquette `admin-droits.html` suit L11 (4 mots, à la demande de l'orchestrateur). | contrats, L05, L10, L11 | Que Cyber tranche un seul format. Ma préférence pour l'écran : une phrase de mots, plus facile à dicter ou à recopier sur papier. 4 mots peuvent suffire pour un secret **provisoire**, à usage unique et à changer à la première connexion, si la connexion est limitée en nombre d'essais. Sinon, 6 à 7 mots. L'écran fonctionne quelle que soit la longueur. |
| F-2 | **MFA des éditeurs : contradiction.** `contrats-api.md` §2.6 et §3.9.4 : le MFA est obligatoire pour toute personne qui a l'Édition, dès l'attribution du droit. L11 S1 : obligatoire pour le futur éditeur « dès qu'il y aura de vraies données », facultatif pour les comptes de test de l'alpha. L'interface doit savoir si elle affiche l'écran d'activation du MFA à un testeur qui a l'Édition. | contrats, L11 | Trancher (Cyber + orchestrateur). La maquette `admin-droits.html` affiche la règle des contrats (« Donner Édition oblige la personne à activer la vérification en deux étapes »). |
| F-3 | **Réveil du serveur : délais différents dans ma maquette v2.** Elle réessayait toutes les 5 s pendant 2 min, puis toutes les 15 s. Les contrats (§4.2) et L09 (RV-02, RV-03) imposent 1, 2, 4 et 8 s, puis toutes les 10 s, avec un arrêt à 90 s. | maquette | **Corrigé** dans `demarrage-connexion.html` : nouveau calendrier des essais et nouvel écran « Le serveur ne répond pas » à 90 s, avec [Réessayer]. |

### Moyens

| # | Constat | Proposition |
|---|---|---|
| F-4 | **Cellules « modifié » (D-009) : l'API ne dit pas lesquelles.** `planning.unpublishedChanges` donne seulement `changedShiftCount` et `affectedEmployeeIds`. Pour marquer chaque cellule et rédiger le récapitulatif « Noé Garnier (ven. 30, sam. 31), Yasmine Corbière (mer. 28) », il faudrait une **deuxième** requête (`mode=published`) et une comparaison dans le navigateur. | Ajouter à la vue semaine (`mode=draft`, éditeurs seulement) `unpublishedChanges.changedDays: [ { employeeId, date } ]` et `publishedTotalWorkedMinutes`. Le serveur a déjà ces données pour calculer `changedShiftCount`. À défaut, l'interface fait la deuxième requête, seulement à l'ouverture de la confirmation de publication. |
| F-5 | **Le 409 ne contient que les créneaux.** `currentDraft` porte `shifts` mais ni les totaux, ni les alertes, ni `externalShifts`. Après « Recharger et réappliquer », l'interface doit refaire un `GET` de la semaine. Rien de grave, mais une requête de plus pendant une période à risque (réveil du serveur). | Accepté tel quel. En option : `currentDraft` = même objet que `week` (§3.3.2), comme dans la réponse 200 de la sauvegarde. L08 v2 §5.4 décrit le comportement retenu (relecture). |
| F-6 | **Droits par rayon : une requête par case.** `PUT/DELETE /admin/users/{u}/permissions/{d}`, chacune avec réauthentification. La maquette propose « Enregistrer les droits » pour plusieurs cases d'un coup. Si une requête échoue au milieu, l'état est partiel. | Soit un `PUT /admin/permissions` par lot, en une transaction (recommandé, il y a peu de lignes) ; soit l'interface envoie les cases une par une et affiche le résultat case par case. La réauthentification dure 5 min : une seule confirmation suffit pour le lot. |
| F-7 | **Changer le rayon d'un créneau** (`transfer`) exige l'Édition sur les **deux** rayons (C5). Dans la maquette v2, le menu « Rayon » du panneau proposait Fruits et légumes et Boucherie à une manager qui n'a que la Lecture sur ces rayons. | **Corrigé** dans `planning-semaine-v2.html` : options grisées avec la mention « droit Lecture seulement ». L08 v2 §0 et §4 l'expliquent : sinon, c'est l'éditeur du rayon cible qui place le renfort. |
| F-8 | **Lecture : sa propre ligne.** Les contrats (« Conc. ») et L11 Q5 donnent au lecteur son propre contrat et son propre écart. La maquette v2 les masquait pour tout le monde. | **Corrigé** : la ligne de Sarah Lemonnier, avec la mention « (vous) », montre son contrat et son écart ; ceux des collègues restent masqués. |
| F-9 | **Plusieurs rayons dans la même grille** : une requête par rayon. Avec 3 rayons, 3 requêtes en parallèle, ce qui est acceptable. Au réveil du serveur, les trois attendent ensemble. | L08 v2 : un seul rayon par défaut ; les autres sur demande. Question ouverte L08 §16.2 point 5. |
| F-10 | **Écran « mot de passe provisoire »** (`PASSWORD_CHANGE_REQUIRED`, D-019, L09 SC-13) : il manquait dans les maquettes. | **Ajouté** à `demarrage-connexion.html` (écran 4). La règle de longueur affichée (« au moins 12 caractères ») est à confirmer par Cyber (L05 §4 : 12 avec MFA, 15 sans). |

### Mineurs

| # | Constat | Proposition |
|---|---|---|
| F-11 | Les exemples JSON des contrats donnent `paletteColor: "teal"` pour Caisses et `"plum"` pour Fruits et légumes ; les maquettes utilisent bleu (Caisses), vert foncé (F&L) et prune (Boucherie). Ce n'est qu'un exemple, mais la **liste fermée** de la palette n'est écrite nulle part. | BDD + Frontend : figer la liste d'identifiants avec leurs trois teintes (fond, filet, encre) en clair et en sombre, chacune vérifiée pour le contraste et pour la protanopie (le vert actuel a été foncé en v2 pour se distinguer de l'ambre). |
| F-12 | Les contrats et L11 §C fixent l'aperçu à **30 min**. L08 v0.1 proposait 15 min. | **Corrigé** dans L08 v2 (§0, §11.2) ; le bandeau de la maquette affiche « Fin automatique à 10:42 (30 min après le début) ». |
| F-13 | L09 SC-08 demande les raccourcis Mac. | L08 v2 §4 : `Cmd+Z` / `Cmd+Maj+Z` (et `Cmd+Y`). |
| F-14 | L09 cible les boutons par nom accessible (`'Publier…'`). Le libellé change selon l'état (« Publier les modifications (3)… »). | L08 v2 §5.2 : le nom commence toujours par « Publier » ; les tests utilisent `/^Publier/`. |
| F-15 | Les alertes `HOLIDAY_IN_WEEK` et `HOLIDAY_WORKED` (semaine 44 : Toussaint) ne sont pas dessinées dans la maquette. | Repris dans L08 v2 §6 ; la maquette peut attendre. |
| F-16 | `regles-metier.md` R-2 : les totaux de la grille sont **tous rayons**. C'est cohérent avec la maquette : Yasmine, jeudi, 3 h en F&L + 4 h aux Caisses = 7 h, pause 21 min. `workedMinutesThisDepartment` est utile, mais aucun écran ne l'affiche encore. | Proposition : infobulle sur le total (« dont 3 h en renfort F&L »). |
| F-17 | L09 SC-01 (variante T-27) et `regles-metier.md` R-2 confirment la correction « aucune coupure entre deux créneaux qui se touchent ». | Rien à faire. |

## 3. Réponses à L11 (point de vue de l'interface)

| Question | Avis Frontend |
|---|---|
| Q1, Q2, Q3, Q10, Q16 | D'accord avec les recommandations ; intégrées dans L08 v2. |
| Q4, Q7 | D'accord. Point de vigilance (contrats §7.2) : une absence ajoutée **après** la publication est visible tout de suite des lecteurs, alors qu'une modification d'horaire attend la republication. Pour éviter la confusion, l'interface du lecteur affiche l'absence normalement, sans marqueur « modifié ». |
| Q5, Q6, Q13 | D'accord ; ce sont mes propositions. |
| Q8 | D'accord : le rattachement daté se fait dans l'administration, réservée au SUPER_ADMIN (maquette `admin-droits.html`). |
| Q9, Q14 | D'accord. |
| Q11 | D'accord. Le champ horaire refuse 02:00–02:59 ces deux nuits, avec le message « Heure inexistante ou ambiguë cette nuit (changement d'heure) ». |
| Q12 | D'accord, avec la limite C5 (F-7). |

## 4. Désaccords

1. **Format du secret provisoire** (F-1) : je demande un arbitrage. Je ne tranche pas moi-même la longueur.
2. **MFA des éditeurs pendant l'alpha** (F-2) : contradiction entre les contrats et L11, à arbitrer.
3. **Enregistrement des droits par lot** (F-6) : je préfère un endpoint par lot. Le Backend peut le refuser (simplicité) ; l'écran s'adapte, au prix de plusieurs confirmations ou d'un résultat partiel à afficher.
4. Pas de désaccord avec L09. J'appuie la demande de QA d'avoir Playwright dès la phase 3 (DQ-1) : Ctrl+Z, l'aperçu et le réveil ne se vérifient vraiment que dans un navigateur.

## 5. Fichiers modifiés pendant cette revue (mes fichiers uniquement)

- `L08-ui-ux.md` → **v2** : nouveau §0 (D-009 à D-021, aperçu de 30 min, L11 Q1 à Q16), §4, §5, §6, §8, §9 (réécrit, D-012), §11.2, §12, §14, §15 (réécrit, aligné sur les contrats), §16 (réécrit).
- `maquettes/planning-semaine-v2.html` : rayons sans Édition grisés dans le menu Rayon (F-7), contrat et écart du lecteur sur sa propre ligne (F-8), fin de l'aperçu à 30 min (F-12), libellé « Congés / absence cette semaine » (Q3). Totaux recontrôlés par script : brouillon Caisses 110 h et 5 h 30 de pauses, version publiée 109 h et 5 h 27, tous rayons 261 h.
- `maquettes/demarrage-connexion.html` : calendrier des réessais et écran à 90 s (F-3), écran « Choisissez votre mot de passe » (F-10), texte MFA neutre.
- `maquettes/admin-droits.html` : réauthentification, conséquence MFA de l'Édition, identifiants neutres (`testeur3`, L11 S7), MFA non touché par la réinitialisation.
- Vérifications : balises équilibrées, aucun identifiant en double, aucune ressource externe, colonnes de tableau régulières (contrôle par script). Rendu visuel non revu par moi dans un navigateur ; l'orchestrateur l'a fait pour la v2 (L11 §E).
