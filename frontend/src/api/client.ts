const TOKEN_KEY = 'trisflix.token';

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* trình duyệt chặn lưu trữ: bỏ qua */
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

interface Opts {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
  keepalive?: boolean;
}

export async function api<T>(path: string, opts: Opts = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
      keepalive: opts.keepalive,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError('Không có kết nối mạng, hãy kiểm tra và thử lại.', 0);
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* không có JSON */
  }
  if (!res.ok) {
    const msg = (data as { error?: string } | null)?.error || 'Có lỗi xảy ra, hãy thử lại.';
    if (res.status === 401 && token) window.dispatchEvent(new Event('trisflix:unauthorized'));
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

export function isAbort(err: unknown): boolean {
  return (err as Error)?.name === 'AbortError';
}

export function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : 'Có lỗi xảy ra, hãy thử lại.';
}
