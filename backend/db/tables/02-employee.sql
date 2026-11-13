-- =============================================================================
-- RaynoxPlanning — table employee (salarié)
-- Référence : docs/conception/L03-schema-relationnel.md §2.0, §2.3, §2.18
--
-- À exécuter UNE fois, connecté en `postgres` à la base `raynox_dev`,
-- APRÈS tables/01-store-department.sql (employee pointe vers store et department).
-- =============================================================================

-- Garde-fou : s'arrête net si la console n'est pas sur la bonne base.
DO $$
BEGIN
  IF current_database() <> 'raynox_dev' THEN
    RAISE EXCEPTION 'Mauvaise base : % (attendu : raynox_dev)', current_database();
  END IF;
END
$$;

-- Tout ou rien.
BEGIN;

-- Les tables appartiennent à raynox_owner.
SET LOCAL ROLE raynox_owner;

-- 1. employee : une personne planifiée (elle peut ne pas avoir de compte), L03 §2.3.
    CREATE TABLE raynox.employee (
        id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
        store_id uuid NOT NULL REFERENCES raynox.store (id),
        home_department_id uuid NOT NULL REFERENCES raynox.department (id), -- Rayon habituel
        first_name text NOT NULL CHECK (char_length(first_name) BETWEEN 1 AND 60),
        last_name text NOT NULL CHECK (char_length(last_name) BETWEEN 1 AND 60),
        is_active boolean NOT NULL DEFAULT true,
        deactivated_at timestamptz,
        anonymized_at timestamptz,                                          -- Rempli par l'anonymisation
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT employee_inactive_has_date  CHECK (is_active OR deactivated_at IS NOT NULL),
        CONSTRAINT employee_anonymized_is_inactive CHECK (anonymized_at IS NULL OR NOT is_active)
    );

-- 2. Index : retrouver vite les salariés actifs d'un rayon.
CREATE INDEX employee_home_department_active
  ON raynox.employee (home_department_id) WHERE is_active;

-- 3. Droits de l'API (L03 §2.18). Aucun DELETE : on désactive, puis on anonymise.
GRANT SELECT, INSERT, UPDATE ON raynox.employee TO raynox_app;

COMMIT;
