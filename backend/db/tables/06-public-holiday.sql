-- =============================================================================
-- RaynoxPlanning — table public_holiday (public holidays of a store)
-- Reference: docs/conception/L03-schema-relationnel.md §2.12, §2.18
--
-- Run ONCE, connected as `postgres` to `raynox_dev`, AFTER tables/01-store-department.sql.
-- The list is entered by the SUPER_ADMIN (or loaded by a reviewed script):
-- Easter and the other movable holidays are NOT computed in the database.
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

-- 1. public_holiday: "1 November 2026, Toussaint", L03 §2.12.
--    No id column: the primary key is the PAIR (store, date).
--    A store cannot have the same date twice, two stores can share a date.
CREATE TABLE raynox.public_holiday (
    store_id uuid NOT NULL REFERENCES raynox.store (id),
    holiday_date date NOT NULL,
    label text NOT NULL,
    CONSTRAINT public_holiday_pkey PRIMARY KEY (store_id, holiday_date),
    CONSTRAINT public_holiday_label_length CHECK (char_length(label) BETWEEN 1 AND 60)
);

-- 2. API rights (L03 §2.18). Reference data: the SUPER_ADMIN can fix or remove a wrong date.
GRANT SELECT, INSERT, UPDATE, DELETE ON raynox.public_holiday TO raynox_app;

COMMIT;
