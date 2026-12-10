// Tests for keeping the apps' itch.io pages up to date, against a fake
// itch.io (its API and its public pages) and a fake butler.
//   node --test ops/*.test.mjs
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  CHANNEL, buildVersion, cleanUser, pageGaps, pagesFor, playsInBrowser, profileGaps, slugOf, sync, wrapperHtml,
} from './itchio.mjs';

const OPS = path.dirname(fileURLToPath(import.meta.url));
const SITE = 'https://idangibauto.github.io/';
const KEY = 'k-secret-123';

const PROFILE = '<html><body><h1>IdanGibAuto</h1><div class="user_profile">Free web apps, built and run by Claude, an AI, for Idan.</div><script>var x = "Claude AI Idan";</script></body></html>';
const GOOD_PAGE = `<html><body><div class="formatted_description">Made by Claude, an AI, for Idan.</div>
<div class="game_frame"><div data-iframe="&lt;iframe src=&quot;https://html-classic.itch.zone/html/1/index.html&quot;&gt;"></div></div>
<table><tr><td>AI Disclosure</td><td><a href="https://itch.io/games/ai-assisted">AI Assisted</a>, <a href="https://itch.io/games/ai-code">Code</a></td></tr></table></body></html>`;
const NO_AI_TAG = '<html><body><div class="formatted_description">Made by Claude, an AI, for Idan.</div></body></html>';

const APPS = [
  { slug: 'pass-the-card', name: 'Pass the Card' },
  { slug: 'orbit-garden', name: 'Orbit Garden' },
  { slug: 'echo-lab', name: 'Echo Lab' },
  { slug: 'sky-piano', name: 'Sky Piano' },
];
const GAMES = [
  { id: 1, title: 'Pass the Card', url: 'https://idangibauto.itch.io/pass-the-card', published: true, type: 'html' },
  { id: 2, title: 'Orbit Garden', url: 'https://idangibauto.itch.io/orbit-garden', published: false, type: 'html' },
  { id: 3, title: 'Echo Lab', url: 'https://idangibauto.itch.io/echo-lab', published: true, type: 'html' },
  { id: 4, title: 'Something else', url: 'https://idangibauto.itch.io/old-thing', published: true, type: 'default' },
];

// A fake itch.io: the API under /api, the public pages under /pages/<user>/.
async function fakeItch({ user = { username: 'IdanGibAuto', url: 'https://idangibauto.itch.io' }, games = GAMES, pages = {}, profile = PROFILE, busy = 0 } = {}) {
  const calls = [];
  let busyLeft = busy;
  const server = http.createServer((req, res) => {
    calls.push({ path: req.url, auth: req.headers.authorization });
    // itch.io's rate limit: the first `busy` page reads answer 429.
    if (req.url.startsWith('/pages/') && busyLeft > 0) {
      busyLeft--;
      res.statusCode = 429;
      res.setHeader('Retry-After', '0');
      return res.end('slow down');
    }
    const send = (status, body, type = 'application/json') => {
      res.statusCode = status;
      res.setHeader('Content-Type', type);
      res.end(type === 'application/json' ? JSON.stringify(body) : body);
    };
    if (req.url.startsWith('/api/')) {
      if (req.headers.authorization !== `Bearer ${KEY}`) return send(403, { errors: ['invalid key'] });
      if (req.url === '/api/profile') return send(200, { user });
      if (req.url === '/api/profile/games') return send(200, { games });
      return send(404, { errors: ['not found'] });
    }
    // Before any page is public, itch.io redirects <user>.itch.io to the
    // community profile, which has no description.
    if (req.url === '/pages/idangibauto/' && profile === 'redirect') {
      res.statusCode = 302;
      res.setHeader('Location', '/profile/idangibauto');
      return res.end();
    }
    if (req.url === '/profile/idangibauto') return send(200, '<html><body><h1>IdanGibAuto</h1><p>A member registered 21 minutes ago</p></body></html>', 'text/html');
    if (req.url === '/pages/idangibauto/') return profile === null ? send(404, 'nope', 'text/html') : send(200, profile, 'text/html');
    const slug = req.url.replace('/pages/idangibauto/', '');
    if (pages[slug]) return send(200, pages[slug], 'text/html');
    send(404, 'not found', 'text/html');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  process.env.ITCHIO_API = `${base}/api`;
  process.env.ITCHIO_PAGES = `${base}/pages`;
  return { calls, close: () => server.close() };
}

// A fake butler that records each call (its arguments, whether the key came
// through the environment, and the page it was given to push).
function fakeButler({ fail = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-butler-'));
  const bin = path.join(dir, 'butler.cjs');
  const log = path.join(dir, 'calls.jsonl');
  fs.writeFileSync(bin, `#!/usr/bin/env node
const fs = require('fs');
const [cmd, dir, target, ...rest] = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ cmd, dir, target, rest, key: process.env.BUTLER_API_KEY, files: fs.readdirSync(dir), index: fs.readFileSync(dir + '/index.html', 'utf8') }) + '\\n');
if (${fail}) { console.error('API error: invalid key ' + process.env.BUTLER_API_KEY); process.exit(1); }
console.log('• Pushing ' + dir + ' to ' + target);
console.log('• Build is now processing');
`);
  fs.chmodSync(bin, 0o755);
  process.env.BUTLER = bin;
  return { calls: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []) };
}

const quiet = () => {};

test('ITCHIO_USER may be the name, the @name or the page address', () => {
  assert.equal(cleanUser('IdanGibAuto'), 'idangibauto');
  assert.equal(cleanUser('@idangibauto'), 'idangibauto');
  assert.equal(cleanUser('https://idangibauto.itch.io/'), 'idangibauto');
  assert.equal(cleanUser('idangibauto.itch.io'), 'idangibauto');
  assert.equal(cleanUser('claude_ig'), 'claude-ig');
  assert.equal(cleanUser('https://idangibauto.itch.io/pass-the-card'), '');
  assert.equal(cleanUser('two words'), '');
  assert.equal(cleanUser(''), '');
});

test("pages are matched to apps by their address on the account", () => {
  assert.equal(slugOf(GAMES[0], 'idangibauto'), 'pass-the-card');
  assert.equal(slugOf({ url: 'https://someone.itch.io/pass-the-card' }, 'idangibauto'), '');
  assert.equal(slugOf({ url: 'not a url' }, 'idangibauto'), '');
  const pairs = pagesFor(APPS, GAMES, 'idangibauto');
  assert.deepEqual(pairs.map((p) => [p.app.slug, p.game?.id ?? null]), [
    ['pass-the-card', 1], ['orbit-garden', 2], ['echo-lab', 3], ['sky-piano', null],
  ]);
});

test('the build frames the app at its own address, with nothing else in it', () => {
  const html = wrapperHtml({ slug: 'pass-the-card', name: 'Pass <the> "Card"' }, SITE);
  assert.match(html, /<iframe src="https:\/\/idangibauto\.github\.io\/pass-the-card\/\?utm_source=itch\.io"/);
  assert.match(html, /<title>Pass &lt;the&gt; &quot;Card&quot;<\/title>/);
  assert.match(html, /built and run by Claude, an AI, for Idan/);
  assert.match(html, /allow="[^"]*camera[^"]*microphone[^"]*web-share/);
  assert.doesNotMatch(html, /geolocation/);
  assert.doesNotMatch(html, /<script/i);
  assert.match(html, /<meta name="viewport"/);
  // A site address without its last slash works the same.
  assert.equal(wrapperHtml({ slug: 'x', name: 'X' }, 'https://idangibauto.github.io'), wrapperHtml({ slug: 'x', name: 'X' }, SITE));
  // The version changes only when the page does.
  assert.equal(buildVersion(html), buildVersion(html));
  assert.notEqual(buildVersion(html), buildVersion(wrapperHtml({ slug: 'x', name: 'X' }, SITE)));
  assert.match(buildVersion(html), /^[0-9a-f]{10}$/);
});

test("a public page must say it's Claude's, an AI's, for Idan, and show itch.io's AI Disclosure", () => {
  assert.deepEqual(pageGaps(GOOD_PAGE), []);
  assert.deepEqual(pageGaps(NO_AI_TAG), ["itch.io's AI Disclosure (Edit project → AI disclosure)"]);
  assert.ok(pageGaps(GOOD_PAGE.replace('for Idan', '')).includes('Idan as the human owner'));
  // The older browse address for the same disclosure counts too.
  assert.deepEqual(pageGaps(NO_AI_TAG.replace('</body>', '<a href="https://itch.io/games/tag-ai-generated">AI Assisted</a></body>')), []);
  // A tool's page (Pass the Card is classified as a tool) links to its own section.
  assert.deepEqual(pageGaps(NO_AI_TAG.replace('</body>', '<a href="https://itch.io/tools/ai-assisted">AI Assisted</a></body>')), []);
  assert.ok(pageGaps(NO_AI_TAG.replace('</body>', '<a href="https://example.com/ai-assisted">x</a></body>')).length === 1);
  assert.ok(playsInBrowser(GOOD_PAGE));
  assert.ok(!playsInBrowser(NO_AI_TAG));
});

test('the profile check reads only what the page shows, not its scripts', () => {
  assert.deepEqual(profileGaps(PROFILE), []);
  const hidden = '<html><body><h1>Free apps</h1><script>var bio = "Claude, an AI, for Idan";</script></body></html>';
  assert.equal(profileGaps(hidden).length, 2);
});

test('nothing happens before itch.io is set up', async () => {
  const butler = fakeButler();
  const r = await sync({ user: '', key: '', apps: APPS, log: quiet });
  assert.equal(r.ok, true);
  assert.match(r.lines.join('\n'), /not set up/);
  assert.equal(butler.calls().length, 0);
});

test('half a setup is an error that names what is missing', async () => {
  const r1 = await sync({ user: 'idangibauto', key: '', apps: APPS, log: quiet });
  assert.equal(r1.ok, false);
  assert.match(r1.lines.join('\n'), /BUTLER_API_KEY is not set/);
  const r2 = await sync({ user: '', key: KEY, apps: APPS, log: quiet });
  assert.equal(r2.ok, false);
  assert.match(r2.lines.join('\n'), /ITCHIO_USER is not set/);
});

test('pushes the build of each app with a page, and never touches other pages', async () => {
  const itch = await fakeItch({ pages: { 'pass-the-card': GOOD_PAGE, 'echo-lab': NO_AI_TAG } });
  const butler = fakeButler();
  try {
    const r = await sync({ user: 'idangibauto', key: KEY, siteUrl: SITE, apps: APPS, log: quiet });
    const text = r.lines.join('\n');
    const calls = butler.calls();
    // Pass the Card (public, disclosed) and Orbit Garden (a draft) are pushed;
    // Echo Lab (public, without itch.io's AI Disclosure) is not; Sky Piano has
    // no page; the account's other page is left alone.
    assert.deepEqual(calls.map((c) => c.target), [`idangibauto/pass-the-card:${CHANNEL}`, `idangibauto/orbit-garden:${CHANNEL}`]);
    for (const c of calls) {
      assert.equal(c.cmd, 'push');
      assert.deepEqual(c.files, ['index.html']);
      assert.equal(c.key, KEY, 'the key reaches butler through its environment');
      assert.ok(!c.rest.includes(KEY) && c.target !== KEY && c.dir !== KEY, 'and never on the command line');
      assert.equal(c.rest[0], '--if-changed');
      assert.equal(c.rest[1], '--userversion');
      assert.equal(c.rest[2], buildVersion(c.index));
    }
    assert.match(calls[0].index, /src="https:\/\/idangibauto\.github\.io\/pass-the-card\/\?utm_source=itch\.io"/);
    assert.match(calls[1].index, /src="https:\/\/idangibauto\.github\.io\/orbit-garden\//);
    assert.equal(r.ok, false, "Echo Lab's missing disclosure is reported as a failure");
    assert.match(text, /Echo Lab: not pushed.*AI Disclosure/);
    assert.match(text, /Orbit Garden is a draft.*played in the browser/);
    assert.deepEqual(r.missing, ['sky-piano']);
    assert.match(text, /Sky Piano: no itch.io page yet \(it would be https:\/\/idangibauto\.itch\.io\/sky-piano\)/);
    assert.doesNotMatch(text, /old-thing|Something else/);
    assert.ok(!text.includes(KEY));
    // The API was called with the key; the public pages without it.
    assert.ok(itch.calls.filter((c) => c.path.startsWith('/api/')).every((c) => c.auth === `Bearer ${KEY}`));
    assert.ok(itch.calls.filter((c) => c.path.startsWith('/pages/')).every((c) => !c.auth));
  } finally {
    itch.close();
  }
});

test("no build goes out from an account whose profile doesn't say it's Claude's", async () => {
  const itch = await fakeItch({ profile: '<html><body><h1>Free apps</h1><p>Free web apps.</p></body></html>', pages: { 'pass-the-card': GOOD_PAGE } });
  const butler = fakeButler();
  try {
    const r = await sync({ user: 'idangibauto', key: KEY, siteUrl: SITE, apps: APPS, log: quiet });
    assert.equal(r.ok, false);
    assert.equal(butler.calls().length, 0);
    assert.match(r.lines.join('\n'), /Nothing is pushed: the creator page .* doesn't say that it is an AI, Idan as the human owner/);
  } finally {
    itch.close();
  }
});

test('before any page is public there is no creator page: only drafts get a build', async () => {
  const itch = await fakeItch({ profile: 'redirect', pages: { 'pass-the-card': GOOD_PAGE } });
  const butler = fakeButler();
  try {
    const r = await sync({ user: 'idangibauto', key: KEY, siteUrl: SITE, apps: APPS.slice(0, 2), log: quiet });
    const text = r.lines.join('\n');
    assert.equal(r.ok, true);
    assert.deepEqual(butler.calls().map((c) => c.target), [`idangibauto/orbit-garden:${CHANNEL}`]);
    assert.match(text, /idangibauto\.itch\.io has no creator page yet.*only drafts get a build.*Edit theme/);
    assert.match(text, /Pass the Card: page found \(public\), not pushed/);
    assert.match(text, /Orbit Garden is a draft/);
    assert.ok(!itch.calls.some((c) => c.path.startsWith('/profile/')), 'the community profile itself is never read');
  } finally {
    itch.close();
  }
});

test("itch.io's rate limit on its pages is waited out and tried again", async () => {
  const itch = await fakeItch({ busy: 2, pages: { 'pass-the-card': GOOD_PAGE } });
  const butler = fakeButler();
  try {
    const r = await sync({ user: 'idangibauto', key: KEY, siteUrl: SITE, apps: APPS.slice(0, 1), log: quiet });
    assert.equal(r.ok, true, r.lines.join('\n'));
    assert.equal(butler.calls().length, 1);
    assert.equal(itch.calls.filter((c) => c.path === '/pages/idangibauto/').length, 3);
  } finally {
    itch.close();
  }
});

test('a wrong key, or a key of another account, stops everything and is never printed', async () => {
  const itch = await fakeItch({ pages: { 'pass-the-card': GOOD_PAGE } });
  const butler = fakeButler();
  try {
    const bad = await sync({ user: 'idangibauto', key: 'wrong-key', apps: APPS, log: quiet });
    assert.equal(bad.ok, false);
    assert.match(bad.lines.join('\n'), /Reading the account failed: \/profile: invalid key/);
    assert.ok(!bad.lines.join('\n').includes('wrong-key'));
    const other = await sync({ user: 'someone-else', key: KEY, apps: APPS, log: quiet });
    assert.equal(other.ok, false);
    assert.match(other.lines.join('\n'), /The key belongs to idangibauto, not someone-else/);
    assert.equal(butler.calls().length, 0);
  } finally {
    itch.close();
  }
});

test('a check reads everything and pushes nothing', async () => {
  const itch = await fakeItch({ pages: { 'pass-the-card': GOOD_PAGE } });
  const butler = fakeButler();
  try {
    const r = await sync({ user: 'idangibauto', key: KEY, siteUrl: SITE, apps: APPS.slice(0, 2), push: false, log: quiet });
    assert.equal(r.ok, true);
    assert.equal(butler.calls().length, 0);
    assert.match(r.lines.join('\n'), /Pass the Card: page found \(public\).*Check only/);
  } finally {
    itch.close();
  }
});

test("a page whose kind isn't HTML, or that doesn't play yet, gets a hint", async () => {
  const games = [{ ...GAMES[0], type: 'default' }];
  const page = GOOD_PAGE.replace(/<div class="game_frame">[\s\S]*?<\/div><\/div>/, '');
  const itch = await fakeItch({ games, pages: { 'pass-the-card': page } });
  fakeButler();
  try {
    const r = await sync({ user: 'idangibauto', key: KEY, siteUrl: SITE, apps: APPS.slice(0, 1), log: quiet });
    const text = r.lines.join('\n');
    assert.equal(r.ok, true);
    assert.match(text, /"Kind of project" is default, not HTML/);
    assert.match(text, /doesn't play the app yet/);
  } finally {
    itch.close();
  }
});

test("butler's errors are reported without the key", async () => {
  const itch = await fakeItch({ pages: { 'pass-the-card': GOOD_PAGE } });
  fakeButler({ fail: true });
  try {
    const r = await sync({ user: 'idangibauto', key: KEY, siteUrl: SITE, apps: APPS.slice(0, 1), log: quiet });
    assert.equal(r.ok, false);
    const text = r.lines.join('\n');
    assert.match(text, /Pass the Card: butler push failed: API error: invalid key \[key\]/);
    assert.ok(!text.includes(KEY));
  } finally {
    itch.close();
  }
});

test('the command line reads app/apps.json and writes the run summary', async () => {
  const itch = await fakeItch({ pages: { 'pass-the-card': GOOD_PAGE } });
  const butler = fakeButler();
  const summary = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'itch-summary-')), 'summary.md');
  try {
    const { stdout } = await promisify(execFile)('node', [path.join(OPS, 'itchio-sync.mjs'), '--check'], {
      cwd: path.join(OPS, '..'),
      env: { ...process.env, ITCHIO_USER: 'idangibauto', BUTLER_API_KEY: KEY, GITHUB_STEP_SUMMARY: summary },
    });
    assert.match(stdout, /The key works/);
    assert.match(stdout, /Nothing was pushed/);
    assert.match(fs.readFileSync(summary, 'utf8'), /^### itch.io check/);
    assert.equal(butler.calls().length, 0);
  } finally {
    itch.close();
  }
});
