// Request handling, kept free of Cloudflare-only imports so `node --test` can run it.
//
// Pass the Card API:
//   POST   /cards                      create a card            -> { id, manageKey, expiresAt }
//   GET    /cards/:id                  card and its messages
//   PUT    /cards/:id                  lock or unlock           (manage key)
//   DELETE /cards/:id                  delete card and messages (manage key)
//   POST   /cards/:id/messages         sign the card            -> { id, editKey }
//   PUT    /cards/:id/messages/:mid    edit a message           (its edit key)
//   DELETE /cards/:id/messages/:mid    delete a message         (its edit key or the manage key)
// Keys travel in `Authorization: Bearer <key>` and are stored only as hashes.

export const OCCASIONS = ['farewell', 'birthday', 'retirement', 'get-well', 'thank-you', 'new-baby', 'holidays', 'congrats', 'other'];
export const COVERS = ['sun', 'sky', 'rose', 'mint', 'plum', 'night'];
export const FONTS = ['caveat', 'patrick', 'indie', 'shadows', 'serif'];
export const COLORS = ['ink', 'blue', 'green', 'red', 'purple'];
export const LIMITS = {
  title: 80,
  note: 300,
  body: 500,
  messagesPerCard: 300,
  requestBytes: 4096,
  cardsPerHour: 20, // per address
  writesPerHour: 200, // per address; a whole office may share one address
};
export const CARD_TTL_SECONDS = 365 * 24 * 3600;

const ID_RE = /^[0-9A-Za-z]{16}$/;
const MESSAGE_ID_RE = /^[0-9A-Za-z]{12}$/;
const KEY_RE = /^[0-9A-Za-z]{24}$/;
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/** CORS headers: only the app's own site may call this API from a browser. */
export function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const headers = { Vary: 'Origin' };
  if (origin && origin === env.ALLOWED_ORIGIN) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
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

export function randomId(length) {
  let out = '';
  while (out.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(length * 2));
    for (const b of bytes) {
      // 248 = 62 * 4: drop the top values so every character is equally likely.
      if (b < 248 && out.length < length) out += ALPHABET[b % 62];
    }
  }
  return out;
}

export async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Normalises user text. Returns null if it isn't a string or is too long. */
export function cleanText(value, max, multiline) {
  if (typeof value !== 'string') return null;
  let s = value.normalize('NFC').replace(/\r\n?/g, '\n');
  // Control characters and the bidi overrides that can scramble a page.
  s = s.replace(/[‪-‮⁦-⁩]/g, '');
  s = multiline
    ? s.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '')
    : s.replace(/[\u0000-\u001F\u007F]/g, ' ');
  s = s.replace(/\n{3,}/g, '\n\n').trim();
  if ([...s].length > max) return null;
  return s;
}

async function readJson(request) {
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > LIMITS.requestBytes) return { error: 'too_large', status: 413 };
  const text = await request.text();
  if (new TextEncoder().encode(text).length > LIMITS.requestBytes) return { error: 'too_large', status: 413 };
  try {
    const data = JSON.parse(text);
    if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new Error('not an object');
    return { data };
  } catch {
    return { error: 'invalid', status: 400 };
  }
}

function bearer(request) {
  const m = /^Bearer ([0-9A-Za-z]{24})$/.exec(request.headers.get('Authorization') || '');
  return m && KEY_RE.test(m[1]) ? m[1] : null;
}

// The salt for address hashes lives in the database and is replaced by the
// scheduled clean-up. Cached per isolate for a few minutes to save reads.
let saltCache = null;
async function getSalt(env, now) {
  if (saltCache && now - saltCache.at < 300 && now >= saltCache.at) return saltCache.value;
  let row = await env.DB.prepare("SELECT value FROM app_meta WHERE key = 'rl_salt'").first();
  if (!row) {
    await env.DB.prepare("INSERT OR IGNORE INTO app_meta (key, value) VALUES ('rl_salt', ?1)").bind(randomId(32)).run();
    row = await env.DB.prepare("SELECT value FROM app_meta WHERE key = 'rl_salt'").first();
  }
  saltCache = { value: row.value, at: now };
  return row.value;
}

/** Counts one write for this caller. True if they are over the hourly limit. */
async function overLimit(request, env, bucket, max, now) {
  // The address itself is never stored or logged: only a salted hash, for a few hours.
  const address = request.headers.get('CF-Connecting-IP') || 'unknown';
  const salt = await getSalt(env, now);
  const key = `${bucket}:${(await sha256(`${salt}|${address}`)).slice(0, 24)}`;
  const row = await env.DB.prepare(
    'INSERT INTO rate_limits (key, hour, count) VALUES (?1, ?2, 1) ' +
      'ON CONFLICT (key, hour) DO UPDATE SET count = count + 1 RETURNING count',
  )
    .bind(key, Math.floor(now / 3600))
    .first();
  return (row?.count ?? 1) > max;
}

/** Scheduled clean-up: expired cards, all rate-limit rows, and a fresh salt. */
export async function cleanup(env, now = Math.floor(Date.now() / 1000)) {
  saltCache = null;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM messages WHERE card_id IN (SELECT id FROM cards WHERE expires_at <= ?1)').bind(now),
    env.DB.prepare('DELETE FROM cards WHERE expires_at <= ?1').bind(now),
    env.DB.prepare('DELETE FROM rate_limits'),
    env.DB.prepare(
      "INSERT INTO app_meta (key, value, updated_at) VALUES ('rl_salt', ?1, datetime('now')) " +
        "ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
    ).bind(randomId(32)),
  ]);
}

function messageFields(data) {
  const body = cleanText(data.body, LIMITS.body, true);
  if (!body || !FONTS.includes(data.font) || !COLORS.includes(data.color)) return null;
  return { body, font: data.font, color: data.color };
}

async function createCard(request, env, now, send) {
  const parsed = await readJson(request);
  if (parsed.error) return send({ error: parsed.error }, parsed.status);
  const title = cleanText(parsed.data.title, LIMITS.title, false);
  const note = cleanText(parsed.data.note ?? '', LIMITS.note, true);
  if (!title || note === null || !OCCASIONS.includes(parsed.data.occasion) || !COVERS.includes(parsed.data.cover)) {
    return send({ error: 'invalid' }, 400);
  }
  if (await overLimit(request, env, 'c', LIMITS.cardsPerHour, now)) return send({ error: 'rate_limited' }, 429);
  const id = randomId(16);
  const manageKey = randomId(24);
  const expiresAt = now + CARD_TTL_SECONDS;
  await env.DB.prepare(
    'INSERT INTO cards (id, occasion, cover, title, note, manage_hash, locked, created_at, expires_at) ' +
      'VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7, ?8)',
  )
    .bind(id, parsed.data.occasion, parsed.data.cover, title, note, await sha256(manageKey), now, expiresAt)
    .run();
  return send({ id, manageKey, expiresAt }, 201);
}

async function getCard(request, env, now, send, id) {
  const card = await env.DB.prepare(
    'SELECT id, occasion, cover, title, note, manage_hash, locked, created_at, expires_at FROM cards WHERE id = ?1 AND expires_at > ?2',
  )
    .bind(id, now)
    .first();
  if (!card) return send({ error: 'not_found' }, 404);
  const { results } = await env.DB.prepare(
    'SELECT id, body, font, color, created_at FROM messages WHERE card_id = ?1 ORDER BY created_at, id',
  )
    .bind(id)
    .all();
  const key = bearer(request);
  return send({
    card: {
      id: card.id,
      occasion: card.occasion,
      cover: card.cover,
      title: card.title,
      note: card.note,
      locked: card.locked === 1,
      createdAt: card.created_at,
      expiresAt: card.expires_at,
    },
    messages: results.map((m) => ({ id: m.id, body: m.body, font: m.font, color: m.color, createdAt: m.created_at })),
    canManage: key ? (await sha256(key)) === card.manage_hash : false,
  });
}

async function updateCard(request, env, now, send, id) {
  const key = bearer(request);
  const parsed = await readJson(request);
  if (parsed.error) return send({ error: parsed.error }, parsed.status);
  if (typeof parsed.data.locked !== 'boolean') return send({ error: 'invalid' }, 400);
  if (!key) return send({ error: 'forbidden' }, 403);
  if (await overLimit(request, env, 'w', LIMITS.writesPerHour, now)) return send({ error: 'rate_limited' }, 429);
  const result = await env.DB.prepare('UPDATE cards SET locked = ?1 WHERE id = ?2 AND manage_hash = ?3 AND expires_at > ?4')
    .bind(parsed.data.locked ? 1 : 0, id, await sha256(key), now)
    .run();
  if (!result.meta.changes) return send({ error: 'forbidden' }, 403);
  return send({ ok: true, locked: parsed.data.locked });
}

async function deleteCard(request, env, now, send, id) {
  const key = bearer(request);
  if (!key) return send({ error: 'forbidden' }, 403);
  if (await overLimit(request, env, 'w', LIMITS.writesPerHour, now)) return send({ error: 'rate_limited' }, 429);
  const hash = await sha256(key);
  const results = await env.DB.batch([
    env.DB.prepare(
      'DELETE FROM messages WHERE card_id = ?1 AND EXISTS (SELECT 1 FROM cards WHERE id = ?1 AND manage_hash = ?2)',
    ).bind(id, hash),
    env.DB.prepare('DELETE FROM cards WHERE id = ?1 AND manage_hash = ?2').bind(id, hash),
  ]);
  if (!results[1].meta.changes) return send({ error: 'forbidden' }, 403);
  return send({ ok: true });
}

async function addMessage(request, env, now, send, id) {
  const parsed = await readJson(request);
  if (parsed.error) return send({ error: parsed.error }, parsed.status);
  const fields = messageFields(parsed.data);
  if (!fields) return send({ error: 'invalid' }, 400);
  if (await overLimit(request, env, 'w', LIMITS.writesPerHour, now)) return send({ error: 'rate_limited' }, 429);
  const card = await env.DB.prepare(
    'SELECT locked, (SELECT COUNT(*) FROM messages WHERE card_id = ?1) AS n FROM cards WHERE id = ?1 AND expires_at > ?2',
  )
    .bind(id, now)
    .first();
  if (!card) return send({ error: 'not_found' }, 404);
  if (card.locked) return send({ error: 'locked' }, 409);
  if (card.n >= LIMITS.messagesPerCard) return send({ error: 'full' }, 409);
  const messageId = randomId(12);
  const editKey = randomId(24);
  await env.DB.prepare(
    'INSERT INTO messages (id, card_id, body, font, color, edit_hash, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)',
  )
    .bind(messageId, id, fields.body, fields.font, fields.color, await sha256(editKey), now)
    .run();
  return send({ id: messageId, editKey, createdAt: now, ...fields }, 201);
}

async function editMessage(request, env, now, send, id, messageId) {
  const key = bearer(request);
  const parsed = await readJson(request);
  if (parsed.error) return send({ error: parsed.error }, parsed.status);
  const fields = messageFields(parsed.data);
  if (!fields) return send({ error: 'invalid' }, 400);
  if (!key) return send({ error: 'forbidden' }, 403);
  if (await overLimit(request, env, 'w', LIMITS.writesPerHour, now)) return send({ error: 'rate_limited' }, 429);
  const result = await env.DB.prepare(
    'UPDATE messages SET body = ?1, font = ?2, color = ?3, updated_at = ?4 ' +
      'WHERE id = ?5 AND card_id = ?6 AND edit_hash = ?7 ' +
      'AND EXISTS (SELECT 1 FROM cards WHERE id = ?6 AND locked = 0 AND expires_at > ?4)',
  )
    .bind(fields.body, fields.font, fields.color, now, messageId, id, await sha256(key))
    .run();
  if (!result.meta.changes) return send({ error: 'forbidden' }, 403);
  return send({ ok: true, id: messageId, ...fields });
}

async function deleteMessage(request, env, now, send, id, messageId) {
  const key = bearer(request);
  if (!key) return send({ error: 'forbidden' }, 403);
  if (await overLimit(request, env, 'w', LIMITS.writesPerHour, now)) return send({ error: 'rate_limited' }, 429);
  const result = await env.DB.prepare(
    'DELETE FROM messages WHERE id = ?1 AND card_id = ?2 ' +
      'AND (edit_hash = ?3 OR EXISTS (SELECT 1 FROM cards WHERE id = ?2 AND manage_hash = ?3))',
  )
    .bind(messageId, id, await sha256(key))
    .run();
  if (!result.meta.changes) return send({ error: 'forbidden' }, 403);
  return send({ ok: true });
}

export async function handle(request, env, now = Math.floor(Date.now() / 1000)) {
  const url = new URL(request.url);
  const cors = corsHeaders(request, env);
  const method = request.method;
  const send = (data, status = 200) => json(data, status, cors);

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  // The pipeline calls this after every deploy. Keep it working.
  if (method === 'GET' && url.pathname === '/health') {
    let db = false;
    try {
      const row = await env.DB.prepare('SELECT 1 AS ok').first();
      db = row?.ok === 1;
    } catch {
      db = false;
    }
    return send({ ok: true, db });
  }

  const parts = url.pathname.split('/').filter(Boolean);
  if (parts[0] !== 'cards' || parts.length > 4) return send({ error: 'not_found' }, 404);
  const [, id, sub, messageId] = parts;
  if (id !== undefined && !ID_RE.test(id)) return send({ error: 'not_found' }, 404);
  if (sub !== undefined && sub !== 'messages') return send({ error: 'not_found' }, 404);
  if (messageId !== undefined && !MESSAGE_ID_RE.test(messageId)) return send({ error: 'not_found' }, 404);

  // Writes are accepted only from pages of the app's own site.
  if (method !== 'GET' && request.headers.get('Origin') !== env.ALLOWED_ORIGIN) {
    return send({ error: 'forbidden_origin' }, 403);
  }

  try {
    if (parts.length === 1 && method === 'POST') return await createCard(request, env, now, send);
    if (parts.length === 2) {
      if (method === 'GET') return await getCard(request, env, now, send, id);
      if (method === 'PUT') return await updateCard(request, env, now, send, id);
      if (method === 'DELETE') return await deleteCard(request, env, now, send, id);
    }
    if (parts.length === 3 && method === 'POST') return await addMessage(request, env, now, send, id);
    if (parts.length === 4) {
      if (method === 'PUT') return await editMessage(request, env, now, send, id, messageId);
      if (method === 'DELETE') return await deleteMessage(request, env, now, send, id, messageId);
    }
    return send({ error: 'not_found' }, 404);
  } catch {
    // Most likely a free-plan limit or a database hiccup. The site shows a friendly message.
    return send({ error: 'unavailable' }, 503);
  }
}
