-- =============================================================================
-- RaynoxPlanning — Prototype phase 0 — Script 01 : les rôles PostgreSQL
-- -----------------------------------------------------------------------------
-- Auteur : Agent 4 (BDD), 2026-10-24. Référence : L03 v3 §5, L07 phase 0.
-- Où l'exécuter : Neon, projet de PRÉPRODUCTION ou projet jetable du prototype,
--                 console Neon > Postgres database > SQL Editor (voir README).
-- JAMAIS sur une base qui contient de vraies données.
--
-- Ce fichier ne contient AUCUN mot de passe, volontairement.
-- Les rôles sont créés SANS mot de passe : personne ne peut s'y connecter.
-- Les tests du script 03 n'en ont pas besoin, car ils utilisent SET ROLE.
-- Si tu veux aussi tester une vraie connexion, le README explique comment
-- faire générer un mot de passe par la console Neon, sans jamais le taper ici.
--
-- Comment lire ce fichier : tout ce qui suit « -- » est un commentaire.
-- PostgreSQL l'ignore ; il est là pour t'expliquer chaque ligne.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- Bloc 0 : vérifications avant de commencer (lecture seule, ne modifie rien)
-- -----------------------------------------------------------------------------

SELECT current_user                AS role_utilise,       -- le rôle avec lequel le SQL Editor travaille
       current_database()          AS base,               -- le nom de la base (souvent « neondb »)
       current_setting('server_version_num')::int AS version_num;  -- version de PostgreSQL en chiffres
-- Attendu : role_utilise = le rôle créé par Neon avec le projet (par exemple « neondb_owner ») ;
--           version_num >= 160000 (PostgreSQL 16 ou plus).
-- Pourquoi la version : le bloc 3 utilise la syntaxe « WITH SET TRUE », apparue en PostgreSQL 16.
-- Si version_num < 160000 : ARRÊTE-TOI et note-le. Le script devra être adapté.


-- -----------------------------------------------------------------------------
-- Bloc 1 : créer les quatre rôles
-- -----------------------------------------------------------------------------
-- Un « rôle » est un compte de connexion à la base, avec des droits précis (L03 §5.1).
-- Pourquoi on les crée EN SQL et pas depuis l'écran « Roles » de la console :
-- d'après la documentation Neon, un rôle créé depuis la console devient membre de
-- « neon_superuser » (droits très larges : créer des rôles, écrire dans toutes les
-- tables). Un rôle créé en SQL n'a que les droits qu'on lui donne explicitement.
-- [Vérifié : https://neon.com/docs/manage/roles, consulté le 2026-10-24]
--
-- Rôle propriétaire : Neon impose déjà son propre rôle propriétaire de la base
-- (« <nom_de_la_base>_owner », membre de neon_superuser). On ne le modifie pas.
-- On crée À CÔTÉ notre « raynox_owner », plus limité, qui sera propriétaire du
-- schéma de l'application. Le rôle de Neon ne sert qu'à cet amorçage.

CREATE ROLE raynox_owner                      -- propriétaire du schéma ; sert aux migrations (L03 §5.1)
  LOGIN                                       -- a le droit de se connecter... (en principe)
  PASSWORD NULL                               -- ...mais sans mot de passe : connexion impossible pour l'instant
  NOSUPERUSER NOCREATEDB NOCREATEROLE         -- pas superutilisateur, ne crée ni base ni rôle
  NOBYPASSRLS                                 -- ne contourne aucune règle de filtrage par ligne
  CONNECTION LIMIT 3;                         -- au plus 3 connexions simultanées

CREATE ROLE raynox_app                        -- le rôle de l'API Django (Render)
  LOGIN PASSWORD NULL
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS
  CONNECTION LIMIT 10;                        -- 2 processus Gunicorn × quelques connexions, avec de la marge

CREATE ROLE raynox_readonly                   -- ton rôle de consultation au quotidien (vues de diagnostic)
  LOGIN PASSWORD NULL
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS
  CONNECTION LIMIT 3;

CREATE ROLE raynox_backup                     -- le rôle du job de sauvegarde (pg_dump)
  LOGIN PASSWORD NULL
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS
  CONNECTION LIMIT 2;

-- Remarque : « PASSWORD NULL » est la façon officielle de dire « pas de mot de passe ».
-- La documentation PostgreSQL précise qu'avec un mot de passe nul,
-- « l'authentification par mot de passe échoue toujours » pour ce rôle.
-- [Vérifié : https://www.postgresql.org/docs/current/sql-createrole.html, 2026-10-24]
-- [Non vérifié] Neon pourrait refuser un rôle LOGIN sans mot de passe : si une erreur
-- apparaît ici, NOTE le message exact (sans rien d'autre) et remplace LOGIN par NOLOGIN.


-- -----------------------------------------------------------------------------
-- Bloc 2 : réglages attachés aux rôles (ALTER ROLE … SET)
-- -----------------------------------------------------------------------------
-- Ces réglages s'appliquent automatiquement à chaque NOUVELLE connexion du rôle.
-- Ils ne s'appliquent PAS quand on « emprunte » le rôle avec SET ROLE (script 03) :
-- c'est pourquoi le script 03 les vérifie dans le catalogue (pg_roles).

ALTER ROLE raynox_app SET statement_timeout = '10s';
-- statement_timeout : une requête de l'API qui dure plus de 10 s est arrêtée,
-- au lieu de bloquer (L03 §5.2).

ALTER ROLE raynox_app SET idle_in_transaction_session_timeout = '30s';
-- Une transaction ouverte et oubliée plus de 30 s est fermée (évite les verrous bloqués).

ALTER ROLE raynox_owner    SET search_path = raynox_proto;
ALTER ROLE raynox_app      SET search_path = raynox_proto;
ALTER ROLE raynox_backup   SET search_path = raynox_proto;
ALTER ROLE raynox_readonly SET search_path = raynox_proto;
-- search_path : le schéma où PostgreSQL cherche les tables quand on ne précise pas
-- « schéma.table ». Pour le prototype : « raynox_proto » (créé au script 02).
-- Dans la vraie application, ce sera « raynox » (et « diag » pour raynox_readonly).
-- Fixé sur le rôle, et non dans la chaîne de connexion (L03 v3 §2.0, revue Architecte A-05).


-- -----------------------------------------------------------------------------
-- Bloc 3 : permettre au rôle de Neon d'« endosser » nos rôles, pour les tests
-- -----------------------------------------------------------------------------
-- Un rôle qui a l'attribut CREATEROLE reçoit automatiquement l'option ADMIN sur les rôles
-- qu'il crée [Vérifié : documentation PostgreSQL de createrole_self_grant, 2026-10-24].
-- Avec cette option, il peut s'accorder le droit de « SET ROLE » vers eux.
-- INHERIT FALSE : il n'hérite PAS de leurs droits en permanence ; il doit écrire
-- « SET ROLE raynox_app » pour agir comme raynox_app, ce qui rend chaque test explicite.

GRANT raynox_owner, raynox_app, raynox_readonly, raynox_backup
  TO CURRENT_USER                             -- CURRENT_USER = le rôle du SQL Editor (bloc 0)
  WITH INHERIT FALSE, SET TRUE;               -- endossable par SET ROLE, sans héritage automatique
-- [Non vérifié sur Neon] C'est justement l'une des choses que le prototype doit prouver.
-- Si cette ligne échoue, NOTE le message : les tests du script 03 devront se faire par une
-- vraie connexion avec mot de passe (voir README, partie B).


-- -----------------------------------------------------------------------------
-- Bloc 4 : donner à raynox_owner le droit de créer SON schéma et l'extension
-- -----------------------------------------------------------------------------
-- Créer un schéma ou une extension « trusted » (comme btree_gist) exige le droit CREATE
-- sur la base [Vérifié : https://www.postgresql.org/docs/current/btree-gist.html, 2026-10-24].
-- On ne connaît pas d'avance le nom de la base : le petit programme ci-dessous le lit
-- avec current_database() et construit l'instruction GRANT.

DO $$                                          -- « DO » : exécute un petit programme une seule fois
BEGIN
  EXECUTE format('GRANT CREATE ON DATABASE %I TO raynox_owner', current_database());
  -- format(... %I ...) insère le nom de la base entre guillemets de façon sûre.
END $$;


-- -----------------------------------------------------------------------------
-- Bloc 5 : contrôle final du script (lecture seule)
-- -----------------------------------------------------------------------------

SELECT rolname,                                 -- nom du rôle
       rolsuper       AS superutilisateur,      -- attendu : false
       rolcreaterole  AS cree_des_roles,        -- attendu : false
       rolcreatedb    AS cree_des_bases,        -- attendu : false
       rolbypassrls   AS contourne_rls,         -- attendu : false
       rolcanlogin    AS peut_se_connecter,     -- attendu : true (mais sans mot de passe)
       rolconnlimit   AS limite_connexions,     -- attendu : 3, 10, 3, 2
       rolconfig      AS reglages               -- attendu : search_path, et les délais pour raynox_app
FROM pg_roles
WHERE rolname LIKE 'raynox\_%'                  -- seulement nos rôles (« \_ » = vrai caractère « _ »)
ORDER BY rolname;
-- Attendu : 4 lignes (raynox_app, raynox_backup, raynox_owner, raynox_readonly).
