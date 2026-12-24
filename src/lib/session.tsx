import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Role, User } from '../api/types';
import { can, type Capability } from './permissions';
import { setAccessToken, clearAccessToken } from '../api/client';
import { getCurrentUser, logout as realLogout } from '../api/auth-api';

const STORAGE_KEY = 'officeroom_session';

function loadSession(): { token: string | null; user: User | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { token: null, user: null };
    const parsed = JSON.parse(raw);
    return { token: parsed.token ?? null, user: parsed.user ?? null };
  } catch {
    return { token: null, user: null };
  }
}

/** Synchronous read of the signed-in user id from localStorage (no React hook needed). */
export function getStoredUserId(): string | null {
  return loadSession().user?.id ?? null;
}

function saveSession(token: string | null, user: User | null): void {
  if (token && user) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ token, user }));
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
}

/** Dev-only personas for the role switcher. Sample data, Lagos/Abuja. */
export const DEV_PERSONAS: Record<Role, User> = {
  Owner: { id: '11111111-1111-4111-8111-000000000001', fullName: 'Chinedu Okafor', email: 'chinedu@adeolaspices.ng', initials: 'CO', role: 'Owner', tone: 'blue', location: 'Lagos, Nigeria' },
  Admin: { id: '11111111-1111-4111-8111-000000000002', fullName: 'Ngozi Eze', email: 'ngozi@adeolaspices.ng', initials: 'NE', role: 'Admin', tone: 'purple', location: 'Lagos, Nigeria' },
  Manager: { id: '11111111-1111-4111-8111-000000000003', fullName: 'Tobi Adewale', email: 'tobi@adeolaspices.ng', initials: 'TA', role: 'Manager', tone: 'green', location: 'Lagos, Nigeria' },
  Member: { id: '11111111-1111-4111-8111-000000000004', fullName: 'Aisha Bello', email: 'aisha@adeolaspices.ng', initials: 'AB', role: 'Member', tone: 'orange', location: 'Abuja, Nigeria' },
};

interface SessionValue {
  user: User | null;
  token: string | null;
  role: Role;
  setRole: (r: Role) => void;
  can: (c: Capability) => boolean;
  verified: boolean;
  login: (token: string, user: User) => void;
  logout: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

/**
 * Holds the signed-in user and bearer token.
 * On mount it rehydrates from localStorage (token + profile). A real /auth/me
 * refresh can be added here once the getCurrentUser API is wired in a later phase.
 * The role switcher is shown only in dev builds (see DevRoleSwitcher).
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const stored = loadSession();
  const [token, setToken] = useState<string | null>(stored.token);
  const [user, setUser] = useState<User | null>(stored.user);
  const [overrideRole, setOverrideRole] = useState<Role>('Owner');
  const [verified, setVerified] = useState(false);
  const role = user ? user.role : overrideRole;

  const doLogout = async () => {
    try {
      await realLogout();
    } catch {
      // Ignore logout failures; clear the local session regardless.
    }
    clearAccessToken();
    setToken(null);
    setUser(null);
    saveSession(null, null);
    setOverrideRole('Owner');
  };

  /** Rehydrates the session from the real backend via GET /auth/me. */
  const verify = async () => {
    if (!stored.token) {
      setVerified(true);
      return;
    }
    try {
      const me = await getCurrentUser();
      setAccessToken(stored.token);
      setToken(stored.token);
      setUser(me);
      saveSession(stored.token, me);
    } catch (err) {
      // 401 / network failure: the stored token is no longer valid.
      doLogout();
    } finally {
      setVerified(true);
    }
  };

  useEffect(() => {
    void verify();
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      user,
      token,
      role,
      setRole: setOverrideRole,
      can: (c) => can(role, c),
      verified,
      login: (t: string, u: User) => {
        setAccessToken(t);
        setToken(t);
        setUser(u);
        saveSession(t, u);
      },
      logout: doLogout,
    }),
    [user, token, role, verified]
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
