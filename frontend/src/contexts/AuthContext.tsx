import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, getApiErrorMessage } from '@/lib/api';

export type UserRole = 'CASHIER' | 'WAITER' | 'BARISTA' | 'KITCHEN' | 'TV';

export interface AppUser {
  id: number;
  email: string;
  fullName: string;
  role: UserRole;
  isRootOwner: boolean;
  approvalStatus: 'ACTIVE' | 'PENDING_EMAIL' | 'PENDING' | 'REJECTED' | 'DISABLED';
  shift: string;
  username: string | null;
  avatarUrl: string | null;
  theme: 'dark' | 'light';
}

interface HealthInfo {
  status: 'ok';
  message: string;
  databaseConfigured: boolean;
  authenticationConfigured: boolean;
  googleOAuthConfigured: boolean;
}

interface StaffAccountInput {
  fullName: string;
  username: string;
  email: string;
  password: string;
  role: UserRole;
  shift: string;
}

interface AuthContextValue {
  user: AppUser | null;
  isLoading: boolean;
  needsInitialSetup: boolean;
  health: HealthInfo | null;
  configMessage: string;
  login: (data: { identifier: string; password: string }) => Promise<void>;
  loginWithGoogle: (credential: string) => Promise<void>;
  registerStaff: (data: StaffAccountInput) => Promise<void>;
  setupStaff: (data: StaffAccountInput) => Promise<void>;
  logout: () => Promise<void>;
  reloadSetup: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [needsInitialSetup, setNeedsInitialSetup] = useState(false);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [configMessage, setConfigMessage] = useState('');

  const reloadSetup = useCallback(async () => {
    setConfigMessage('');
    try {
      const healthResponse = await api.get<HealthInfo>('/health');
      setHealth(healthResponse.data);
      if (!healthResponse.data.databaseConfigured) {
        setConfigMessage('Database belum siap. Isi DATABASE_URL di file backend/.env dulu.');
        setNeedsInitialSetup(false);
        setUser(null);
        return;
      }
      if (!healthResponse.data.authenticationConfigured) {
        setConfigMessage('Kunci login belum siap. Isi JWT_SECRET di file backend/.env dulu.');
        setNeedsInitialSetup(true);
        setUser(null);
        return;
      }

      const [setupResponse, userResponse] = await Promise.allSettled([
        api.get<{ needsInitialSetup: boolean }>('/auth/setup-status'),
        api.get<{ user: AppUser }>('/auth/me'),
      ]);
      if (setupResponse.status === 'fulfilled') setNeedsInitialSetup(setupResponse.value.data.needsInitialSetup);
      else setConfigMessage(getApiErrorMessage(setupResponse.reason));
      if (userResponse.status === 'fulfilled') setUser(userResponse.value.data.user);
      else setUser(null);
    } catch {
      setHealth(null);
      setConfigMessage('Backend belum tersambung. Nyalakan server backend dulu.');
      setNeedsInitialSetup(false);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    void reloadSetup().finally(() => setIsLoading(false));
  }, [reloadSetup]);

  const login = useCallback(async (data: { identifier: string; password: string }) => {
    const response = await api.post<{ user: AppUser }>('/auth/login', data);
    setUser(response.data.user);
    setNeedsInitialSetup(false);
  }, []);

  const loginWithGoogle = useCallback(async (credential: string) => {
    const response = await api.post<{ user: AppUser }>('/auth/google', { credential });
    setUser(response.data.user);
    setNeedsInitialSetup(false);
  }, []);

  const registerStaff = useCallback(async (data: StaffAccountInput) => {
    await api.post<{ message: string; user: AppUser }>('/auth/register', data);
    setNeedsInitialSetup(false);
  }, []);

  const setupStaff = useCallback(async (data: StaffAccountInput) => {
    const response = await api.post<{ user: AppUser }>('/auth/setup-staff', data);
    setUser(response.data.user);
    setNeedsInitialSetup(false);
  }, []);

  const logout = useCallback(async () => {
    await api.post('/auth/logout');
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, isLoading, needsInitialSetup, health, configMessage, login, loginWithGoogle, registerStaff, setupStaff, logout, reloadSetup }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth harus dipakai di dalam AuthProvider.');
  return context;
}
