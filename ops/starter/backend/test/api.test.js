import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handle } from '../src/api.js';

const env = {
  ALLOWED_ORIGIN: 'https://claudeig.github.io',
  DB: { prepare: () => ({ first: async () => ({ ok: 1 }) }) },
};

test('health reports ok and a working database', async () => {
  const res = await handle(new Request('https://api.example/health'), env);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, db: true });
});

test('health still answers when the database is down', async () => {
  const broken = { ...env, DB: { prepare: () => { throw new Error('down'); } } };
  const res = await handle(new Request('https://api.example/health'), broken);
  assert.deepEqual(await res.json(), { ok: true, db: false });
});

test('only the app site gets CORS access', async () => {
  const ok = await handle(new Request('https://api.example/health', { headers: { Origin: env.ALLOWED_ORIGIN } }), env);
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), env.ALLOWED_ORIGIN);
  const other = await handle(new Request('https://api.example/health', { headers: { Origin: 'https://evil.example' } }), env);
  assert.equal(other.headers.get('Access-Control-Allow-Origin'), null);
});

test('unknown paths return 404', async () => {
  const res = await handle(new Request('https://api.example/nope'), env);
  assert.equal(res.status, 404);
});
