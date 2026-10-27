import { Navigate } from 'react-router-dom';
import { useMe } from '../app/session';

export function AbsencesPage() {
  return (
    <section>
      <h1>Absences et congés</h1>
      <div className="empty-state">
        <p>Vue mensuelle et « Déclarer une absence » : prévues en phase 4 (L08 §9).</p>
        <p className="small muted">Deux catégories seulement, sans motif : Congés et Absent (D-012).</p>
      </div>
    </section>
  );
}

export function AdminPage() {
  const me = useMe();
  // Masquer le menu ne protège rien : le serveur refuse /admin/* à tout autre que le SUPER_ADMIN.
  if (!me.capabilities.administration) return <Navigate to="/" replace />;
  return (
    <section className="admin">
      <h1>Administration</h1>
      <ul className="admin-list">
        <li>Comptes utilisateurs</li>
        <li>Salariés et contrats</li>
        <li>Rayons et couleurs</li>
        <li>Droits par rayon (Aucun / Lecture / Édition)</li>
        <li>Paramètres métier et jours fériés</li>
        <li>Diagnostics</li>
      </ul>
      <p className="small muted">Prévu en phase 4 (maquette admin-droits.html).</p>
    </section>
  );
}

export function NotFoundPage() {
  return (
    <section className="empty-state">
      <p>Cette page n’existe pas.</p>
    </section>
  );
}
