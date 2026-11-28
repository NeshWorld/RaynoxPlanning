/** Phone tab bar icons (option A, 2026-11-28): thin outline, same drawing style as the department icons. */
export type NavIconName = 'planning' | 'mine' | 'oncall' | 'absences' | 'admin';

const PATHS: Record<NavIconName, string> = {
  // A week grid
  planning: 'M6 5h12a2.5 2.5 0 0 1 2.5 2.5v10A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5v-10A2.5 2.5 0 0 1 6 5ZM3.5 9.5h17M9 9.5V20M14.5 9.5V20M8 3v4M16 3v4',
  // A person in front of a calendar
  mine: 'M6 5h12a2.5 2.5 0 0 1 2.5 2.5v10A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5v-10A2.5 2.5 0 0 1 6 5ZM3.5 9.5h17M8 3v4M16 3v4M12 11.4a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8ZM8.6 18.2c.7-1.6 2-2.4 3.4-2.4s2.7.8 3.4 2.4',
  // "Star of the day": a calendar with one starred day (chosen 2026-11-28; the shield looked like an antivirus)
  oncall: 'M6 5h12a2.5 2.5 0 0 1 2.5 2.5v10A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5v-10A2.5 2.5 0 0 1 6 5ZM3.5 9.5h17M8 3v4M16 3v4M12 11.6l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3Z',
  // A crossed-out calendar
  absences: 'M6 5h12a2.5 2.5 0 0 1 2.5 2.5v10A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5v-10A2.5 2.5 0 0 1 6 5ZM3.5 9.5h17M8 3v4M16 3v4M10 12.5l4 4M14 12.5l-4 4',
  // Settings sliders (not a gear)
  admin: 'M5 7h8M17 7h2M5 12h3M12 12h7M5 17h10M15 5a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM10 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM17 15a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z',
};

export function NavIcon({ name, size = 24 }: { name: NavIconName; size?: number }) {
  return (
    <svg className="nav-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
