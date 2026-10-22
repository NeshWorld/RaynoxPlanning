# Rapport de fin de phase — Étape 2a — Agent 4 (Base de données)

Date : 2026-10-22 · Phase : conception uniquement. Je n'ai écrit ni code applicatif, ni fichier de migration, ni secret. Je n'ai lancé aucune installation ni aucune commande git.

## 1. Travail effectué

- Lecture du cahier des charges, du cadrage (D-001 à D-015), de L11, de L05 (§1, §3 fiches T-03, T-04, T-06, T-15, T-17, T-19, T-22, T-26, §5, §6, §7, §10), de L08 (§5, §6, §9, §10, §15, §16), du rapport Frontend (§7), de L01 v2 (dont l'annexe A, c'est-à-dire la v1) et de L02 v2.
- Message de l'orchestrateur pris en compte en cours de travail : Django 5.2 LTS + django-allauth + Neon Free sont **proposés, pas encore validés**. Le schéma est écrit pour cette pile, et les parties qui en dépendent sont isolées (L03 §2.5, §5, annexe B).
- Rédaction de `L03-schema-relationnel.md` : diagramme entité-relation, 17 tables, représentation du temps, appartenance des créneaux, rôles et droits, transactions, conservation, sauvegarde, hors MVP, questions.

## 2. Fichiers

| Fichier | Contenu |
|---|---|
| `docs/conception/L03-schema-relationnel.md` | Livrable L03, version 1 |
| `docs/conception/rapports/etape2-bdd.md` | Ce rapport |

## 3. Décisions proposées (à valider)

1. **Brouillon et publié dans des tables séparées** (modèle 3) : `shift_draft` est modifiable ; `planning_publication` + `shift_published` forment des instantanés immuables (`SELECT, INSERT` seulement pour `raynox_app`). J'ai écarté une table unique avec un statut (risque T-03) et la copie à chaque sauvegarde (trop lourd pour le MVP).
2. **État du planning déduit, pas stocké** : il dépend de la dernière publication et de `draft_version`.
3. **Heure murale** : `work_date` + `start_time` + `end_time` + `ends_next_day`, un fuseau par magasin. Les durées réelles sont calculées en Python, après conversion en UTC. Une colonne générée `local_range tsrange` sert seulement aux contraintes et aux recherches de chevauchement.
4. **Un créneau n'a pas de colonne rayon** : son rayon est celui de son planning. Un renfort est un créneau du planning d'accueil.
5. **Droits D-015** : `department_permission(user, rayon, READ|EDIT)` ; une absence de ligne vaut « Aucun ». Le SUPER_ADMIN est unique, garanti par un index partiel.
6. **Aucun `ON DELETE CASCADE`** : on désactive, et la purge passe par des scripts relus. Côté Django, `on_delete=PROTECT`.
7. **Contraintes d'exclusion** (`btree_gist`) : pas deux contrats, rattachements ou absences qui se chevauchent pour un même salarié ; pas de chevauchement de créneaux **dans un même planning** si DM-6 = refus. Entre deux rayons, le chevauchement donne une simple alerte.
8. **Rôles** : `raynox_owner`, `raynox_app`, `raynox_readonly` (vues `diag` seulement), `raynox_backup`. Droits accordés table par table, sans droits par défaut pour l'application. Test automatique des droits en CI.
9. **Modèle utilisateur Django personnalisé** `app_user`, à configurer avant la toute première migration.
10. **UUID** comme clé primaire (convention du cadrage confirmée), sauf l'audit (`bigint`).

## 4. Vérifications réalisées

- [Vérifié] Neon propose `btree_gist` et PostgreSQL 14 à 18 ; un rôle créé en SQL n'est pas membre de `neon_superuser`.
- [Vérifié] `btree_gist` est une extension « *trusted* » de PostgreSQL ; la documentation PostgreSQL 18 couvre les contraintes d'exclusion.
- [Vérifié] Django : `on_delete` est émulé en Python, sans contrainte SQL ; `GeneratedField` exige des expressions `IMMUTABLE` et des colonnes stockées sur PostgreSQL ; `ExclusionConstraint` gère GiST et l'option `deferrable` ; un modèle utilisateur personnalisé est recommandé au démarrage d'un projet.
- [Vérifié] Piège Python : soustraire deux `datetime` qui ont le même `tzinfo` ignore les décalages horaires. C'est un cas de test obligatoire pour la nuit de 25 h.
- [Vérifié par calcul] Calendrier des exemples : lundi 26 octobre 2026 = 2026-W44 ; changements d'heure les 25 octobre 2026 et 28 mars 2027 ; durées de 9 h et 7 h pour une nuit de 22:00 à 06:00.
- **Non vérifié** : aucun SQL n'a été exécuté (installation interdite). L'immutabilité des expressions de `local_range`, le comportement de `CONNECTION LIMIT` et `ALTER ROLE … SET` chez Neon, le rôle autorisé à installer `btree_gist` et le fuseau de session par défaut sont à tester dans le prototype (L01 §17).

## 5. Risques identifiés

| Risque | Mesure |
|---|---|
| `AUTH_USER_MODEL` mal choisi au départ (quasi irréversible) | Le décider en phase 1, avant la première migration |
| Erreur de durée lors d'un changement d'heure (calcul en heure murale) | Règle « UTC avant soustraction » + cas de test communs (L03 §3.4) |
| Droits de `raynox_app` qui dérivent (une nouvelle table immuable reçoit `UPDATE`) | Pas de droits par défaut pour l'application ; test CI sur `role_table_grants` |
| `raynox_owner` peut désactiver le déclencheur d'audit | Compte rarement utilisé, détenu seulement par le job approuvé |
| Fuite d'information par l'alerte de chevauchement entre rayons | Libellé minimal, à fixer dans L04 |
| Sauvegarde contenant les empreintes et les secrets MFA | Chiffrement obligatoire (L02 §5) |
| Rayon minuscule : un salarié anonymisé reste reconnaissable | À signaler au juriste |

## 6. Questions non résolues

Voir L03 §10. Les plus structurantes : DM-6 (refuser le chevauchement dans un même rayon ?) ; refus des heures ambiguës du changement d'heure ; absences visibles immédiatement ou à la publication ; « Lecture » = publié seulement ? ; source et comportement de la duplication ; SUPER_ADMIN unique ou compte de secours (DS-6) ; durées de conservation (juriste).

## 7. Désaccords

- **Avec L01 v1 (annexe A §4, point 2)** : elle manipulait les créneaux en instants UTC. Je recommande de **stocker** l'heure murale locale et de **calculer** en instants en Python. Raisons : lisibilité pour le propriétaire, duplication sûre lors d'un changement d'heure, insensibilité à un changement futur des règles d'heure d'été, types Django natifs.
- **Avec L05 / Cyber, sur la RLS (L11 §C)** : je recommande **pas de RLS au MVP** (rôle unique, double implémentation de L04, risques T-03 et T-04 déjà traités structurellement). À réévaluer avant tout élargissement au-delà de l'alpha.
- **Avec L08 §15.4** : il demandait des types d'absence avec un niveau de sensibilité. Avec D-012, ce n'est plus nécessaire ; je garde seulement deux types figés (`ABSENT`, `LEAVE`), sans champ texte.
- **Avec L05 §1.2 / L08 §9.5** : l'action « absence maladie » et le journal des consultations du motif n'ont plus d'objet (D-012). Il reste le journal de création, de modification et de suppression d'une absence.
- **Aucun désaccord avec L01 v2 ni L02 v2** : Neon permet les rôles et `btree_gist` dont le schéma a besoin.
