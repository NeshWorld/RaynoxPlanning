-- =============================================================================
-- RaynoxPlanning — table planning_week (the "envelope" of one department's planning for one ISO week)
-- Reference: docs/conception/L03-schema-relationnel.md §2.9, §2.18
--
-- Run ONCE, connected as `postgres` to `raynox_dev`, AFTER tables/01-store-department.sql.
-- draft_updated_by (FK -> app_user) is left out on purpose: app_user does not exist yet.
-- It will be added later with ALTER TABLE, when app_user is created (with Django).
-- =============================================================================

-- Guard: stop at once if the console is not on the right database.
DO $$
BEGIN
  IF current_database() <> 'raynox_dev' THEN
    RAISE EXCEPTION 'Mauvaise base : % (attendu : raynox_dev)', current_database();
  END IF;
END
$$;

-- All or nothing.
BEGIN;

-- Tables belong to raynox_owner.
SET LOCAL ROLE raynox_owner;

-- 1. planning_week: "Caisses, week of Monday 23 November 2026", L03 §2.9.
--    No "status" column: the status (draft / published) is deduced from the publications.
CREATE TABLE raynox.planning_week (
    id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    department_id uuid NOT NULL REFERENCES raynox.department (id),
    week_start date NOT NULL,
    draft_version integer NOT NULL DEFAULT 0,
    draft_updated_at timestamptz,
    last_save_key uuid,
    notes_version integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT planning_week_draft_version_positive CHECK (draft_version >= 0),
    CONSTRAINT planning_week_notes_version_positive CHECK (notes_version >= 0),
    CONSTRAINT planning_week_fk_target UNIQUE(id, department_id, week_start),
    CONSTRAINT planning_week_one_per_department_week UNIQUE(department_id, week_start),
    CONSTRAINT planning_week_start_monday CHECK (EXTRACT (ISODOW FROM week_start) = 1)
);

-- 2. API rights (L03 §2.18). No DELETE: a planning week is never removed.
GRANT SELECT, INSERT, UPDATE ON raynox.planning_week TO raynox_app;

COMMIT;
