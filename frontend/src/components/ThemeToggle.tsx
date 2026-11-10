import { useTheme } from '../lib/theme';

const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * Bouton clair / sombre. Vers le clair : le croissant de lune se remplit, puis les rayons
 * apparaissent un à un. Vers le sombre : les rayons s'effacent, puis le soleil redevient croissant.
 * (L'enchaînement est réglé en CSS, `.theme-toggle` dans app.css.)
 */
export function ThemeToggle() {
  const [theme, toggle] = useTheme();
  const label = theme === 'dark' ? 'Activer le mode clair' : 'Activer le mode sombre';
  return (
    <button className={`btn btn-quiet btn-icon theme-toggle is-${theme}`} onClick={toggle} aria-label={label} data-tooltip={label}>
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <mask id="theme-toggle-moon">
          <rect width="24" height="24" fill="white" />
          <circle className="theme-bite" cx="17" cy="7" r="7" fill="black" />
        </mask>
        <circle className="theme-body" cx="12" cy="12" r="8" fill="currentColor" mask="url(#theme-toggle-moon)" />
        <g className="theme-rays" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          {/* La rotation est sur le <g> : la propriété CSS transform de <line> écraserait l'attribut. */}
          {RAYS.map((angle, i) => (
            <g key={angle} transform={`rotate(${angle} 12 12)`}>
              <line x1="12" y1="1.5" x2="12" y2="3.5" style={{ ['--i' as string]: i }} />
            </g>
          ))}
        </g>
      </svg>
    </button>
  );
}
