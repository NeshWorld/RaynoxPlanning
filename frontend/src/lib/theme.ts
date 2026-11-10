import { useEffect, useState } from 'react';

// Thème clair / sombre. Sans choix enregistré, on suit le système (prefers-color-scheme).
// Le choix est une simple préférence d'affichage de CE navigateur : localStorage suffit,
// et tout est protégé par try/catch (navigation privée, stockage bloqué).

export type Theme = 'light' | 'dark';
const KEY = 'raynox-theme';
const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)');

function savedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

/** Pose le choix enregistré sur <html> au démarrage, avant le premier rendu. */
export function applySavedTheme() {
  const saved = savedTheme();
  if (saved) document.documentElement.dataset.theme = saved;
}

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => savedTheme() ?? (systemDark().matches ? 'dark' : 'light'));

  // Sans choix enregistré, le bouton suit un changement de thème du système.
  useEffect(() => {
    const media = systemDark();
    const onChange = () => { if (!savedTheme()) setTheme(media.matches ? 'dark' : 'light'); };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // stockage indisponible : le choix vaut pour cette visite seulement
    }
    setTheme(next);
  };

  return [theme, toggle];
}
