# Maquettes v2 — note de l'Agent 2 (Frontend / UI-UX)

Date : 2026-10-23. Prend en compte les décisions D-009 à D-021 du cadrage. Fichiers autonomes (aucune ressource externe), données fictives, modes clair et sombre, passage en vue téléphone sous 768 px.

## Fichiers

| Fichier | Contenu |
|---|---|
| `maquettes/planning-semaine-v2.html` | Planning semaine 44, avec un sélecteur de démonstration (bandeau du haut) pour trois points de vue : **Édition** (Camille Rolland, manager), **Lecture seule** (Sarah Lemonnier, salariée), **SUPER_ADMIN « Voir en tant que… »** |
| `maquettes/admin-droits.html` | Personnes × rayons (Aucun / Lecture / Édition), rattachement à un autre rayon pour une période, création d'un compte de test avec phrase de passe affichée une seule fois + Copier, réinitialisation d'un mot de passe |
| `maquettes/demarrage-connexion.html` | Écran « Démarrage du serveur… » (réveil simulé, réessai automatique), connexion, erreur de connexion, code MFA pour le SUPER_ADMIN, démarrage trop long |

## Changements par rapport à la v1

1. **« coupure 0 h » supprimée** : la coupure ne s'affiche que s'il y a vraiment un écart entre deux créneaux (Yasmine, jeudi 07:00–10:00 puis 10:00–14:00 : plus aucune coupure, ni sur ordinateur ni sur téléphone).
2. **Palette** : le vert Fruits et légumes est plus foncé en mode clair (`#1b5e20`). En simulation de protanopie, son écart avec l'ambre des alertes passe de 0,052 à 0,163 (trois fois plus). Tous les contrastes WCAG AA ont été recalculés et sont conformes en clair et en sombre.
3. **D-012** : plus aucun motif nulle part. Il reste deux libellés distincts : **CONGÉS** (fond plein, bordure continue) et **ABSENT** (bordure en tirets épais, double hachure). Le bouton s'appelle « Déclarer une absence » (barre d'outils et téléphone).
4. **D-009** : l'état « **Publié 23 oct.** + **3 modifications non publiées** » est affiché en permanence, avec la phrase « L'équipe voit encore la version du 23 oct. ». Les cellules concernées portent une étiquette « modifié ». Le bouton principal devient « Publier les modifications (3)… », et sa confirmation récapitule les créneaux changés et l'écart avec la version publiée. En lecture seule, on voit **la version publiée** (sans les 3 modifications), ce qui montre concrètement la règle.
5. **D-014 / D-015** : un planning et un état par rayon. Le droit est affiché (« Votre droit : Édition / Lecture »). En lecture : pas de poignées, pas de boutons d'édition, pas d'alertes, pas de contrat ni d'écart. Une personne qui n'a aucun droit sur un rayon ne voit pas ce rayon.
6. **« Voir en tant que… »** : bandeau collant de couleur dédiée, bordure rayée, cadre autour de toute la page, titre d'onglet « [Aperçu] … » et bouton « Revenir à ma session ».

## Vérifications

- Totaux calculés par script à partir des créneaux et contrôlés par des assertions. Brouillon Caisses : 110 h, pauses 5 h 30. Version publiée Caisses : 109 h, pauses 5 h 27. Tous rayons : 261 h. Pauses : 3 min par heure, calculées par jour.
- L'alerte de repos de 9 h (Noé Garnier, ven. 21:00 → sam. 06:00) n'existe que dans le brouillon ; la version publiée (ven. 13:00–20:00, sam. 07:00–14:00) laisse 11 h de repos.
- Écart Yasmine : +1 h dans le brouillon, 0 dans la version publiée.
- Pour les trois fichiers : balises équilibrées, aucun identifiant en double, colonnes de tableau régulières, aucune ressource externe. La recherche de « maladie » et « motif » dans le planning v2 ne trouve rien.
- **Non vérifié visuellement** : comme pour la v1, je n'ai pas pu afficher les pages dans un navigateur depuis cet environnement. À ouvrir sur PC puis sur téléphone (ou en réduisant la fenêtre).

## Points à valider par le propriétaire

1. En lecture seule, faut-il masquer contrat, écart et alertes (c'est ma proposition) ? Le salarié voit-il au moins **son propre** écart ?
2. Téléphone en lecture seule pour les managers, avec seulement « Déclarer une absence » et la publication réservée à l'ordinateur : d'accord ?
3. Qui voit « Absent » et « Congés » : toute l'équipe du rayon (ce que montre la maquette) ?
4. Rattachement pour une période : les créneaux déjà planifiés sur les dates concernées restent en place et sont signalés (proposition).
5. Phrase de passe provisoire : 4 mots, affichée une seule fois, à changer à la première connexion, et une case « J'ai noté » obligatoire avant de fermer. Les phrases de la maquette sont des exemples inventés.
6. Réveil du serveur : écran affiché si l'API ne répond pas en 3 s ; réessai toutes les 5 s pendant 2 min, puis toutes les 15 s, avec un bouton « Réessayer maintenant ». Ces délais sont à confirmer avec l'Architecte et le Backend.
7. MFA : application d'authentification + codes de secours, réservés au SUPER_ADMIN pour l'alpha (à confirmer avec la Cybersécurité).
