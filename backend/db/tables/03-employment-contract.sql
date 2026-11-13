-- =============================================================================
-- RaynoxPlanning — table employment_contract (contrat : heures par semaine)
-- Référence : docs/conception/L03-schema-relationnel.md §2.7, §2.18
--
-- À exécuter UNE fois, connecté en `postgres` à la base `raynox_dev`,
-- APRÈS tables/02-employee.sql (un contrat pointe vers un salarié).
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
-- L'extension btree_gist est rangée dans le schéma raynox (02-schemas.sql) : on la rend visible.
SET LOCAL search_path = raynox;

-- 1. employment_contract : le volume horaire d'un salarié, avec ses dates de validité, L03 §2.7.
--    Un changement de contrat = on FERME l'ancien (valid_to) et on OUVRE un nouveau.
    CREATE TABLE raynox.employment_contract (
        id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
        employee_id uuid NOT NULL REFERENCES raynox.employee (id),
        weekly_minutes integer NOT NULL CHECK (weekly_minutes BETWEEN 60 AND 2880),
        valid_from date NOT NULL,
        valid_to date, -- Dernier jour inclus (comment ça se passse dans les fais ?)
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT contract_end_after_start CHECK (valid_to IS NULL OR valid_to >= valid_from)
    );

-- 2. Contrainte d'exclusion : un salarié ne peut pas avoir deux contrats valides le même jour.
--    Lecture : « refuser deux lignes où employee_id est égal ET où les périodes se chevauchent ».
--    daterange(début, fin, '[]') : plage de jours, bornes incluses ; fin NULL = sans fin.
ALTER TABLE raynox.employment_contract
  ADD CONSTRAINT contract_no_overlap
  EXCLUDE USING gist (
    employee_id WITH =,
    daterange(valid_from, valid_to, '[]') WITH &&
  );

-- 3. Droits de l'API (L03 §2.18). Pas de DELETE : un contrat se ferme, il ne s'efface pas.
GRANT SELECT, INSERT, UPDATE ON raynox.employment_contract TO raynox_app;

COMMIT;

ROLLBACK;