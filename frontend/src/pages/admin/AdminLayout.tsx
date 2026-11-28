import { Navigate, NavLink, Outlet } from 'react-router-dom';
import { useMe } from '../../app/session';

const SECTIONS = [
  { to: 'salaries', label: 'Salariés et contrats' },
  { to: 'droits', label: 'Comptes et droits' },
  { to: 'rayons', label: 'Rayons et couleurs' },
  { to: 'ouverture', label: 'Ouverture du magasin' },
];

/** Administration frame: side menu on a computer, tabs at the top on a phone. */
export function AdminLayout() {
  const me = useMe();
  // Hiding the menu protects nothing: the server refuses /admin/* to anyone but the SUPER_ADMIN.
  if (!me.capabilities.administration) return <Navigate to="/" replace />;
  return (
    <section className="admin">
      <h1>Administration</h1>
      <div className="admin-frame">
        <nav className="admin-nav" aria-label="Sections de l’administration">
          {SECTIONS.map((s) => <NavLink key={s.to} to={s.to}>{s.label}</NavLink>)}
        </nav>
        <div className="admin-body">
          <Outlet />
        </div>
      </div>
    </section>
  );
}
