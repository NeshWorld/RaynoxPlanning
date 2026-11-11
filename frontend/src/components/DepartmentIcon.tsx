import type { ReactElement } from 'react';
import type { DepartmentIconName } from '../api';

// Icônes des rayons, dessinées pour le projet (maquette : docs/conception/maquettes/icones-rayons.html).
// Trait de 1,7 en currentColor : l'icône prend la couleur du rayon et suit le thème clair / sombre.
// Liste FERMÉE, comme la palette de couleurs (L08 §7) : le serveur n'envoie qu'un identifiant.

const DRAWINGS: Record<DepartmentIconName, ReactElement> = {
  coins: (
    <>
      <ellipse cx="8.5" cy="6.5" rx="5.5" ry="2.2" />
      <path d="M3 6.5v7c0 1.2 2.5 2.2 5.5 2.2M3 10c0 1.2 2.5 2.2 5.5 2.2M14 6.5v3" />
      <circle cx="15.5" cy="15.5" r="5.5" />
      <circle cx="15.5" cy="15.5" r="2.6" />
    </>
  ),
  banana: (
    <path d="M4 10.5c1 8 13 10.5 16-1.5l-.3-2.5C17.5 12.5 12.5 14.5 7.5 12.5 6 12 5 11.3 4 10.5ZM19.7 6.5l.8-2.7M8 14.6c3 1.4 7 1.2 10-1.6M4 10.5l-.8 1" />
  ),
  cow: (
    <>
      <path d="M8 5.5C6.8 4.4 6.6 3 7.2 1.8M16 5.5c1.2-1.1 1.4-2.5.8-3.7M6.5 8.3 2.8 7.6l2.3 2.7M17.5 8.3l3.7-.7-2.3 2.7" />
      <path d="M8 5.5h8c1.1 0 2 .9 2 2v4.3L16.3 14.6H7.7L6 11.8V7.5c0-1.1.9-2 2-2Z" />
      <ellipse cx="12" cy="17.6" rx="4.6" ry="3.1" />
      <g className="dept-icon-fill">
        <circle cx="10.2" cy="17.6" r=".7" /><circle cx="13.8" cy="17.6" r=".7" />
        <circle cx="9.6" cy="9.8" r=".85" /><circle cx="14.4" cy="9.8" r=".85" />
      </g>
    </>
  ),
  cheese: (
    <>
      <path d="M20 8A8 3.5 0 1 0 12 11.5V8h8M4 8v6c0 1.9 3.6 3.5 8 3.5M12 8v9.5M12 14h8V8" />
      <g className="dept-icon-fill">
        <circle cx="16.2" cy="11" r=".9" /><circle cx="14" cy="12.6" r=".6" /><circle cx="7.5" cy="14" r=".8" />
      </g>
    </>
  ),
  // Frais : pot de yaourt à l'opercule entrouvert, avec une goutte de lait (dessin maison, en attendant
  // l'icône Flaticon 8081902 du lot complet, L11 F-9).
  fresh: (
    <>
      <rect x="4.5" y="4.2" width="15" height="2.8" rx="1" />
      <path d="M17.5 4.2c1.3-.6 2.1-1.6 2.4-2.8M5.5 7l2 13.2c.1.8.8 1.3 1.6 1.3h5.8c.8 0 1.5-.5 1.6-1.3l2-13.2M6.2 11.5h11.6M6.8 16h10.4" />
      <path d="M12 12.6c-.8 1-1.2 1.6-1.2 2.1a1.2 1.2 0 0 0 2.4 0c0-.5-.4-1.1-1.2-2.1Z" />
    </>
  ),
  shrimp: (
    <>
      <path d="M16 4.5C9.5 4.5 5 8.5 5 13.5c0 3.2 2.2 5.6 5 6.3M16 9c-3.5 0-6 2.2-6 5 0 1.5.7 2.6 1.8 3.3M16 4.5a2.25 2.25 0 0 1 0 4.5" />
      <path d="M10 19.8 8 22M10.9 18.6l-.4 3.2M11.8 17.3l1.6 2.9M8.4 9.2l3.1 2.5M6.2 13l4 .6M7.3 16.8l3.2-1.5" />
      <path d="M18.2 5.6c1.6-.6 2.6-2 2.6-3.6M18.2 7.6c1.9.5 3 .1 3.7-.9" />
      <circle className="dept-icon-fill" cx="16.4" cy="6.6" r=".85" />
    </>
  ),
  croissant: (
    <path d="M12 6c-2 0-3.5 1.6-3.5 4.2 0 2.6 1.5 6 3.5 6s3.5-3.4 3.5-6C15.5 7.6 14 6 12 6ZM8.6 8C6 8.3 4.5 10.1 4 12.6c1 1 2.6 1.8 5.4 2M15.4 8c2.6.3 4.1 2.1 4.6 4.6-1 1-2.6 1.8-5.4 2M4 12.6c-.8 1-.9 2.5-.3 3.5 1.2 0 2.6-.5 3.6-1.6M20 12.6c.8 1 .9 2.5.3 3.5-1.2 0-2.6-.5-3.6-1.6" />
  ),
  coffee: (
    <g transform="rotate(35 12 12)">
      <ellipse cx="12" cy="12" rx="6" ry="8.5" />
      <path d="M12 3.5c-2 3 2 5.5 0 8.5s2 5.5 0 8.5" />
    </g>
  ),
  bottle: (
    <>
      <rect x="10" y="2.2" width="4" height="2.8" rx=".6" />
      <path d="M10 5l-.6 2C8 8 7.5 9.4 7.5 11v9c0 .9.7 1.6 1.6 1.6h5.8c.9 0 1.6-.7 1.6-1.6v-9c0-1.6-.5-3-1.9-4L14 5M7.5 13.2h9M7.5 17.5h9M11.2 14.8c.5.5 1.1.5 1.6 0" />
    </>
  ),
  book: (
    <path d="M3 5.5c3-1 6-1 9 1 3-2 6-2 9-1v13c-3-1-6-1-9 1-3-2-6-2-9-1ZM12 6.5v13M5.5 9c1.7-.3 3.2-.1 4.5.5M5.5 12c1.7-.3 3.2-.1 4.5.5M14 9.5c1.3-.6 2.8-.8 4.5-.5" />
  ),
  // DPH : flacon de savon à pompe et sa goutte (en attendant l'icône Flaticon choisie).
  soap: (
    <path d="M8 10.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-7.5a2 2 0 0 1 2-2ZM10 10.5V7.5h3v3M8.5 4.5h7M11.5 4.5v3M15.5 4.5H17M20 9.3c0 .9-.7 1.6-1.5 1.6S17 10.2 17 9.3c0-.9 1.5-2.6 1.5-2.6S20 8.4 20 9.3Z" />
  ),
};

/**
 * Toutes les icônes avec leur couleur habituelle, pour la page de connexion (aucun nom de rayon : rien n'est révélé avant connexion).
 */
export const ICON_SHOWCASE: readonly { icon: DepartmentIconName; palette: string }[] = [
  { icon: 'coins', palette: 'blue' }, { icon: 'banana', palette: 'green' }, { icon: 'cow', palette: 'plum' },
  { icon: 'cheese', palette: 'olive' }, { icon: 'fresh', palette: 'sky' }, { icon: 'shrimp', palette: 'teal' }, { icon: 'croissant', palette: 'brown' },
  { icon: 'coffee', palette: 'violet' }, { icon: 'bottle', palette: 'indigo' }, { icon: 'book', palette: 'rose' },
  { icon: 'soap', palette: 'slate' },
];

export function DepartmentIcon({ name, size = 20 }: { name?: DepartmentIconName; size?: number }) {
  if (!name) return <span className="dot" aria-hidden="true" />; // rayon sans icône : la pastille de couleur
  return (
    <svg className="dept-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {DRAWINGS[name]}
    </svg>
  );
}
