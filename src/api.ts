const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? 'https://api-production-e7de7d7a.up.railway.app').replace(/\/+$/, '');

let accessToken: string | null = null;
let refreshInFlight: Promise<string> | null = null;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function setAccessToken(token: string | null) {
  accessToken = token;
}

function messageFromBody(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback;
  const value = body as Record<string, unknown>;
  if (typeof value.message === 'string') return value.message;
  if (typeof value.detail === 'string') return value.detail;
  if (value.error && typeof value.error === 'object') {
    const error = value.error as Record<string, unknown>;
    if (typeof error.message === 'string') return error.message;
  }
  return fallback;
}

async function decode<T>(response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    throw new ApiError(messageFromBody(body, `Request failed (${response.status})`), response.status);
  }
  return body as T;
}

async function rotateAccessToken(): Promise<string> {
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${API_BASE}/v1/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
      .then(decode<{ accessToken: string }>)
      .then((session) => {
        accessToken = session.accessToken;
        return session.accessToken;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

export async function request<T>(
  path: string,
  init: RequestInit = {},
  authenticated = true,
): Promise<T> {
  const send = () => {
    const headers = new Headers(init.headers);
    if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
    if (authenticated && accessToken) headers.set('authorization', `Bearer ${accessToken}`);
    return fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    });
  };

  let response = await send();
  if (response.status === 401 && authenticated && !path.endsWith('/auth/refresh')) {
    try {
      await rotateAccessToken();
      response = await send();
      if (response.status === 401) {
        accessToken = null;
        window.dispatchEvent(new Event('zentrade:session-expired'));
      }
    } catch (error) {
      accessToken = null;
      window.dispatchEvent(new Event('zentrade:session-expired'));
      throw error;
    }
  }
  return decode<T>(response);
}

export async function post<T>(path: string, body: unknown, authenticated = true): Promise<T> {
  return request<T>(path, { method: 'POST', body: JSON.stringify(body) }, authenticated);
}

export type ApiStreamEvent = { event: string; data: unknown };

export async function postEventStream(
  path: string,
  body: unknown,
  onEvent: (event: ApiStreamEvent) => void,
): Promise<void> {
  const send = () => {
    const headers = new Headers({ 'content-type': 'application/json', accept: 'text/event-stream' });
    if (accessToken) headers.set('authorization', `Bearer ${accessToken}`);
    return fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(body),
    });
  };

  let response = await send();
  if (response.status === 401 && !path.endsWith('/auth/refresh')) {
    try {
      await rotateAccessToken();
    } catch (error) {
      accessToken = null;
      window.dispatchEvent(new Event('zentrade:session-expired'));
      throw error;
    }
    response = await send();
    if (response.status === 401) {
      accessToken = null;
      window.dispatchEvent(new Event('zentrade:session-expired'));
    }
  }
  if (!response.ok) {
    const responseBody: unknown = await response.json().catch(() => undefined);
    throw new ApiError(messageFromBody(responseBody, `Request failed (${response.status})`), response.status);
  }
  if (!response.body) throw new Error('The simulation progress stream was empty.');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const dispatch = (block: string) => {
    let event = 'message';
    const data: string[] = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      if (line.startsWith('data:')) data.push(line.slice(5).trim());
    }
    if (!data.length) return;
    onEvent({ event, data: JSON.parse(data.join('\n')) as unknown });
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? '';
      blocks.forEach(dispatch);
      if (done) break;
    }
    if (buffer.trim()) dispatch(buffer);
  } finally {
    reader.releaseLock();
  }
}

export async function refreshSession(): Promise<string> {
  const token = await rotateAccessToken();
  return token;
}

export function clearSession() {
  accessToken = null;
}
