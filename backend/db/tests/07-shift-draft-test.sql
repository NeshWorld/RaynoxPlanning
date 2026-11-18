-- =============================================================================
-- RaynoxPlanning — test of the shift_draft table (tables/07)
-- Run on raynox_dev, AFTER tables/07-shift-draft.sql.
-- Creates FAKE data (D-021), runs 10 checks, then ROLLBACK: nothing is kept.
-- Read the result in the NOTICE lines: every test must say OK.
--
-- The overlap rule is DEFERRED (checked at COMMIT). This file ends with ROLLBACK,
-- so it forces the check earlier with SET CONSTRAINTS ... IMMEDIATE.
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
  v_store      uuid;
  v_checkout   uuid;
  v_butchery   uuid;
  v_lea        uuid;
  v_week_c23   uuid;  -- Checkout, week of Monday 23 November
  v_week_b23   uuid;  -- Butchery, same week
  v_week_c30   uuid;  -- Checkout, week of Monday 30 November
  v_morning    uuid;
  v_afternoon  uuid;
  v_range      tsrange;
BEGIN
  -- Fake data.
  INSERT INTO raynox.store (name) VALUES ('Test store') RETURNING id INTO v_store;
  INSERT INTO raynox.department (store_id, name, palette_color)
    VALUES (v_store, 'Checkout', 'blue') RETURNING id INTO v_checkout;
  INSERT INTO raynox.department (store_id, name, palette_color)
    VALUES (v_store, 'Butchery', 'green') RETURNING id INTO v_butchery;
  INSERT INTO raynox.employee (store_id, home_department_id, first_name, last_name)
    VALUES (v_store, v_checkout, 'Lea', 'Test') RETURNING id INTO v_lea;
  INSERT INTO raynox.planning_week (department_id, week_start)
    VALUES (v_checkout, '2026-11-23') RETURNING id INTO v_week_c23;
  INSERT INTO raynox.planning_week (department_id, week_start)
    VALUES (v_butchery, '2026-11-23') RETURNING id INTO v_week_b23;
  INSERT INTO raynox.planning_week (department_id, week_start)
    VALUES (v_checkout, '2026-11-30') RETURNING id INTO v_week_c30;

  -- Test 1: Monday 23, 07:00 -> 14:00, and the generated range is right.
  INSERT INTO raynox.shift_draft
    (planning_week_id, department_id, week_start, employee_id, work_date, start_time, end_time)
    VALUES (v_week_c23, v_checkout, '2026-11-23', v_lea, '2026-11-23', '07:00', '14:00')
    RETURNING id, local_range INTO v_morning, v_range;
  IF v_range = tsrange('2026-11-23 07:00', '2026-11-23 14:00', '[)') THEN
    RAISE NOTICE 'Test 1 OK: normal shift accepted, local_range = %', v_range;
  ELSE
    RAISE NOTICE 'Test 1 FAILED: unexpected local_range %', v_range;
  END IF;

  -- Test 2: night shift, Sunday 29 22:00 -> Monday 30 06:00.
  INSERT INTO raynox.shift_draft
    (planning_week_id, department_id, week_start, employee_id, work_date, start_time, end_time, ends_next_day)
    VALUES (v_week_c23, v_checkout, '2026-11-23', v_lea, '2026-11-29', '22:00', '06:00', true)
    RETURNING local_range INTO v_range;
  RAISE NOTICE 'Test 2 OK: night shift accepted, local_range = %', v_range;

  -- Test 3a: 14:00 -> 07:00 WITHOUT ends_next_day, must be refused.
  --          The generated local_range is computed BEFORE the CHECK: tsrange() itself fails
  --          (lower bound after upper bound), with a data_exception instead of check_violation.
  BEGIN
    INSERT INTO raynox.shift_draft
      (planning_week_id, department_id, week_start, employee_id, work_date, start_time, end_time)
      VALUES (v_week_c23, v_checkout, '2026-11-23', v_lea, '2026-11-24', '14:00', '07:00');
    RAISE NOTICE 'Test 3a FAILED: inverted hours accepted';
  EXCEPTION WHEN data_exception THEN
    RAISE NOTICE 'Test 3a OK: inverted hours refused (by tsrange, before the CHECK)';
  END;

  -- Test 3b: 07:00 -> 14:00 WITH ends_next_day = true (a 31-hour shift), must be refused.
  --          Here tsrange() works, so this case is the CHECK's job.
  BEGIN
    INSERT INTO raynox.shift_draft
      (planning_week_id, department_id, week_start, employee_id, work_date, start_time, end_time, ends_next_day)
      VALUES (v_week_c23, v_checkout, '2026-11-23', v_lea, '2026-11-24', '07:00', '14:00', true);
    RAISE NOTICE 'Test 3b FAILED: a 31-hour shift was accepted';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'Test 3b OK: 31-hour shift refused (shift_draft_hours_order)';
  END;

  -- Test 4: seconds in the time, must be refused.
  BEGIN
    INSERT INTO raynox.shift_draft
      (planning_week_id, department_id, week_start, employee_id, work_date, start_time, end_time)
      VALUES (v_week_c23, v_checkout, '2026-11-23', v_lea, '2026-11-24', '07:00:30', '14:00');
    RAISE NOTICE 'Test 4 FAILED: seconds accepted';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'Test 4 OK: seconds refused (shift_draft_whole_minutes)';
  END;

  -- Test 5: Tuesday 1 December inside the week of 23 November, must be refused.
  BEGIN
    INSERT INTO raynox.shift_draft
      (planning_week_id, department_id, week_start, employee_id, work_date, start_time, end_time)
      VALUES (v_week_c23, v_checkout, '2026-11-23', v_lea, '2026-12-01', '07:00', '14:00');
    RAISE NOTICE 'Test 5 FAILED: a day outside the week was accepted';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'Test 5 OK: day outside the week refused (shift_draft_inside_week)';
  END;

  -- Test 6: Checkout planning but Butchery department, must be refused by the 3-column FK.
  BEGIN
    INSERT INTO raynox.shift_draft
      (planning_week_id, department_id, week_start, employee_id, work_date, start_time, end_time)
      VALUES (v_week_c23, v_butchery, '2026-11-23', v_lea, '2026-11-24', '07:00', '14:00');
    RAISE NOTICE 'Test 6 FAILED: a shift with the wrong department was accepted';
  EXCEPTION WHEN foreign_key_violation THEN
    RAISE NOTICE 'Test 6 OK: wrong department refused (shift_draft_planning_week_fkey)';
  END;

  -- Test 7: Monday 23, 10:00 -> 16:00 in Checkout overlaps test 1, must be refused.
  BEGIN
    INSERT INTO raynox.shift_draft
      (planning_week_id, department_id, week_start, employee_id, work_date, start_time, end_time)
      VALUES (v_week_c23, v_checkout, '2026-11-23', v_lea, '2026-11-23', '10:00', '16:00');
    SET CONSTRAINTS raynox.draft_no_overlap_same_department IMMEDIATE;
    RAISE NOTICE 'Test 7 FAILED: overlapping shift accepted';
  EXCEPTION WHEN exclusion_violation THEN
    RAISE NOTICE 'Test 7 OK: overlap refused (draft_no_overlap_same_department)';
  END;
  SET CONSTRAINTS raynox.draft_no_overlap_same_department DEFERRED;

  -- Test 8: Monday 30 05:00 -> 09:00 (NEXT week) overlaps the night shift of test 2, must be refused.
  BEGIN
    INSERT INTO raynox.shift_draft
      (planning_week_id, department_id, week_start, employee_id, work_date, start_time, end_time)
      VALUES (v_week_c30, v_checkout, '2026-11-30', v_lea, '2026-11-30', '05:00', '09:00');
    SET CONSTRAINTS raynox.draft_no_overlap_same_department IMMEDIATE;
    RAISE NOTICE 'Test 8 FAILED: overlap across two weeks accepted';
  EXCEPTION WHEN exclusion_violation THEN
    RAISE NOTICE 'Test 8 OK: overlap across two weeks refused';
  END;
  SET CONSTRAINTS raynox.draft_no_overlap_same_department DEFERRED;

  -- Test 9: same hours as test 1 but in ANOTHER department: allowed (only an alert, L03 §4.3).
  INSERT INTO raynox.shift_draft
    (planning_week_id, department_id, week_start, employee_id, work_date, start_time, end_time)
    VALUES (v_week_b23, v_butchery, '2026-11-23', v_lea, '2026-11-23', '07:00', '14:00');
  SET CONSTRAINTS raynox.draft_no_overlap_same_department IMMEDIATE;
  SET CONSTRAINTS raynox.draft_no_overlap_same_department DEFERRED;
  RAISE NOTICE 'Test 9 OK: same hours in another department accepted';

  -- Test 10: swap 07:00-14:00 and 14:00-20:00 on Monday 23. Halfway, both are 14:00-20:00:
  --          the DEFERRED rule only judges the final state, so the swap succeeds.
  INSERT INTO raynox.shift_draft
    (planning_week_id, department_id, week_start, employee_id, work_date, start_time, end_time)
    VALUES (v_week_c23, v_checkout, '2026-11-23', v_lea, '2026-11-23', '14:00', '20:00')
    RETURNING id INTO v_afternoon;
  UPDATE raynox.shift_draft SET start_time = '14:00', end_time = '20:00' WHERE id = v_morning;
  UPDATE raynox.shift_draft SET start_time = '07:00', end_time = '14:00' WHERE id = v_afternoon;
  SET CONSTRAINTS raynox.draft_no_overlap_same_department IMMEDIATE;
  RAISE NOTICE 'Test 10 OK: swap accepted, touching shifts 07-14 and 14-20 do not overlap';
END
$$;

-- Throw everything away: the fake data never stays.
ROLLBACK;
