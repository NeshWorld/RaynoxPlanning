# Rapport de fin de phase — Étape 3 — Agent 6 (QA / Tests)

Date : 2026-10-23. Livrable : **L09 — Plan de tests** (v1).

## 1. Travail effectué

- Lecture intégrale de : cahier des charges, `00-cadrage.md`, L01 v2 (hors annexe A, version obsolète), L03, L04, L05 v2, L06 v2, L08, `rapports/maquettes-v2.md`, `contrats-api.md`, `regles-metier.md`, L11 v2 ; lecture de L02 v2 §5 (sauvegardes).
- Rédaction de `L09-plan-tests.md` : stratégie (pyramide, règle « comportements réels »), cas communs Python/TypeScript, table d'autorisations dérivée ligne par ligne de L04, IDOR, test canari du brouillon, projection des champs, aperçu, droits PostgreSQL, 8 scénarios imposés + 9 complémentaires, hébergement gratuit (réveil, idempotence, 26 s, prototype RB-17, `x-nf-sign`, CSRF, en-têtes), sécurité en CI et ses limites, sauvegardes, mobile et accessibilité, critères de sortie par phase, recette alpha à cocher, budget CI.
- Aucun code applicatif, aucune installation, aucune commande git, aucun secret.

## 2. Fichiers

| Fichier | Action |
|---|---|
| `docs/conception/L09-plan-tests.md` | Créé |
| `docs/conception/rapports/etape3-qa.md` | Créé (ce rapport) |

## 3. Décisions prises (propositions QA)

1. **Pyramide** : règles pures (pytest + Vitest sur les mêmes JSON) → API avec vraie PostgreSQL jetable → ~20 parcours Playwright (Linux uniquement) → courtes fiches manuelles.
2. **Python fait foi** ; en cas d'écart, on corrige TypeScript ; un changement de règle commence par les cas et augmente `rulesVersion` ; champ `decisions` ajouté aux cas pour retrouver ceux qui dépendent de DM-6/7/8 ; test différentiel nocturne (500 situations générées avec graine fixe) ; Vitest exécuté sous 4 fuseaux de machine.
3. **20 cas ajoutés (T-42 à T-61)** : changement d'heure (bords de l'heure répétée/inexistante, journée entière, semaine 13 de printemps, repos au seuil), **minuit** (fin et début à 00:00, durées 1 et 1 439 min), **semaine 53** (bornes, 2020/2032-W53, 2024-12-30 en 2025-W01, repos à cheval sur deux années), formats refusés, arrondis des pauses, ordre des créneaux, voisins de 3 jours.
4. **Autorisations** : table générée (une cellule = un test) avec colonne « Anon » ajoutée ; balayage automatique de toutes les routes (règle, 401, CSRF, aperçu, `Cache-Control`, signature, champs inconnus) ; test **canari** sur le corps brut ; contrôle « clé absente, pas `null` ».
5. **Tests d'API exécutés avec `raynox_app`**, jamais en superutilisateur (sinon les tests de droits mentent).
6. **Budget CI** : tout sous Linux, `concurrency`, filtres de chemins, délais maximaux, priorité absolue aux sauvegardes.

## 4. Vérifications réalisées

- **[Vérifié]** Quota GitHub Actions (GitHub Free, dépôt privé) : 2 000 min/mois, 500 Mo d'artefacts, blocage sans moyen de paiement, gratuit seulement pour les dépôts publics — https://docs.github.com/en/billing/concepts/product-billing/github-actions, consulté le 2026-10-23. Arrondi par job et coefficients Windows ×2 / macOS ×10 : vus via résultats de recherche seulement.
- **[Vérifié par calcul]** Valeurs des cas T-42 à T-61 calculées le 2026-10-23 avec Python `zoneinfo` (hors du projet, aucun fichier créé dans le dépôt).
- Nombre de cellules de la table d'autorisations compté par script sur le fichier : 59 lignes L04, 56 testables au MVP, 362 cas (≈ 420 avec variantes).
- Contrôle de cohérence entre L04, `contrats-api.md`, L03 et L08 : écarts listés au §5.

## 5. Désaccords et écarts signalés

| # | Avec | Point |
|---|---|---|
| DQ-1 | L06 v2 §6 | Playwright « plus tard » : désaccord, `Ctrl+Z`/`Ctrl+Y`, téléphone et aperçu exigent des tests navigateur dès la phase 3 ; ajouter `frontend/e2e/` |
| DQ-2 | L04 AA-06, AA-08 | Route `GET /api/employees/{id}/contract` (404 attendu) absente de `contrats-api.md` ; je teste l'absence du champ et le 403 sur `/admin/...` |
| DQ-3 | L08 §11.2 | Aperçu 15 min vs 30 min (L04, contrats) : test sur 30 min |
| DQ-4 | L04 J-02 | Aucun endpoint « mon historique de connexions » |
| DQ-5 | L03 §6.2 / L08 §15.3 | Publication en une transaction vs deux requêtes (contrats) : test sur la version contrats |
| DQ-6 | L03 §2.13 vs contrats §3.8b | `audience` des notes par défaut `EDITORS` ou `ALL` |

## 6. Risques identifiés

- **RB-17** : tout repose sur le prototype du proxy (fiche §5.3 de L09) ; s'il échoue, aucune phase suivante n'est validée par QA.
- **Risque d'un faux sentiment de sécurité** si les tests d'API tournent avec un compte superutilisateur (DB-12).
- **Risques non testables** : configuration réelle des hébergeurs, évolution des fournisseurs, vrai réveil Render + Neon, erreur humaine en production, RGPD, inférence, fuite par temps de réponse.
- **RB-07** dépend d'une routine humaine mensuelle (test de déchiffrement).
- Budget CI : ≈ 1 240 min/mois en développement soutenu (62 % du quota) ; marge correcte mais à surveiller.

## 7. Questions non résolues

- **Q-QA-1 (propriétaire)** : une nuit saisie en deux créneaux `22:00→00:00` + `00:00→06:00` produit deux journées et une alerte « repos 0 min ». Voulu ?
- Q-QA-3 : code d'une écriture sur un rayon sans droit (`FORBIDDEN_DEPARTMENT` ou `FORBIDDEN`).
- Q-QA-4 : lecture de ses sessions pendant un aperçu.
- Q-QA-6 : nouvelles dépendances de test (`@axe-core/playwright`, horloge figée Python).
- Q-QA-7/8/9 : seuils de sauvegarde et d'énumération, comptages dans l'instantané de `pg_dump`, montage pytest-django avec `raynox_app`.
- Q-QA-10 : DM-6, DM-7, DM-8 à trancher avant la phase 2.
