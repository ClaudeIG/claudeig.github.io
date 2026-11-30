// End-to-end check against a locally running Worker:
//   npx wrangler d1 migrations apply DB --local
//   npx wrangler dev --port 8787 --test-scheduled       (in another terminal)
//   node scripts/smoke.mjs
// Never point this at the live API: it creates and deletes a real card.
import assert from 'node:assert/strict';

const base = process.argv[2] || 'http://localhost:8787';
const origin = process.argv[3] || 'http://localhost:5173';
if (!/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(`${base}/`)) {
  console.error('Refusing to run against anything but localhost.');
  process.exit(1);
}

async function call(method, path, { body, key } = {}) {
  const headers = { Origin: origin };
  if (body) headers['Content-Type'] = 'application/json';
  if (key) headers.Authorization = `Bearer ${key}`;
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, cors: res.headers.get('Access-Control-Allow-Origin'), data: await res.json().catch(() => null) };
}

const health = await call('GET', '/health');
assert.deepEqual(health.data, { ok: true, db: true });

const pre = await fetch(`${base}/cards`, {
  method: 'OPTIONS',
  headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' },
});
assert.equal(pre.status, 204);
assert.match(pre.headers.get('Access-Control-Allow-Headers'), /Authorization/);

const created = await call('POST', '/cards', { body: { occasion: 'farewell', cover: 'sky', title: 'Smoke test', note: '' } });
assert.equal(created.status, 201, JSON.stringify(created));
assert.equal(created.cors, origin);
const { id, manageKey } = created.data;

const signed = await call('POST', `/cards/${id}/messages`, { body: { body: 'Hello\nfrom the smoke test 🎉', font: 'caveat', color: 'blue' } });
assert.equal(signed.status, 201, JSON.stringify(signed));
const second = await call('POST', `/cards/${id}/messages`, { body: { body: 'Second', font: 'serif', color: 'ink' } });

const edited = await call('PUT', `/cards/${id}/messages/${signed.data.id}`, { body: { body: 'Edited', font: 'indie', color: 'red' }, key: signed.data.editKey });
assert.equal(edited.status, 200, JSON.stringify(edited));
assert.equal((await call('PUT', `/cards/${id}/messages/${signed.data.id}`, { body: { body: 'Hijack', font: 'indie', color: 'red' }, key: second.data.editKey })).status, 403);

let read = await call('GET', `/cards/${id}`, { key: manageKey });
assert.equal(read.data.canManage, true);
assert.deepEqual(read.data.messages.map((m) => m.body), ['Edited', 'Second']);

assert.equal((await call('PUT', `/cards/${id}`, { body: { locked: true }, key: manageKey })).status, 200);
assert.equal((await call('POST', `/cards/${id}/messages`, { body: { body: 'Late', font: 'serif', color: 'ink' } })).status, 409);
assert.equal((await call('DELETE', `/cards/${id}/messages/${second.data.id}`, { key: manageKey })).status, 200);

const evil = await fetch(`${base}/cards`, { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' }, body: '{}' });
assert.equal(evil.status, 403);

assert.equal((await call('DELETE', `/cards/${id}`, { key: manageKey })).status, 200);
assert.equal((await call('GET', `/cards/${id}`)).status, 404);

// The scheduled clean-up (`wrangler dev --test-scheduled` exposes it at this path).
const cron = await fetch(`${base}/__scheduled?cron=17+*/6+*+*+*`).catch(() => null);
console.log(`scheduled handler: ${cron ? cron.status : 'not reachable'}`);
assert.equal((await call('GET', '/health')).data.db, true);

console.log('Smoke test passed.');
