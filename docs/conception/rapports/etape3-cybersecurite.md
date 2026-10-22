# Rapport de fin de phase — Étape 3 — Agent 5 (Cybersécurité)

| Champ | Valeur |
|---|---|
| Agent | Agent 5 — Cybersécurité (responsable principal, avec la BDD) |
| Date | 2026-10-23 |
| Phase | Étape 3 : stratégie de protection des données ; validation de deux points du Backend ; évaluation des ajouts de L03 v2 |
| Destinataire | Agent 0 — Orchestrateur |

## 1. Travail effectué

- **Lectures** : L03 (v1 puis v2, §2, §5, §7, §8, §10.3, §11, §12) ; `rapports/etape2-bdd.md` ; `rapports/etape3-bdd.md` ; `contrats-api.md` (aperçu §3.10, absences, idempotence, couches) ; `rapports/etape2b-backend.md` ; le cadrage, dont D-016 à D-021 ; L02 v2 §5.
- **Rédaction de `strategie-protection-donnees.md`** :
  - §0 : quelles données restent réelles pendant l'alpha ;
  - §1 : classification de 19 tables, des tables d'authentification et des données hors base ;
  - §2 : minimisation ;
  - §3 : chiffrement, avec les faits Neon et Render vérifiés ;
  - §4 : rôles PostgreSQL, comptes techniques et secrets ;
  - §5 : sauvegardes, y compris la perte ou le vol de la clé `age` ;
  - §6 : restauration, avec la perte maximale selon la source ;
  - §7 : journaux et audit ;
  - §8 : durées de conservation ;
  - §9 : réponse à incident, en 4 scénarios ;
  - §10 : liste des conditions avant d'utiliser de vraies données ;
  - §11 : réponses aux 6 questions de la BDD ; §11 bis : validations demandées par le Backend ; §11 ter : tables ajoutées par L03 v2.
- **L04 passe en v1.1** : aperçu stocké dans la session (§1.4, §5.2, C9, AV-04, nouveaux AV-09 à AV-11) ; C10 confirmée et précisée ; Q-09 révisée ; nouveaux tests AT-07 à AT-09.
- **L05 passe en v2.1** : T-05 point 1, historique des versions.
- Aucun code, aucune installation, aucune commande git, aucun secret.

## 2. Fichiers

| Fichier | Action |
|---|---|
| `docs/conception/strategie-protection-donnees.md` | Créé |
| `docs/conception/L04-matrice-autorisations.md` | Mis à jour (v1.1) |
| `docs/conception/L05-analyse-risques.md` | Mis à jour (v2.1) |
| `docs/conception/rapports/etape3-cybersecurite.md` | Créé (ce rapport) |

## 3. Décisions de l'Agent 5

1. **Aperçu stocké dans la session du SUPER_ADMIN : accepté**, et préférable au paramètre de lecture, parce qu'une requête oubliée ne peut plus écrire au nom du SUPER_ADMIN. Conditions :
   - relire **l'acteur** (encore SA, actif, MFA vérifié) à chaque requête, et pas seulement la cible ;
   - expiration **absolue** à 30 min ;
   - aperçu effacé à toute nouvelle connexion ou réauthentification ;
   - un seul aperçu à la fois.
2. **C10 confirmée** : un lecteur voit une absence dès son enregistrement, pour les semaines déjà publiées. D-009 ne vise que les créneaux ; aucune information supplémentaire n'est révélée ; copier les absences dans la publication n'apporterait rien à la confidentialité. Ma recommandation antérieure (« à la publication ») est retirée. Le propriétaire peut choisir l'inverse : la BDD prévoit alors `absence_published`.
3. **L03 v2** :
   - `api_idempotency` : **acceptée**. Autorisation vérifiée **avant** de renvoyer une réponse mémorisée ; aucun secret ; 24 h ; lignes supprimées par l'anonymisation.
   - `allauth.usersessions` : **accepté**. `TRACK_ACTIVITY = False` ; durée égale à celle de la session ; l'IP vue derrière le proxy n'est pas fiable et n'est jamais copiée dans l'audit.
   - `DELETE` de `raynox_app` sur `api_idempotency` : **accepté**, sur cette table seulement, et couvert par le test CI des droits.
4. **Questions de la BDD (L03 §10.3)** :
   - **pas de RLS au MVP : accepté**, avec réexamen avant tout usage réel au-delà de l'alpha. Le désaccord de L11 §C est levé à cette condition ;
   - pas de noms dans les vues `diag` ;
   - déclencheurs d'audit obligatoires sur les droits, `global_role` et `is_active` ;
   - pas d'IP dans l'audit avant le prototype, puis `/24` ou `/48` ;
   - pas d'alerte de chevauchement fondée sur le **brouillon** d'un autre rayon ;
   - sauvegardes de 30 jours contenant les empreintes et les secrets MFA : acceptées, à condition d'être chiffrées.
5. **Restauration** : purger **toutes** les sessions après toute restauration, et utiliser une nouvelle chaîne de connexion.
6. **Clé `age` perdue** : générer de nouvelles clés, sauvegarder et tester tout de suite. **Clé volée** : en plus, supprimer tous les anciens artefacts.

## 4. Vérifications réalisées (2026-10-23)

| Fait | Source | Statut |
|---|---|---|
| Neon exige TLS, accepte `verify-full`, chiffre en AES-256 au repos ; sauvegardes internes chiffrées ; liste blanche d'IP réservée au forfait Scale | neon.com/docs/security/security-overview | [Vérifié] |
| DPA Neon intégré aux conditions, dont « tout client bénéficie automatiquement » ; forfaits non précisés | Billet Neon du 16 janvier 2025, résultats de recherche (neon.com/dpa) | [Vérifié en partie] |
| Render : TLS géré gratuit, redirection HTTP vers HTTPS | render.com/docs/tls | [Vérifié] ; versions de TLS et HSTS non mentionnées |
| DPA Render et Netlify ; couverture des offres gratuites | render.com/dpa (illisible) ; résultats de recherche (Netlify) | [Non vérifié] |
| allauth.usersessions et `TRACK_ACTIVITY` | Vérifié par la BDD | Non relu par Cyber |

## 5. Risques

- **Clé privée `age`** : sa perte rend toutes les sauvegardes inutilisables, et son vol les rend lisibles (§5.6).
- **Routine humaine** : le test mensuel de déchiffrement et la relecture des journaux doivent être faits (RB-07).
- **Dossier OneDrive** : le propriétaire travaille dans un dossier OneDrive. Une sauvegarde déchiffrée ne doit jamais s'y trouver, car elle serait synchronisée dans le cloud (§5.4).
- **Comptes des testeurs** : ils restent des données réelles pendant l'alpha. Un mot de passe réutilisé ailleurs serait exposé en cas de fuite.
- **DPA** non vérifiés pour Netlify, Render et l'offre gratuite de Neon : cela bloque le passage aux vraies données (§10).

## 6. Questions pour le propriétaire

1. Absences visibles des lecteurs **dès leur enregistrement** (recommandé), ou seulement à la republication ?
2. Rétention des sauvegardes de 30 jours, et 3 copies mensuelles hors ligne ?
3. IP tronquée dans l'audit après le prototype : oui ou non ?
4. Les 3 testeurs de l'alpha sont-ils de vraies personnes ? Si oui, leur dire d'utiliser un mot de passe unique pour RaynoxPlanning.

**Pour un juriste ou un DPO** : couverture des offres gratuites par les DPA, durées de conservation, anonymisation dans un petit rayon.

## 7. Prochaines étapes

- Relire le DPA de Render dès qu'il est lisible, et les DPA de Netlify et de Neon en version intégrale.
- Relire la procédure de l'Agent 7 (guide d'administration) pour les §5.4, §6.2 et §9.
- Revoir le prototype (RB-17, RB-18), y compris l'IP réellement reçue par `usersessions`.
