# RaynoxPlanning

**Le planning du personnel d'un supermarché, pensé pour remplacer le fichier Excel.**

Une application web, sur ordinateur et sur téléphone, pour construire les plannings rayon par rayon, repérer les erreurs avant de publier, et laisser chaque salarié consulter ses horaires.

👉 **[Voir la démo en ligne](https://raynoxplanning.netlify.app)** : simulation dans le navigateur, sans serveur. Tous les noms et toutes les données sont fictifs.

---

## Pourquoi ce projet

Dans beaucoup de magasins, le planning vit encore dans un fichier Excel partagé :

- une seule personne peut le modifier à la fois ;
- rien ne signale un repos trop court ou un salarié planifié pendant ses congés ;
- les salariés reçoivent une photo ou une impression, souvent périmée.

RaynoxPlanning part de ce problème de terrain, que j'ai vécu en magasin.

## Ce que fait l'application

| Pour qui | Quoi |
|---|---|
| **Responsable de rayon** | construire la semaine au clavier (`9-12 16-20` puis Entrée) ou par glisser-déposer, publier quand c'est prêt |
| **Tout le monde** | des **alertes non bloquantes** : repos de moins de 11 h, journée trop longue, dépassement du contrat, créneau pendant une absence, chevauchement entre deux rayons |
| **Salarié** | « Mon planning » sur téléphone, avec le total d'heures de la semaine |
| **Administration** | salariés et contrats (CDI ou CDD), droits par rayon, ouverture du magasin les jours fériés, comptes avec phrase de passe provisoire |
| **Absences** | déclarer une absence en un clic, ou en glissant sur plusieurs jours |

Thème clair et sombre, utilisable au clavier.

## Comment il est construit

| Couche | Technologies |
|---|---|
| Interface | **React 19**, **TypeScript**, Vite, Vitest |
| API | **Django 6.1** (Python 3.14), mots de passe hachés avec Argon2id |
| Base de données | **PostgreSQL**, schéma écrit d'abord en SQL, rôles séparés (propriétaire / application) |
| Hébergement visé | Netlify (interface), un hébergeur Python pour l'API, Neon (PostgreSQL), le tout dans des offres gratuites |

**Choix de sécurité** : sessions dans des cookies `HttpOnly`, `Secure` et `SameSite=Strict` ; l'API n'est joignable qu'à travers un proxy signé ; droits vérifiés côté serveur, rayon par rayon ; secrets uniquement dans des variables d'environnement.

## Où en est le projet

- [x] Conception complète : cahier des charges, schéma relationnel, matrice des droits, analyse des risques, maquettes
- [x] Démo de l'interface, complète, en mode simulation
- [x] Schéma PostgreSQL écrit à la main, avec ses tests SQL
- [ ] API Django branchée sur la base (en cours)
- [ ] Interface reliée à la vraie API

## Structure du dépôt

```
frontend/   l'interface React (mode simulation ou API réelle)
backend/    l'API Django et les scripts SQL de la base (db/roles, db/tables, db/tests)
docs/
  conception/     cahier des charges, architecture, décisions, maquettes
  apprentissage/  mes fiches pour comprendre ce que j'utilise
```

Pour aller plus loin : la **[synthèse de la conception](docs/conception/SYNTHESE.md)** et le **[journal des décisions](docs/conception/00-cadrage.md)**.

## Lancer la démo sur son ordinateur

Il faut **Node.js 22**.

```bash
cd frontend
npm ci
npm run dev
```

L'application démarre en mode simulation : aucun serveur ni base de données n'est nécessaire. Les comptes de test sont listés sur la page de connexion.

```bash
npm test     # tests automatiques
```

## À propos

Projet personnel de reconversion vers le **développement back-end** et la **data**. J'ai conçu l'application à partir de mon expérience en magasin, et j'écris moi-même la base de données et l'API Django, en apprenant au fur et à mesure. Je m'aide de Claude Code (assistant de programmation) pour la conception et pour l'interface de démonstration.
