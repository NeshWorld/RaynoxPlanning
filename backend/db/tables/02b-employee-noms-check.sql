-- =============================================================================
-- RaynoxPlanning — correctif : donner un vrai nom aux deux CHECK de employee
--
-- À exécuter UNE fois sur une base où 02-employee.sql a été lancé AVANT le 2026-11-13 au soir
-- (les CHECK s'appelaient alors employee_check et employee_check1, noms choisis par PostgreSQL).
-- Une base neuve n'en a pas besoin : 02-employee.sql porte déjà les bons noms.
-- =============================================================================

DO $$
BEGIN
  IF current_database() <> 'raynox_dev' THEN
    RAISE EXCEPTION 'Mauvaise base : % (attendu : raynox_dev)', current_database();
  END IF;
END
$$;

BEGIN;
SET LOCAL ROLE raynox_owner;

ALTER TABLE raynox.employee RENAME CONSTRAINT employee_check  TO employee_inactive_has_date;
ALTER TABLE raynox.employee RENAME CONSTRAINT employee_check1 TO employee_anonymized_is_inactive;

COMMIT;
