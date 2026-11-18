-- =============================================================================
-- RaynoxPlanning — table department_assignment (temporary, dated move to another department)
-- Reference: docs/conception/L03-schema-relationnel.md §2.8, §2.18
--
-- Run ONCE, connected as `postgres` to `raynox_dev`, AFTER tables/02-employee.sql.
-- created_by (FK -> app_user) is left out on purpose: app_user does not exist yet.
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
-- btree_gist lives in the raynox schema (02-schemas.sql): make it visible for the EXCLUDE below.
SET LOCAL search_path = raynox;

-- 1. department_assignment: "from 2 to 15 November, Léa works in Boucherie", L03 §2.8.
CREATE TABLE raynox.department_assignment (
    id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    employee_id uuid NOT NULL REFERENCES raynox.employee (id),
    department_id uuid NOT NULL REFERENCES raynox.department (id),
    start_date date NOT NULL,
    end_date date NOT NULL, -- Last day included. Always set: an assignment always ends (D-011).
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT assignment_end_after_start CHECK (end_date >= start_date)
);

-- 2. Exclusion constraint: one temporary assignment at a time per employee.
--    Unlike a contract, an assignment ALWAYS has an end date (D-011).
ALTER TABLE raynox.department_assignment
  ADD CONSTRAINT assignment_no_overlap
  EXCLUDE USING gist (
    employee_id WITH =,
    daterange(start_date, end_date, '[]') WITH &&
  );

-- 3. API rights (L03 §2.18). DELETE allowed: an assignment entered by mistake can be removed (audited later).
GRANT SELECT, INSERT, UPDATE, DELETE ON raynox.department_assignment TO raynox_app;

COMMIT;
