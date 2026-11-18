-- =============================================================================
-- RaynoxPlanning — test of the department_assignment table (tables/04)
-- Run on raynox_dev, AFTER tables/04-department-assignment.sql.
-- Creates FAKE data (D-021), runs 4 checks, then ROLLBACK: nothing is kept.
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
  v_butchery  uuid;
  v_produce   uuid;
  v_lea       uuid;
BEGIN
  -- 1. Fake data: one store, two departments, one employee (home department: produce).
  INSERT INTO raynox.store (name) VALUES ('Test store')
    RETURNING id INTO v_store;
  INSERT INTO raynox.department (store_id, name, palette_color) VALUES (v_store, 'Butchery', 'blue')
    RETURNING id INTO v_butchery;
  INSERT INTO raynox.department (store_id, name, palette_color) VALUES (v_store, 'Produce', 'green')
    RETURNING id INTO v_produce;
  INSERT INTO raynox.employee (store_id, home_department_id, first_name, last_name)
    VALUES (v_store, v_produce, 'Lea', 'Test')
    RETURNING id INTO v_lea;

  -- Test 1: a normal assignment, 2 to 15 November.
  INSERT INTO raynox.department_assignment (employee_id, department_id, start_date, end_date)
    VALUES (v_lea, v_butchery, '2026-11-02', '2026-11-15');
  RAISE NOTICE 'Test 1 OK: normal assignment accepted';

  -- Test 2: a one-day assignment (start = end), after the first one.
  INSERT INTO raynox.department_assignment (employee_id, department_id, start_date, end_date)
    VALUES (v_lea, v_butchery, '2026-11-20', '2026-11-20');
  RAISE NOTICE 'Test 2 OK: one-day assignment accepted';

  -- Test 3: end before start, must be refused by the CHECK.
  BEGIN
    INSERT INTO raynox.department_assignment (employee_id, department_id, start_date, end_date)
      VALUES (v_lea, v_butchery, '2026-12-15', '2026-12-02');
    RAISE NOTICE 'Test 3 FAILED: end before start was accepted';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'Test 3 OK: end before start refused (assignment_end_after_start)';
  END;

  -- Test 4: 10 to 20 November overlaps test 1, must be refused by the exclusion.
  BEGIN
    INSERT INTO raynox.department_assignment (employee_id, department_id, start_date, end_date)
      VALUES (v_lea, v_butchery, '2026-11-10', '2026-11-20');
    RAISE NOTICE 'Test 4 FAILED: overlapping assignment was accepted';
  EXCEPTION WHEN exclusion_violation THEN
    RAISE NOTICE 'Test 4 OK: overlapping assignment refused (assignment_no_overlap)';
  END;
END
$$;

-- Throw everything away: the fake data never stays.
ROLLBACK;
