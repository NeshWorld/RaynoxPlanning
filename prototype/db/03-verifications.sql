-- =============================================================================
-- RaynoxPlanning — Prototype phase 0 — Script 03 : vérifications
-- -----------------------------------------------------------------------------
-- Auteur : Agent 4 (BDD), 2026-10-24. Références : L07 phase 0, L09 §3.7 (DB-01 à DB-11)
-- et §5.3 (P-10), L03 v3.
--
-- MODE D'EMPLOI : exécute UN bloc à la fois. Copie le bloc dans une « New Query »
-- du SQL Editor, clique sur « Run », compare avec « Attendu », note le résultat
-- dans le tableau du README (oui / non + message d'erreur éventuel).
--
-- Pourquoi un bloc à la fois :
--   1. une erreur ATTENDUE (un refus) peut empêcher l'exécution de la suite ;
--   2. on ne sait pas encore si deux « Run » successifs utilisent la même connexion :
--      chaque bloc commence donc par son propre « SET ROLE » et finit par « RESET ROLE ».
--
-- Les erreurs marquées « Attendu : ERREUR » sont des SUCCÈS du test :
-- c'est la base qui protège les données.
-- =============================================================================


-- ===== V-01 : rôle courant du SQL Editor =====================================
SELECT current_user                                        AS role_courant,
       session_user                                        AS role_de_connexion,
       pg_has_role(current_user, 'neon_superuser', 'MEMBER') AS membre_neon_superuser,
       (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS vrai_superutilisateur;
-- Attendu : role_courant = role_de_connexion = le rôle créé par Neon (par exemple neondb_owner) ;
--           membre_neon_superuser = true ; vrai_superutilisateur = false.
-- À retenir : dans le SQL Editor, tu as des droits très larges. C'est pour cela que la
-- console ne sert qu'à l'amorçage et à la préproduction (L10).


-- ===== V-02 : droits réels de raynox_app (catalogue standard) ================
SELECT table_name, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS droits
FROM information_schema.role_table_grants          -- liste officielle des droits sur les tables
WHERE grantee = 'raynox_app'                        -- pour le rôle de l'API
  AND table_schema = 'raynox_proto'                 -- dans le schéma du prototype
GROUP BY table_name
ORDER BY table_name;
-- string_agg : regroupe les droits d'une table sur une seule ligne.
-- Attendu EXACTEMENT 2 lignes :
--   proto_audit | INSERT, SELECT
--   proto_shift | DELETE, INSERT, SELECT, UPDATE
-- Un droit en trop ou en moins = test échoué (L09 DB-05).


-- ===== V-03 : CREATE TABLE refusé pour raynox_app (L09 DB-01) ================
SET ROLE raynox_app;                                -- agir comme l'API
CREATE TABLE raynox_proto.interdit (i int);         -- essayer de créer une table dans le schéma
-- Attendu : ERREUR « permission denied for schema raynox_proto ».
-- Ensuite, dans une NOUVELLE requête :  RESET ROLE;


-- ===== V-04 : même essai dans le schéma public (L09 DB-11) ===================
SET ROLE raynox_app;
CREATE TABLE public.interdit (i int);
-- Attendu : ERREUR « permission denied for schema public ».
-- Depuis PostgreSQL 15, plus personne n'a le droit de créer dans « public » par défaut.
-- Ensuite :  RESET ROLE;


-- ===== V-05 : création d'un schéma refusée pour raynox_app ==================
SET ROLE raynox_app;
CREATE SCHEMA interdit;
-- Attendu : ERREUR « permission denied for database … ».
-- Ensuite :  RESET ROLE;


-- ===== V-06 : le journal est en ajout seul (L09 DB-02, DB-04) ===============
SET ROLE raynox_app;
INSERT INTO raynox_proto.proto_audit (event_type) VALUES ('PROTO.TEST');
-- Attendu : « INSERT 0 1 » (accepté). Puis, chacun dans une NOUVELLE requête :
--   SET ROLE raynox_app; UPDATE raynox_proto.proto_audit SET event_type = 'PROTO.X';
--   → Attendu : ERREUR « permission denied for table proto_audit »
--   SET ROLE raynox_app; DELETE FROM raynox_proto.proto_audit;
--   → Attendu : ERREUR « permission denied for table proto_audit »
-- Ensuite :  RESET ROLE;


-- ===== V-07 : contrainte d'exclusion (L03 v3 §2.10.2) ========================
-- Valeurs inventées : un rayon « A », un rayon « B », un salarié « S ».
SET ROLE raynox_app;
INSERT INTO raynox_proto.proto_shift (department_id, employee_id, work_date, start_time, end_time)
VALUES ('aaaaaaaa-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001',
        '2026-11-02', '09:00', '12:00');
-- Attendu : accepté (premier créneau : lundi 9 h – 12 h, rayon A).
SELECT work_date, start_time, end_time, local_range FROM raynox_proto.proto_shift;
-- Attendu : 1 ligne ; local_range = ["2026-11-02 09:00:00","2026-11-02 12:00:00")
-- (la colonne générée est bien calculée par la base).

-- V-07b (NOUVELLE requête) : chevauchement dans le MÊME rayon → refus
--   SET ROLE raynox_app;
--   INSERT INTO raynox_proto.proto_shift (department_id, employee_id, work_date, start_time, end_time)
--   VALUES ('aaaaaaaa-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001',
--           '2026-11-02', '11:00', '14:00');
--   → Attendu : ERREUR « conflicting key value violates exclusion constraint "proto_shift_no_overlap" »

-- V-07c : même horaire dans un AUTRE rayon (B) → accepté (ce sera une simple alerte, L03 §4.3)
--   ... VALUES ('bbbbbbbb-0000-4000-8000-000000000002', '55555555-0000-4000-8000-000000000001',
--               '2026-11-02', '11:00', '14:00');   → Attendu : accepté

-- V-07d : créneaux qui se TOUCHENT dans le rayon A (12:00 → 15:00) → accepté
--   ... VALUES ('aaaaaaaa-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001',
--               '2026-11-02', '12:00', '15:00');   → Attendu : accepté

-- V-07e : chevauchement ENTRE DEUX SEMAINES, même rayon (L03 v3, correction B-01)
--   dimanche 1er nov. 22:00 → lundi 06:00, puis lundi 2 nov. 05:00 → 08:00 :
--   ... (…, '2026-11-01', '22:00', '06:00', true)   → accepté
--       (colonnes : department_id, employee_id, work_date, start_time, end_time, ends_next_day)
--   ... (…, '2026-11-02', '05:00', '08:00')         → Attendu : ERREUR exclusion
-- Ensuite :  RESET ROLE;


-- ===== V-08 : search_path et délais fixés sur les rôles =====================
SELECT rolname, rolconfig
FROM pg_roles
WHERE rolname LIKE 'raynox\_%'
ORDER BY rolname;
-- Attendu :
--   raynox_app      | {statement_timeout=10s,idle_in_transaction_session_timeout=30s,search_path=raynox_proto}
--   raynox_backup   | {search_path=raynox_proto}
--   raynox_owner    | {search_path=raynox_proto}
--   raynox_readonly | {search_path=raynox_proto}
-- (L'ordre des réglages entre accolades peut varier.)
-- Ces réglages ne s'appliquent qu'à une VRAIE connexion du rôle, pas à SET ROLE :
-- la preuve complète est la partie B du README (facultative).


-- ===== V-09 : CONNECTION LIMIT ==============================================
SELECT rolname, rolconnlimit AS limite
FROM pg_roles
WHERE rolname LIKE 'raynox\_%'
ORDER BY rolname;
-- Attendu : raynox_app 10 ; raynox_backup 2 ; raynox_owner 3 ; raynox_readonly 3.
-- (-1 voudrait dire « sans limite ».) La documentation PostgreSQL précise que la limite
-- est appliquée « approximativement » et jamais aux superutilisateurs.


-- ===== V-10 : raynox_readonly ne voit que la vue (L09 DB-09) =================
SET ROLE raynox_readonly;
SELECT nb_creneaux, nb_evenements FROM raynox_proto.v_proto_counts;
-- Attendu : accepté, des nombres seulement.
-- Puis (NOUVELLE requête) :
--   SET ROLE raynox_readonly; SELECT * FROM raynox_proto.proto_shift;
--   → Attendu : ERREUR « permission denied for table proto_shift »
-- Ensuite :  RESET ROLE;


-- ===== V-11 : raynox_backup lit mais n'écrit pas (L09 DB-10) ================
SET ROLE raynox_backup;
SELECT count(*) FROM raynox_proto.proto_shift;
-- Attendu : accepté (un nombre).
-- Puis (NOUVELLE requête) :
--   SET ROLE raynox_backup; INSERT INTO raynox_proto.proto_audit (event_type) VALUES ('PROTO.X');
--   → Attendu : ERREUR « permission denied for table proto_audit »
-- Ensuite :  RESET ROLE;


-- ===== V-12 : BEGIN / COMMIT dans le SQL Editor =============================
-- Question : quand on envoie « BEGIN; … ROLLBACK; » en un seul « Run », l'éditeur
-- respecte-t-il la transaction ? (La documentation Neon ne le dit pas, L10 §3.2.)
-- Étape 1 : exécute ces quatre lignes ENSEMBLE, en un seul « Run » :
BEGIN;
SET LOCAL ROLE raynox_app;                          -- « LOCAL » : seulement pour cette transaction
INSERT INTO raynox_proto.proto_audit (event_type) VALUES ('PROTO.ROLLBACK_TEST');
ROLLBACK;                                           -- annule tout depuis BEGIN

-- Étape 2 : dans une NOUVELLE requête :
--   SELECT count(*) FROM raynox_proto.proto_audit WHERE event_type = 'PROTO.ROLLBACK_TEST';
--   → Attendu : 0. La transaction est respectée.
--   → Si le résultat est 1 : l'éditeur valide chaque instruction séparément.
--     Dans ce cas, NE JAMAIS compter sur BEGIN/ROLLBACK dans le SQL Editor ;
--     utiliser psql sur ton PC pour les scripts en plusieurs étapes (L10 C-01).

-- Étape 3 (erreur au milieu) : en un seul « Run » :
--   BEGIN;
--   SET LOCAL ROLE raynox_app;
--   INSERT INTO raynox_proto.proto_audit (event_type) VALUES ('PROTO.ATOMIC_TEST');
--   INSERT INTO raynox_proto.proto_audit (event_type) VALUES ('minuscules interdites');  -- viole le CHECK
--   COMMIT;
-- puis, dans une NOUVELLE requête :
--   SELECT count(*) FROM raynox_proto.proto_audit WHERE event_type = 'PROTO.ATOMIC_TEST';
--   → Attendu : 0 (l'erreur a annulé toute la transaction : « tout ou rien »).
