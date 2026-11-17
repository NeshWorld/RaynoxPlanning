-- =============================================================================
-- RaynoxPlanning — explain the two multi-column CHECKs of employee, inside the database
-- Run ONCE on raynox_dev, AFTER 02b-employee-noms-check.sql (the constraints must have their new names).
-- Read the result in psql with: \d+ raynox.employee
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

-- Only the table owner may comment on its constraints.
SET LOCAL ROLE raynox_owner;

COMMENT ON CONSTRAINT employee_inactive_has_date On raynox.employee
  IS 'An employee deactivated shall have a deactivated date.';

COMMENT ON CONSTRAINT employee_anonymized_is_inactive ON raynox.employee
  IS 'An employee anonymized shall be deactivated.';

COMMIT;
