const SESSION_TOKEN_STORAGE_KEY = 'TOOL_AUTH_SESSION_TOKEN';

// In-memory session token holder synced with sessionStorage for reload continuity
let inMemoryToken: string | null = (() => {
  try {
    const saved = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY) : null;
    return saved && saved.trim() ? saved.trim() : null;
  } catch {
    return null;
  }
})();
let interceptorInstalled = false;

export const setSessionToken = (token: string | null | undefined): void => {
  const clean = token && token.trim() ? token.trim() : null;
  inMemoryToken = clean;
  try {
    if (typeof sessionStorage !== 'undefined') {
      if (clean) sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, clean);
      else sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
    }
  } catch {}
};

export const getSessionToken = (): string | null => inMemoryToken;

export const clearSessionToken = (): void => {
  inMemoryToken = null;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
    }
  } catch {}
};

export const withAuthHeaders = (headersInit?: HeadersInit): Headers => {
  const headers = new Headers(headersInit);
  const token = inMemoryToken;
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return headers;
};

export const authFetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const token = inMemoryToken;
  if (!token) {
    return window.fetch(input, init);
  }

  let urlStr = '';
  if (typeof input === 'string') {
    urlStr = input;
  } else if (input instanceof URL) {
    urlStr = input.pathname + input.search;
  } else if (input && typeof input.url === 'string') {
    urlStr = input.url;
  }

  const isSameOriginApi =
    urlStr.startsWith('/api/') ||
    (typeof window !== 'undefined' &&
      urlStr.startsWith(window.location.origin) &&
      urlStr.includes('/api/'));

  if (!isSameOriginApi) {
    return window.fetch(input, init);
  }

  const baseHeaders = init?.headers || (input instanceof Request ? input.headers : undefined);
  const headers = withAuthHeaders(baseHeaders);
  return window.fetch(input, {
    ...init,
    headers,
  });
};

export const installAuthFetchInterceptor = (): void => {
  // Intentionally a no-op: protected API calls use authFetch() directly so we never mutate
  // browser-locked/getter-only window.fetch properties.
  interceptorInstalled = true;
};
