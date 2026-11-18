-- =============================================================================
-- RaynoxPlanning — test of the planning_week table (tables/05)
-- Run on raynox_dev, AFTER tables/05-planning-week.sql.
-- Creates FAKE data (D-021), runs 5 checks, then ROLLBACK: nothing is kept.
-- Read the result in the NOTICE lines: every test must say OK.
-- =============================================================================

-- Guard: stop at once if the console is not on the right database.
DO $$
BEGIN
  IF current_database() <> 'raynox_dev' THEN
    RAISE EXCEPTION 'Mauvaise base : % (attendu : raynox_dev)', current_database();
  END IF;
END
$$;

BEGIN;

DO $$
DECLARE
  v_store     uuid;
  v_checkout  uuid;
  v_butchery  uuid;
BEGIN
  -- Fake data: one store, two departments.
  INSERT INTO raynox.store (name) VALUES ('Test store')
    RETURNING id INTO v_store;
  INSERT INTO raynox.department (store_id, name, palette_color) VALUES (v_store, 'Checkout', 'blue')
    RETURNING id INTO v_checkout;
  INSERT INTO raynox.department (store_id, name, palette_color) VALUES (v_store, 'Butchery', 'green')
    RETURNING id INTO v_butchery;

  -- Test 1: Checkout, week of Monday 23 November 2026.
  INSERT INTO raynox.planning_week (department_id, week_start) VALUES (v_checkout, '2026-11-23');
  RAISE NOTICE 'Test 1 OK: Monday accepted';

  -- Test 2: same week, ANOTHER department: allowed.
  INSERT INTO raynox.planning_week (department_id, week_start) VALUES (v_butchery, '2026-11-23');
  RAISE NOTICE 'Test 2 OK: same week, other department accepted';

  -- Test 3: a Wednesday, must be refused by the Monday CHECK.
  BEGIN
    INSERT INTO raynox.planning_week (department_id, week_start) VALUES (v_checkout, '2026-11-25');
    RAISE NOTICE 'Test 3 FAILED: a Wednesday was accepted';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'Test 3 OK: Wednesday refused (planning_week_starts_monday)';
  END;

  -- Test 4: Checkout, 23 November AGAIN, must be refused by the UNIQUE.
  BEGIN
    INSERT INTO raynox.planning_week (department_id, week_start) VALUES (v_checkout, '2026-11-23');
    RAISE NOTICE 'Test 4 FAILED: a second Checkout planning for the same week was accepted';
  EXCEPTION WHEN unique_violation THEN
    RAISE NOTICE 'Test 4 OK: duplicate refused (planning_week_one_per_department_week)';
  END;

  -- Test 5: a negative version, must be refused.
  BEGIN
    INSERT INTO raynox.planning_week (department_id, week_start, draft_version)
      VALUES (v_checkout, '2026-11-30', -1);
    RAISE NOTICE 'Test 5 FAILED: a negative version was accepted';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'Test 5 OK: negative version refused (planning_week_draft_version_positive)';
  END;
END
$$;

-- Throw everything away: the fake data never stays.
ROLLBACK;
