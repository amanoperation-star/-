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

// Shared HTTP 429 / "Rate exceeded." exponential backoff coordinator
let rateLimitUntilMs = 0;
let consecutiveRateLimits = 0;

export const isRateLimitPaused = (): boolean => Date.now() < rateLimitUntilMs;

export const getRateLimitRemainingMs = (): number => Math.max(0, rateLimitUntilMs - Date.now());

export const recordRateLimitHit = (retryAfterHeader?: string | null): number => {
  consecutiveRateLimits = Math.min(consecutiveRateLimits + 1, 5);
  let retryMs = 0;
  if (retryAfterHeader) {
    const parsedSec = Number(retryAfterHeader);
    if (Number.isFinite(parsedSec) && parsedSec > 0) {
      retryMs = parsedSec * 1000;
    } else {
      const parsedDate = Date.parse(retryAfterHeader);
      if (Number.isFinite(parsedDate)) {
        retryMs = Math.max(0, parsedDate - Date.now());
      }
    }
  }
  const expBackoffMs = Math.min(15_000 * Math.pow(2, consecutiveRateLimits - 1), 120_000);
  const waitMs = Math.max(retryMs, expBackoffMs);
  rateLimitUntilMs = Math.max(rateLimitUntilMs, Date.now() + waitMs);
  return waitMs;
};

export const recordRequestSuccess = (): void => {
  if (Date.now() >= rateLimitUntilMs) {
    consecutiveRateLimits = 0;
  }
};

export const isRateLimitResponse = (res?: Response | null, bodyText?: string): boolean => {
  if (res && res.status === 429) return true;
  if (bodyText && /rate\s*exceeded|too\s*many\s*requests|resource_exhausted/i.test(bodyText)) {
    return true;
  }
  return false;
};

export const authFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const token = inMemoryToken;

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

  const performFetch = async (): Promise<Response> => {
    if (!token || !isSameOriginApi) {
      return window.fetch(input, init);
    }
    const baseHeaders = init?.headers || (input instanceof Request ? input.headers : undefined);
    const headers = withAuthHeaders(baseHeaders);
    return window.fetch(input, {
      ...init,
      headers,
    });
  };

  const res = await performFetch();
  if (res.status === 429) {
    recordRateLimitHit(res.headers.get('Retry-After'));
  } else if (res.ok) {
    recordRequestSuccess();
  }
  return res;
};

export const installAuthFetchInterceptor = (): void => {
  // Intentionally a no-op: protected API calls use authFetch() directly so we never mutate
  // browser-locked/getter-only window.fetch properties.
  interceptorInstalled = true;
};

