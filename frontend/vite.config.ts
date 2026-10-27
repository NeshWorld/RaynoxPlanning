import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `envPrefix` n'est volontairement PAS modifié : seules les variables VITE_* arrivent
// dans le bundle, en clair (L06 §4.1). Aucun secret ne doit jamais en faire partie.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
});
