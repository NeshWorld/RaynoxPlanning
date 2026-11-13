-- =============================================================================
-- RaynoxPlanning — tables du socle : store (magasin) et department (rayon)
-- Référence : docs/conception/L03-schema-relationnel.md §2.0, §2.1, §2.2, §2.18
--
-- À exécuter UNE fois, connecté en `postgres` à la base `raynox_dev`.
-- Plus tard, ce SQL deviendra une migration Django (RunSQL ou modèles équivalents).
-- =============================================================================

-- Garde-fou : s'arrête net si la console n'est pas sur la bonne base.
DO $$
BEGIN
  IF current_database() <> 'raynox_dev' THEN
    RAISE EXCEPTION 'Mauvaise base : % (attendu : raynox_dev)', current_database();
  END IF;
END
$$;

-- Tout ou rien : si une instruction échoue, aucune table n'est créée.
BEGIN;

-- On agit EN TANT QUE raynox_owner, pour que les tables lui appartiennent
-- (et que les droits par défaut de 02-schemas.sql s'appliquent à raynox_backup).
-- SET LOCAL : l'effet s'arrête tout seul à la fin de la transaction.
SET LOCAL ROLE raynox_owner;

-- 1. store : le magasin (une seule ligne pour l'instant), L03 §2.1.
    CREATE TABLE raynox.store (
        id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
        name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
        time_zone text NOT NULL DEFAULT 'Europe/Paris' CHECK (time_zone = 'Europe/Paris'),
        created_at timestamptz NOT NULL DEFAULT now()
    );

-- 2. department : un rayon du magasin, avec sa couleur, L03 §2.2.
    CREATE TABLE raynox.department (
        id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
        store_id uuid NOT NULL REFERENCES raynox.store (id),
        name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
        palette_color text NOT NULL CHECK (palette_color ~ '^[a-z][a-z0-9-]{1,30}$')
                                    CHECK (palette_color NOT IN ('amber', 'orange', 'red')),
        sort_order smallint NOT NULL DEFAULT 0,
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
    );

-- 3. Contraintes de department qui portent sur plusieurs colonnes.
ALTER TABLE raynox.department
  ADD CONSTRAINT department_name_unique UNIQUE (store_id, name);
CREATE UNIQUE INDEX department_color_unique_active
  ON raynox.department (store_id, palette_color) WHERE is_active;

-- 4. Droits de l'API, table par table (L03 §2.18). Aucun DELETE : on désactive un rayon.
GRANT SELECT                 ON raynox.store      TO raynox_app;
GRANT SELECT, INSERT, UPDATE ON raynox.department TO raynox_app;

COMMIT;
