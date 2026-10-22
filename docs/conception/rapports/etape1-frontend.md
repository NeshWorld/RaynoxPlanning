# Rapport de fin de phase — Étape 1 — Agent 2 (Frontend / UI-UX)

Date : 2026-10-22 · Phase : conception uniquement (aucun code applicatif, aucune installation, aucune commande git).

## 1. Travail effectué

- Lecture intégrale de `00-cahier-des-charges.md` et `00-cadrage.md`.
- Rédaction de la première proposition UI/UX (`L08-ui-ux.md`), sections 1 à 16 demandées, avec schémas filaires ASCII pour : vue semaine, panneau d'édition « journée », confirmation de publication, conflit de version, vue Jour téléphone, « Mon planning », vue mensuelle des congés, navigation d'administration, bandeau « Voir en tant que… ».
- Réalisation d'une maquette statique autonome (`maquettes/planning-semaine.html`) : vue semaine ordinateur, aperçu du panneau d'édition avec axe vertical, aperçu de la confirmation de publication, vue journalière téléphone sous 768 px, modes clair et sombre.

## 2. Fichiers produits

| Fichier | Contenu |
|---|---|
| `docs/conception/L08-ui-ux.md` | Proposition UI/UX complète |
| `docs/conception/maquettes/planning-semaine.html` | Maquette statique (≈ 80 Ko, un seul fichier, aucune ressource externe) |
| `docs/conception/rapports/etape1-frontend.md` | Ce rapport |

Outils de travail hors dépôt (dossier temporaire de la session, non livrés) : un script Node qui génère le HTML de la maquette à partir d'une liste de créneaux fictifs et vérifie les totaux, un script de calcul des contrastes et une simulation de daltonisme.

## 3. Décisions prises (propositions, à valider)

1. **Tension grille / axe vertical** : option A recommandée — grille semaine compacte en texte + **panneau latéral « journée »** avec axe vertical 06:00–21:00 où les créneaux se redimensionnent verticalement ; saisie rapide au clavier dans la cellule (`9-12 16-20`) ; composant d'axe réutilisable plus tard pour une vue « jour du rayon » (option C). L'option B (frise horizontale par ligne) est écartée : illisible à cette densité (~10 px/heure) et contraire au « redimensionnement vertical ».
2. **Hiérarchie** : horaires et noms dominants ; alertes en signal fort mais rares ; rayon et totaux en second ; pauses, contrat et coupures en troisième ; fériés et notes en contexte ; motifs d'absence et contrats d'autres rayons masqués.
3. **Jamais la couleur seule** : rayon = filet + fond + texte ; renfort = bordure pointillée + étiquette « Renfort F&L » ; alerte = icône + texte + contour ; férié = hachures + libellé.
4. **Palette fermée** de couleurs de rayon, ambre et rouge réservés aux alertes.
5. **Téléphone en lecture seule**, sauf l'action rapide « absence maladie » pour les responsables.
6. **Suppression d'un créneau sans confirmation** mais annulable (message « Annuler » + Ctrl+Z) ; confirmation seulement pour les suppressions en masse.
7. **Sauvegarde par lot transactionnel** par planning (rayon × semaine), avec numéro de version (verrouillage optimiste) ; pas de sauvegarde automatique silencieuse dans la première version.
8. Bouton de publication libellé « Publier malgré N alertes » quand il en reste.

## 4. Vérifications réalisées

- **Cohérence des données fictives** : les totaux affichés ne sont pas saisis à la main ; ils sont calculés par le script générateur à partir des créneaux, puis contrôlés par des assertions avant écriture du fichier :
  - 10 salariés, 3 rayons (Caisses 5, Fruits et légumes 2, Boucherie 3) ;
  - somme des lignes = somme des colonnes = **261 h** ; total Caisses **110 h**, pauses Caisses **5 h 30** ;
  - pauses = 3 min par heure travaillée, calculées par jour ; toutes les durées journalières sont des multiples de 20 min pour que la pause tombe sur une minute entière (7 h → 21 min, 6 h 40 → 20 min, 4 h 40 → 14 min) ;
  - une seule alerte de repos, recalculée automatiquement : Noé Garnier, vendredi 21:00 → samedi 06:00 = **9 h** (< 11 h) ; les autres repos minimum vont de 11 h 50 à 17 h ;
  - écart au contrat : Yasmine Corbière **+1 h** (21 h pour 20 h) ; Inès Valadier en congé (écart non calculé) ; les autres à 0 ;
  - aucun chevauchement.
- **Calendrier** : semaine ISO 2026-W44 = lundi 26 octobre → dimanche 1er novembre 2026 (Toussaint, férié), vérifié par calcul (2026 commence un jeudi ; la semaine 1 commence le lundi 29 décembre 2025).
- **Contrastes WCAG** : calculés par script (formule de luminance relative WCAG 2.x) sur tous les couples de jetons de couleur de la maquette, en clair et en sombre. Texte : tous ≥ 4,5:1 (minimum 6,10:1 ; encres de rayon sur fond teinté ≥ 8,6:1). Éléments graphiques : tous ≥ 3:1 après correction de la couleur des bordures de champ, qui était à 2,55:1 (clair) et 2,91:1 (sombre) dans la première version et a été foncée.
- **Daltonisme** : simulation protanopie/deutéranopie (matrices de Viénot). Les trois couleurs de rayon restent distinctes entre elles ; en mode clair et pour une personne protanope, le vert « Fruits et légumes » est **proche de l'ambre des alertes**. Acceptable car l'alerte a toujours icône + texte + contour, mais à garder en tête pour la palette définitive.
- **Autonomie de la maquette** : recherche de `http`, `src=`, `@import`, `url(` dans le fichier : aucune occurrence ; polices système uniquement ; un seul petit script en ligne (changement de jour sur téléphone ; sans lui, le jeudi reste affiché).
- **Structure HTML** : chaque ligne du tableau compte bien 8 colonnes (colspans compris) ; balises ouvrantes/fermantes équilibrées ; aucun identifiant dupliqué.
- **Non vérifié** : je n'ai pas pu afficher la maquette dans un navigateur (le panneau de navigation intégré refuse les fichiers locaux et le navigateur en mode sans interface n'a pas produit de capture dans cet environnement). Le rendu visuel réel, le basculement sous 768 px et le mode sombre sont donc **vérifiés par relecture du code seulement**. Je recommande au propriétaire ou à QA d'ouvrir le fichier et de réduire la largeur de la fenêtre.

## 5. Risques identifiés

| Risque | Effet | Mesure proposée |
|---|---|---|
| Écart entre les calculs du client et ceux du serveur | Le manager voit 35 h, la paie en compte 34 h 45 | Une seule implémentation partagée des règles, ou des cas de test communs (§15.2 de L08) |
| Règle d'arrondi de la pause non tranchée | Totaux de pauses incohérents dès qu'une journée n'est pas un multiple de 20 min | Décision du propriétaire avant développement |
| Glisser-déposer peu accessible | Exclusion d'utilisateurs clavier / lecteur d'écran | Équivalent clavier et formulaire obligatoire pour chaque geste |
| Couleurs de rayon libres | Contrastes insuffisants, confusion avec les alertes | Palette fermée |
| Fuite d'informations par l'interface (motif d'absence, contrat) | Atteinte à la vie privée | Filtrage **côté serveur** ; le frontend ne masque jamais seul |
| Mode « Voir en tant que… » confondu avec une vraie session | Erreur de manipulation, confusion | Bandeau permanent, bordure, titre d'onglet, lecture seule appliquée par le serveur |
| Perte de travail (onglet fermé, session expirée) | Frustration, ressaisie | Copie de secours locale + avertissement avant de quitter (à valider avec Cybersécurité) |
| Créneaux passant minuit et changement d'heure | Mauvais totaux, affichage ambigu | Cas à trancher par BDD/Backend ; l'interface prévoit la mention « → 02:00 le lendemain » |

## 6. Questions non résolues

Voir la liste complète au §16 de `L08-ui-ux.md` (20 questions). Les plus structurantes : validation de l'option A ; périmètre d'un planning (par rayon ou magasin) ; visibilité des autres rayons ; droits sur les renforts inter-rayons ; comportement après publication ; chevauchement refusé ou seulement alerté ; règles de pause (arrondi, déduite ou non) ; comptage des congés dans l'écart au contrat ; pas de magnétisme ; téléphone en lecture seule.

## 7. Besoins envers Backend et BDD (résumé)

- **Une réponse par vue semaine** contenant créneaux, salariés (contrat seulement si autorisé), congés/absences filtrés selon les droits, fériés, notes, état et numéro de version de chaque planning, droits de l'utilisateur (`canEdit`, `canPublish`…), paramètres métier, **créneaux voisins de la semaine précédente et suivante** (repos de 11 h entre semaines) et renforts entrants.
- **Sauvegarde par lot transactionnel** avec numéro de version ; réponse = nouvelle version + valeurs recalculées + alertes ; 409 détaillé (créneaux touchés de part et d'autre) ; codes d'erreur stables ; publication idempotente.
- Le serveur **recalcule et fait foi** (durées, pauses, repos, chevauchement, changement d'heure).
- BDD : rayon d'affectation propre à chaque créneau ; brouillon et version publiée distincts ; contrat en minutes avec dates de validité ; types d'absence avec niveau de sensibilité ; couleur de rayon = identifiant de palette.
- Mode aperçu : réponses construites avec les droits de la personne observée, écritures refusées par le serveur.

## 8. Désaccords anticipés

- **Avec l'Architecte** : si le backend est en Python, ma recommandation d'un module de calcul partagé en TypeScript tombe ; il faudra alors des cas de test communs et accepter un risque d'écart. À discuter.
- **Avec le Backend** : je recommande de **refuser** un chevauchement à la sauvegarde alors que le cahier des charges parle d'alertes non bloquantes (il vise surtout le repos). À arbitrer par le propriétaire.
- **Avec la Cybersécurité** : la copie de secours locale du brouillon (dans le navigateur) contient des données de planning ; elle peut être jugée indésirable sur un poste partagé. Je l'accepte comme option désactivable.
- **Avec le Backend/BDD** : je suppose un planning **par rayon et par semaine** (états brouillon/publié distincts par rayon) ; un planning unique pour le magasin changerait la barre d'état et la publication.
- **Avec QA** : la maquette n'a pas été vue dans un vrai navigateur ; une vérification visuelle reste à faire.
