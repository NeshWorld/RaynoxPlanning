# L08 — Première proposition UI/UX : lisibilité du planning

| | |
|---|---|
| Responsable | Agent 2 — Frontend / UI-UX |
| Relecteurs | QA (Agent 6), Backend (Agent 3) |
| Version | **v2 — 2026-10-23 — étape 4** : décisions D-009 à D-021 intégrées ; alignement sur `contrats-api.md` v1, `regles-metier.md`, L04 v1.1, L09 et L11 v2. (v0.1 du 2026-10-22 : étape 1.) |
| Maquettes associées | v2, qui fait référence : [`planning-semaine-v2.html`](maquettes/planning-semaine-v2.html), [`admin-droits.html`](maquettes/admin-droits.html), [`demarrage-connexion.html`](maquettes/demarrage-connexion.html). v1, conservée pour l'historique : [`planning-semaine.html`](maquettes/planning-semaine.html). Fichiers autonomes ; réduire la fenêtre sous 768 px pour voir la vue téléphone. |
| Statut | Proposition à discuter. Rien n'est développé. |

> **Lire d'abord le §0.** Il résume ce qui change en v2 et **l'emporte** sur le reste du document en cas de contradiction. Les sections 1 à 16 sont corrigées aux endroits concernés.

## 0. Ce qui change en v2

| Décision / source | Effet sur l'interface |
|---|---|
| **D-009** : les modifications faites après publication restent invisibles jusqu'à la republication | Quatre états de planning, repris de l'API (`planning.state`) : **Jamais sauvegardé**, **Brouillon** (jamais publié), **Publié**, **Publié · N modifications non publiées**. Ce dernier état est affiché en permanence (deux pastilles + « L'équipe voit encore la version du 23 oct. »). Le bouton principal devient « **Publier les modifications (N)…** ». Les cellules modifiées depuis la publication portent l'étiquette « modifié ». |
| **D-010 / D-011** : renforts libres, rattachement daté | Renfort = créneau placé dans le planning d'un autre rayon (bordure en pointillés + « Renfort F&L »). Rattachement daté = le salarié apparaît dans le rayon d'accueil avec l'étiquette « Rattaché jusqu'au 15 nov. · habituel F&L » (`membership: TEMPORARY_ASSIGNMENT`). Seul le SUPER_ADMIN crée un rattachement (L11 Q8), depuis l'administration. |
| **D-012** : aucun motif | Plus aucun motif nulle part, pour personne. Deux libellés seulement, visuellement distincts : **CONGÉS** (fond plein, bordure continue) et **ABSENT** (bordure en tirets épais, double hachure). L'action rapide s'appelle **« Déclarer une absence »** (`POST /absences`, `kind: ABSENT`, dates du jour préremplies). |
| **D-013** : alpha, MVP minimal | **Hors MVP** : vue « jour du rayon » (option C), duplication de semaine (contrat seulement esquissé, `contrats-api.md` §6), vue mensuelle **des plannings**, glisser-déposer entre jours ou entre salariés, sauvegarde automatique, indicateur « Marc consulte aussi ce planning ». **Dans le MVP** : grille semaine + panneau journée, saisie rapide, Ctrl+Z / Ctrl+Y, sauvegarde, publication, absences (vue mensuelle des absences comprise), téléphone en lecture, administration minimale. |
| **D-014** : un planning par rayon | Un état brouillon/publié **par rayon**. La vue par défaut montre **un** rayon (une requête `GET …/weeks/{isoWeek}`). Les autres rayons sur lesquels on a au moins Lecture peuvent être ajoutés en dessous, en lecture (une requête de plus par rayon, envoyées en parallèle). |
| **D-015** : Aucun / Lecture / Édition | Le niveau vient de `/me` (`departments[].level`, `can.*`). **Aucun** : le rayon n'apparaît pas ; une URL directe donne « Vous n'avez pas accès au planning de ce rayon » (403 `FORBIDDEN_DEPARTMENT`). **Lecture** : version publiée seulement, ni poignées, ni boutons d'édition, ni alertes ; contrat et écart **uniquement sur sa propre ligne** (L11 Q5). **Édition** : brouillon, modification, sauvegarde **et** publication. Changer le rayon d'un créneau (`transfer`) exige l'Édition sur **les deux** rayons (règle C5) : les autres rayons apparaissent dans le menu « Rayon », mais désactivés, avec la mention de son droit. |
| **D-016 / D-007** : backend Django | La recommandation « un seul module de calcul TypeScript partagé » (§15.2) est abandonnée. Les règles sont écrites deux fois (Python et TypeScript) et vérifiées par les **cas de test JSON communs** de `regles-metier.md` §11. |
| **D-018** : réveil d'environ 1 min | Écran « Démarrage du serveur… » (maquette `demarrage-connexion.html`), avec le comportement imposé par `contrats-api.md` §4.2 : écran affiché sans réponse au bout de 3 s ; lectures réessayées à 1, 2, 4 et 8 s, puis toutes les 10 s, pendant 90 s ; ensuite « Le serveur ne répond pas » + [Réessayer]. Une écriture n'est rejouée automatiquement qu'avec la même clé d'idempotence. Les données déjà affichées ne sont jamais effacées. |
| **D-019** : pas d'e-mail | « Mot de passe oublié ? » affiche seulement « Adressez-vous à l'administrateur ». Le SUPER_ADMIN réinitialise depuis l'administration ; à la connexion suivante, l'écran « Choisissez votre mot de passe » est obligatoire (`PASSWORD_CHANGE_REQUIRED`). |
| **D-021** : données créées par le propriétaire | Les écrans d'administration permettent de tout créer sans SQL : salariés, contrats, rayons (palette fermée), comptes de test, droits, rattachements, jours fériés. |
| **Aperçu « Voir en tant que… »** | Durée de **30 min**, fixée **par le serveur** (cette durée fait foi) : l'état est stocké dans la session du SUPER_ADMIN (L04 v1.1, `contrats-api.md` §3.10). Le bandeau affiche l'heure de fin (`preview.expiresAt`) et réapparaît après un rechargement grâce à l'en-tête `X-Raynox-Preview`. |
| **L11 Q1** : double placement | Chevauchement **dans le même rayon** : refusé à la sauvegarde (422 `SHIFT_OVERLAP`, cellules en erreur). Entre deux rayons : alerte non bloquante `SHIFT_OVERLAP_OTHER_DEPARTMENT`. |
| **L11 Q2** : pause | Calculée par jour, tous rayons confondus, **arrondie à la minute inférieure** (`PER_DAY_FLOOR`) : 7 h → 21 min ; 7 h 30 → 22 min. Non déduite des heures. |
| **L11 Q3** : écart et absences | Semaine avec des congés ou une absence : pas d'écart chiffré, mais la mention « Congés / absence cette semaine » (`contractDeltaStatus: ABSENCE_IN_WEEK`). Jour férié non travaillé : écart calculé, avec l'information « Férié dans la semaine » à côté (`HOLIDAY_IN_WEEK`). |
| **L11 Q10** : conflit | Pas de bouton « Écraser » en cas de conflit, pour personne. |
| **L11 Q4 / Q7 / Q14** : visibilité | Une absence est visible tout de suite (elle n'est pas versionnée). Les notes du jour sont visibles des lecteurs au prochain « Publier ». |
| **D-022** : modification à court terme | Alerte `SHORT_NOTICE_CHANGE` (avertissement, **jamais bloquante**, `regles-metier.md` R-10, `contrats-api.md` v1.1 §3.3.3). Elle s'affiche pour chaque couple (salarié, jour) dont les horaires diffèrent de la dernière publication et dont le jour est à moins de `shortNoticeDays` jours (7 par défaut, jours calendaires, 0 = désactivée) de la date du jour à Paris (`settings.today`, fournie par le serveur). Elle est rappelée dans la confirmation de publication. Détail au §6 et au §5.3. |

Légende des marqueurs : **[Recommandation]** (ce que je propose), **[Hypothèse]** (supposé, à confirmer), **[Décision à prendre par le propriétaire]**. Aucun fait externe daté n'est cité dans ce document, d'où l'absence de marqueur [Vérifié].

Petit lexique pour ce document :
- **Composant** : un morceau d'interface réutilisable (un bouton, une cellule de planning, une bulle d'aide).
- **Panneau latéral** (*drawer*) : zone qui s'ouvre sur le côté de l'écran sans quitter la page.
- **Squelette** (*skeleton*) : forme grise animée affichée pendant le chargement, à la place du contenu.
- **Magnétisme** (*snap*) : quand on fait glisser un bloc, il « s'accroche » à des pas réguliers (par exemple toutes les 15 minutes).
- **Lecteur d'écran** : logiciel qui lit l'écran à voix haute pour les personnes malvoyantes.
- **WCAG AA** : niveau de référence international d'accessibilité ; impose par exemple un contraste minimal de 4,5:1 pour le texte.

---

## 1. Principes et hiérarchie visuelle

### 1.1 Principes

1. **L'horaire d'abord.** Un manager pressé doit lire « qui travaille quand » en moins de deux secondes. Les heures (`06:00–13:00`) sont le texte le plus contrasté et le plus gras de chaque cellule.
2. **Une information = au moins deux signaux.** Couleur + texte, ou couleur + icône + forme (bordure). Jamais la couleur seule (daltonisme, écran mal réglé, impression noir et blanc).
3. **Les alertes informent, elles ne bloquent pas.** Elles sont visibles, explicites (« Repos 9 h »), regroupées dans une barre récapitulative, mais n'empêchent ni de sauvegarder ni de publier.
4. **L'état du planning est toujours visible.** Brouillon / publié / publié puis modifié, et « modifications non sauvegardées » ne doivent jamais être devinés.
5. **Lecture rapide sur la grille, précision dans le panneau.** La grille semaine sert à voir et à modifier vite ; le panneau « journée » sert à ajuster finement avec l'axe du temps (voir §3).
6. **Le clavier vaut la souris.** Toute action faisable au glisser est faisable au clavier (saisie d'heure, flèches).
7. **Minimisation.** On n'affiche une donnée personnelle que si la personne qui regarde en a besoin pour son travail (contrat, absences).
8. **Mobile = consulter.** Sur téléphone, on consulte ; l'édition est réservée à l'ordinateur (proposition, §8).

### 1.2 Hiérarchie visuelle

| Niveau | Éléments | Traitement | Justification |
|---|---|---|---|
| **1 — Dominant** | Horaires des créneaux ; nom du salarié ; jour et date | Texte 13–16 px gras, chiffres à chasse fixe (alignés), contraste ≥ 8:1 | C'est la question n° 1 de tous les utilisateurs : « qui, quel jour, à quelle heure ». |
| **1 bis — Signal** | Alertes (repos < 11 h, chevauchement, écart au contrat) | Pastille ambre avec icône triangle **et** texte court, contour de cellule, compteur sur la ligne du salarié, barre récapitulative en haut | Doit attirer l'œil sans noyer la grille : rare par nature, donc peut être fort. |
| **2 — Important** | Affectation (rayon du créneau), heures travaillées du jour, total semaine, écart au contrat | Filet coloré du rayon à gauche du bloc ; mention « Renfort F&L » si le rayon diffère du rayon habituel ; totaux en 12–13 px | Nécessaire pour vérifier la couverture et le contrat, mais lu après l'horaire. |
| **3 — Secondaire** | Pauses calculées, contrat, rayon habituel, coupure d'une journée coupée, mini-barre de position dans la journée | Texte 11–12 px gris (contraste ≥ 4,5:1 malgré tout) | Utile au contrôle, pas à la lecture rapide. |
| **4 — Contexte** | Jour férié, note du jour, état de publication des autres rayons | Hachures discrètes, pastille « Note » ou « Férié » dans l'en-tête de colonne, bulle au survol/toucher | Doit être repérable mais ne pas concurrencer les horaires. |
| **Masqué par défaut** | Texte complet des notes, détail du calcul des pauses, contrat et écart des collègues (pour un lecteur), rayons sans droit, historique. Aucun motif d'absence n'existe (D-012) | Bulle, panneau, ou non affiché selon les droits | Réduit le bruit et protège les données personnelles. |

---

## 2. Vue hebdomadaire sur ordinateur

### 2.1 Schéma filaire

```
┌────────────────────────────────────────────────────────────────────────────────────────────────┐
│ Maquette — données fictives                                                                     │
├────────────────────────────────────────────────────────────────────────────────────────────────┤
│ RaynoxPlanning   [Planning] Congés et absences  Équipe                 (CR) Camille Rolland     │
│                                                                              Manager · Caisses  │
├────────────────────────────────────────────────────────────────────────────────────────────────┤
│ [‹] Semaine 44 · 2026 [›] [Cette semaine]   ┆BROUILLON┆ Caisses · non visible   [↶][↷] │ [Dupliquer…] [Sauvegarder] [■ Publier…] │
│     lun. 26 oct. → dim. 1 nov.              ● 2 modifications non sauvegardées · 10:42           │
├────────────────────────────────────────────────────────────────────────────────────────────────┤
│ ⚠ 2 alertes à vérifier (non bloquantes) : Repos 9 h Noé Garnier (ven.→sam.) · Yasmine +1 h      │
├────────────────────────────────────────────────────────────────────────────────────────────────┤
│ Légende : ▌Caisses ▌Fruits et légumes ▌Boucherie  ┄ Renfort  ⚠ alerte  ▨ férié                  │
├──────────────────────┬────────┬────────┬────────┬────────┬────────┬────────┬───────────────────┤
│ Salarié              │Lun. 26 │Mar. 27 │Mer. 28 │Jeu. 29 │Ven. 30 │Sam. 31 │Dim. 1  ▨          │
│                      │        │        │        │ [Note] │        │        │[Férié · Toussaint]│
├──────────────────────┴────────┴────────┴────────┴────────┴────────┴────────┴───────────────────┤
│ ● Caisses · 5 salariés  ┆BROUILLON┆ jamais publié · modifiable                                 │
├──────────────────────┬────────┬────────┬────────┬────────┬────────┬────────┬───────────────────┤
│ Noé Garnier   ⚠1     │▌13:00– │   —    │▌13:00– │▌13:00– │▌14:00– │⚠Repos 9h│  ▨ —             │
│ ● Caisses · 35 h     │  20:00 │        │  20:00 │  20:00 │  21:00 │▌06:00– │                   │
│ Planifié 35 h ·      │ 7 h ·  │        │ 7 h ·  │ 7 h ·  │ 7 h ·  │  13:00 │                   │
│ Pauses 1 h 45 ·✓=contr│p 21 min│        │p 21 min│p 21 min│p 21 min│7 h · 21│                   │
├──────────────────────┼────────┼────────┼────────┼────────┼────────┼────────┼───────────────────┤
│ Théo Bellanger       │   —    │▌09–12  │   —    │▌09–12  │   —    │▌12–18  │▌08:30–12:30       │
│ ● Caisses · 24 h     │        │ ✂ 4 h  │        │ ✂ 4 h  │        │        │                   │
│ 24 h · 1 h 12 · ✓    │        │▌16–20  │        │▌16–20  │        │ 6 h    │ 4 h · 12 min      │
├──────────────────────┼────────┴────────┴────────┴────────┴────────┴────────┼───────────────────┤
│ Inès Valadier        │ CONGÉS · lun. 26 → sam. 31 oct. (fond plein)         │  ▨ —              │
├──────────────────────┴───────────────────────────────────────────────────────┴───────────────────┤
│ ● Fruits et légumes · 2 salariés  ┆PUBLIÉ┆ 21 oct. · 🔒 lecture seule                           │
│   … lignes en lecture seule, colonne salarié réduite (nom + rayon)                              │
│   Renfort venant de Caisses : Yasmine Corbière    jeu. ┄07:00–10:00 Renfort┄                    │
├────────────────────────────────────────────────────────────────────────────────────────────────┤
│ Total du jour (tous rayons) │ 41 h·6 │ 41 h·6 │33 h 40·5│ 50 h·7 │35 h 40·5│52 h 40·8│ 7 h·2  │
└────────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 En-tête de semaine

- **Titre** : « Semaine 44 · 2026 » (numéro ISO, convention `2026-W44` côté données) et sous-titre « lun. 26 oct. → dim. 1 nov. ». En fin d'année, l'année affichée est l'**année ISO** de la semaine (ex. le lundi 28 décembre 2026 appartient à 2026-W53) ; le sous-titre montre les vraies dates, ce qui lève l'ambiguïté. (Calcul : 2026 commence un jeudi, elle compte donc 53 semaines ISO ; ce cas limite est à inclure dans les tests QA.)
- **Navigation** : flèches semaine précédente / suivante (raccourcis `Alt+←` / `Alt+→`), bouton « Cette semaine », et un sélecteur de semaine (petit calendrier) en cliquant sur le titre. L'URL reflète la semaine (`/planning/2026-W44`) pour pouvoir partager un lien ou revenir en arrière.
- **Jours fériés** : en-tête de colonne hachuré + pastille « Férié · Toussaint » (texte, pas seulement couleur). Bulle au survol et au focus clavier.
- **Notes du jour** : pastille « Note » dans l'en-tête ; texte complet en bulle.
- **Changement d'heure** : si la semaine contient un passage heure d'été/hiver (ex. dimanche 25 octobre 2026, semaine 43), une pastille d'information « Changement d'heure » apparaît sur ce jour. **[Hypothèse]** Les calculs de durée côté serveur tiennent compte de la nuit de 23 h ou 25 h (à confirmer : Backend + BDD).

### 2.3 Colonne salarié (figée à gauche au défilement horizontal)

| Élément | Exemple | Règle |
|---|---|---|
| Nom | **Noé Garnier** | Gras, 14 px. Compteur d'alertes à côté (`⚠ 1`). |
| Rayon habituel + contrat | ● Caisses · contrat 35 h | Pastille de couleur **et** nom du rayon. |
| Total planifié | Planifié **35 h** | Recalculé immédiatement à chaque modification. |
| Total pauses | Pauses 1 h 45 | Somme des pauses calculées par jour. |
| Écart au contrat | `✓ = contrat` / `⚠ +1 h` / `⚠ −2 h` / « Congés / absence cette semaine » (L11 Q3) | Vert discret si nul, pastille ambre avec signe et icône sinon. |

**[Recommandation]** Pour les salariés **d'un autre rayon** affichés en lecture seule, la colonne se réduit au nom et au rayon : le contrat et les totaux ne sont pas nécessaires à un manager d'un autre rayon (minimisation, à confirmer avec Cybersécurité).

**Tri** : par rayon (le mien d'abord), puis par heure de début du premier jour travaillé, ou ordre alphabétique au choix (préférence mémorisée). **[Décision à prendre par le propriétaire]** Ordre par défaut.

### 2.4 Cellule jour

Contenu, de haut en bas :
1. Pastille d'alerte s'il y en a une (`⚠ Repos 9 h`).
2. Un bloc par créneau : filet coloré du rayon à gauche, horaires en gras (`13:00–20:00`). Si le rayon du créneau diffère du rayon habituel : bordure pointillée + étiquette « Renfort F&L ».
3. Journée coupée : entre deux blocs, une ligne grise « ✂ coupure 4 h » (le temps de coupure n'est pas travaillé et n'est pas compté).
4. Mini-barre de 4 px représentant la journée de 06:00 à 21:00, avec la position des créneaux (décorative, ignorée par les lecteurs d'écran) : permet de repérer d'un coup d'œil matin / après-midi / coupure.
5. Pied : heures travaillées du jour (gras) · pause calculée (gris), ex. `7 h · pause 21 min`.

Cellule vide : un tiret discret ; au survol (si modifiable) « + Ajouter ». Congé ou absence : une seule cellule étirée sur les jours concernés, hachurée, avec le libellé en texte.

### 2.5 Ligne de totaux

En bas de la grille : heures planifiées et nombre de personnes présentes par jour. **[Décision à prendre par le propriétaire]** Ce total porte-t-il sur tous les rayons visibles, ou seulement sur le mien ? (La maquette montre « tous rayons ».) Une évolution utile (différée) serait un total par tranche horaire pour voir la couverture.

---

## 3. La tension « grille salariés × jours » / « redimensionnement vertical »

### 3.1 Le problème

Le cahier des charges demande (§3.1) une grille **salariés en lignes × jours en colonnes**, et (§3.2) un **redimensionnement vertical** des créneaux. Or, dans une cellule de grille compacte (environ 130 × 80 px), il n'y a pas d'axe du temps : le haut et le bas de la cellule ne correspondent à aucune heure. Étirer un bloc vers le bas n'y aurait pas de sens précis. Il faut donc choisir où vit l'axe du temps.

### 3.2 Options étudiées

**Option A — Grille compacte en texte + panneau « journée » avec axe vertical du temps.**
La grille semaine reste textuelle. Un clic (ou `Entrée`) sur une cellule ouvre à droite un panneau latéral montrant **la journée de ce salarié** sur un axe vertical 06:00 → 21:00, où les créneaux se redimensionnent par leurs poignées haute et basse et se déplacent au glisser. Le panneau contient aussi les champs de saisie Début / Fin / Rayon et le résumé (heures, pause, repos avant/après).

```
 Grille (reste visible, cellule sélectionnée encadrée)     │ Panneau « Jeudi 29 oct. · Théo Bellanger »  [Fermer]
 ┌────────┬────────┬════════┬────────┐                     │ Repos depuis mardi 20:00 : 37 h ✓
 │ Mar. 27│ Mer. 28║ Jeu. 29║ Ven. 30│                     │ 06:00 ┤                     ┌ Créneau 1 ───────────┐
 │▌09–12  │   —    ║▌09–12  ║   —    │                     │ 07:00 ┤                     │ Début [09:00] Fin [12:00]
 │▌16–20  │        ║▌16–20  ║        │                     │ 08:00 ┤                     │ Rayon [Caisses ▾] [Supprimer]
 └────────┴────────┴════════┴────────┘                     │ 09:00 ┤ ┌──═══──────────┐   └──────────────────────┘
                                                            │ 10:00 ┤ │ 09:00–12:00   │   ┌ Créneau 2 ───────────┐
                                                            │ 11:00 ┤ │ Caisses · 3 h │   │ Début [16:00] Fin [20:00]
                                                            │ 12:00 ┤ └──═══──────────┘   │ Rayon [Caisses ▾]
                                                            │ 13:00 ┤ ┆ Coupure 4 h     ┆   └──────────────────────┘
                                                            │ 14:00 ┤ ┆ non travaillée  ┆   [+ Ajouter un créneau]
                                                            │ 15:00 ┤ ┆                 ┆   Travaillé 7 h · Pause 21 min
                                                            │ 16:00 ┤ ┌──═══──────────┐   Semaine 24 h / 24 h ✓
                                                            │ 17:00 ┤ │ 16:00–20:00   │   Pas : (5) [15] (30) min
                                                            │  …    ┤ │ Caisses · 4 h │
                                                            │ 20:00 ┤ └──═══──────────┘ ← 20:00 · pas de 15 min
                                                            │ 21:00 ┤
                                                            │ Repos jusqu'au samedi 12:00 : 40 h ✓
```

**Option B — Axe horaire horizontal dans chaque ligne.**
Chaque cellule jour devient une petite frise horizontale 06:00 → 21:00 ; les blocs s'étirent vers la gauche ou la droite.

**Option C — Vue « jour du rayon » : salariés en colonnes, temps vertical.**
Une vue complémentaire à la vue semaine : un seul jour, tous les salariés du rayon côte à côte, l'axe du temps vertical. C'est la vue « agenda » classique ; elle montre très bien la couverture (combien de personnes à 12 h ?).

### 3.3 Comparaison

| Critère | A — Grille + panneau journée | B — Frise horizontale par ligne | C — Vue jour du rayon |
|---|---|---|---|
| Lisibilité de la semaine | Excellente : horaires en texte, lisibles d'un coup d'œil | Moyenne : ~10 px par heure sur un écran de 1366 px, les horaires deviennent illisibles sans survol | Ne montre qu'un jour : il faut basculer de vue pour la semaine |
| Respect du « redimensionnement vertical » | Oui, dans le panneau | **Non** (le geste est horizontal) | Oui |
| Rapidité d'édition | Bonne : saisie clavier directe dans la cellule pour les cas simples ; panneau pour les ajustements ; la grille reste visible | Rapide pour déplacer à l'œil, mais imprécise (1 px ≈ 6 min) | Très bonne pour composer une journée entière d'un rayon ; lente pour une semaine (7 allers-retours) |
| Précision | Élevée (axe de ~34 px par heure, magnétisme de 15 min ≈ 8 px) | Faible | Élevée |
| Vision de la couverture horaire | Faible (mini-barres seulement) | Bonne | Excellente |
| Faisabilité technique | Simple : un seul composant « axe du temps » réutilisable, grille en tableau HTML classique | Moyenne : calcul de positions dans 70 cellules, collisions, accessibilité difficile | Moyenne : même composant que A, mais avec N colonnes et le défilement |
| Mobile | Le panneau devient une page « journée » en lecture seule | Inutilisable sur téléphone | Trop large sur téléphone au-delà de 2–3 salariés |
| Accessibilité clavier / lecteur d'écran | Bonne : tableau sémantique + formulaire classique | Difficile | Correcte |

### 3.4 Recommandation

**[Recommandation] Option A pour la première version**, avec deux compléments :
- les cellules de la grille acceptent une **saisie rapide au clavier** (taper `9-12 16-20` puis `Entrée`) pour les managers pressés, sans ouvrir le panneau ;
- le composant « axe du temps » du panneau est conçu pour être **réutilisé plus tard dans l'option C** (vue jour du rayon), qui deviendrait une deuxième vue de consultation et d'édition quand le besoin de couverture horaire sera confirmé.

Une mini-barre décorative de la position des créneaux (inspirée de l'option B) est conservée dans chaque cellule pour repérer matin, après-midi et coupures, sans servir à l'édition.

**[Décision à prendre par le propriétaire]**
1. Valider l'option A (grille + panneau journée) comme mode d'édition principal.
2. ~~La vue C doit-elle être dans la première version ?~~ **v2 : hors MVP (D-013).** Le point 3 ci-dessous (glisser vers un autre jour ou un autre salarié) est aussi hors MVP ; seul le glisser **dans le panneau journée** reste dans le MVP.
3. Le glisser-déposer d'un créneau **d'un jour à un autre** ou **d'un salarié à un autre** directement dans la grille est-il souhaité dès la première version ? (Je propose : oui pour déplacer/copier un créneau entier, avec `Ctrl` pour copier ; c'est indépendant de l'axe du temps.)

---

## 4. Interactions d'édition

Toutes les modifications sont **locales et immédiates** (recalcul instantané à l'écran), puis enregistrées en brouillon par « Sauvegarder » (voir §5 et §15 pour la granularité).

| Action | Souris | Clavier | Remarques |
|---|---|---|---|
| Sélectionner une cellule | Clic | Flèches dans la grille (navigation type tableur) | La cellule sélectionnée a un cadre bleu épais. |
| Créer un créneau | Double-clic sur une cellule vide, ou « + Ajouter » au survol ; dans le panneau : glisser sur l'axe vide | `Entrée` sur une cellule vide puis saisie `13-20` ou `13:00-20:00` | Le rayon est automatiquement le **rayon habituel**. Valeurs proposées : horaires du même jour la semaine précédente **[Hypothèse]**. |
| Modifier les heures | Panneau : champs Début / Fin ; glisser une poignée | Saisie ; dans le panneau `↑`/`↓` déplace le bord actif d'un pas | Formats acceptés : `9`, `9h`, `9h30`, `09:30`, `930`. Affichage toujours normalisé en `HH:MM`. |
| Redimensionner | Poignée haute / basse du bloc (panneau) | `↑`/`↓` sur le bord actif, `Tab` pour passer d'un bord à l'autre | Bulle flottante pendant le glisser : « 20:15 · 7 h 15 ». |
| Déplacer dans la journée | Glisser le bloc (panneau) | `Maj+↑`/`Maj+↓` | La durée est conservée. |
| Déplacer / copier vers un autre jour ou salarié | Glisser le bloc dans la grille ; `Ctrl` = copier | `Ctrl+X` / `Ctrl+C` / `Ctrl+V` sur cellules | **v2 : hors MVP (D-013).** |
| Plusieurs créneaux / journée coupée | « + Ajouter un créneau » dans le panneau ; saisie `9-12 16-20` | Idem | La coupure est affichée « ✂ coupure 4 h », non comptée. |
| Changer le rayon d'un créneau | Menu « Rayon » du créneau (panneau) ou clic droit → « Affecter à… » | Menu accessible au clavier | Le bloc prend la couleur du rayon cible, bordure pointillée, étiquette « Renfort F&L ». Le rayon habituel du salarié ne change pas. Le créneau apparaît aussi, en ligne « Renfort », dans le planning du rayon cible. **v2** : c'est l'opération `transfer` de la sauvegarde, permise seulement avec l'Édition sur **les deux** rayons (C5). Sinon, le rayon est grisé dans le menu avec la mention « droit Lecture seulement », et c'est l'éditeur du rayon cible qui place le renfort (D-015). |
| Supprimer | Bouton « Supprimer » ; touche `Suppr` | `Suppr` | **[Recommandation]** Pas de boîte de confirmation pour un créneau : suppression immédiate + message « Créneau supprimé · [Annuler] » pendant 8 s, et `Ctrl+Z` toujours possible. Confirmation obligatoire seulement pour les suppressions en masse (vider un jour, une semaine). |
| Annuler / rétablir | Boutons ↶ ↷ dans la barre d'outils (infobulle décrivant l'action : « Annuler : déplacement du créneau de Noé Garnier ») | `Ctrl+Z` / `Ctrl+Y` (et `Ctrl+Maj+Z`) ; sur Mac : `Cmd+Z` / `Cmd+Maj+Z` (et `Cmd+Y`), en réponse à L09 SC-08 | L'historique porte sur les modifications **depuis l'ouverture de la page**, y compris après une sauvegarde. Il ne survit pas au rechargement (l'historique détaillé est une fonctionnalité différée). Les raccourcis ne s'appliquent pas pendant la saisie dans un champ texte (le champ garde son propre Ctrl+Z). |
| Dupliquer une semaine (**v2 : hors MVP**, D-013 ; contrat seulement esquissé) | Bouton « Dupliquer la semaine… » | — | Boîte de dialogue : semaine source, semaine(s) cible(s), salariés concernés, que faire des congés/absences et jours fériés de la semaine cible (proposé : ne pas créer de créneau sur un congé ou un jour d'absence, signaler les jours fériés), et que faire si la cible contient déjà des créneaux (remplacer / ajouter / annuler). Le résultat est un **brouillon**, jamais publié automatiquement. |

**Pas de magnétisme.** **[Recommandation]** 15 minutes par défaut ; `Alt` pendant le glisser pour un pas de 5 minutes ; la saisie clavier accepte toujours n'importe quelle minute. **[Décision à prendre par le propriétaire]** Pas par défaut (5, 15 ou 30 min), et s'il est paramétrable par magasin.

**Recalcul immédiat.** Heures du jour, pause du jour, total semaine, écart au contrat, alertes de repos et de chevauchement : recalculés dans le navigateur à chaque modification (moins de 50 ms visés), puis recalculés par le serveur à la sauvegarde, qui fait foi (voir §15).

**Chevauchement** (deux créneaux du même salarié qui se recouvrent) : autorisé à l'écran pendant l'édition (pour ne pas gêner un glisser), signalé immédiatement par une alerte rouge-brun « Chevauchement 30 min » avec hachures. **v2 (L11 Q1, `contrats-api.md` §3.4.2)** : dans le **même rayon**, la sauvegarde est refusée (422 `SHIFT_OVERLAP`, tous les cas d'un coup) ; l'interface marque les cellules et garde les modifications à l'écran. Entre **deux rayons** : alerte non bloquante `SHIFT_OVERLAP_OTHER_DEPARTMENT`.

---

## 5. Brouillon et publication

### 5.1 États et indicateur permanent

L'indicateur se trouve dans la barre d'outils, toujours visible, à gauche des boutons.

| État | Libellé et forme | Qui le voit |
|---|---|---|
| Jamais sauvegardé (`NEVER_SAVED`) | Grille vide + encart « Aucun créneau pour la semaine 45 » | Éditeurs du rayon, SUPER_ADMIN |
| Brouillon jamais publié (`DRAFT_ONLY`) | Pastille **BROUILLON** à bordure pointillée + « non visible des salariés » | Éditeurs du rayon, SUPER_ADMIN |
| Publié, identique au brouillon (`PUBLISHED`) | Pastille **PUBLIÉ** à bordure pleine + coche + « le 21 oct. à 17:05 par C. Rolland » | Tous ceux qui ont le droit de voir |
| Publié puis modifié (`PUBLISHED_WITH_CHANGES`, D-009) | Pastilles **PUBLIÉ 23 OCT.** + **3 MODIFICATIONS NON PUBLIÉES** (inversée, sombre ; jamais ambre, couleur réservée aux alertes) + « L'équipe voit encore la version du 23 oct. » + lien « Voir ce que voit l'équipe » (`mode=published`) ; étiquette « modifié » sur les cellules concernées | Éditeurs, SUPER_ADMIN. Un lecteur ne voit que la version publiée et l'état `NOT_PUBLISHED` ou `PUBLISHED` |

Indépendamment : **modifications non sauvegardées** (« ● 2 modifications non sauvegardées · dernière sauvegarde 10:42 »). Si on quitte la page ou change de semaine avec des modifications non sauvegardées : boîte « Sauvegarder avant de quitter ? [Sauvegarder] [Quitter sans sauvegarder] [Rester] ».

**[Recommandation]** Pas de sauvegarde automatique silencieuse pour la première version : le cahier des charges distingue clairement Sauvegarder et Publier, et une sauvegarde manuelle est plus facile à comprendre. En revanche, une **copie de secours locale** (dans le navigateur, effacée à la sauvegarde) évite de perdre le travail si l'onglet se ferme. **v2** : sauvegarde automatique hors MVP (D-013). Copie locale : règles de L05 T-30 et L09 RV-09 (effacée à la déconnexion et quand un autre utilisateur se connecte, absente en Lecture et en aperçu, sans noms ni contrats, expirée après 24 h).

### 5.2 Boutons

- **Sauvegarder** : bouton secondaire (contour), raccourci `Ctrl+S`. Désactivé s'il n'y a rien à sauvegarder. Pendant l'envoi : « Sauvegarde… » avec indicateur ; succès : « Sauvegardé à 10:47 » discret (3 s) ; échec : bandeau d'erreur persistant avec « Réessayer » (les modifications restent à l'écran).
- **Publier…** : bouton principal (plein, sombre) ; les points de suspension indiquent qu'une confirmation suit. Libellé selon l'état : « Publier… » (jamais publié), « Publier les modifications (N)… » (publié puis modifié), « À jour » désactivé (publié, rien de nouveau). Publier sauvegarde aussi : techniquement, **deux requêtes** (sauvegarde puis publication, chacune avec sa clé d'idempotence, `contrats-api.md` §3.5) ; le récapitulatif s'appuie sur la réponse de la sauvegarde.
- Pour les tests Playwright, le nom accessible commence toujours par « Publier » : `getByRole('button', { name: /^Publier/ })`.

### 5.3 Confirmation de publication (récapitulatif)

```
┌──────────────────────────────────────────────────────────┐
│ Publier le planning Caisses · semaine 44 ?               │
│  • 5 salariés verront ce planning (dont 1 en congé).     │
│  • 110 h planifiées · 5 h 30 de pauses calculées.        │
│  ┃⚠ 2 alertes non résolues (non bloquantes) :            │
│  ┃  repos de 9 h pour Noé Garnier (ven. → sam.),         │
│  ┃  +1 h au-dessus du contrat pour Yasmine Corbière.     │
│  • 1 renfort vers Fruits et légumes (jeu. 07:00–10:00).  │
│  (Si republication : « 3 créneaux modifiés, 2 salariés   │
│   concernés : Noé Garnier, Sarah Lemonnier »)            │
│                     [Revenir au planning] [Publier malgré 2 alertes] │
└──────────────────────────────────────────────────────────┘
```

**v2 (D-022)** : le récapitulatif commence par l'encadré « **Changements à court délai (moins de 7 jours) : 2 jours modifiés à moins de 7 jours** », suivi de la liste « mercredi 28 oct. (dans 4 jours) : Yasmine Corbière ; vendredi 30 oct. (dans 6 jours) : Noé Garnier » et de « Pensez à prévenir ces personnes ». Ces alertes sont calculées avant la publication, par rapport à la publication précédente, puisqu'après publication il n'y a plus de différence.

Le libellé du bouton reprend le nombre d'alertes : on ne publie pas par réflexe sans les avoir vues. Si aucune alerte : « Publier ».

**v2 : tranché par D-009** (invisible jusqu'à la republication). Le salarié voit le marqueur « Modifié le … » sur les jours concernés (`changedInLatestPublication` de `/me/schedule`).

### 5.4 Conflit de version (un autre manager a modifié entre-temps)

Principe (verrouillage optimiste, proposé dans le cadrage) : le navigateur envoie le numéro de version qu'il a chargé ; si le serveur a une version plus récente, il répond `409 Conflict`.

```
┌──────────────────────────────────────────────────────────────┐
│ ⚠ Ce planning a été modifié par quelqu'un d'autre            │
│ Marc Ferrandi a sauvegardé une nouvelle version à 10:51.     │
│ Vos 2 modifications n'ont pas été enregistrées.              │
│ Elles touchent : Noé Garnier (sam.), Sarah Lemonnier (mer.). │
│ Les modifications de Marc touchent : Théo Bellanger (mar.).  │
│                                                              │
│ [Recharger et réappliquer mes modifications]  (recommandé)   │
│ [Voir les deux versions]                                     │
│ [Abandonner mes modifications]                               │
└──────────────────────────────────────────────────────────────┘
```

- **Recharger et réappliquer** : le client prend `details.currentDraft.shifts` et `currentDraftVersion` dans le 409 (`contrats-api.md` §3.4.4). Il calcule « les modifications de Marc » en comparant avec la version qu'il avait chargée, rejoue ses propres opérations (sauf celles de `missingShiftIds`, qui sont signalées), puis relit la semaine (`GET …?mode=draft`) pour obtenir les totaux et alertes du serveur. Sans recouvrement, c'est transparent ; sinon, les cellules en conflit sont marquées et l'éditeur choisit cellule par cellule.
- **Pas d'option « Écraser »**, pour personne (L11 Q10).
- Indicateur « Marc Ferrandi consulte aussi ce planning » : hors MVP (`contrats-api.md` §6).
- Le nom de l'autre manager n'est affiché que s'il a le droit de modifier ce même planning (il est donc connu de l'utilisateur).

---

## 6. Alertes

| Alerte | Où | Forme | Texte |
|---|---|---|---|
| **Repos quotidien < 11 h** (y compris entre dimanche et lundi de deux semaines) | Cellule du jour où la période suivante commence + compteur sur la ligne + barre récapitulative | Pastille ambre, icône triangle, contour de cellule | « ⚠ Repos 9 h » ; détail : « 9 h de repos entre vendredi 21:00 et samedi 06:00 (référence 11 h) » |
| Repos < 11 h avec la **semaine précédente** | Cellule du lundi | Idem + flèche « ← » | « ⚠ Repos 10 h depuis dim. 25 » ; un clic ouvre la semaine précédente |
| Repos < 11 h avec la **semaine suivante** | Cellule du dimanche | Idem + flèche « → » | « ⚠ Repos 9 h avant lun. 9 » |
| **Écart au contrat** (`CONTRACT_OVER` : avertissement ; `CONTRACT_UNDER` : information) | Colonne salarié | Pastille ambre avec signe (au-dessus) ; information grise (en dessous) | « ⚠ +1 h » / « −2 h » ; neutre « Congés / absence cette semaine » (`ABSENCE_IN_WEEK`) ; « Férié dans la semaine » à côté de l'écart (`HOLIDAY_IN_WEEK`) |
| **Chevauchement entre deux rayons** (`SHIFT_OVERLAP_OTHER_DEPARTMENT`) | Cellule | Hachures + bordure rouge-brun + icône « ⨯ » | « Chevauchement 30 min avec un autre rayon » (le nom du rayon n'apparaît que si on y a accès). Dans le même rayon : refus à la sauvegarde (§4) |
| Créneau sur un **jour d'absence ou de congés** (`SHIFT_DURING_ABSENCE`) | Cellule | Pastille ambre, créneau grisé « non compté » | « ⚠ Créneau pendant une absence » |
| Créneau sur un **jour férié** (`HOLIDAY_WORKED`) | Cellule | Information (gris) | « Férié travaillé » |
| Salarié désactivé avec des créneaux (`EMPLOYEE_INACTIVE_SHIFT`) | Ligne salarié | Pastille ambre | « ⚠ Salarié désactivé » |
| **Modification à court terme** (`SHORT_NOTICE_CHANGE`, D-022), éditeurs et SUPER_ADMIN seulement | Cellule modifiée + compteur de la ligne + barre récapitulative + confirmation de publication | Pastille ambre avec une **horloge** (et non le triangle, pour la distinguer du repos) : « Court terme · dans 4 j » | Texte complet (barre, infobulle, lecteur d'écran) : « Modification à court terme : mercredi 28 octobre est dans 4 jours. L'équipe a peut-être déjà organisé sa semaine. Pensez à prévenir Yasmine Corbière. » Jour passé : « Modification d'un jour passé : jeudi 22 octobre. » L'alerte apparaît dès la modification à l'écran (calcul local avec `settings.today`), le serveur la confirme à la sauvegarde, et elle disparaît une fois la modification publiée. À 7 jours exactement, pas d'alerte. |

**v2** : les codes et leurs détails viennent du serveur (`alerts[]`, `regles-metier.md` §10). Le texte est construit par l'interface à partir du code et des chiffres (`contrats-api.md` §3.3.3). Un lecteur ne voit aucune alerte sur les lignes de ses collègues.

Règles :
- **Non bloquantes** : jamais de modale qui interrompt la saisie ; on peut sauvegarder et publier (sauf chevauchement, voir §4).
- **Compréhensibles** : toujours un chiffre et une référence (« 9 h » et « référence 11 h »), jamais un code.
- **Pas uniquement la couleur** : icône + texte + forme (contour, hachure).
- **Navigables** : la barre récapitulative liste les alertes ; chaque lien sélectionne la cellule concernée ; `F8` passe à l'alerte suivante **[Recommandation]**.
- **Calcul du repos** : de la fin du dernier créneau d'une journée au début du premier créneau de la journée de travail suivante. La coupure d'une journée coupée n'est pas un repos quotidien. **[Décision à prendre par le propriétaire]** Seuil et exceptions (le cahier des charges les dit configurables).
- **Écart au contrat** : congés et absences → écart non calculé (L11 Q3). Reste ouvert : la tolérance (0 par défaut) et la nature du sous-contrat, une information dans la proposition actuelle (`regles-metier.md` R-4.3).
- **Nuit en deux morceaux** (22:00 → 00:00 puis 00:00 → 06:00) : une seule période, aucune alerte de repos (L11 Q16).

---

## 7. Couleurs des rayons

- Le rayon est porté par **trois signaux** : filet coloré de 4 px à gauche du bloc, fond teinté très clair, et **texte** (nom du rayon dans la colonne salarié, étiquette « Renfort F&L » quand il diffère du rayon habituel).
- **Texte sur fond teinté** : on n'écrit jamais en blanc sur la couleur vive du rayon ; on écrit avec une **encre foncée** de la même teinte sur un **fond très clair** (mode clair), ou l'inverse (mode sombre). Contraste vérifié ≥ 8,6:1 dans la maquette.
- **Couleur configurable par rayon** : **[Recommandation]** le propriétaire choisit dans une **palette fermée de 8 à 12 teintes préparées** (chacune avec ses variantes fond / filet / encre, en clair et en sombre, déjà vérifiées). Pas de sélecteur de couleur libre : avec une couleur libre, on ne peut plus garantir le contraste ni la différence avec les alertes. **[Décision à prendre par le propriétaire]**
- **Couleurs réservées** : l'ambre/orange (alertes) et le rouge (erreurs, chevauchement) ne sont **jamais** proposés comme couleur de rayon. Le bleu vif du focus clavier non plus (le bleu des Caisses de la maquette est plus sombre et n'est jamais utilisé en contour).
- **Daltonisme** : simulation protanopie/deutéranopie faite sur la maquette (voir rapport) : les trois teintes de rayon restent distinctes entre elles, mais le **vert** des Fruits et légumes se rapproche de l'**ambre** des alertes pour une personne protanope. C'est acceptable parce que l'alerte a toujours une icône, un texte et un contour, mais cela confirme la règle : jamais d'information par la couleur seule.
- Au-delà de 6 à 8 rayons, les teintes deviennent difficiles à distinguer : le nom du rayon (texte) reste la référence.

---

## 8. Vue téléphone

### 8.1 Principes

- En dessous de 768 px de large, l'application affiche la **vue journalière** (un jour à la fois), en une colonne.
- Cibles tactiles d'au moins **44 × 44 px** (boutons de jours : 54 px de haut ; onglets : 56 px).
- **[Recommandation] Lecture seule sur téléphone pour tout le monde dans la première version**, y compris les managers : l'édition fine d'horaires au doigt est source d'erreurs, et cela simplifie fortement la première version. Exception : l'action rapide « **Déclarer une absence** » pour les personnes qui ont l'Édition (§9.5), simple et souvent urgente (le matin, avant d'arriver au bureau). **v2 : recommandation reprise en L11 Q6.**
- Les managers voient sur téléphone le bandeau d'état du brouillon (« Brouillon · non visible des salariés ») ; les salariés ne voient que les plannings publiés.

### 8.2 Vue « Jour » (manager ou salarié, rayon)

```
┌──────────────────────────────┐
│ Maquette — données fictives  │
│ RaynoxPlanning   Camille R.  │
│ ┆BROUILLON┆ Caisses · lecture│
├──────────────────────────────┤
│ ‹ [L][M][M][J][V][S][D] ›    │  ← bande des jours (collante en haut)
│   26 27 28 29 30 31  1       │     J sélectionné (fond sombre)
│            note      férié   │
├──────────────────────────────┤
│ Jeudi 29 octobre   S44·2026  │
│ [▤ Note du jour]  ← toucher  │
│ ┌──────────────────────────┐ │
│ │ Livraison exceptionnelle │ │  ← bulle (s'ouvre / se ferme au toucher)
│ └──────────────────────────┘ │
│ Caisses · 3 présents         │
│ ┌──────────────────────────┐ │
│ │● Yasmine Corbière        │ │
│ │┄07:00–10:00  RENFORT F&L┄│ │
│ │▌10:00–14:00              │ │
│ │ 7 h · pause 21 min       │ │
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │● Théo Bellanger          │ │
│ │▌09:00–12:00              │ │
│ │   coupure 4 h            │ │
│ │▌16:00–20:00              │ │
│ └──────────────────────────┘ │
│ … Noé Garnier 13:00–20:00    │
│ Absents : Inès Valadier·Congé│
│ Repos ce jour : Sarah L.     │
│ ▸ Autres rayons · 4 présents │  ← repliable
├──────────────────────────────┤
│ [Jour] Mon planning Congés Plus│ ← onglets fixes en bas
└──────────────────────────────┘
```

Navigation entre les jours : boutons de la bande, flèches (semaine précédente / suivante), **balayage gauche/droite** sur la zone du jour (avec les boutons comme alternative, car le balayage n'est pas découvrable ni accessible à tous). Le jour courant est sélectionné à l'ouverture.

### 8.3 « Mon planning » (salarié)

```
┌──────────────────────────────┐
│ Mon planning                 │
│ ‹ Semaine 44 · 26 oct.→1 nov.›│
│ Publié le 23 oct. à 17:05    │
├──────────────────────────────┤
│ Aujourd'hui · jeu. 29        │
│ ▌09:00–12:00  ▌16:00–20:00   │  ← grand, en premier
│ 7 h · pause 21 min           │
├──────────────────────────────┤
│ lun. 26   Repos              │
│ mar. 27   09:00–12:00 · 16:00–20:00   7 h │
│ mer. 28   Repos              │
│ ven. 30   Repos              │
│ sam. 31   12:00–18:00   6 h  │
│ dim. 1  Férié  08:30–12:30   4 h │
├──────────────────────────────┤
│ Total semaine : 24 h         │
│ Pauses : 1 h 12              │
└──────────────────────────────┘
```

- Le salarié voit ses propres totaux. **[Décision à prendre par le propriétaire]** Voit-il son écart au contrat ? (Proposé : oui pour lui-même, jamais celui des collègues.)
- Si le planning de la semaine n'est pas publié : « Le planning de la semaine 45 n'est pas encore publié. » (aucun détail, aucun brouillon).
- Si la version publiée a été modifiée et republiée : marqueur « Modifié le 24 oct. » sur les jours concernés **[Recommandation]**.

---

## 9. Congés et absences (v2 : D-012)

### 9.1 Dans la grille

- Deux catégories seulement, **sans aucun motif** : **CONGÉS** (`LEAVE` : fond plein, bordure continue) et **ABSENT** (`ABSENT` : bordure en tirets épais, double hachure). Le texte les distingue aussi : jamais la couleur seule.
- Une cellule étirée sur les jours concernés, avec le libellé et les dates (« CONGÉS · lun. 26 → sam. 31 oct. »).
- Demi-journée : **hors MVP** (l'API ne porte que des dates).
- Un créneau existant sur un jour d'absence est **neutralisé** (`neutralized: true`, regles-metier.md R-6.1) : il reste affiché, grisé et barré, avec la mention « non compté » et l'alerte SHIFT_DURING_ABSENCE. Il n'est jamais supprimé automatiquement.
- Semaine avec des congés ou une absence : l'écart au contrat est remplacé par « Congés / absence cette semaine » (L11 Q3).

### 9.2 Qui voit quoi (L04, contrats-api.md §3.7)

| Qui regarde | Ce qui s'affiche |
|---|---|
| SUPER_ADMIN, Édition sur le rayon | Catégorie, dates, auteur de la déclaration ; aussi pour un renfort entrant |
| Lecture sur le rayon (collègues) | Catégorie et dates, sur les **semaines publiées** seulement (C10), sans auteur |
| Le salarié lui-même | Ses absences, dans « Mon planning » |
| Aucun droit sur le rayon | Rien |

Personne ne voit de motif : aucun motif n'est saisi ni stocké.

### 9.3 Vue mensuelle des absences (MVP)

```
┌──────────────────────────────────────────────────────────────────┐
│ Absences et congés  [‹] Novembre 2026 [›]  [Année ▾]  Rayon [Caisses ▾] │
├──────────────┬──┬──┬──┬──┬──┬──┬──┬──┬── … ──┬──┬──┬──┤
│              │ 1│ 2│ 3│ 4│ 5│ 6│ 7│ 8│       │28│29│30│
│              │D▨│L │M │M │J │V │S │D │       │S │D │L │
├──────────────┼──┼──┼──┼──┼──┼──┼──┼──┼── … ──┼──┼──┼──┤
│ Inès Valadier│  │C │C │C │  │  │  │  │       │  │  │  │
│ Théo Bellanger│ │  │  │  │  │A┆│A┆│  │       │  │  │  │
├──────────────┴──┴──┴──┴──┴──┴──┴──┴──┴── … ──┴──┴──┴──┤
│ Légende : C = Congés (plein) · A = Absent (tirets) · ▨ férié · S45 S46 … │
│ [+ Saisir des congés]   [Déclarer une absence]                  │
└──────────────────────────────────────────────────────────────────┘
```

Une seule requête : GET /absences?departmentId=…&month=2026-11 (salariés, absences, jours fériés). Sur téléphone : une liste par personne et par période.

### 9.4 Personnes absentes du jour

Encadré « Absences » dans la vue Jour (téléphone), et infobulle « 2 absents » en tête de la colonne du jour courant (ordinateur). Libellés CONGÉS / ABSENT.

### 9.5 Action rapide « Déclarer une absence »

- Réservée à la personne qui a l'**Édition** sur le rayon du salarié, et au SUPER_ADMIN. Le bouton n'existe pas pour les autres, et le serveur refuse de toute façon.
- Accessible depuis la barre d'outils, le menu d'une ligne salarié, la vue mensuelle et, sur téléphone, la vue Jour.
- Formulaire : salarié, catégorie (**Absent** par défaut, ou Congés), du (aujourd'hui) au (aujourd'hui), « Confirmer ». **Aucun champ de texte libre** (un champ de motif serait d'ailleurs refusé en 422).
- Envoi : POST /absences avec une clé d'idempotence (pas de doublon si la requête est rejouée pendant un réveil du serveur).
- Succès : « Absence enregistrée pour Karim Lebrec, mar. 27 et mer. 28. Ses 2 créneaux ne sont plus comptés. [Annuler] ». « Annuler » envoie un DELETE (un 404 lors d'un réessai compte comme un succès).
- Visible tout de suite (L11 Q4). Si une absence existe déjà sur ces dates : 422 ABSENCE_OVERLAP, message « Une absence existe déjà sur ces dates ».

---

## 10. Notes et jours fériés

- **Ordinateur** : pastille « Note » / « Férié » dans l'en-tête de colonne. Bulle au **survol** et au **focus clavier** (`Tab`), fermeture par `Échap`. La pastille est un vrai bouton (`<button>`), et le texte de la bulle est relié par `aria-describedby`, donc lu par les lecteurs d'écran.
- **Téléphone** : pastille plus grande (44 px de haut), bulle qui s'ouvre et se ferme au **toucher** (pas de survol sur téléphone).
- Notes sur une journée (tout le magasin, ou un rayon) et sur un événement. **[Décision à prendre par le propriétaire]** Notes sur un créneau précis ? Qui peut les lire (salariés aussi) ? Longueur maximale (proposé : 280 caractères) ?
- Jours fériés : **[Hypothèse]** liste nationale française pré-remplie et modifiable par SUPER_ADMIN (gestion des jours fériés locaux éventuels).

---

## 11. SUPER_ADMIN

### 11.1 Navigation d'administration

Un menu « Administration » visible **uniquement** pour SUPER_ADMIN (et protégé côté serveur) :

```
Administration
├── Comptes utilisateurs (créer, désactiver, rôle, réinitialiser l'accès)
├── Salariés (fiche, rayon habituel, contrat)
├── Rayons (nom, couleur dans la palette, managers)
├── Paramètres métier (pause/heure, repos de référence, pas de magnétisme, jours fériés)
├── Voir en tant que…
└── Diagnostics (état du service, dernière sauvegarde, version déployée)
```

Les pages d'administration ont un **fond de bandeau différent** (gris foncé) pour qu'on sache qu'on est dans une zone sensible.

### 11.2 Mode « Voir en tant que… »

```
┌──────────────────────────────────────────────────────────────────────────┐
│ ◉ APERÇU EN LECTURE SEULE · Vous voyez l'application comme Théo Bellanger│
│   (Salarié · Caisses). Aucune modification possible.  [Revenir à ma session] │
└──────────────────────────────────────────────────────────────────────────┘
  ┊ (bordure épaisse rayée tout autour de la page pendant l'aperçu)        ┊
```

- **Bandeau permanent** en haut, collant (il ne disparaît pas au défilement), couleur dédiée **qui n'existe nulle part ailleurs** (violet foncé rayé, hors palette des rayons) + **texte explicite** + bordure rayée sur tout le pourtour de la fenêtre. Le titre de l'onglet du navigateur devient « [Aperçu] Théo Bellanger — RaynoxPlanning ».
- **Lecture seule** : tous les boutons d'action sont masqués (pas seulement grisés) ; si une action est tentée par raccourci : « Action impossible en mode aperçu ». Le serveur refuse de toute façon toute écriture pendant l'aperçu.
- **Bouton « Revenir à ma session »** toujours visible dans le bandeau, raccourci `Échap` sur une confirmation légère.
- Choix de la personne : recherche par nom, filtre par rôle et rayon ; rappel « L'aperçu est journalisé » **[Hypothèse]** (traçabilité, à confirmer avec Cybersécurité).
- **v2 : durée de 30 min**, fixée et contrôlée **par le serveur** (état dans la session du SUPER_ADMIN, L04 v1.1, `contrats-api.md` §3.10). Le bandeau affiche « Fin automatique à 10:42 » (`preview.expiresAt`). À l'expiration, le serveur termine l'aperçu : l'interface relit `/me`, retire le bandeau et annonce « L'aperçu est terminé ». Une écriture tentée pendant l'aperçu reçoit 403 `PREVIEW_READ_ONLY` : message « Action impossible en mode aperçu ». Après un rechargement, le bandeau réapparaît grâce à l'en-tête `X-Raynox-Preview`. Tous les onglets du SUPER_ADMIN passent en aperçu (c'est voulu).
- Pendant l'aperçu, la recherche de salariés et l'administration répondent comme pour la cible (donc indisponibles). Seuls « Revenir à ma session » (`DELETE /admin/preview`) et la déconnexion restent permis.

---

## 12. États de l'interface

| État | Affichage | Action proposée |
|---|---|---|
| **Chargement** | Squelettes : en-tête de semaine réel (connu tout de suite), lignes grises animées à la place des salariés et des cellules. Animation désactivée si l'utilisateur a demandé « réduire les animations ». | — |
| **Réveil du serveur** (pas de réponse en 3 s, ou 502 / 503 / 504 / corps non JSON) | Avant la connexion : écran plein « Démarrage du serveur… » (maquette `demarrage-connexion.html`). Après : bandeau « Démarrage du serveur, cela peut prendre jusqu'à une minute… », sans effacer l'écran. Lectures réessayées à 1, 2, 4 et 8 s puis toutes les 10 s, pendant 90 s (`contrats-api.md` §4.2) | Après 90 s depuis le premier échec (environ 11 essais) : « Le serveur ne répond pas » + [Réessayer], qui relance un cycle de 90 s ; jamais de réessai sans fin (`contrats-api.md` v1.1 §4.2) |
| Écriture pendant le réveil | « Sauvegarder » et « Publier » affichent « En attente du serveur… » ; réessai automatique avec la même clé d'idempotence | — |
| **Mot de passe provisoire** (`PASSWORD_CHANGE_REQUIRED`) | Écran « Choisissez votre mot de passe » avant tout le reste | [Enregistrer et continuer] |
| **MFA** (`MFA_REQUIRED` / `MFA_ENROLLMENT_REQUIRED`) | Écran du code à 6 chiffres / écran d'activation (QR code + codes de secours) | — |
| **Réauthentification** (`REAUTH_REQUIRED`) | Boîte « Confirmez votre mot de passe », puis la requête est rejouée avec la même clé | [Confirmer] [Annuler] |
| **Vide** (aucun créneau cette semaine) | Grille avec salariés et cellules vides + encart « Aucun créneau pour la semaine 45. » | [Commencer à saisir] (« Dupliquer la semaine 44 » : hors MVP) |
| Vide (aucun salarié dans le rayon) | « Aucun salarié rattaché à ce rayon. » | Lien vers Administration (SUPER_ADMIN seulement) |
| **Erreur réseau** au chargement | Encart à la place de la grille : « Impossible de charger le planning. Vérifiez votre connexion. » | [Réessayer] |
| **403 — pas les droits** | « Vous n'avez pas accès au planning de ce rayon. » (sans dire ce qu'il contient) | [Revenir à mon planning] |
| 404 | « Cette semaine ou ce rayon n'existe pas. » | [Cette semaine] |
| **Session expirée** (401 ; `reason` : `IDLE_TIMEOUT` après 15 min pour le SUPER_ADMIN et 30 min pour les autres, `ABSOLUTE_TIMEOUT`, `REVOKED`) | Boîte modale « Votre session a expiré (inactivité). Vos modifications non sauvegardées sont conservées sur cet écran. » | [Se reconnecter] → retour sur la même semaine, modifications réappliquées si possible |
| **Sauvegarde en cours** | Bouton « Sauvegarde… » désactivé + indicateur ; la grille reste utilisable | — |
| **Sauvegarde réussie** | « Sauvegardé à 10:47 » (discret, 3 s), compteur de modifications remis à zéro | — |
| **Sauvegarde échouée** (réseau / 500) | Bandeau rouge-brun persistant « La sauvegarde a échoué. Vos modifications sont toujours à l'écran. » | [Réessayer] |
| Sauvegarde refusée (422, ex. chevauchement) | Bandeau + cellules en erreur marquées | [Voir les erreurs] |
| Conflit (409) | Voir §5.4 | — |
| **Hors connexion** | Bandeau gris « Hors connexion — affichage de la dernière version chargée, modifications impossibles » ; Sauvegarder et Publier désactivés | Retour automatique quand la connexion revient |

Les messages d'erreur ne montrent jamais de trace technique ni d'identifiant interne (conformément au format d'erreur du cadrage) ; un « code d'incident » court peut être affiché pour le support **[Hypothèse]**.

---

## 13. Accessibilité

- **Clavier** : toute la grille est navigable aux flèches (un seul arrêt `Tab` pour entrer dans la grille, puis flèches, modèle « grille de données » ARIA) ; `Entrée` ouvre la cellule, `Échap` ferme le panneau et rend le focus à la cellule ; raccourcis listés dans une aide (`?`).
- **Focus visible** : contour bleu de 3 px, contraste ≥ 3:1 avec tous les fonds (vérifié : 6,7:1 en clair, 8,1:1 en sombre).
- **Lecteurs d'écran** : la grille est un vrai tableau (`<table>`, `<th scope="col">` pour les jours, `<th scope="row">` pour les salariés, `<caption>`). Chaque cellule commence par un texte masqué « Noé Garnier, samedi 31 : » puis « 06:00 à 13:00, Caisses, 7 heures, pause 21 minutes, alerte : repos de 9 heures ». Les recalculs et sauvegardes sont annoncés via une zone `aria-live="polite"` (« Total de Noé Garnier : 35 heures »). Le glisser a toujours un équivalent clavier et formulaire.
- **Contrastes WCAG AA** : texte ≥ 4,5:1, éléments graphiques utiles (filets de rayon, contours d'alerte, bordures de champs) ≥ 3:1. Vérifiés par calcul sur tous les jetons de la maquette, en clair et en sombre (voir rapport).
- **Cibles tactiles** : ≥ 44 × 44 px sur téléphone ; ≥ 36 px de haut sur ordinateur.
- **Zoom** : utilisable à 200 % (la grille défile horizontalement dans son cadre, la colonne salarié reste figée).
- **Animations** : respect de `prefers-reduced-motion`.
- **Langue** : `lang="fr"` ; durées lues en clair (« 7 heures 30 » plutôt que « 7:30 ») grâce au texte masqué.
- **Jamais la couleur seule** (voir §6 et §7).

---

## 14. Inventaire des composants réutilisables

| Composant | Rôle | États | Variantes |
|---|---|---|---|
| `AppShell` | Cadre : en-tête, navigation, zone de contenu, bandeau d'aperçu | normal, aperçu SUPER_ADMIN, hors connexion | ordinateur, téléphone (onglets en bas) |
| `WeekNavigator` | Semaine ISO, dates, flèches, sélecteur | normal, chargement, semaine avec férié / changement d'heure | compact (téléphone) |
| `PlanningStatusBadge` | État brouillon / publié / modifié | brouillon, publié, publié-modifié | petit (en-tête de groupe), grand (barre d'outils) |
| `SaveIndicator` | Modifications non sauvegardées, sauvegarde en cours / réussie / échouée | inactif, modifié (n), en cours, réussi, échec | — |
| `UndoRedoControls` | Boutons ↶ ↷ + raccourcis | actif, désactivé ; infobulle décrivant l'action | — |
| `WeekGrid` | Tableau salariés × jours | chargement (squelette), vide, rempli, lecture seule, erreur | groupé par rayon / non groupé |
| `RayonGroupHeader` | En-tête de groupe de rayon | modifiable, lecture seule | — |
| `EmployeeRowHeader` | Nom, rayon, contrat, totaux, écart | complet, réduit (autre rayon), avec alertes | — |
| `DayCell` | Cellule jour | vide, avec créneaux, sélectionnée, en édition rapide, alerte, congé/absence, férié, lecture seule, conflit | — |
| `ShiftChip` | Bloc créneau dans la grille | normal, renfort (rayon différent), sélectionné, en déplacement, chevauchement | taille grille / taille téléphone |
| `QuickTimeInput` | Saisie rapide `9-12 16-20` dans une cellule | vide, saisie, invalide (message), validé | — |
| `DayTimeline` | Axe vertical du temps avec blocs redimensionnables (panneau ; réutilisable en vue C) | lecture, édition, glisser en cours (bulle d'heure), magnétisme | une personne / plusieurs colonnes |
| `ShiftForm` | Début / Fin / Rayon / Supprimer d'un créneau | normal, invalide, désactivé | — |
| `DayEditorDrawer` | Panneau latéral « journée » | fermé, ouvert, sauvegarde | — |
| `AlertBadge` | Pastille d'alerte | repos, écart contrat, chevauchement, congé | inline, compteur |
| `AlertSummaryBar` | Liste des alertes de la semaine | aucune (masquée), n alertes, repliée | — |
| `DurationText` | Affiche une durée en minutes au format `7 h 30` (+ texte lisible pour lecteur d'écran) | — | courte, longue |
| `RayonSwatch` / `RayonTag` | Pastille / étiquette de rayon | — | point, filet, étiquette « Renfort » |
| `AbsenceSpan` | Congés / absence étirée sur plusieurs jours | **Congés** (fond plein), **Absent** (tirets épais) ; jamais de motif (D-012) | — |
| `HolidayMarker`, `NotePopover` | Férié, note, bulle accessible | fermé, ouvert (survol / focus / toucher) | ordinateur, téléphone |
| `ConfirmDialog` | Confirmation (publication, suppression en masse, quitter sans sauvegarder) | — | avec récapitulatif |
| `ConflictDialog` | Conflit de version 409 | — | — |
| `Toast` | Message court avec action « Annuler » | info, succès, erreur | — |
| `EmptyState`, `ErrorState`, `Skeleton` | États de page | — | grille, liste, téléphone |
| `PreviewBanner` | Bandeau « Voir en tant que… » | — | — |
| `MobileDayStrip`, `MobileDayView`, `MyScheduleView` | Vues téléphone | chargement, vide, non publié | — |
| `LeaveMonthView` | Vue mensuelle des congés | — | grille (ordinateur), liste (téléphone) |
| `DeclareAbsenceAction` | Action rapide « Déclarer une absence » | fermé, formulaire, envoi, succès (avec Annuler), erreur (`ABSENCE_OVERLAP`) | ordinateur, téléphone |
| `PlanningStateBanner` | États `NEVER_SAVED` / `DRAFT_ONLY` / `PUBLISHED` / `PUBLISHED_WITH_CHANGES` + « L'équipe voit encore la version du … » | — | barre d'outils, téléphone |
| `ModifiedMarker` | Étiquette « modifié » d'une cellule changée depuis la publication | — | — |
| `WakeScreen` | Démarrage du serveur, réessais, « Le serveur ne répond pas » | attente, prêt, échec après 90 s | plein écran (avant connexion), bandeau (données déjà affichées) |
| `ReauthDialog` | « Confirmez votre mot de passe » sur `REAUTH_REQUIRED`, puis rejoue la requête avec la même clé | mot de passe, code MFA | — |
| `OneTimeSecret` | Phrase de passe affichée une seule fois + Copier + « J'ai noté » | affiché, copié, fermé | — |
| `PermissionMatrix` | Personnes × rayons, Aucun / Lecture / Édition | lecture, modifié (non enregistré), enregistrement, erreur | tableau (ordinateur), cartes (téléphone) |

---

## 15. Besoins envers le Backend (v2 : alignés sur contrats-api.md v1)

### 15.1 Une requête par écran

| Écran (maquette v2) | Requêtes | Remarque |
|---|---|---|
| Démarrage (demarrage-connexion.html) | GET /health puis GET /health/db | Avant toute autre requête ; aussi quand un onglet revient au premier plan après plus de 10 min |
| Connexion, MFA, nouveau mot de passe | allauth : POST /auth/login, POST /auth/2fa/authenticate, POST /account/password/change ; puis GET /auth/csrf et GET /me | /me décide de l'écran suivant (mustChangePassword, mfa*, preview) |
| Vue semaine d'un rayon (édition ou lecture) | GET /departments/{id}/weeks/{isoWeek} | **Une** requête. Les autres rayons affichés en dessous : une requête par rayon, en parallèle |
| Panneau journée, saisie | Aucune (calcul local) ; GET …/employees/{id}/context pour placer quelqu'un qui n'est pas dans la grille | — |
| Sauvegarder | POST …/draft/save (lot, Idempotency-Key) | La réponse renvoie la vue complète recalculée |
| Publier | POST …/draft/save (s'il reste des modifications) puis POST …/publications | Deux clés d'idempotence |
| « Voir ce que voit l'équipe » | GET …/weeks/{isoWeek}?mode=published | — |
| Vue Jour sur téléphone | Le même GET …/weeks/{isoWeek}, filtré par jour dans le navigateur | — |
| Mon planning | GET /me/schedule?week=… | Toujours la version publiée |
| Absences du mois, déclaration | GET /absences?month=…, POST /absences | — |
| Administration des droits (admin-droits.html) | GET /admin/permissions, puis un PUT ou un DELETE par case modifiée | Voir revues/frontend.md (enregistrement de plusieurs cases) |
| Rattachement, compte de test, réinitialisation | POST /admin/employees/{id}/assignments, POST /admin/users, POST /admin/users/{id}/password-reset | Réauthentification (REAUTH_REQUIRED → ReauthDialog) |
| Aperçu | POST / DELETE /admin/preview | — |

### 15.2 Calculs : instantané côté client, vérité côté serveur

Le navigateur recalcule **tout de suite** les durées, les pauses (PER_DAY_FLOOR), les écarts, les repos (avec neighbors et externalShifts) et les chevauchements, pour un affichage immédiat. Le serveur recalcule à chaque sauvegarde et **fait foi** : l'interface remplace ses valeurs par celles de la réponse. Les deux implémentations (Python et TypeScript) sont vérifiées par les mêmes cas JSON (regles-metier.md §11). Les changements d'heure restent jugés par le serveur.

### 15.3 Sauvegarde, publication, conflit

Conformes aux contrats : lot transactionnel avec expectedDraftVersion ; createdIds remplace les identifiants tmp-… ; transfer pour changer de rayon ; 409 avec le brouillon actuel complet (§5.4) ; aucun réessai automatique sur une erreur 4xx ; une seule sauvegarde en cours à la fois.

### 15.4 Besoins envers la BDD

Le « niveau de sensibilité des types d'absence » est abandonné (D-012). Les autres besoins de la v0.1 sont couverts par L03 v2 (rayon d'affectation par planning, brouillon et version publiée, contrats datés, couleur = identifiant de palette).

---

## 16. Questions pour le propriétaire (v2)

### 16.1 Questions de la v0.1 désormais tranchées ou reprises dans L11

| v0.1 | Sujet | Statut v2 |
|---|---|---|
| 1, 2 | Option A ; vue C ; glisser entre jours | Option A conservée ; vue C et glisser entre jours **hors MVP** (D-013). Validation finale de l'option A : à confirmer sur les maquettes v2 |
| 4 | Périmètre d'un planning | **D-014** : par rayon |
| 5, 6 | Autres rayons, renforts | **D-010, D-015** ; transfert = Édition sur les deux rayons (C5) |
| 7 | Après publication | **D-009** |
| 8 | Chevauchement | **L11 Q1** (refus dans le même rayon, alerte entre rayons) |
| 9 | Écart et congés | **L11 Q3** |
| 10 | Pause | **L11 Q2** (par jour, arrondi inférieur, non déduite) |
| 12 | Téléphone | **L11 Q6** |
| 13 | Ce que voient les collègues | **D-012 + L11 Q7** |
| 16 | Sauvegarde automatique | Hors MVP (D-013) |
| 17 | Écraser | **L11 Q10** : non |
| 18 | Notes | **L11 Q9, Q14** |
| 19 | Créneaux passant minuit | Prévus par l'API (endsNextDay) ; L11 Q16 (nuit en deux morceaux = une seule période) |
| 20 | Son propre écart | **L11 Q5** |

### 16.2 Questions encore ouvertes (interface)

1. **Pas de magnétisme** par défaut : 15 min recommandé (paramètre snapMinutes). 5 ou 30 ?
2. **Palette fermée** des rayons : liste des identifiants à figer avec la BDD (les exemples de contrats-api.md utilisent teal et plum ; les maquettes utilisent bleu Caisses, vert foncé F&L, prune Boucherie).
3. Ordre par défaut des salariés dans la grille (rayon puis heure de début, recommandé).
4. **Notes** : uniquement sur une journée (MVP) ; sur un créneau, plus tard.
5. Affichage par défaut : **un seul rayon** à la fois (recommandé), ou tous les rayons visibles l'un sous l'autre ?
6. **D-022** : délai par défaut de 7 jours calendaires, ou 10 (pour couvrir les 7 jours ouvrés du délai de prévenance des temps partiels, `regles-metier.md` R-10.4) ? Et tutoiement ou vouvoiement dans l'interface ? Le libellé de l'orchestrateur tutoie (« Pense à prévenir »), le reste de l'interface vouvoie ; la maquette vouvoie et nomme la personne à prévenir.
