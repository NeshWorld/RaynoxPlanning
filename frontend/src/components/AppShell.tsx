import { NavLink, Outlet } from 'react-router-dom';
import { isSimulation } from '../api';
import { useMe, useSession } from '../app/session';
import { ThemeToggle } from './ThemeToggle';
import { ServerBanner } from './WakeGate';
import { NavIcon, type NavIconName } from './NavIcon';

/** Cadre : en-tête, navigation (onglets en bas sur téléphone), bandeaux (L08 §14 AppShell). */
export function AppShell() {
  const me = useMe();
  const { logout } = useSession();
  const hasPlanning = me.departments.some((d) => d.level !== null);
  const initials = me.user.displayName.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const editsSomewhere = me.departments.some((d) => d.level === 'EDIT');
  const role = me.capabilities.isSuperAdmin ? 'Administrateur' : editsSomewhere ? 'Manager' : 'Salarié';

  const links = [
    hasPlanning && { to: '/planning', label: 'Planning', icon: 'planning' },
    me.user.employeeId && { to: '/mon-planning', label: 'Mon planning', icon: 'mine' },
    { to: '/permanences', label: 'Permanences', icon: 'oncall' },
    hasPlanning && { to: '/absences', label: 'Absences', icon: 'absences' },
    me.capabilities.administration && { to: '/admin', label: 'Administration', icon: 'admin' },
  ].filter(Boolean) as { to: string; label: string; icon: NavIconName }[];

  return (
    <div className="app">
      {isSimulation && (
        <div className="simulation-banner">Simulation — noms et données fictifs, aucun serveur</div>
      )}
      <ServerBanner />
      <header className="topbar">
        <span className="brand">RaynoxPlanning</span>
        <nav className="nav-desktop" aria-label="Navigation principale">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to}>{l.label}</NavLink>
          ))}
        </nav>
        <div className="user">
          <ThemeToggle />
          <span className="avatar" aria-hidden="true">{initials}</span>
          <span className="user-text">
            <strong>{me.user.displayName}</strong>
            <span className="small muted">{role}</span>
          </span>
          <button className="btn btn-quiet" onClick={() => void logout()}>Se déconnecter</button>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
      <nav className="nav-phone" aria-label="Navigation principale">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to}>
            <NavIcon name={l.icon} />
            {l.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
