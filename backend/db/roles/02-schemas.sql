-- =============================================================================
-- RaynoxPlanning — amorçage LOCAL, partie 2 : schémas, extension, droits par défaut
-- Référence : docs/conception/L03-schema-relationnel.md §5.2
--
-- À exécuter UNE fois, connecté en `postgres` à la base `raynox_dev`
-- (et non plus à `postgres` : vérifie en haut à droite de la console DataGrip).
-- =============================================================================

-- Garde-fou : s'arrête net si la console n'est pas sur la bonne base.
DO $$
BEGIN
  IF current_database() <> 'raynox_dev' THEN
    RAISE EXCEPTION 'Mauvaise base : % (attendu : raynox_dev)', current_database();
  END IF;
END
$$;

-- 1. Personne n'utilise le schéma public.
REVOKE ALL ON SCHEMA public FROM PUBLIC;

-- 2. Les schémas du projet, propriété de raynox_owner (celui qui fera les migrations).
CREATE SCHEMA raynox AUTHORIZATION raynox_owner;
CREATE SCHEMA diag   AUTHORIZATION raynox_owner;
REVOKE ALL ON SCHEMA raynox, diag FROM PUBLIC;
GRANT USAGE ON SCHEMA raynox TO raynox_app, raynox_backup;
GRANT USAGE ON SCHEMA diag   TO raynox_readonly, raynox_backup;

-- 3. Extension nécessaire aux contraintes d'exclusion (deux créneaux qui se chevauchent).
CREATE EXTENSION IF NOT EXISTS btree_gist SCHEMA raynox;

-- 4. Sauvegarde : lecture de tout ce que raynox_owner créera à l'avenir.
--    Volontairement AUCUN droit par défaut pour raynox_app : ses droits seront accordés
--    table par table dans chaque migration (L03 §5.2).
ALTER DEFAULT PRIVILEGES FOR ROLE raynox_owner IN SCHEMA raynox, diag
  GRANT SELECT ON TABLES TO raynox_backup;
ALTER DEFAULT PRIVILEGES FOR ROLE raynox_owner IN SCHEMA raynox
  GRANT SELECT ON SEQUENCES TO raynox_backup;
