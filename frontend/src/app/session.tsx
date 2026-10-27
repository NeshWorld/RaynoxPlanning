import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, ApiError, type Me } from '../api';

type Session =
  | { status: 'loading' }
  | { status: 'anonymous' }
  | { status: 'error'; error: unknown }
  | { status: 'authenticated'; me: Me };

interface SessionApi {
  session: Session;
  login(username: string, password: string): Promise<void>;
  logout(): Promise<void>;
  reload(): void;
}

const SessionContext = createContext<SessionApi | null>(null);

/** `/me` décide de tout : connecté ou non, droits par rayon, aperçu (contrats §2.3). */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({ status: 'loading' });

  const reload = useCallback(() => {
    api.me().then(
      (me) => setSession({ status: 'authenticated', me }),
      (error) => {
        if (error instanceof ApiError && error.status === 401) setSession({ status: 'anonymous' });
        else setSession({ status: 'error', error });
      },
    );
  }, []);

  useEffect(reload, [reload]);

  const login = useCallback(async (username: string, password: string) => {
    await api.login(username, password);
    reload();
  }, [reload]);

  const logout = useCallback(async () => {
    await api.logout();
    setSession({ status: 'anonymous' });
  }, []);

  return (
    <SessionContext.Provider value={{ session, login, logout, reload }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionApi {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession hors de SessionProvider');
  return ctx;
}

/** Pour les écrans protégés : la session est forcément « authenticated » à cet endroit. */
export function useMe(): Me {
  const { session } = useSession();
  if (session.status !== 'authenticated') throw new Error('useMe sans session');
  return session.me;
}
