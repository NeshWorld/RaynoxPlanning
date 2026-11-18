-- =============================================================================
-- RaynoxPlanning — table shift_draft (the shifts of a planning being prepared, NEVER read for an employee)
-- Reference: docs/conception/L03-schema-relationnel.md §2.10.2, §2.18, §3, §4
--
-- Run ONCE, connected as `postgres` to `raynox_dev`, AFTER tables/05-planning-week.sql.
-- updated_by (FK -> app_user) is left out on purpose: app_user does not exist yet.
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

-- 1. shift_draft: "Lea, Monday 23 November, 07:00 -> 14:00, Checkout", L03 §2.10.2.
CREATE TABLE raynox.shift_draft (
    id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    planning_week_id uuid NOT NULL,
    department_id uuid NOT NULL,
    week_start date NOT NULL,
    employee_id uuid NOT NULL REFERENCES raynox.employee (id),
    work_date date NOT NULL, -- Day of starting schedule
    start_time time NOT NULL,
    end_time time NOT NULL,
    ends_next_day boolean NOT NULL DEFAULT False,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT shift_draft_inside_week CHECK (work_date BETWEEN week_start and week_start + 6)
);

-- 2. Generated column: the shift as one local time range, computed by the database.
--    Example: Sunday 22:00 -> Monday 06:00 gives [Sunday 22:00, Monday 06:00).
--    '[)' = start included, end excluded: 07:00-10:00 and 10:00-14:00 only touch, they do not overlap.
ALTER TABLE raynox.shift_draft
  ADD COLUMN local_range tsrange NOT NULL
  GENERATED ALWAYS AS (
    tsrange(work_date + start_time, (work_date + ends_next_day::int) + end_time, '[)')
  ) STORED;

-- 3. Hours: more than 0 minute, less than 24 h, and ends_next_day consistent with the hours.
ALTER TABLE raynox.shift_draft
  ADD CONSTRAINT shift_draft_hours_order CHECK (
       (NOT ends_next_day AND end_time > start_time)
    OR (ends_next_day AND end_time < start_time)
  ),
  ADD CONSTRAINT shift_draft_whole_minutes CHECK (
    EXTRACT(SECOND FROM start_time) = 0 AND EXTRACT(SECOND FROM end_time) = 0
  );

-- 4. Composite foreign key: the shift's department and week MUST be those of its planning.
--    It targets planning_week_fk_target (05-planning-week.sql).
ALTER TABLE raynox.shift_draft
  ADD CONSTRAINT shift_draft_planning_week_fkey
  FOREIGN KEY (planning_week_id, department_id, week_start)
  REFERENCES raynox.planning_week (id, department_id, week_start);

-- 5. No overlap for one employee inside one department, even across two weeks.
--    DEFERRABLE INITIALLY DEFERRED: checked at COMMIT, so a batch that swaps two shifts does not fail halfway.
ALTER TABLE raynox.shift_draft
  ADD CONSTRAINT draft_no_overlap_same_department
  EXCLUDE USING gist (
    department_id WITH =,
    employee_id   WITH =,
    local_range   WITH &&
  ) DEFERRABLE INITIALLY DEFERRED;

-- 6. Indexes for the frequent searches (L03 §2.10.2).
CREATE INDEX shift_draft_employee_date ON raynox.shift_draft (employee_id, work_date);
CREATE INDEX shift_draft_planning_week ON raynox.shift_draft (planning_week_id);

-- 7. API rights (L03 §2.18). DELETE allowed: the draft is a working copy.
GRANT SELECT, INSERT, UPDATE, DELETE ON raynox.shift_draft TO raynox_app;

COMMIT;