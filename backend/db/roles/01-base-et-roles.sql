-- =============================================================================
-- RaynoxPlanning — amorçage LOCAL, partie 1 : rôles et base de développement
-- Référence : docs/conception/L03-schema-relationnel.md §5.1 et §5.2
--
-- À exécuter UNE fois, connecté en `postgres` à la base `postgres`
-- (c'est la « salle des machines » : les rôles et les bases se créent ici).
--
-- Aucun mot de passe dans ce fichier : ils sont définis ensuite avec
-- \password dans psql (saisie masquée, jamais affichée ni enregistrée en clair).
-- =============================================================================

-- 1. Les quatre rôles du projet.
--    Les rôles appartiennent au SERVEUR entier, pas à une base en particulier.
--    NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOBYPASSRLS : aucun super-pouvoir.
CREATE ROLE raynox_owner    LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE raynox_app      LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS CONNECTION LIMIT 10;
CREATE ROLE raynox_readonly LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS CONNECTION LIMIT 3;
CREATE ROLE raynox_backup   LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS CONNECTION LIMIT 2;

-- 2. Garde-fous de durée pour l'API : une requête bloquée échoue au lieu de tout figer.
ALTER ROLE raynox_app SET statement_timeout = '10s';
ALTER ROLE raynox_app SET idle_in_transaction_session_timeout = '30s';

-- 3. Schéma par défaut de chaque rôle (fixé sur le rôle, pas dans la chaîne de connexion).
ALTER ROLE raynox_owner    SET search_path = raynox;
ALTER ROLE raynox_app      SET search_path = raynox;
ALTER ROLE raynox_backup   SET search_path = raynox;
ALTER ROLE raynox_readonly SET search_path = diag;

-- 4. La base de développement.
--    Elle appartient à `postgres` (comme la base Neon appartient au rôle d'administration) ;
--    c'est le SCHÉMA `raynox`, créé dans la partie 2, qui appartiendra à raynox_owner.
CREATE DATABASE raynox_dev;

-- 5. Qui a le droit de se CONNECTER à raynox_dev ?
--    Par défaut, PostgreSQL accorde CONNECT à PUBLIC, c'est-à-dire à TOUS les rôles du serveur.
REVOKE ALL PRIVILEGES ON DATABASE raynox_dev FROM PUBLIC;
GRANT CONNECT ON DATABASE raynox_dev TO raynox_owner, raynox_app, raynox_readonly, raynox_backup;
