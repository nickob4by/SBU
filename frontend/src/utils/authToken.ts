const TOKEN_KEY = 'sbu_auth_token';

export function isLegacyInvalidToken(token: string | null | undefined): boolean {
  if (!token || typeof token !== 'string') return true;
  const trimmed = token.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('sess-dasureco-')) return true;
  return !trimmed.includes('.');
}

export function getAuthToken(): string | null {
  try {
    const localToken = localStorage.getItem(TOKEN_KEY);
    if (localToken && !isLegacyInvalidToken(localToken)) {
      return localToken.trim();
    }
    const sessionToken = sessionStorage.getItem(TOKEN_KEY);
    if (sessionToken && !isLegacyInvalidToken(sessionToken)) {
      return sessionToken.trim();
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export async function authFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  const token = getAuthToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(input, { ...init, headers });

  if (res.status === 401) {
    const urlStr =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const isLoginRequest = urlStr.includes('/api/auth/login');
    const isDeleteRequest = (init?.method || 'GET').toUpperCase() === 'DELETE';

    if (!isLoginRequest) {
      let shouldLogout = !isDeleteRequest;
      if (isDeleteRequest) {
        try {
          const cloned = res.clone();
          const data = await cloned.json();
          if (data && data.error === 'UNAUTHORIZED') {
            shouldLogout = true;
          }
        } catch {
          shouldLogout = false;
        }
      }
      if (shouldLogout) {
        window.dispatchEvent(new CustomEvent('sbu:auth-unauthorized'));
      }
    }
  }

  return res;
}

export function sanitizeUserForStorage<T extends object>(user: T): Omit<T, 'password'> {
  const copy = { ...(user as Record<string, unknown>) };
  delete copy.password;
  return copy as Omit<T, 'password'>;
}
