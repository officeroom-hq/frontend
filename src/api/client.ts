/**
 * Real REST client for the Fastify backend.
 * Contract: JSON bodies, Bearer auth, UUID ids, `{ status, message, data }` success
 * and `{ status, message, errors }` error envelopes. Base URL from VITE_API_URL
 * (defaults to /api/v1 for same-origin usage).
 *
 * This is the ONE way the frontend calls the API. Token storage, refresh and
 * contract-shaped error handling live here.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly errors: Record<string, string[]>;
  constructor(status: number, message: string, errors: Record<string, string[]> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

const BASE_URL: string = import.meta.env.VITE_API_URL ?? '/api/v1';
const TOKEN_STORAGE_KEY = 'officeroom_access_token';

let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getAccessToken(): string | null {
  if (accessToken !== null) return accessToken;
  accessToken = localStorage.getItem(TOKEN_STORAGE_KEY);
  return accessToken;
}

export function clearAccessToken(): void {
  accessToken = null;
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) return null;
      const body = (await res.json()) as { data?: { token?: string } };
      const token = body.data?.token ?? null;
      if (token) setAccessToken(token);
      return token;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let errors: Record<string, string[]> = {};
    try {
      const body = (await res.json()) as { message?: string; errors?: Record<string, string[]> };
      if (body.message) message = body.message;
      if (body.errors) errors = body.errors;
    } catch {
      // ignore malformed error body
    }
    throw new ApiError(res.status, message, errors);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return undefined as T;
  }
}

export async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  query?: Record<string, string | number | boolean | undefined | null>
): Promise<T> {
  let url = `${BASE_URL}${path}`;
  if (query) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null) params.append(k, String(v));
    }
    const qs = params.toString();
    if (qs) url += '?' + qs;
  }

  const token = getAccessToken();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (res.status === 401 && token) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      headers.Authorization = `Bearer ${newToken}`;
      const retry = await fetch(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return handleResponse(retry);
    }
    clearAccessToken();
    throw new ApiError(401, 'Session expired. Please sign in again.');
  }

  return handleResponse(res);
}
