import { BrowserRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { ErrorState } from '../components/common';
import { WakeGate } from '../components/WakeGate';
import { LoginPage } from '../pages/LoginPage';
import { MySchedulePage } from '../pages/MySchedulePage';
import { OnCallPage } from '../pages/OnCallPage';
import { AbsencesPage, AdminPage, NotFoundPage } from '../pages/Placeholders';
import { PlanningPage, PlanningRedirect } from '../pages/PlanningPage';
import { SessionProvider, useSession } from './session';

function Routed() {
  const { session, reload } = useSession();
  if (session.status === 'loading') return <div className="skeleton full" aria-label="Chargement" />;
  if (session.status === 'error') return <main className="wake-screen"><ErrorState error={session.error} onRetry={reload} /></main>;
  if (session.status === 'anonymous') return <LoginPage />;

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<PlanningRedirect />} />
        <Route path="planning" element={<PlanningRedirect />} />
        <Route path="planning/:departmentId/:isoWeek" element={<PlanningPage />} />
        <Route path="mon-planning" element={<MySchedulePage />} />
        <Route path="mon-planning/:isoWeek" element={<MySchedulePage />} />
        <Route path="permanences" element={<OnCallPage />} />
        <Route path="permanences/:month" element={<OnCallPage />} />
        <Route path="absences" element={<AbsencesPage />} />
        <Route path="admin" element={<AdminPage />} />
        <Route path="connexion" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

// Aperçu publié dans une page hébergée (artefact) : l'adresse de la page n'est pas la nôtre,
// donc la navigation reste en mémoire (VITE_ROUTER=memory). Partout ailleurs : vraies adresses.
const Router = import.meta.env.VITE_ROUTER === 'memory' ? MemoryRouter : BrowserRouter;

export function App() {
  return (
    <Router>
      <WakeGate>
        <SessionProvider>
          <Routed />
        </SessionProvider>
      </WakeGate>
    </Router>
  );
}
