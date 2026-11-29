// Request handling, kept free of Cloudflare-only imports so `node --test` can run it.

/** CORS headers: only the app's own site may call this API from a browser. */
export function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const headers = { Vary: 'Origin' };
  if (origin && origin === env.ALLOWED_ORIGIN) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    headers['Access-Control-Max-Age'] = '86400';
  }
  return headers;
}

export function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}

export async function handle(request, env) {
  const url = new URL(request.url);
  const cors = corsHeaders(request, env);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  // The pipeline calls this after every deploy. Keep it working.
  if (request.method === 'GET' && url.pathname === '/health') {
    let db = false;
    try {
      const row = await env.DB.prepare('SELECT 1 AS ok').first();
      db = row?.ok === 1;
    } catch {
      db = false;
    }
    return json({ ok: true, db }, 200, cors);
  }

  return json({ error: 'not found' }, 404, cors);
}
