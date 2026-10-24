# Règles métier — spécification des calculs

| | |
|---|---|
| Responsable | Agent 3 — Backend / API |
| Relecteurs | QA (Agent 6), Frontend (Agent 2), BDD (Agent 4) |
| Version | **1.1** (étape 4), 2026-10-24 — `rulesVersion = 1`. v1.1 : hypothèse H-Q16 précisée (R-7.1 : tout contact exact), total du rayon (R-2.1), chevauchement entre semaines du même rayon (R-8), alerte de délai court D-022 (R-10), cas T-42 à T-63 de QA (L09 §2.4) et T-64 à T-75, valeurs de `break_rule` alignées sur L03 v2, champs `decisions` et `error` du format des cas (§11.1). Version 1 : étape 2b. |
| Statut | Proposition. Les points DM-6, DM-7 et DM-8 attendent une décision du propriétaire. |
| Portée | Spécification **indépendante du langage**. L'implémentation **Python** (`backend/planning/rules/`) **fait foi** ; la copie **TypeScript** (`packages/rules-ts/`) sert à l'affichage immédiat (L01 §8.2). Les deux exécutent les mêmes cas de test (§11), exportés plus tard en fichiers JSON (`shared/rules-fixtures/`). |

Légende : **[Vérifié]** · **[Non vérifié]** · **[Hypothèse]** · **[Recommandation]** · **[Décision à prendre par le propriétaire]**.

---

## 0. Vocabulaire et notations

| Terme | Définition |
|---|---|
| **Heure murale** | L'heure lue sur une horloge à Paris (`22:00`). C'est ce qui est stocké (L03 §3). |
| **Instant** | Un point précis dans le temps, exprimé en **UTC** (temps universel, sans changement d'heure). On convertit l'heure murale en instant pour calculer une durée. |
| **Créneau** | `(employeeId, workDate, start, end, endsNextDay)`, rattaché au planning d'un rayon (L03 §2.10). `workDate` est le jour de **début**. |
| **Journée de travail d'un salarié** | L'ensemble de ses créneaux qui ont la même `workDate`, tous rayons confondus. |
| **Créneau neutralisé** | Créneau dont la `workDate` tombe pendant une absence ou des congés du salarié (R-6). Il reste affiché, avec une alerte, mais il ne compte dans aucun calcul. |
| **Créneau compté** | Créneau non neutralisé. |
| **Vue de référence** | L'ensemble des créneaux pris en compte pour un calcul : pour le rayon affiché, la version demandée (brouillon ou publiée) ; pour chaque autre rayon R2, le brouillon si l'utilisateur est SUPER_ADMIN ou a Édition sur R2, sinon la dernière version publiée (`contrats-api.md` §3.3.2). Pour une publication et pour « Mon planning » : versions publiées seulement. |
| **Paramètres** | Lus dans `business_setting` (L03 §2.14), jamais codés en dur : `breakMinutesPerHour` (défaut 3), `minDailyRestMinutes` (défaut 660), fuseau `Europe/Paris`. |

Notations : `⌊x⌋` = partie entière inférieure (arrondi vers le bas) ; « min » = minutes entières ; `UTC(d, t)` = instant UTC de l'heure murale `t` le jour `d` à Paris.

**Principe général.** Toutes les durées sont des **minutes entières**. Aucune valeur intermédiaire n'est arrondie avant la règle qui le dit explicitement.

---

## R-1 Durée d'un créneau

### R-1.1 Validité (refus à la sauvegarde, erreurs 422)

Un créneau est **valide** si et seulement si :
1. `start` et `end` sont des heures `HH:MM` avec `00 ≤ HH ≤ 23` et `00 ≤ MM ≤ 59` (pas de secondes, pas de `24:00`) ;
2. si `endsNextDay = false` : `end > start` ; si `endsNextDay = true` : `end < start` → sinon `SHIFT_INVALID_TIMES`. Conséquences : durée nulle impossible ; `22:00 → 00:00` s'écrit avec `endsNextDay = true` ; un créneau dure strictement moins de 24 h à l'horloge (L03 §2.10.2) ;
3. `workDate` est dans la semaine ISO du planning → sinon `SHIFT_OUTSIDE_WEEK` ;
4. `start` est **unique** le jour `workDate`, et `end` est unique le jour `workDate + endsNextDay` (R-1.4) → sinon `TIME_NOT_UNIQUE_DST`.

### R-1.2 Calcul

```
début = UTC(workDate, start)
fin   = UTC(workDate + (1 si endsNextDay sinon 0) jour, end)
durée = (fin − début) en minutes
```

**Conversion en UTC avant la soustraction : obligatoire.** [Vérifié] En Python, soustraire deux `datetime` qui ont **le même** `tzinfo` ignore le décalage horaire (« *No time zone adjustments are done in this case* », https://docs.python.org/3/library/datetime.html, cité par L03 §3.3, et revérifié par calcul le 2026-10-23 avec `zoneinfo`). Sans conversion, la nuit de 25 h donnerait 8 h au lieu de 9 h (cas T-05).

### R-1.3 Jour et semaine d'un créneau

- **[Recommandation]** Toute la durée d'un créneau est comptée sur sa **`workDate`** (jour de début), même s'il passe minuit. Un créneau du dimanche 22:00 au lundi 06:00 compte donc entièrement dans la semaine du dimanche. C'est cohérent avec l'affichage (« → 02:00 le lendemain », L08 q. 19) et avec la règle de la base (`workDate` dans la semaine du planning).
- Alternative écartée pour le MVP : couper le créneau à minuit (utile pour des majorations de nuit ou du dimanche, qui relèvent de la paie, hors périmètre).

### R-1.4 Nuits de changement d'heure

[Vérifié par calcul, base de fuseaux IANA via `zoneinfo`, 2026-10-23] Pour Europe/Paris :

| Nuit | Date | Ce qui se passe | Longueur du jour |
|---|---|---|---|
| Passage à l'heure d'été 2026 | **dimanche 29 mars 2026** | 02:00 → 03:00 : les heures **02:00 à 02:59 n'existent pas** | 23 h (1 380 min) |
| Passage à l'heure d'hiver 2026 | **dimanche 25 octobre 2026** | 03:00 → 02:00 : les heures **02:00 à 02:59 existent deux fois** | 25 h (1 500 min) |
| Passage à l'heure d'été 2027 | dimanche 28 mars 2027 | idem mars | 23 h |
| Passage à l'heure d'hiver 2027 | dimanche 31 octobre 2027 | idem octobre | 25 h |

(Règle européenne : dernier dimanche de mars et dernier dimanche d'octobre, à 01:00 UTC [Non vérifié sur le texte de la directive ; dates confirmées par le calcul].)

**Test d'unicité**, indépendant du langage : une heure murale `t` le jour `d` est **unique** si elle correspond à exactement **un** instant. En Python : `datetime.combine(d, t, tzinfo=P, fold=0).utcoffset() == ….replace(fold=1).utcoffset()`. Cette égalité est fausse à la fois pour l'heure qui n'existe pas et pour l'heure qui existe deux fois. En TypeScript : conversion en instant avec rejet des cas ambigus ou inexistants (par exemple `Temporal` avec `disambiguation: "reject"`, ou deux conversions comparées avec `Intl`) [Hypothèse : choix de la bibliothèque par Frontend].

**[Recommandation] (reprise de L03 §3.3, [Décision à prendre par le propriétaire])** : refuser un **début** ou une **fin** dans l'heure non unique, ces deux nuits-là seulement. Un créneau qui **traverse** l'heure (22:00 → 06:00) est autorisé, et sa durée réelle est calculée (540 ou 420 min).

### R-1.5 Créneau pendant une absence

Voir R-6 : la durée est calculée (et figée à la publication), mais le créneau n'est pas **compté**.

---

## R-2 Heures du jour et de la semaine

Pour un salarié `e`, dans la vue de référence :

```
heuresJour(e, d)        = Σ durée(c) pour les créneaux comptés de e avec workDate = d (tous rayons)
heuresJourRayon(e, d, R) = même somme limitée au planning du rayon R
heuresSemaine(e, W)     = Σ heuresJour(e, d) pour d du lundi au dimanche de W
```

- **Le temps entre deux créneaux** (coupure d'une journée coupée) **n'est pas** du temps travaillé (cahier §3.2) : il n'apparaît dans aucune somme.
- Deux créneaux qui se touchent (`10:00` fin, `10:00` début) : pas de coupure (durée 0, non affichée, L11 §D).
- Deux créneaux qui **se chevauchent** dans deux rayons différents : les durées sont additionnées **telles quelles** (pas de déduplication) et l'alerte de chevauchement (R-8) signale l'anomalie. Raison : un chevauchement est une erreur de saisie à corriger, pas une règle de calcul.
- Les totaux affichés dans la grille d'un rayon sont **tous rayons** (`workedMinutes`) ; la part du rayon est aussi fournie (`workedMinutesThisDepartment`), pour que le manager voie l'effet d'un renfort. Pour un lecteur, les totaux d'un collègue sont limités au rayon (L04 v1.2 C2, `contrats-api.md` §3.3.2).

### R-2.1 « Total du rayon » : deux nombres distincts (v1.1, réponse à QA C-05)

Le mot « total du rayon » recouvrait deux calculs différents. Ils reçoivent deux noms et deux libellés :

```
heuresDansLeRayon(R, W) = Σ durée(c) pour les créneaux comptés du planning de R, semaine W
heuresÉquipe(R, W)      = Σ heuresSemaine(e, W) pour les salariés e affichés dans la grille de R
```

| | **Heures planifiées dans ce rayon** (`workedMinutesInDepartment`) | **Heures de l'équipe, tous rayons** (`teamWorkedMinutesAllDepartments`) |
|---|---|---|
| Qui compte | **Tout créneau du planning de R**, quel que soit le salarié : salariés du rayon **et renforts entrants** | Les salariés affichés dans la grille de R (rayon effectif R, plus renforts entrants), avec **toutes** leurs heures |
| Renfort sortant (salarié de R qui aide en F&L) | **Non** compté (il est dans le planning de F&L) | Compté |
| Pauses | **Non** déduites, **non** ajoutées (R-3.3 : la pause est affichée à part) | Idem |
| Créneaux neutralisés (absence) | Exclus (R-6.1) | Exclus |
| Correspond à | `total_worked_minutes` de la publication de R (L03), aux créneaux neutralisés près | Rien en base : c'est un calcul d'affichage |
| Qui le voit | Tous ceux qui voient le planning de R | SA et Éd(R) seulement (il révèle des heures dans d'autres rayons) |

Exemple de la maquette (QA C-05) : Caisses = 107 h dans le rayon, 110 h pour l'équipe (les 3 h de renfort de Yasmine en F&L). Le récapitulatif de publication compare **la même grandeur** des deux côtés (« Heures dans ce rayon : 107 h ; version publiée : 106 h »).

Pauses dans le récapitulatif : somme des pauses du jour (R-3) des salariés de l'équipe, sous le libellé « Pauses de l'équipe ». Aucune « pause du rayon » n'est calculée, car la pause appartient à une journée de salarié, tous rayons confondus.

---

## R-3 Pause

### R-3.1 La règle de départ

Cahier §3.3 : **3 minutes de pause par heure travaillée, configurable** (`breakMinutesPerHour`, de 0 à 15, L03 §2.14). Le temps « travaillé » de référence est celui de R-2 (créneaux comptés).

### R-3.2 Options de calcul et d'arrondi

`r` = `breakMinutesPerHour` ; `W` = minutes travaillées.

| Option | Formule | 7 h 30 (450 min) | Journée coupée 09:00–09:50 + 10:00–10:50 (100 min) | Avantages | Inconvénients |
|---|---|---|---|---|---|
| **A. Par jour, arrondi inférieur** | `⌊W_jour × r / 60⌋` | 22 | **5** | Proportionnelle (au prorata exact des minutes) ; insensible au découpage de la journée en créneaux ; une seule valeur par jour, facile à lire | Perd au plus 59 secondes par jour |
| B. Par créneau, arrondi inférieur, puis somme | `Σ ⌊W_créneau × r / 60⌋` | 22 | 4 | Simple à expliquer créneau par créneau | Une journée découpée en petits créneaux **perd** des minutes de pause |
| C. Par jour, arrondi au plus proche (0,5 vers le haut) | `⌊W_jour × r / 60 + 0,5⌋` | 23 | 5 | Écart moyen nul | Moins intuitif (« pourquoi 23 ? ») ; 0,5 à traiter de la même façon en Python et en TypeScript |
| D. Par heure **complète** | `⌊W_jour / 60⌋ × r` | 21 | 3 | « 3 minutes par heure » au sens littéral | Une heure entamée ne compte pas ; 7 h 59 = 21 min comme 7 h |
| E. Par semaine | `⌊W_semaine × r / 60⌋` | — | — | Le plus précis sur la semaine | Pas de pause par jour, alors que la grille l'affiche (cahier §3.1) |

**[Recommandation] Option A : par jour, sur la somme des minutes du jour (tous rayons confondus), arrondie à la minute inférieure.**

```
pauseJour(e, d)      = ⌊ heuresJour(e, d) × breakMinutesPerHour / 60 ⌋
pauseSemaine(e, W)   = Σ pauseJour(e, d)     (et non une pause recalculée sur le total de la semaine)
```

- **Créneau qui passe minuit** : il compte dans la journée de sa `workDate` (R-1.3), donc sa pause aussi.
- **Renfort le même jour** dans un autre rayon : la pause se calcule sur la journée entière ; une journée partagée entre deux rayons ne perd pas de minutes.
- Le calcul se fait en **entiers** : `(W × r) // 60` (division entière), ce qui évite toute différence d'arrondi entre Python et TypeScript.
- Le choix est enregistré dans `business_setting.break_rule` et dans le `rules_snapshot` de chaque publication, pour qu'un changement futur ne réécrive pas le passé. Valeurs autorisées par le `CHECK` de L03 v2 §2.14, alignées sur le tableau : **A = `PER_DAY_FLOOR`** (défaut), B = `PER_SHIFT_FLOOR`, C = `PER_DAY_ROUND`, D = `PER_FULL_HOUR`. L'option E n'a pas de valeur : elle est écartée.

**[Décision à prendre par le propriétaire] (DM-7)** : valider l'option A, ou en choisir une autre du tableau.

### R-3.3 La pause est-elle déduite du temps payé ?

- **[Recommandation] Non, dans l'application.** La pause est **affichée à part** (« 7 h · pause 21 min ») et **n'est pas déduite** des heures travaillées, de l'écart au contrat ni du repos. C'est l'hypothèse de L08 §15.2, et c'est la seule qui ne présume pas d'une règle de paie.
- Remarque : 3 min par heure = **5 %** du temps de travail. Ce pourcentage correspond à une pause **rémunérée** prévue par certaines conventions collectives du commerce alimentaire [Non vérifié : ma recherche a été interrompue ; à confirmer par le propriétaire avec la convention collective applicable au magasin]. Si c'est le cas, la pause est payée et ne se déduit pas du temps payé, mais elle n'est peut-être pas du « travail effectif » au sens du Code du travail. L'application ne calcule pas la paie ; elle affiche les deux nombres.
- **[Décision à prendre par le propriétaire]** confirmer « non déduite » et la convention applicable.

---

## R-4 Écart au contrat

### R-4.1 Volume contractuel d'une semaine

Contrats : `employment_contract(weekly_minutes, valid_from, valid_to inclus ou sans fin)` (L03 §2.7).

```
contratJour(e, d) = weekly_minutes du contrat valide le jour d, ou « aucun »
Si un même contrat couvre les 7 jours de W :  cible(e, W) = weekly_minutes
Sinon (changement en cours de semaine) :     cible(e, W) = arrondi_demi_haut( Σ_{jours couverts} weekly_minutes(d) / 7 )
```

- `arrondi_demi_haut(x)` = `⌊x + 0,5⌋`, calculé en entiers : `(Σ + 3) // 7` (car 7 est impair, aucun cas d'égalité exacte à 0,5).
- Jours sans contrat : ils ne comptent pas dans la somme, et `contractDeltaStatus = "PARTIAL_CONTRACT"`.
- Aucun contrat dans la semaine : `contractDeltaStatus = "NO_CONTRACT"`, écart non calculé (`null`).

### R-4.2 Écart

```
écart(e, W) = heuresSemaine(e, W) − cible(e, W)       (positif = au-dessus du contrat)
```

Statuts (`contractDeltaStatus`) : `COMPUTED`, `PARTIAL_CONTRACT`, `NO_CONTRACT`, `ABSENCE_IN_WEEK` (R-6, option recommandée pour DM-8).

### R-4.3 Alertes d'écart

- `CONTRACT_OVER` (WARNING) si `écart > tolérance` ; `CONTRACT_UNDER` (INFO) si `écart < −tolérance`.
- `tolérance` = nouveau paramètre `contract_tolerance_minutes`, **0** par défaut [Recommandation] (L08 §6 : tolérance et nature du sous-contrat à décider).
- **[Décision à prendre par le propriétaire]** tolérance, et sous-contrat = alerte ou information (cas des contrats modulés).
- Visibilité : jamais pour un lecteur sur ses collègues (L04 C2) ; toujours pour le salarié lui-même si le propriétaire le décide (L08 q. 20).

---

## R-5 Jours fériés

- Un jour férié est une `public_holiday` du magasin (L03 §2.12).
- Un créneau sur un jour férié est **compté normalement** et produit l'information `HOLIDAY_WORKED` (INFO, L08 §6).
- Un jour férié **non travaillé** ne crédite aucune heure dans le MVP ; voir DM-8 (R-6.3).

---

## R-6 Absences et congés dans les calculs (DM-8 ouvert)

### R-6.1 Neutralisation des créneaux

Un créneau dont la `workDate` est comprise dans une absence (`ABSENT`) ou des congés (`LEAVE`) du même salarié (bornes incluses) est **neutralisé** [Recommandation, conforme à L08 §9.5 « ses 2 créneaux ne sont plus comptés »] :
- il reste affiché, avec l'alerte `SHIFT_DURING_ABSENCE` (WARNING) ;
- il est **exclu** des heures (R-2), des pauses (R-3), de l'écart (R-4) et du repos (R-7) ;
- il **reste soumis** au contrôle de chevauchement (R-8) : c'est une donnée du brouillon ;
- à la publication, sa durée réelle est figée (`worked_minutes`), car c'est une durée, pas un décompte.

Un créneau de nuit qui commence la veille de l'absence n'est pas neutralisé (sa `workDate` est hors de l'absence).

### R-6.2 Les catégories

« Absent » et « Congés » ont **exactement** les mêmes effets de calcul ; ils ne diffèrent qu'à l'affichage (D-012).

### R-6.3 Écart au contrat d'une semaine avec absence, congés ou férié

| Option | Règle | Avantage | Inconvénient |
|---|---|---|---|
| **A. Écart non calculé** | Si au moins un jour de W est couvert par une absence ou des congés : `ABSENCE_IN_WEEK`, écart `null` (« Congé · écart non calculé », comme la maquette) | Simple, honnête, aucune hypothèse sur les jours habituels de travail | Pas d'écart cette semaine-là |
| B. Heures théoriques créditées | Chaque jour d'absence crédite `weekly_minutes / N` (N = jours travaillés par semaine, nouveau paramètre) | Écart toujours calculé | Hypothèse sur N (5 ? 6 ?), fausse pour les temps partiels irréguliers |
| C. Cible réduite | `cible − (jours d'absence × weekly_minutes / N)` | Équivalent à B | Mêmes hypothèses |

**[Recommandation] Option A pour le MVP.** Jours fériés non travaillés : écart **calculé**, avec l'information `HOLIDAY_IN_WEEK` à côté, pour que personne ne prenne un « −7 h » pour une anomalie.
**[Décision à prendre par le propriétaire] (DM-8).**

---

## R-7 Repos quotidien de 11 h

### R-7.1 Période de travail

**Définition.** Une **période de travail** d'un salarié est sa **journée de travail** (créneaux comptés de même `workDate`, tous rayons), vue d'un seul bloc :

```
débutPériode(e, d) = min UTC(début) de ses créneaux comptés du jour d
finPériode(e, d)   = max UTC(fin)   de ses créneaux comptés du jour d
```

Conséquences voulues :
- la **coupure** d'une journée coupée (12:00 → 16:00) n'est **jamais** un repos quotidien (L08 §6) ;
- un créneau de nuit (`22:00 → 06:00`) appartient à la période de sa `workDate`, donc la fin de la période est le lendemain à 06:00 ;
- un renfort dans un autre rayon le même jour fait partie de la même période.

**Hypothèse H-Q16 (L11 Q16, précisée par l'orchestrateur) : deux créneaux qui se touchent forment une seule période.** [Hypothèse — recommandation de l'orchestrateur, de QA (Q-QA-1) et du Backend, **non encore validée** par le propriétaire]

- **Règle** : si la période d'une journée `d` **finit exactement** à l'instant où commence la période de la journée de travail suivante `d'` (repos **exactement nul** : fin = début, en UTC), les deux journées forment **une seule période de travail** (période étendue). Peu importe l'heure de la jonction : **minuit** (`22:00 → 00:00 +1` puis `00:00 → 06:00`) ou **une autre heure** (`20:00 → 02:00 +1` puis `02:00 → 06:00`).

  ```
  SI finPériode(e, d) = débutPériode(e, d')        (égalité exacte des instants UTC)
  ALORS période étendue = [ débutPériode(e, d) ; max(finPériode(e, d), finPériode(e, d')) ]
  ```

- La fusion se fait **par journée entière** : toute la journée `d'` entre dans la période étendue, y compris un créneau plus tardif le même jour (cas T-63). La coupure de cette journée n'est toujours pas un repos (R-7.1).
- La fusion est **transitive** : une chaîne de jonctions exactes sur plusieurs jours forme une seule période.
- **Avec un écart, même d'une minute ou de 15 min** (`… → 00:00` puis `00:15 → …`), ce sont **deux** périodes, et le repos est vérifié normalement (cas T-62 : alerte `restMinutes = 15`).
- Il n'y a **aucune** alerte de repos à l'intérieur d'une période étendue. Le repos suivant se mesure depuis la fin de la période étendue.
- **Ne change pas** : la durée de chaque créneau, le jour où elle est comptée (R-1.3 : 120 min le 26 et 360 min le 27 dans T-49), ni la pause, qui reste calculée **par jour de début** (R-3, option A). Conséquence assumée : une nuit coupée à minuit peut perdre une minute de pause par rapport à la même nuit saisie en un seul créneau (arrondi sur deux jours). Si le propriétaire veut l'éviter, il faudra calculer la pause par période (question au §12).
- Si Q16 est **refusée**, la règle stricte s'applique : repos nul = alerte `restMinutes = 0` (variantes `T-49-strict`, `T-64-strict`) ; l'interface peut alors suggérer de saisir la nuit en un seul créneau.
- La règle est codée, pas configurable. Sa validation fera passer `rulesVersion` à 2.

### R-7.2 Repos entre deux périodes

Pour deux journées de travail **consécutives** du salarié (`d`, puis `d'` = la prochaine date après `d` qui a au moins un créneau compté) :

```
repos(e, d → d') = débutPériode(e, d') − finPériode(e, d)     en minutes, calculé en UTC
```

- Alerte `DAILY_REST_SHORT` (WARNING) si `repos < minDailyRestMinutes` (comparaison **stricte** : 660 min exactement = pas d'alerte).
- L'alerte est **datée du jour `d'`** (le jour de la reprise), avec `restMinutes`, `thresholdMinutes`, la fin et le début concernés (`contrats-api.md` §3.3.2).
- Si `repos < 0` (la période suivante commence avant la fin de la précédente), le chevauchement est signalé par R-8 ; l'alerte de repos indique `restMinutes = 0`.
- Si `repos = 0` exactement : sous H-Q16, les deux journées forment une seule période (aucune alerte), quelle que soit l'heure de la jonction ; en règle stricte, alerte avec `restMinutes = 0`.
- `minDailyRestMinutes = 0` désactive l'alerte.
- Les alertes sont **non bloquantes** (cahier §3.9) : jamais d'erreur.

### R-7.3 Changement d'heure

Le repos est calculé en **instants UTC** : un repos de 21:00 (samedi 24 octobre 2026) à 07:00 (dimanche 25) dure **11 h réelles** (10 h à l'horloge) → pas d'alerte (L03 §3.4). La nuit de mars, le même horaire donne **9 h** → alerte.

### R-7.4 Exceptions

Aucune exception dans le MVP (cahier §3.9 : « exceptions et règles configurables et à valider »). **[Décision à prendre par le propriétaire]** Plus tard : par exemple un seuil réduit pour certains jours (inventaire).

### R-7.5 D'une semaine à l'autre

Le calcul ignore la frontière des semaines : il porte sur la suite des journées du salarié. Pour afficher les alertes d'une semaine W, le serveur fournit les **créneaux voisins** (`neighbors`) :
- **3 jours avant** le lundi. Il en faut au moins 2 : un créneau commencé le samedi peut durer presque 24 h et finir le dimanche à 23:59, juste avant une reprise le lundi à 00:00. Une journée commencée le vendredi (ou avant) finit au plus tard le samedi vers minuit, donc le repos jusqu'au lundi dépasse 24 h, soit le seuil maximal autorisé (1 440 min, L03 §2.14). Le troisième jour est une marge de sécurité ;
- **2 jours après** le dimanche : la journée du dimanche peut finir le lundi, et la reprise suivante peut être le mardi.

Alertes rattachées à une autre semaine : `DAILY_REST_SHORT` datée du lundi suivant ⇒ l'interface l'affiche aussi sur le **dimanche** avec la flèche « → » (L08 §6).

---

## R-8 Chevauchement (DM-6 ouvert)

### R-8.1 Définition

Deux créneaux `a` et `b` d'un **même salarié** se chevauchent si et seulement si :

```
début(a) < fin(b)  ET  début(b) < fin(a)          (instants UTC, intervalles [début, fin[ )
recouvrement = min(fin(a), fin(b)) − max(début(a), début(b))   en minutes
```

Deux créneaux qui se **touchent** (fin de `a` = début de `b`) ne se chevauchent pas. La base applique la même règle en heure murale (`tsrange` `[)`, L03 §2.10.2). Les deux comparaisons donnent toujours le même résultat, parce que R-1.4 interdit toute borne dans l'heure non unique : l'ordre des bornes est le même en heure murale et en UTC.

### R-8.2 Effet

| Cas | Effet | Code |
|---|---|---|
| Même **rayon** : même semaine, **ou deux semaines voisines** (v1.1, L03 v3 B-01 : la base compare `(department_id, employee_id, local_range)`) | **[Recommandation]** **refus** de la sauvegarde (422), avec la liste de tous les chevauchements, y compris avec un créneau du brouillon de la semaine précédente ou suivante du même rayon | `SHIFT_OVERLAP` (erreur) |
| **Deux rayons** différents | **Alerte** non bloquante, à la sauvegarde et à la publication. Pour un rayon sur lequel l'utilisateur n'a pas de droit, le message ne nomme pas le rayon d'un brouillon (L03 §4.3) | `SHIFT_OVERLAP_OTHER_DEPARTMENT` (WARNING) |
| Pendant l'édition, dans le navigateur | Affiché tout de suite (hachures), jamais bloquant pendant un glisser (L08 §4) | — |

Les deux cas peuvent traverser deux semaines (dimanche 22:00 → lundi 02:00 dans W, et lundi 01:00 dans W+1) : ils sont détectés avec les créneaux voisins. Dans le **même** rayon, c'est un refus (T-74) ; dans deux rayons, une alerte.

**[Décision à prendre par le propriétaire] (DM-6)** : refuser dans un même rayon (recommandation commune Frontend, BDD et Backend), ou seulement alerter. Le cahier veut des alertes non bloquantes pour le **repos** ; un chevauchement est une erreur de saisie.

---

## R-9 Semaines ISO

- Semaine du lundi au dimanche ; la semaine 1 est celle qui contient le premier jeudi de l'année (norme ISO 8601).
- [Vérifié par calcul, 2026-10-23] **2026 compte 53 semaines** : `2026-W53` va du lundi 28 décembre 2026 au dimanche 3 janvier 2027. `2027-W53` **n'existe pas** (le 27 décembre 2027 est en `2027-W52`). Le 26 octobre 2026 est le lundi de `2026-W44` (L03 §3.4).
- Conversion `YYYY-Www` ↔ lundi faite par une seule fonction de `rules/`, testée (§11).

---

## R-10 Modification à court délai (décision D-022)

**Décision du propriétaire (D-022)** : quand on modifie les horaires d'un jour situé à moins de 7 jours, l'application affiche un **avertissement non bloquant**. Elle avertit, elle n'empêche jamais.

### R-10.1 Paramètre et date de référence

- `shortNoticeDays` = `business_setting.short_notice_days`, **7** par défaut, de 0 à 31 jours **calendaires** ; 0 désactive l'alerte (nouvelle colonne demandée à la BDD, `contrats-api.md` §7.1).
- `aujourdhui` = la **date du jour à Paris** (Europe/Paris), calculée par le **serveur** au moment de la requête, et non par l'horloge du poste. Les fonctions de `rules/` restent pures : `aujourdhui` est un **paramètre** (le service le calcule ; la vue semaine le renvoie dans `settings.today` pour la copie TypeScript).
- `joursRestants(d) = d − aujourdhui`, en jours calendaires (exemple : du samedi 24 au jeudi 29 = 5).

### R-10.2 Ce qui est « modifié »

Pour un planning (rayon R, semaine W), un couple **(salarié e, jour d)** est **modifié** si l'ensemble des créneaux de `e` de `workDate = d` dans le **brouillon** de R diffère de celui de la **dernière publication** de R (comparaison de `(start, end, endsNextDay)` ; un créneau ajouté, supprimé, déplacé d'un jour ou changé d'heure compte). Si W n'a **jamais** été publiée, chaque couple (salarié, jour) qui a au moins un créneau compte comme `ADDED`. C'est la liste `unpublishedChanges.changedDays` de `contrats-api.md` §3.3.2.

- Le **jour** d'un créneau est sa `workDate` (R-1.3), même s'il finit le lendemain.
- Un **transfert** vers un autre rayon modifie le jour dans les **deux** plannings.
- Une **absence** déclarée n'est pas une modification d'horaires : R-10 ne s'applique pas (la neutralisation a sa propre alerte, R-6.1).
- Un créneau neutralisé compte comme les autres (ses horaires ont été modifiés).

### R-10.3 Règle

```
POUR chaque (e, d) modifié :
  SI shortNoticeDays > 0 ET joursRestants(d) < shortNoticeDays
  ALORS alerte SHORT_NOTICE_CHANGE (WARNING), datée de d,
        details = { daysAhead: joursRestants(d), shortNoticeDays, change: ADDED | REMOVED | MODIFIED }
```

- **Aujourd'hui** (`daysAhead = 0`) et le **passé** (`daysAhead < 0`, correction après coup) déclenchent aussi l'alerte : un salarié non prévenu reste non prévenu.
- 7 jours exactement (`daysAhead = 7`) : **pas** d'alerte (« à moins de 7 jours »).
- L'alerte dure tant que la modification n'est **pas publiée** : après publication, il n'y a plus de différence avec la dernière publication, donc plus d'alerte. Elle est **rappelée** dans le récapitulatif de publication (« Changements à court délai »).
- **Jamais bloquante**, jamais une erreur ; visible des seuls éditeurs et du SA.
- Libellé proposé (à la place de « attention vous êtes en train de modifier un jour inférieur à 1 semaine de délais ») : **« Modification à moins de 7 jours : samedi 31 octobre (dans 2 jours). Pensez à prévenir Noé Garnier. »** Pour le passé : « Modification d'un jour passé : jeudi 22 octobre. »

### R-10.4 Ce que dit le Code du travail (indication, pas une règle de l'application)

- **Temps partiel** : toute modification de la répartition de la durée du travail entre les jours de la semaine ou les semaines du mois doit être notifiée au salarié en respectant un **délai de prévenance** (art. L3123-11). À défaut d'accord collectif, ce délai est de **7 jours ouvrés** (art. L3123-31). Un accord d'entreprise ou de branche étendu peut le réduire, sans descendre sous **3 jours ouvrés**, et doit alors prévoir des contreparties en dessous de 7 jours ouvrés (art. L3123-24). La Cour de cassation (9 novembre 2016, n° 15-19401) écarte ce délai quand la modification se fait avec l'accord exprès du salarié.
- Sources : texte de L3123-24 lu sur Légifrance (https://www.legifrance.gouv.fr/codes/id/LEGIARTI000006902564/2026-08-06), consulté le 2026-10-24 [Vérifié] ; L3123-11, L3123-31 (https://code.travail.gouv.fr/code-du-travail/l3123-31) et l'arrêt de 2016 vus seulement **via des résultats de recherche** le 2026-10-24 [Non vérifié en source primaire].
- **Temps plein** : je n'ai pas trouvé de délai légal général pour un changement d'horaires ; un délai peut venir de la convention collective ou d'un accord d'aménagement du temps de travail [Non vérifié : à voir avec la convention collective du magasin].
- **Conséquence pratique** : 7 jours **ouvrés** font en général **9 à 10 jours calendaires**. Le paramètre est en jours calendaires (plus simple à expliquer) ; pour couvrir le délai légal des temps partiels, le propriétaire peut le régler à **10**. L'application **n'empêche rien** et ne vérifie ni si le salarié est à temps partiel, ni s'il a donné son accord : c'est au responsable de juger. **[Décision à prendre par le propriétaire]** valeur par défaut : 7 (D-022) ou 10.

---

## 10. Codes d'alerte (non bloquants)

| Code | Sévérité | Déclencheur | `details` |
|---|---|---|---|
| `DAILY_REST_SHORT` | WARNING | R-7.2 | `restMinutes`, `thresholdMinutes`, `fromShift`, `toShift`, `crossesWeek`: `"PREVIOUS"` \| `"NEXT"` \| `null` |
| `SHIFT_OVERLAP_OTHER_DEPARTMENT` | WARNING | R-8.2 | `overlapMinutes`, `otherShift` (horaires ; rayon seulement s'il est visible) |
| `SHIFT_DURING_ABSENCE` | WARNING | R-6.1 | `absenceKind` (si visible), `shiftId` |
| `CONTRACT_OVER` | WARNING | R-4.3 | `deltaMinutes`, `toleranceMinutes` |
| `CONTRACT_UNDER` | INFO | R-4.3 | `deltaMinutes`, `toleranceMinutes` |
| `HOLIDAY_WORKED` | INFO | R-5 | `label` |
| `HOLIDAY_IN_WEEK` | INFO | R-6.3 | `dates` |
| `EMPLOYEE_INACTIVE_SHIFT` | WARNING | Créneau d'un salarié désactivé après sa saisie | `shiftId` |
| `SHORT_NOTICE_CHANGE` | WARNING | R-10 (D-022) : jour modifié à moins de `shortNoticeDays` jours | `daysAhead`, `shortNoticeDays`, `change` |

Erreurs bloquantes associées (rappel, `contrats-api.md` §1.6) : `SHIFT_INVALID_TIMES`, `SHIFT_OUTSIDE_WEEK`, `TIME_NOT_UNIQUE_DST`, `SHIFT_OVERLAP`.

---

## 11. Cas de test (entrée → résultat attendu)

Paramètres par défaut sauf mention : `breakMinutesPerHour = 3`, `minDailyRestMinutes = 660`, règle de pause **A** (`PER_DAY_FLOOR`), écart **option A** (DM-8), tolérance 0, fuseau Europe/Paris. Un seul salarié, sauf mention. Notation d'un créneau : `date début→fin` (`+1` = `endsNextDay = true`).

Les valeurs ont été **recalculées** le 2026-10-23 avec une implémentation de référence en Python (`zoneinfo`) exécutée hors du projet [Vérifié par calcul].

| # | Scénario | Entrée | Résultat attendu |
|---|---|---|---|
| T-01 | Créneau ordinaire | `2026-10-27 09:00→12:30` | durée **210** ; pause jour **10** (⌊10,5⌋) |
| T-02 | **Deux créneaux le même jour** (cahier) | `2026-10-27 09:00→12:00` et `16:00→20:00` | durées 180 + 240 ; heuresJour **420** ; coupure 240 **non comptée** ; pause **21** ; aucune alerte de repos |
| T-03 | Journée coupée et arrondi de la pause | `2026-10-27 09:00→09:50` et `10:00→10:50` | heuresJour **100** ; pause option A **5** (⌊5⌋) ; *pour comparaison* option B : 4 |
| T-04 | 7 h 30 | `2026-10-28 08:00→12:00` et `13:00→16:30` | heuresJour **450** ; pause **22** (⌊22,5⌋) |
| T-05 | **Nuit de 25 h** (heure d'hiver 2026) | `2026-10-24 22:00→06:00 +1` | durée **540** (9 h réelles, 8 h à l'horloge) ; comptée le **samedi 24** ; pause **27** |
| T-06 | **Nuit de 23 h** (heure d'été 2026) | `2026-03-28 22:00→06:00 +1` | durée **420** ; pause **21** |
| T-07 | Nuit de 23 h (2027, exemple de L03) | `2027-03-27 22:00→06:00 +1` | durée **420** |
| T-08 | Début dans l'heure répétée | `2026-10-25 02:30→06:00` | refus **`TIME_NOT_UNIQUE_DST`** |
| T-09 | Fin dans l'heure inexistante | `2026-03-28 22:00→02:15 +1` (fin le 29 mars) | refus **`TIME_NOT_UNIQUE_DST`** |
| T-10 | Créneau qui contient l'heure répétée | `2026-10-25 01:00→04:00` | durée **240** (3 h à l'horloge) |
| T-11 | Créneau qui contient l'heure inexistante | `2026-03-29 01:00→04:00` | durée **120** |
| T-12 | Juste après l'heure répétée | `2026-10-25 03:00→05:00` | durée **120**, accepté |
| T-13 | Fin avant le début | `2026-10-27 12:00→09:00` (sans `+1`) | refus **`SHIFT_INVALID_TIMES`** |
| T-14 | Durée nulle | `2026-10-27 09:00→09:00` | refus **`SHIFT_INVALID_TIMES`** |
| T-15 | `endsNextDay` incohérent | `2026-10-27 09:00→17:00 +1` | refus **`SHIFT_INVALID_TIMES`** |
| T-16 | Fin à minuit | `2026-10-27 22:00→00:00 +1` | durée **120** ; `24:00` est refusé (`VALIDATION_ERROR`) |
| T-17 | **Passe minuit** (inventaire) | `2026-11-05 22:00→02:00 +1` | durée **240**, comptée le **jeudi 5** |
| T-18 | **Fin 20 h, reprise 6 h** (cahier) | `2026-10-26 13:00→20:00` puis `2026-10-27 06:00→12:00` | repos **600** < 660 → **`DAILY_REST_SHORT`** datée du **27**, `restMinutes = 600` |
| T-19 | Repos exactement égal au seuil | `2026-10-26 …→19:00` puis `2026-10-27 06:00→…` | repos **660** → **aucune** alerte |
| T-20 | Repos d'une minute sous le seuil | `2026-10-26 …→19:01` puis `2026-10-27 06:00→…` | repos **659** → alerte |
| T-21 | **Transition entre semaines** (cahier) | W44 : `2026-11-01 13:00→21:00` ; W45 : `2026-11-02 06:00→12:00` | repos **540** → alerte datée du **2 novembre** ; dans la vue W44 : `crossesWeek = "NEXT"` (affichée sur le dimanche) ; dans la vue W45 : `crossesWeek = "PREVIOUS"` |
| T-22 | Repos qui traverse l'heure d'hiver | `2026-10-24 …→21:00` puis `2026-10-25 07:00→…` | repos **660** réelles (10 h à l'horloge) → **aucune** alerte |
| T-23 | Repos qui traverse l'heure d'été | `2026-03-28 …→21:00` puis `2026-03-29 07:00→…` | repos **540** → alerte |
| T-24 | La coupure n'est pas un repos | `2026-10-27 06:00→08:00` et `18:00→22:00`, puis `2026-10-28 08:00→12:00` | aucune alerte le 27 (coupure de 10 h ignorée) ; repos 22:00 → 08:00 = **600** → alerte le **28** |
| T-25 | Nuit puis reprise l'après-midi | `2026-10-31 22:00→06:00 +1` puis `2026-11-01 14:00→20:00` | période du 31 finit le 1er à 06:00 ; repos **480** → alerte le **1er** |
| T-26 | Chevauchement dans le même planning | même rayon : `2026-10-27 09:00→13:00` et `12:30→16:00` | refus **`SHIFT_OVERLAP`**, `overlapMinutes = 30`, les deux références listées |
| T-27 | Créneaux qui se touchent, deux rayons | R1 `2026-10-29 07:00→10:00`, R2 `10:00→14:00` | **pas** de chevauchement ; heuresJour **420** ; pause **21** ; pas de coupure affichée |
| T-28 | Chevauchement entre deux rayons | R1 `2026-10-29 09:00→13:00`, R2 `12:00→15:00` | sauvegarde **acceptée** ; alerte **`SHIFT_OVERLAP_OTHER_DEPARTMENT`**, `overlapMinutes = 60` ; heuresJour **420** (somme brute) |
| T-29 | Chevauchement qui passe minuit | `2026-10-27 22:00→02:00 +1` et `2026-10-28 01:00→05:00` (même rayon) | refus `SHIFT_OVERLAP`, `overlapMinutes = 60` ; et, si DM-6 = alerte, repos du 27 au 28 = **0** |
| T-30 | Pause répartie sur deux rayons | R1 `2026-10-27 09:00→09:50`, R2 `10:00→10:50` | pause du jour **5** (calculée sur 100 min, tous rayons) |
| T-31 | Pause désactivée | `breakMinutesPerHour = 0`, `09:00→17:00` | pause **0** |
| T-32 | Total de semaine et écart positif | contrat 2 100 min (35 h) toute la semaine ; créneaux totalisant 2 160 min | écart **+60** → **`CONTRACT_OVER`** |
| T-33 | Écart négatif | contrat 2 100 ; total 1 800 | écart **−300** → **`CONTRACT_UNDER`** (INFO) |
| T-34 | Contrat qui change en cours de semaine | W44 : 1 800 min du lundi 26 au mercredi 28, 2 100 min à partir du jeudi 29 | cible = (3 × 1 800 + 4 × 2 100) / 7 = 1 971,43 → **1 971** |
| T-35 | Aucun contrat | pas de contrat valide en W44 | `NO_CONTRACT`, écart `null` |
| T-36 | Créneau pendant des congés | congés du 26 au 28 octobre 2026 ; créneau `2026-10-27 09:00→12:00` ; autre créneau `2026-10-29 09:00→12:00` | le créneau du 27 est **neutralisé** (`SHIFT_DURING_ABSENCE`) ; heuresSemaine **180** ; pause semaine **9** ; écart : `ABSENCE_IN_WEEK`, `null` |
| T-37 | Nuit qui commence la veille d'une absence | `2026-10-26 22:00→06:00 +1` ; absence le 27 | **non** neutralisé (sa `workDate` est le 26) ; durée **480** |
| T-38 | Jour férié travaillé | `2026-11-01` (Toussaint) `08:30→12:30` | durée **240**, comptée ; information **`HOLIDAY_WORKED`** |
| T-39 | Créneau du dimanche soir | `2026-11-01 22:00→06:00 +1` | durée **480**, comptée en **W44** (pas en W45) |
| T-40 | Semaine ISO de fin d'année | dates `2026-12-31` et `2027-01-03` | toutes deux en **`2026-W53`** ; `2027-W53` → **`VALIDATION_ERROR`** |
| T-41 | Semaine du changement d'heure | `2026-W43` | le dimanche 25 octobre a `dstChange = FALL_BACK`, `dayLengthMinutes = 1500` |

**Cas ajoutés par QA (L09 §2.4), intégrés en v1.1.** Les valeurs ont été **recalculées** par le Backend le 2026-10-23 avec la même implémentation de référence (`zoneinfo`) et sont identiques à celles de QA [Vérifié par calcul].

| # | Scénario | Entrée | Résultat attendu |
|---|---|---|---|
| T-42 | Fin juste **avant** l'heure répétée | `2026-10-25 00:00→01:59` | durée **119**, accepté (01:59 est unique) |
| T-43 | Nuit qui traverse l'heure répétée, fin à 03:00 | `2026-10-24 23:00→03:00 +1` | durée **300** (5 h réelles, 4 h à l'horloge) ; accepté |
| T-44 | Début **dans** l'heure inexistante | `2026-03-29 02:00→06:00` | refus **`TIME_NOT_UNIQUE_DST`** |
| T-45 | Fin à 03:00 le matin du passage à l'heure d'été | `2026-03-29 01:00→03:00` | durée **60** (2 h à l'horloge) |
| T-46 | Journée entière les deux dimanches | `2026-10-25 00:00→08:00` ; `2026-03-29 00:00→08:00` | **540** ; **420** |
| T-47 | Semaine du passage à l'heure d'été | `2026-W13` | le dimanche 29 mars a `dstChange = SPRING_FORWARD`, `dayLengthMinutes = 1380` |
| T-48 | Repos qui traverse l'heure d'été, **exactement** au seuil | `2026-03-28 …→20:00` puis `2026-03-29 08:00→…` | repos **660** réelles (12 h à l'horloge) → **aucune** alerte |
| T-49 | **Minuit** : fin à 00:00, reprise à 00:00 | `2026-10-26 22:00→00:00 +1` et `2026-10-27 00:00→06:00` (même rayon) | **pas** de chevauchement ; heuresJour 26 = **120**, 27 = **360** ; pauses **6** et **18**. **Sous H-Q16** (référence actuelle, marquée `"decisions": ["H-Q16"]`) : **une seule période**, **aucune** alerte de repos. **Variante « règle stricte »** (si Q16 est refusée) : `DAILY_REST_SHORT` datée du 27, `restMinutes = 0`. |
| T-50 | Créneau qui **commence** à 00:00 | `2026-10-27 00:00→06:00` | durée **360**, compté le **27** |
| T-51 | Durées extrêmes | `2026-10-27 23:59→00:00 +1` ; `2026-10-27 00:01→00:00 +1` | **1** ; **1 439** (plus long créneau possible) |
| T-52 | Bornes de semaines ISO | `2026-W53` ; `2027-W01` ; `2020-W53` ; `2032-W53` ; date `2024-12-30` ; `2027-W53`, `2026-W54`, `2026-W00`, `2026-w44` | `2026-W53` = 28 déc. 2026 → 3 janv. 2027 ; `2027-W01` commence le 4 janv. 2027 ; `2020-W53` (lundi 28 déc. 2020) et `2032-W53` (lundi 27 déc. 2032) **existent** ; le 30 déc. 2024 est en **`2025-W01`** ; les quatre derniers → **`VALIDATION_ERROR`** |
| T-53 | Repos à cheval sur deux **années** | `2027-01-03 13:00→21:00` (planning `2026-W53`) puis `2027-01-04 06:00→12:00` (planning `2027-W01`) | repos **540** → alerte datée du **4 janvier 2027** ; vue `2026-W53` : `crossesWeek = "NEXT"` ; vue `2027-W01` : `"PREVIOUS"` |
| T-54 | Nuit du dernier dimanche de la semaine 53 | `2027-01-03 22:00→06:00 +1` | durée **480**, comptée en **`2026-W53`** |
| T-55 | `workDate` hors de la semaine du planning | planning `2026-W44`, créneau `2026-11-02` | refus **`SHIFT_OUTSIDE_WEEK`** |
| T-56 | Formats d'heure refusés | `24:00`, `9:00`, `09:00:00`, `09:5`, `25:00`, `09h00` | **`VALIDATION_ERROR`** (format API `HH:MM` strict ; la saisie souple est convertie par l'interface) |
| T-57 | Arrondis des petits volumes et autre taux | 19, 20 et 59 min travaillées (r = 3) ; 450 min avec r = 15 | pauses **0**, **1**, **2** ; **112** |
| T-58 | Après une nuit de 25 h, reprise l'après-midi | `2026-10-24 22:00→06:00 +1` puis `2026-10-25 17:00→…` | repos **660** → aucune alerte |
| T-59 | Ordre des créneaux | les créneaux de T-24 fournis dans l'ordre inverse | résultats **identiques** à T-24 |
| T-60 | Créneau de presque 24 h commencé le samedi précédent | vue `2026-W45` ; `2026-10-31 23:58→23:57 +1` (fin dim. 1er nov. 23:57) ; `2026-11-02 06:00→…` | durée **1 439** ; repos **363** → alerte datée du 2 nov., `crossesWeek = "PREVIOUS"` ; ce créneau doit figurer dans `neighbors.previous` (fenêtre de 3 jours, R-7.5) |
| T-61 | Fuseau de la machine | tous les cas, sous 4 valeurs de la variable `TZ` | résultats identiques |
| T-62 | Presque collés à minuit, **pas** collés (QA) | `2026-10-26 22:00→00:00 +1` et `2026-10-27 00:15→06:00` | **deux** périodes ; repos **15** → `DAILY_REST_SHORT` daté du 27, `restMinutes = 15` (limite de H-Q16) |
| T-63 | Période fusionnée, puis reprise (QA) | `2026-10-26 22:00→00:00 +1`, `2026-10-27 00:00→06:00`, puis `2026-10-27 16:00→20:00` et `2026-10-28 05:00→…` | **Sous H-Q16** : la période fusionnée va du 26 à 22:00 à la fin de **toute** la journée du 27 (20:00) ; repos jusqu'au 28 à 05:00 = **540** → alerte datée du 28 |
| T-64 | Créneaux qui se touchent **ailleurs** qu'à minuit (Backend) | `2026-10-26 22:00→05:00 +1` puis `2026-10-27 05:00→09:00` | **Sous H-Q16** (version précisée : tout contact exact) : **une seule période**, aucune alerte de repos ; heuresJour 26 = **420**, 27 = **240**. Variante `T-64-strict` : `DAILY_REST_SHORT` daté du 27, `restMinutes = 0` |
| T-65 | D-022 : jour modifié dans 6 jours | `today = 2026-10-24`, N = 7 ; créneau du `2026-10-30` modifié par rapport à la publication | **`SHORT_NOTICE_CHANGE`** daté du 30, `daysAhead = 6`, `change = MODIFIED` |
| T-66 | D-022 : 7 jours exactement | `today = 2026-10-24` ; créneau ajouté le `2026-10-31` | **aucune** alerte |
| T-67 | D-022 : aujourd'hui | `today = 2026-10-24` ; créneau du `2026-10-24` supprimé | alerte, `daysAhead = 0`, `change = REMOVED` |
| T-68 | D-022 : jour passé | `today = 2026-10-24` ; créneau du `2026-10-22` corrigé | alerte, `daysAhead = −2` |
| T-69 | D-022 : déplacement vers un jour proche | `today = 2026-10-24` ; créneau déplacé du `2026-11-05` (W45) au `2026-10-28` (W44) | dans W44 : alerte datée du 28 (`daysAhead = 4`, `ADDED`) ; dans W45 : le 5 novembre est modifié mais `daysAhead = 12` → aucune alerte |
| T-70 | D-022 : semaine jamais publiée | `today = 2026-10-24` ; brouillon W44 avec des créneaux du 26 au 30 pour `e1`, aucune publication | une alerte par jour du 26 au 30 (`daysAhead` de 2 à 6, `ADDED`) |
| T-71 | D-022 : jour non modifié | `today = 2026-10-24` ; seul le 29 a changé, le 27 est identique à la publication | une seule alerte (le 29) |
| T-72 | D-022 : désactivée | N = 0 ; cas T-65 | **aucune** alerte |
| T-73 | D-022 : créneau de nuit | `today = 2026-10-24` ; créneau `2026-10-30 22:00→02:00 +1` ajouté | alerte datée du **30** (`workDate`), `daysAhead = 6` |
| T-74 | Chevauchement entre deux semaines, même rayon (L03 v3 B-01) | rayon R1 : `2026-11-01 22:00→06:00 +1` (W44) et `2026-11-02 05:00→09:00` (W45) | refus **`SHIFT_OVERLAP`**, `overlapMinutes = 60`, avec la semaine de l'autre créneau. Même situation dans deux rayons : alerte `SHIFT_OVERLAP_OTHER_DEPARTMENT` seulement |

Test de **service** (pas une règle pure, T-75) : à `2026-10-24T22:30:00Z`, il est 00:30 le 25 octobre à Paris ; le service doit passer `today = 2026-10-25` aux règles.

### 11.1 Format des fichiers de cas communs (proposition)

Un fichier par famille (`durees.json`, `pauses.json`, `repos.json`, `chevauchements.json`, `contrat.json`, `semaines.json`), chaque cas suivant la forme de L01 §8.2 :

```json
{
  "id": "T-21",
  "rulesVersion": 1,
  "description": "Repos de 9 h entre le dimanche 1er et le lundi 2 novembre 2026 (deux semaines)",
  "parametres": { "timeZone": "Europe/Paris", "breakMinutesPerHour": 3, "minDailyRestMinutes": 660, "breakRule": "PER_DAY_FLOOR" },
  "entree": {
    "shifts": [
      { "ref": "a", "employeeId": "e1", "departmentId": "r1", "workDate": "2026-11-01", "start": "13:00", "end": "21:00", "endsNextDay": false },
      { "ref": "b", "employeeId": "e1", "departmentId": "r1", "workDate": "2026-11-02", "start": "06:00", "end": "12:00", "endsNextDay": false }
    ],
    "absences": [], "contracts": [], "holidays": [],
    "vue": { "isoWeek": "2026-W44" }
  },
  "attendu": {
    "alerts": [ { "code": "DAILY_REST_SHORT", "employeeId": "e1", "date": "2026-11-02",
                  "details": { "restMinutes": 540, "thresholdMinutes": 660, "crossesWeek": "NEXT" } } ]
  },
  "portee": "commun"
}
```

- `portee` : `"commun"` (Python **et** TypeScript) par défaut. `"serveur"` seulement si Frontend démontre qu'un cas ne peut pas être reproduit dans le navigateur ; je recommande que **tous** les cas de changement d'heure restent communs, car l'interface affiche aussi des durées ces nuits-là.
- Une modification de règle commence **par les cas de test** et augmente `rulesVersion` (L01 §8.2 point 6).
- Les identifiants sont fictifs (`e1`, `r1`) : aucune donnée réelle dans les fichiers.
- **Ajouts de QA acceptés (L09 §2.1)** : champ `decisions` (liste des décisions ou hypothèses dont dépend le résultat : `"DM-6=refus"`, `"DM-7=A"`, `"DM-8=A"`, `"H-Q16"`, `"R-1.4=refus"`) ; `attendu.error` (`{ "code", "shiftRef" }`) pour un cas de refus ; comparaison **partielle** (seules les clés de `attendu` sont vérifiées, mais la liste des codes d'alerte doit être **exacte**) ; schéma JSON vérifié en CI des deux côtés. Les cas à deux variantes (T-49, T-62) sont écrits **deux fois** (`T-49` et `T-49-strict`), et le test de complétude ignore les suffixes de variante.

---

## 12. Questions pour le propriétaire (récapitulatif)

1. **DM-7 Pause** : option A (par jour, minute inférieure) ? Pause **non déduite** du temps affiché ? Quelle convention collective s'applique ?
2. **DM-8 Absences dans l'écart** : écart non calculé les semaines d'absence ou de congés (option A) ? Jours fériés non travaillés : écart calculé avec une information ?
3. **DM-6 Chevauchement** : refus dans un même rayon, alerte entre deux rayons ?
4. **Changement d'heure** : refuser un début ou une fin entre 02:00 et 02:59 les deux nuits concernées ?
5. **Créneau passant minuit** : compté entièrement sur le jour de début ?
6. **Écart au contrat** : tolérance ; sous-contrat = alerte ou simple information ?
7. **Repos** : exceptions à prévoir ?
8. **Créneau pendant une absence** : neutralisé (recommandé) plutôt que supprimé ou compté ?
9. **Q16 (H-Q16)** : deux créneaux qui se touchent exactement (à minuit ou à toute autre heure) forment une seule période de travail, et un écart même de 15 min donne deux périodes (recommandé) ? La pause reste-t-elle calculée par jour de début ?
10. **D-022** : délai de l'avertissement : 7 jours calendaires (décision) ou 10, pour couvrir les 7 jours ouvrés légaux des temps partiels ?
