/// <reference types="vite/client" />

// Variables PUBLIQUES (intégrées au bundle, lisibles par tous) : jamais de secret ici.
interface ImportMetaEnv {
  readonly VITE_APP_ENV?: 'local' | 'staging' | 'production';
  readonly VITE_API_MODE?: 'mock' | 'http';
  /** 'memory' : aperçu hébergé (artefact), sans adresses propres. Par défaut : vraies adresses. */
  readonly VITE_ROUTER?: 'memory';
  /** Aperçu « exercice directeur » : autre équipe, planning vide (api/mock/data-exercice.ts). */
  readonly VITE_EQUIPE?: 'exercice';
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
