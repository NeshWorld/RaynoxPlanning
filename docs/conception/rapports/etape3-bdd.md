# Rapport de fin de phase — Étape 3 — Agent 4 (Base de données)

Date : 2026-10-23 · Conception uniquement : aucun code, aucune migration, aucune installation, aucune commande git, aucun secret.

## Travail effectué

- J'ai lu `contrats-api.md` (§2.2, §3.4, §3.5, §3.8b, §3.9, §4.3, §7), `regles-metier.md` (R-3, R-4), `rapports/etape2b-backend.md`, ainsi que L04 (N-01 à N-03, C6, C10, Q-09) et le cadrage (D-016 à D-021).
- **L03 v2** : historique des versions ajouté en tête, écarts traités au §11, points pour la Cybersécurité et le Backend au §12. Sections modifiées : diagramme, §2.4, §2.5, §2.9, §2.10.3, §2.13 (+ §2.13.1), §2.14, §2.17 bis, §2.18, §5.2, §6.1, §6.2 (réécrite), §7.1, §9, §10.1, annexes B et C.

## Fichiers

- `docs/conception/L03-schema-relationnel.md` (v2)
- `docs/conception/rapports/etape3-bdd.md` (ce rapport)

## Décisions

| Point | Décision |
|---|---|
| `api_idempotency` | **Acceptée** : PK `(user_id, idempotency_key)`, succès seulement, purge à 24 h par l'API. C'est une correction de ma v1. |
| `must_change_password` | **Acceptée** |
| `notes_snapshot jsonb` | **Besoin accepté, forme refusée** : table immuable `day_note_published` + compteur `planning_week.notes_version`. Sans ce compteur, une note modifiée après publication ne pouvait jamais être republiée. |
| Index des sessions par utilisateur | **Accepté** via `allauth.usersessions` (repli : `user_session_index`) |
| Notes publiées non versionnées | **Accepté comme défaut de la v1** ; corrigé pour les notes de rayon. Les notes du magasin restent non versionnées (à confirmer). |
| Publication = requête distincte | **Acceptée**, §6.2 réécrite. C'est un écart assumé avec L08 §15.3, invisible pour l'utilisateur. |
| `break_rule`, `contract_tolerance_minutes` | **Acceptées**, avec les valeurs par défaut recommandées (DM-7 / DM-8 restent ouverts) |
| `transfer` | Aucun changement de schéma |

Le schéma passe de 17 à **19 tables**.

## Vérifications

- [Vérifié, 2026-10-23] `allauth.usersessions` garde la trace des sessions authentifiées ; `USERSESSIONS_TRACK_ACTIVITY` vaut `False` par défaut et tient à jour l'IP, le navigateur et l'heure de dernière activité quand il est activé (docs.allauth.org).
- [Hypothèse] Noms de tables d'allauth, fonctionnement de `usersessions` en mode headless, invalidation automatique des sessions par Django : à confirmer à l'installation.
- Cohérence interne relue : les `GRANT` (§5.2), le récapitulatif (§2.18) et la purge (§7.1) intègrent les nouvelles tables.

## Risques

- Données personnelles conservées 24 h dans `api_idempotency.response_body`.
- Adresses IP stockées par `usersessions`.
- Deux copies du texte des notes, à purger ensemble.
- `DELETE` accordé à `raynox_app` sur une table technique (à couvrir par le test CI des droits).

## Questions et désaccords

- **Propriétaire** : notes du magasin visibles tout de suite ? Absences et D-009 : faut-il ajouter `absence_published` ? (§10.1, q. 11 et 12)
- **Backend** : renommer `key` en `idempotency_key` ; utiliser `day_note_published` à la place de `notes_snapshot` ; comparer les deux compteurs pour « déjà publié » (§12.2).
- **Cybersécurité** : §12.1. La RLS reste un désaccord ouvert (§5.3).
