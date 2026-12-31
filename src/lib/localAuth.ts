export interface LocalAuthUser {
  uid: string;
  email: string;
  displayName: string;
  createdAt?: string;
  lastLoginAt?: string | null;
}

interface StoredSession {
  token: string;
  user: LocalAuthUser;
}

const TOKEN_KEY = 'orbita_user_token_v1';
const USER_KEY = 'orbita_user_v1';

export function getLocalSession(): StoredSession | null {
  try {
    const token = window.localStorage.getItem(TOKEN_KEY);
    const rawUser = window.localStorage.getItem(USER_KEY);
    if (!token || !rawUser) return null;
    const user = JSON.parse(rawUser) as LocalAuthUser;
    if (!user?.uid || !user.email) return null;
    return { token, user };
  } catch {
    return null;
  }
}

export function getLocalUser(): LocalAuthUser | null {
  return getLocalSession()?.user ?? null;
}

export function getLocalUserToken(): string | null {
  return getLocalSession()?.token ?? null;
}

export function saveLocalSession(token: string, user: LocalAuthUser): void {
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearLocalSession(): void {
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
}

export async function localAuthFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const token = getLocalUserToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(path, { ...init, headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (!res.ok) {
    const error = new Error(data.error || `Error HTTP ${res.status}`) as Error & {
      status?: number;
      code?: string;
    };
    error.status = res.status;
    error.code = data.code;
    throw error;
  }
  return data as T;
}

export async function registerLocalAccount(input: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<{ token: string; user: LocalAuthUser }> {
  const data = await localAuthFetch<{ token: string; user: LocalAuthUser }>(
    '/api/auth/register',
    { method: 'POST', body: JSON.stringify(input) }
  );
  saveLocalSession(data.token, data.user);
  return data;
}

export async function loginLocalAccount(input: {
  email: string;
  password: string;
}): Promise<{ token: string; user: LocalAuthUser }> {
  const data = await localAuthFetch<{ token: string; user: LocalAuthUser }>(
    '/api/auth/login',
    { method: 'POST', body: JSON.stringify(input) }
  );
  saveLocalSession(data.token, data.user);
  return data;
}

export async function logoutLocalAccount(): Promise<void> {
  try {
    await localAuthFetch('/api/auth/logout', { method: 'POST' });
  } catch {
    // Se limpia igual en el navegador.
  }
  clearLocalSession();
}
