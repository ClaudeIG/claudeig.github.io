import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CARD_TTL_SECONDS, LIMITS, cleanText, cleanup, handle } from '../src/api.js';

const ORIGIN = 'https://idangibauto.github.io';
const migrations = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

/** A small stand-in for D1 on top of Node's SQLite, running the real migrations. */
function makeEnv() {
  const db = new DatabaseSync(':memory:');
  for (const file of fs.readdirSync(migrations).sort()) {
    db.exec(fs.readFileSync(path.join(migrations, file), 'utf8'));
  }
  const prepare = (sql) => {
    let args = [];
    const statement = {
      bind(...values) {
        args = values;
        return statement;
      },
      async first() {
        return db.prepare(sql).get(...args) ?? null;
      },
      async all() {
        return { results: db.prepare(sql).all(...args) };
      },
      async run() {
        const r = db.prepare(sql).run(...args);
        return { success: true, meta: { changes: Number(r.changes) } };
      },
    };
    return statement;
  };
  return {
    ALLOWED_ORIGIN: ORIGIN,
    raw: db,
    DB: {
      prepare,
      async batch(statements) {
        const out = [];
        for (const s of statements) out.push(await s.run());
        return out;
      },
    },
  };
}

function call(env, method, pathname, { body, key, origin = ORIGIN, ip = '203.0.113.7', now } = {}) {
  const headers = { 'CF-Connecting-IP': ip };
  if (origin) headers.Origin = origin;
  if (key) headers.Authorization = `Bearer ${key}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const request = new Request(`https://api.example${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  return handle(request, env, now);
}

const CARD = { occasion: 'farewell', cover: 'sun', title: 'Good luck, Dana!', note: 'Sign by Thursday' };
const MESSAGE = { body: 'We will miss you!\n- The team', font: 'caveat', color: 'blue' };

async function newCard(env, extra) {
  const res = await call(env, 'POST', '/cards', { body: CARD, ...extra });
  assert.equal(res.status, 201);
  return res.json();
}

test('health reports ok and a working database', async () => {
  const res = await call(makeEnv(), 'GET', '/health');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, db: true });
});

test('health still answers when the database is down', async () => {
  const broken = { ALLOWED_ORIGIN: ORIGIN, DB: { prepare: () => { throw new Error('down'); } } };
  const res = await call(broken, 'GET', '/health');
  assert.deepEqual(await res.json(), { ok: true, db: false });
});

test('only the app site gets CORS access, and Authorization is allowed', async () => {
  const env = makeEnv();
  const ok = await call(env, 'OPTIONS', '/cards');
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.match(ok.headers.get('Access-Control-Allow-Headers'), /Authorization/);
  const other = await call(env, 'GET', '/health', { origin: 'https://evil.example' });
  assert.equal(other.headers.get('Access-Control-Allow-Origin'), null);
});

test('unknown paths return 404', async () => {
  const env = makeEnv();
  assert.equal((await call(env, 'GET', '/nope')).status, 404);
  assert.equal((await call(env, 'GET', '/cards/short')).status, 404);
  assert.equal((await call(env, 'GET', '/cards/abcdefghijklmnop')).status, 404);
});

test('writes from other origins or with no origin are refused', async () => {
  const env = makeEnv();
  assert.equal((await call(env, 'POST', '/cards', { body: CARD, origin: 'https://evil.example' })).status, 403);
  assert.equal((await call(env, 'POST', '/cards', { body: CARD, origin: null })).status, 403);
});

test('create, sign, read: the full happy path', async () => {
  const env = makeEnv();
  const now = 1_800_000_000;
  const card = await newCard(env, { now });
  assert.match(card.id, /^[0-9A-Za-z]{16}$/);
  assert.match(card.manageKey, /^[0-9A-Za-z]{24}$/);
  assert.equal(card.expiresAt, now + CARD_TTL_SECONDS);

  const signed = await call(env, 'POST', `/cards/${card.id}/messages`, { body: MESSAGE, now: now + 5 });
  assert.equal(signed.status, 201);
  const message = await signed.json();
  assert.match(message.editKey, /^[0-9A-Za-z]{24}$/);

  const read = await (await call(env, 'GET', `/cards/${card.id}`, { now: now + 10 })).json();
  assert.equal(read.card.title, CARD.title);
  assert.equal(read.card.note, CARD.note);
  assert.equal(read.card.locked, false);
  assert.equal(read.canManage, false);
  assert.deepEqual(read.messages, [{ id: message.id, body: MESSAGE.body, font: 'caveat', color: 'blue', createdAt: now + 5 }]);
  // No key or hash ever leaves the server.
  assert.doesNotMatch(JSON.stringify(read), /hash|Key/);

  const asOwner = await (await call(env, 'GET', `/cards/${card.id}`, { key: card.manageKey, now: now + 10 })).json();
  assert.equal(asOwner.canManage, true);
  const wrongKey = await (await call(env, 'GET', `/cards/${card.id}`, { key: message.editKey, now: now + 10 })).json();
  assert.equal(wrongKey.canManage, false);
});

test('keys are stored only as hashes, and no address is stored', async () => {
  const env = makeEnv();
  const card = await newCard(env);
  const message = await (await call(env, 'POST', `/cards/${card.id}/messages`, { body: MESSAGE })).json();
  const dump = JSON.stringify([
    env.raw.prepare('SELECT * FROM cards').all(),
    env.raw.prepare('SELECT * FROM messages').all(),
    env.raw.prepare('SELECT * FROM rate_limits').all(),
    env.raw.prepare('SELECT * FROM app_meta').all(),
  ]);
  assert.ok(!dump.includes(card.manageKey));
  assert.ok(!dump.includes(message.editKey));
  assert.ok(!dump.includes('203.0.113.7'));
});

test('invalid input is rejected', async () => {
  const env = makeEnv();
  const bad = [
    { ...CARD, title: '' },
    { ...CARD, title: '   ' },
    { ...CARD, title: 'x'.repeat(LIMITS.title + 1) },
    { ...CARD, note: 'x'.repeat(LIMITS.note + 1) },
    { ...CARD, occasion: 'heist' },
    { ...CARD, cover: 'url(evil)' },
    { ...CARD, title: 42 },
    [],
  ];
  for (const body of bad) assert.equal((await call(env, 'POST', '/cards', { body })).status, 400, JSON.stringify(body));
  assert.equal((await call(env, 'POST', '/cards', { body: '{not json' })).status, 400);
  assert.equal((await call(env, 'POST', '/cards', { body: { ...CARD, note: 'x'.repeat(5000) } })).status, 413);

  const card = await newCard(env);
  const badMessages = [
    { ...MESSAGE, body: '' },
    { ...MESSAGE, body: 'x'.repeat(LIMITS.body + 1) },
    { ...MESSAGE, font: 'comic' },
    { ...MESSAGE, color: '#fff' },
  ];
  for (const body of badMessages) {
    assert.equal((await call(env, 'POST', `/cards/${card.id}/messages`, { body })).status, 400, JSON.stringify(body));
  }
  assert.equal(env.raw.prepare('SELECT COUNT(*) AS n FROM messages').get().n, 0);
});

test('cleanText trims, normalises newlines and strips control characters', () => {
  assert.equal(cleanText('  hi\r\nthere\u0000 ‮ ', 50, true), 'hi\nthere');
  assert.equal(cleanText('a\n\n\n\n\nb', 50, true), 'a\n\nb');
  assert.equal(cleanText('one\ntwo', 50, false), 'one two');
  assert.equal(cleanText('😀'.repeat(10), 10, true), '😀'.repeat(10));
  assert.equal(cleanText('x'.repeat(11), 10, true), null);
  assert.equal(cleanText(undefined, 10, true), null);
});

test('a signer can edit and delete their own message; others cannot', async () => {
  const env = makeEnv();
  const card = await newCard(env);
  const a = await (await call(env, 'POST', `/cards/${card.id}/messages`, { body: MESSAGE })).json();
  const b = await (await call(env, 'POST', `/cards/${card.id}/messages`, { body: { ...MESSAGE, body: 'From B' } })).json();
  const edit = { body: 'Edited', font: 'serif', color: 'red' };

  assert.equal((await call(env, 'PUT', `/cards/${card.id}/messages/${a.id}`, { body: edit })).status, 403);
  assert.equal((await call(env, 'PUT', `/cards/${card.id}/messages/${a.id}`, { body: edit, key: b.editKey })).status, 403);
  // The organiser can remove messages but not rewrite them.
  assert.equal((await call(env, 'PUT', `/cards/${card.id}/messages/${a.id}`, { body: edit, key: card.manageKey })).status, 403);
  assert.equal((await call(env, 'PUT', `/cards/${card.id}/messages/${a.id}`, { body: edit, key: a.editKey })).status, 200);

  let read = await (await call(env, 'GET', `/cards/${card.id}`)).json();
  assert.equal(read.messages.find((m) => m.id === a.id).body, 'Edited');
  assert.equal(read.messages.find((m) => m.id === b.id).body, 'From B');

  assert.equal((await call(env, 'DELETE', `/cards/${card.id}/messages/${a.id}`, { key: b.editKey })).status, 403);
  assert.equal((await call(env, 'DELETE', `/cards/${card.id}/messages/${a.id}`, { key: a.editKey })).status, 200);
  assert.equal((await call(env, 'DELETE', `/cards/${card.id}/messages/${b.id}`, { key: card.manageKey })).status, 200);
  read = await (await call(env, 'GET', `/cards/${card.id}`)).json();
  assert.deepEqual(read.messages, []);
});

test("one card's keys do not work on another card", async () => {
  const env = makeEnv();
  const one = await newCard(env);
  const two = await newCard(env);
  const m = await (await call(env, 'POST', `/cards/${two.id}/messages`, { body: MESSAGE })).json();
  assert.equal((await call(env, 'DELETE', `/cards/${two.id}/messages/${m.id}`, { key: one.manageKey })).status, 403);
  assert.equal((await call(env, 'DELETE', `/cards/${one.id}/messages/${m.id}`, { key: one.manageKey })).status, 403);
  assert.equal((await call(env, 'PUT', `/cards/${two.id}`, { body: { locked: true }, key: one.manageKey })).status, 403);
  assert.equal((await call(env, 'DELETE', `/cards/${two.id}`, { key: one.manageKey })).status, 403);
  assert.equal((await call(env, 'GET', `/cards/${two.id}`)).status, 200);
});

test('locking stops new and edited messages; unlocking allows them again', async () => {
  const env = makeEnv();
  const card = await newCard(env);
  const m = await (await call(env, 'POST', `/cards/${card.id}/messages`, { body: MESSAGE })).json();
  assert.equal((await call(env, 'PUT', `/cards/${card.id}`, { body: { locked: true } })).status, 403);
  assert.equal((await call(env, 'PUT', `/cards/${card.id}`, { body: { locked: 'yes' }, key: card.manageKey })).status, 400);
  assert.equal((await call(env, 'PUT', `/cards/${card.id}`, { body: { locked: true }, key: card.manageKey })).status, 200);
  assert.equal((await (await call(env, 'GET', `/cards/${card.id}`)).json()).card.locked, true);

  const refused = await call(env, 'POST', `/cards/${card.id}/messages`, { body: MESSAGE });
  assert.equal(refused.status, 409);
  assert.equal((await refused.json()).error, 'locked');
  assert.equal((await call(env, 'PUT', `/cards/${card.id}/messages/${m.id}`, { body: MESSAGE, key: m.editKey })).status, 403);

  assert.equal((await call(env, 'PUT', `/cards/${card.id}`, { body: { locked: false }, key: card.manageKey })).status, 200);
  assert.equal((await call(env, 'POST', `/cards/${card.id}/messages`, { body: MESSAGE })).status, 201);
});

test('the organiser can delete the card with all its messages', async () => {
  const env = makeEnv();
  const card = await newCard(env);
  const other = await newCard(env);
  await call(env, 'POST', `/cards/${card.id}/messages`, { body: MESSAGE });
  await call(env, 'POST', `/cards/${other.id}/messages`, { body: MESSAGE });
  assert.equal((await call(env, 'DELETE', `/cards/${card.id}`)).status, 403);
  assert.equal((await call(env, 'DELETE', `/cards/${card.id}`, { key: other.manageKey })).status, 403);
  assert.equal(env.raw.prepare('SELECT COUNT(*) AS n FROM messages').get().n, 2);
  assert.equal((await call(env, 'DELETE', `/cards/${card.id}`, { key: card.manageKey })).status, 200);
  assert.equal((await call(env, 'GET', `/cards/${card.id}`)).status, 404);
  assert.equal(env.raw.prepare('SELECT COUNT(*) AS n FROM messages').get().n, 1);
  assert.equal(env.raw.prepare('SELECT COUNT(*) AS n FROM cards').get().n, 1);
});

test('a card stops accepting messages when it is full', async () => {
  const env = makeEnv();
  const card = await newCard(env);
  const insert = env.raw.prepare(
    "INSERT INTO messages (id, card_id, body, font, color, edit_hash, created_at) VALUES (?, ?, 'x', 'serif', 'ink', 'h', 1)",
  );
  for (let i = 0; i < LIMITS.messagesPerCard; i++) insert.run(`m${String(i).padStart(11, '0')}`, card.id);
  const res = await call(env, 'POST', `/cards/${card.id}/messages`, { body: MESSAGE });
  assert.equal(res.status, 409);
  assert.equal((await res.json()).error, 'full');
});

test('rate limits apply per address and per hour', async () => {
  const env = makeEnv();
  const now = 1_800_000_000;
  for (let i = 0; i < LIMITS.cardsPerHour; i++) {
    assert.equal((await call(env, 'POST', '/cards', { body: CARD, now })).status, 201);
  }
  assert.equal((await call(env, 'POST', '/cards', { body: CARD, now })).status, 429);
  // Another address is not affected, and the first is free again next hour.
  assert.equal((await call(env, 'POST', '/cards', { body: CARD, now, ip: '198.51.100.9' })).status, 201);
  assert.equal((await call(env, 'POST', '/cards', { body: CARD, now: now + 3600 })).status, 201);
});

test('expired cards are gone, and clean-up deletes them and the rate-limit rows', async () => {
  const env = makeEnv();
  const now = 1_800_000_000;
  const old = await newCard(env, { now });
  await call(env, 'POST', `/cards/${old.id}/messages`, { body: MESSAGE, now });
  const later = now + CARD_TTL_SECONDS + 1;
  const fresh = await newCard(env, { now: later });
  await call(env, 'POST', `/cards/${fresh.id}/messages`, { body: MESSAGE, now: later });

  assert.equal((await call(env, 'GET', `/cards/${old.id}`, { now: later })).status, 404);
  assert.equal((await call(env, 'POST', `/cards/${old.id}/messages`, { body: MESSAGE, now: later })).status, 404);

  const saltBefore = env.raw.prepare("SELECT value FROM app_meta WHERE key = 'rl_salt'").get().value;
  assert.ok(env.raw.prepare('SELECT COUNT(*) AS n FROM rate_limits').get().n > 0);
  await cleanup(env, later);
  assert.equal(env.raw.prepare('SELECT COUNT(*) AS n FROM rate_limits').get().n, 0);
  assert.notEqual(env.raw.prepare("SELECT value FROM app_meta WHERE key = 'rl_salt'").get().value, saltBefore);
  assert.deepEqual(env.raw.prepare('SELECT id FROM cards').all().map((r) => r.id), [fresh.id]);
  assert.equal(env.raw.prepare('SELECT COUNT(*) AS n FROM messages').get().n, 1);
  assert.equal((await call(env, 'GET', `/cards/${fresh.id}`, { now: later })).status, 200);
});

test('a database failure becomes a 503 the site can show nicely', async () => {
  const env = makeEnv();
  const card = await newCard(env);
  const broken = { ALLOWED_ORIGIN: ORIGIN, DB: { prepare: () => { throw new Error('limit reached'); } } };
  const res = await call(broken, 'GET', `/cards/${card.id}`);
  assert.equal(res.status, 503);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), ORIGIN);
});
