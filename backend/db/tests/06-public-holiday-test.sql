-- =============================================================================
-- RaynoxPlanning — test of the public_holiday table (tables/06)
-- Run on raynox_dev, AFTER tables/06-public-holiday.sql.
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
  v_store_a uuid;
  v_store_b uuid;
BEGIN
  -- Fake data: two stores.
  INSERT INTO raynox.store (name) VALUES ('Test store A') RETURNING id INTO v_store_a;
  INSERT INTO raynox.store (name) VALUES ('Test store B') RETURNING id INTO v_store_b;

  -- Test 1: a normal holiday.
  INSERT INTO raynox.public_holiday (store_id, holiday_date, label)
    VALUES (v_store_a, '2026-11-01', 'Toussaint');
  RAISE NOTICE 'Test 1 OK: holiday accepted';

  -- Test 2: the same date in ANOTHER store: allowed.
  INSERT INTO raynox.public_holiday (store_id, holiday_date, label)
    VALUES (v_store_b, '2026-11-01', 'Toussaint');
  RAISE NOTICE 'Test 2 OK: same date, other store accepted';

  -- Test 3: the same date AGAIN in store A, must be refused by the primary key.
  BEGIN
    INSERT INTO raynox.public_holiday (store_id, holiday_date, label)
      VALUES (v_store_a, '2026-11-01', 'Duplicate');
    RAISE NOTICE 'Test 3 FAILED: a duplicate date was accepted';
  EXCEPTION WHEN unique_violation THEN
    RAISE NOTICE 'Test 3 OK: duplicate refused (public_holiday_pkey)';
  END;

  -- Test 4: an empty label, must be refused by the CHECK.
  BEGIN
    INSERT INTO raynox.public_holiday (store_id, holiday_date, label)
      VALUES (v_store_a, '2026-11-11', '');
    RAISE NOTICE 'Test 4 FAILED: an empty label was accepted';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'Test 4 OK: empty label refused (public_holiday_label_length)';
  END;
END
$$;

-- Throw everything away: the fake data never stays.
ROLLBACK;
