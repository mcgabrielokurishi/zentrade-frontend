const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? 'https://api-production-e7de7d7a.up.railway.app').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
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

export async function request<T>(
  path: string,
  init: RequestInit = {},
  _accessMode = false,
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });
  return decode<T>(response);
}

export async function post<T>(path: string, body: unknown, accessMode = false): Promise<T> {
  return request<T>(path, { method: 'POST', body: JSON.stringify(body) }, accessMode);
}

export type ApiStreamEvent = { event: string; data: unknown };

export async function postEventStream(
  path: string,
  body: unknown,
  onEvent: (event: ApiStreamEvent) => void,
): Promise<void> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
    body: JSON.stringify(body),
  });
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
