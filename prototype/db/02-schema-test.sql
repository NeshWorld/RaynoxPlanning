-- =============================================================================
-- RaynoxPlanning — Prototype phase 0 — Script 02 : un schéma de test minuscule
-- -----------------------------------------------------------------------------
-- Auteur : Agent 4 (BDD), 2026-10-24. Référence : L03 v3 §2.10.2, §2.16, §5.2.
-- Prérequis : le script 01 s'est exécuté sans erreur.
-- Où : même projet Neon, même SQL Editor. Données 100 % inventées.
--
-- Ce que ce script crée (tout est supprimé par le script 04) :
--   - le schéma « raynox_proto » (un « dossier » de tables), propriété de raynox_owner ;
--   - l'extension btree_gist (nécessaire aux contraintes d'exclusion) ;
--   - « proto_shift » : des créneaux, avec la contrainte « pas de chevauchement dans
--     un même rayon » de L03 v3 ;
--   - « proto_audit » : un journal en ajout seul (comme audit_event) ;
--   - « v_proto_counts » : une vue de diagnostic sans donnée personnelle ;
--   - les GRANT (droits) de chaque rôle, comme dans L03.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- Bloc 1 : agir en tant que raynox_owner
-- -----------------------------------------------------------------------------
SET ROLE raynox_owner;
-- SET ROLE : à partir d'ici, la session agit avec les droits de raynox_owner
-- (et seulement ceux-là). Ainsi, tout ce qu'on crée lui appartient, comme dans
-- la vraie application où raynox_owner applique les migrations.

SELECT current_user;                        -- attendu : raynox_owner


-- -----------------------------------------------------------------------------
-- Bloc 2 : le schéma
-- -----------------------------------------------------------------------------
CREATE SCHEMA raynox_proto;                 -- crée le schéma ; son propriétaire est raynox_owner
REVOKE ALL ON SCHEMA raynox_proto FROM PUBLIC;
-- PUBLIC = « tout le monde ». On retire tout droit par défaut sur ce schéma.
GRANT USAGE ON SCHEMA raynox_proto TO raynox_app, raynox_readonly, raynox_backup;
-- USAGE : le droit d'« entrer » dans le schéma (voir ce qu'il contient).
-- Ce n'est PAS le droit d'y créer des tables (ce serait CREATE, qu'on ne donne pas).


-- -----------------------------------------------------------------------------
-- Bloc 3 : l'extension btree_gist
-- -----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS btree_gist SCHEMA raynox_proto;
-- btree_gist permet de mélanger « égalité » (même salarié) et « chevauchement »
-- (plages horaires) dans une seule contrainte. Neon la propose pour PostgreSQL 14 à 18
-- [Vérifié : https://neon.com/docs/extensions/pg-extensions, 2026-10-22].
-- C'est une extension « trusted » : un non-superutilisateur qui a CREATE sur la base
-- peut l'installer [Vérifié : documentation PostgreSQL btree_gist, 2026-10-24].
-- [Non vérifié sur Neon] Si cette ligne échoue (permission refusée) : NOTE le message,
-- puis fais « RESET ROLE; », exécute la même ligne avec le rôle de Neon, refais
-- « SET ROLE raynox_owner; » et continue. C'est un résultat du prototype à consigner.


-- -----------------------------------------------------------------------------
-- Bloc 4 : la table des créneaux (version réduite de shift_draft, L03 v3 §2.10.2)
-- -----------------------------------------------------------------------------
CREATE TABLE raynox_proto.proto_shift (
  id             uuid    PRIMARY KEY DEFAULT gen_random_uuid(),  -- identifiant unique automatique
  department_id  uuid    NOT NULL,      -- le rayon (ici, une valeur inventée, sans table rayon)
  employee_id    uuid    NOT NULL,      -- le salarié (idem)
  work_date      date    NOT NULL,      -- jour de DÉBUT du créneau, heure locale
  start_time     time    NOT NULL,      -- heure locale de début
  end_time       time    NOT NULL,      -- heure locale de fin
  ends_next_day  boolean NOT NULL DEFAULT false,  -- vrai si le créneau finit le lendemain
  local_range    tsrange GENERATED ALWAYS AS (
                   tsrange(work_date + start_time,
                           (work_date + ends_next_day::int) + end_time,
                           '[)')
                 ) STORED,
  -- local_range : colonne CALCULÉE par la base (on ne l'écrit jamais).
  -- date + heure = date-heure ; date + 1 = lendemain ; '[)' = début inclus, fin exclue.
  -- Le prototype vérifie ici l'hypothèse de L03 §3.5 : ces opérations sont acceptées
  -- dans une colonne générée (elles doivent être « IMMUTABLE »).

  CONSTRAINT proto_shift_times_ok CHECK (
       (NOT ends_next_day AND end_time > start_time)
    OR (ends_next_day AND end_time < start_time)
  ),
  -- CHECK : règle vérifiée à chaque écriture. Ici : la fin est après le début,
  -- ou bien le créneau passe minuit et « ends_next_day » le dit.

  CONSTRAINT proto_shift_no_overlap EXCLUDE USING gist (
    department_id WITH =,                 -- même rayon...
    employee_id   WITH =,                 -- ...même salarié...
    local_range   WITH &&                 -- ...et des plages qui se chevauchent : REFUSÉ
  ) DEFERRABLE INITIALLY DEFERRED
  -- Contrainte d'exclusion (L03 v3 §2.10.2). « DEFERRABLE INITIALLY DEFERRED » :
  -- vérifiée à la fin de la transaction (COMMIT), et non ligne par ligne.
);


-- -----------------------------------------------------------------------------
-- Bloc 5 : un journal en ajout seul (version réduite d'audit_event, L03 §2.16)
-- -----------------------------------------------------------------------------
CREATE TABLE raynox_proto.proto_audit (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,  -- compteur automatique 1, 2, 3…
  occurred_at timestamptz NOT NULL DEFAULT now(),                    -- quand (instant précis)
  event_type  text        NOT NULL CHECK (event_type ~ '^[A-Z][A-Z0-9_.]{2,60}$')
  -- « ~ » : correspond à un motif. Ici : des majuscules, chiffres, « _ » et « . », comme PROTO.TEST.
);


-- -----------------------------------------------------------------------------
-- Bloc 6 : une vue de diagnostic (comptages seulement)
-- -----------------------------------------------------------------------------
CREATE VIEW raynox_proto.v_proto_counts AS
SELECT (SELECT count(*) FROM raynox_proto.proto_shift) AS nb_creneaux,
       (SELECT count(*) FROM raynox_proto.proto_audit) AS nb_evenements;
-- Une vue s'exécute avec les droits de son PROPRIÉTAIRE (raynox_owner) :
-- raynox_readonly pourra la lire sans avoir accès aux tables elles-mêmes.


-- -----------------------------------------------------------------------------
-- Bloc 7 : les droits (GRANT), selon L03 v3 §5.2 et §2.18
-- -----------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON raynox_proto.proto_shift TO raynox_app;
-- Créneaux : l'API lit, ajoute, modifie, supprime (comme shift_draft).

GRANT SELECT, INSERT ON raynox_proto.proto_audit TO raynox_app;
-- Journal : l'API lit et AJOUTE seulement. Ni UPDATE ni DELETE : c'est « l'ajout seul ».

GRANT USAGE ON SEQUENCE raynox_proto.proto_audit_id_seq TO raynox_app;
-- La colonne « id » utilise un compteur interne (une « séquence ») ;
-- sans ce droit, l'API ne pourrait pas insérer de ligne.

GRANT SELECT ON raynox_proto.proto_shift, raynox_proto.proto_audit TO raynox_backup;
GRANT SELECT ON SEQUENCE raynox_proto.proto_audit_id_seq TO raynox_backup;
-- Sauvegarde : lecture de tout, aucune écriture.

GRANT SELECT ON raynox_proto.v_proto_counts TO raynox_readonly;
-- Consultation : la vue seulement, aucune table.


-- -----------------------------------------------------------------------------
-- Bloc 8 : revenir au rôle de départ
-- -----------------------------------------------------------------------------
RESET ROLE;                                 -- la session reprend le rôle du SQL Editor
SELECT current_user;                        -- attendu : le rôle de Neon (par exemple neondb_owner)
