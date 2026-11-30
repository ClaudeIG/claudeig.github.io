// The client for the site's one backend (a Cloudflare Worker shared by all apps).
// Every app calls it with its own paths.

declare const __API_URL__: string;

export class ApiError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

export async function api<T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  opts: { body?: unknown; key?: string | null } = {},
): Promise<T> {
  if (!__API_URL__) throw new ApiError('unavailable', 0);
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.key) headers.Authorization = `Bearer ${opts.key}`;
  let res: Response;
  try {
    res = await fetch(__API_URL__ + path, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
  } catch {
    throw new ApiError('unavailable', 0);
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // Not JSON: treated as unavailable below.
  }
  if (!res.ok) {
    const code = (data as { error?: string } | null)?.error;
    throw new ApiError(typeof code === 'string' && res.status < 500 ? code : 'unavailable', res.status);
  }
  return data as T;
}
