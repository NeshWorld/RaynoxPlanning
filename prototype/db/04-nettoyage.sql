-- =============================================================================
-- RaynoxPlanning — Prototype phase 0 — Script 04 : tout supprimer
-- -----------------------------------------------------------------------------
-- Auteur : Agent 4 (BDD), 2026-10-24.
-- Le prototype est JETÉ après la phase 0 (L07) : ce script retire tout ce que
-- les scripts 01 et 02 ont créé, y compris les rôles. Les éventuels mots de passe
-- générés pendant la partie B du README disparaissent avec les rôles.
--
-- Exécute les blocs dans l'ordre, un par un, puis le contrôle final.
-- Ne l'exécute que sur le projet du prototype ou de préproduction.
-- =============================================================================


-- ===== Bloc 1 : supprimer le schéma et tout son contenu ======================
SET ROLE raynox_owner;                     -- le propriétaire du schéma supprime ce qui lui appartient
DROP SCHEMA IF EXISTS raynox_proto CASCADE;
-- DROP SCHEMA … CASCADE : supprime le schéma ET tout ce qu'il contient (tables, vue,
-- séquence, extension btree_gist installée dedans, droits accordés dessus).
-- CASCADE est INTERDIT sur les données métier de la vraie application (L03 §2.0) ;
-- il est acceptable ici parce que tout le schéma est jetable et 100 % inventé.
RESET ROLE;

-- Si btree_gist a dû être installée par le rôle de Neon (repli du script 02), le bloc
-- ci-dessus échoue avec « must be owner of extension btree_gist ». Dans ce cas, dans une
-- NOUVELLE requête (avec le rôle de Neon, sans SET ROLE) :
--   DROP EXTENSION IF EXISTS btree_gist;
-- puis relance le bloc 1.


-- ===== Bloc 2 : retirer le droit CREATE accordé sur la base =================
DO $$
BEGIN
  EXECUTE format('REVOKE CREATE ON DATABASE %I FROM raynox_owner', current_database());
END $$;
-- Un rôle qui garde un droit sur la base ne peut pas être supprimé : on le retire d'abord.


-- ===== Bloc 3 : (rien à faire) appartenances du rôle de Neon ===============
-- Le « GRANT … TO CURRENT_USER WITH SET TRUE » du script 01 n'a pas besoin d'être annulé
-- à la main : DROP ROLE (bloc 4) supprime automatiquement toutes les appartenances au rôle.
-- On évite volontairement un REVOKE ici : il pourrait retirer aussi l'option ADMIN dont
-- le rôle de Neon a besoin pour supprimer les rôles au bloc 4.


-- ===== Bloc 4 : supprimer les quatre rôles ==================================
DROP ROLE IF EXISTS raynox_app;
DROP ROLE IF EXISTS raynox_readonly;
DROP ROLE IF EXISTS raynox_backup;
DROP ROLE IF EXISTS raynox_owner;
-- DROP ROLE : supprime le compte. Les réglages « ALTER ROLE … SET » partent avec lui.
-- Si une erreur « role … cannot be dropped because some objects depend on it » apparaît :
-- NOTE le détail affiché (il dit quel objet bloque) et signale-le à l'agent BDD.


-- ===== Contrôle final =======================================================
SELECT count(*) AS roles_restants FROM pg_roles WHERE rolname LIKE 'raynox\_%';
-- Attendu : 0
SELECT count(*) AS schema_restant FROM pg_namespace WHERE nspname = 'raynox_proto';
-- Attendu : 0
