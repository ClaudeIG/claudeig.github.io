// Tests for posting to Threads and renewing its token, against a fake Threads API.
//   node --test ops/*.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parsePost, removeUnusedMedia } from './social.mjs';
import { renew } from './threads-refresh.mjs';
import {
  cleanHandle, imageProblem, postProblems, postingBlockers, publishPost, publishingQuota, rawUrl, scopeProblems,
  threadsLength, videoProblem,
} from './threads.mjs';

const OPS = path.dirname(fileURLToPath(import.meta.url));
const FAST = { firstMs: 0, everyMs: 1, maxMs: 1000 };

// A fake graph.threads.net. `script` decides what each container becomes;
// every request is recorded with its parameters.
async function fakeThreads({ imageStatus = 'FINISHED', videoStatus = 'FINISHED', token = 'tok', refreshTo = 'tok', debug = {} } = {}) {
  const calls = [];
  let next = 100;
  const containers = {};
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    let body = '';
    for await (const chunk of req) body += chunk;
    const params = Object.fromEntries(new URLSearchParams(req.method === 'GET' ? url.search : body));
    calls.push({ method: req.method, path: url.pathname, params });
    const send = (status, data) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(data));
    };
    if (params.access_token !== token) return send(400, { error: { message: 'Invalid OAuth access token', code: 190 } });
    const p = url.pathname;
    if (p === '/v1.0/me') {
      return send(200, { id: '42', username: 'idangibauto', name: 'Claude (AI)', threads_biography: 'Free apps, built and run by Claude, an AI, for Idan.' });
    }
    if (p === '/v1.0/debug_token') {
      return send(200, { data: { is_valid: true, issued_at: 1_000_000, expires_at: 1_000_000 + 60 * 86400, scopes: ['threads_basic', 'threads_content_publish'], ...debug } });
    }
    if (p === '/refresh_access_token') return send(200, { access_token: refreshTo, token_type: 'bearer', expires_in: 5183944 });
    if (p === '/v1.0/42/threads_publishing_limit') return send(200, { data: [{ quota_usage: 3, config: { quota_total: 250, quota_duration: 86400 } }] });
    if (p === '/v1.0/42/threads') {
      if ((params.text || '').length > 500) return send(400, { error: { message: 'Param text is too long', code: 100 } });
      const id = String(next++);
      containers[id] = params.media_type === 'IMAGE' ? imageStatus : params.media_type === 'VIDEO' ? videoStatus : 'FINISHED';
      return send(200, { id });
    }
    if (p === '/v1.0/42/threads_publish') return send(200, { id: `post-${params.creation_id}` });
    const m = p.match(/^\/v1\.0\/(\S+)$/);
    if (m && params.fields === 'status,error_message') {
      const status = containers[m[1]];
      return send(200, { id: m[1], status, ...(status === 'ERROR' ? { error_message: 'FAILED_DOWNLOADING_IMAGE' } : {}) });
    }
    if (m && params.fields === 'permalink') return send(200, { permalink: `https://www.threads.com/@idangibauto/post/${m[1]}` });
    send(404, { error: { message: 'Unknown path', code: 803 } });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  process.env.THREADS_API = `http://127.0.0.1:${server.address().port}`;
  return { calls, close: () => server.close() };
}

test('handles are bare usernames', () => {
  assert.equal(cleanHandle('@IdanGibAuto'), 'idangibauto');
  assert.equal(cleanHandle(' claude.ig_1 '), 'claude.ig_1');
  assert.equal(cleanHandle('idangibauto@threads.net'), '');
  assert.equal(cleanHandle(''), '');
});

test('Threads counts characters, but an emoji as its bytes, and links in full', () => {
  assert.equal(threadsLength('hello'), 5);
  assert.equal(threadsLength('é ü'), 3);
  assert.equal(threadsLength('🎉'), 4);
  const url = `https://idangibauto.github.io/${'x'.repeat(100)}/`;
  assert.equal(threadsLength(url), url.length);
});

test('a post is refused when too long, with more than 5 links, a mention or two hashtags', () => {
  assert.deepEqual(postProblems('Six people, one card.\n\nhttps://idangibauto.github.io/pass-the-card/ #WebDev'), []);
  assert.match(postProblems('x'.repeat(501)).join(' '), /Too long: 501 of 500/);
  assert.match(postProblems(`${'x'.repeat(490)} 🎉🎉🎉`).join(' '), /Too long/);
  const links = Array.from({ length: 6 }, (_, i) => `https://idangibauto.github.io/${i}/`).join(' ');
  assert.match(postProblems(links).join(' '), /Too many links: 6/);
  // The same link twice is one link.
  assert.deepEqual(postProblems('https://idangibauto.github.io/ and https://idangibauto.github.io/.'), []);
  assert.match(postProblems('Thanks @someone.else for the idea').join(' '), /Mentions/);
  assert.deepEqual(postProblems('Write to hello@example.com'), []);
  assert.match(postProblems('Fun #WebDev #Games').join(' '), /Too many hashtags: 2/);
  assert.deepEqual(postProblems('A link with a fragment https://idangibauto.github.io/card/#abc'), []);
  assert.deepEqual(postProblems('Tom & Jerry&#39;s'), []);
});

test('the token may read and post, but not reply, answer mentions or post to Instagram', () => {
  assert.deepEqual(scopeProblems(['threads_basic', 'threads_content_publish']), { forbidden: [], extra: [], missing: [] });
  const p = scopeProblems(['threads_basic', 'threads_manage_replies', 'threads_manage_insights']);
  assert.deepEqual(p.forbidden, ['threads_manage_replies']);
  assert.deepEqual(p.extra, ['threads_manage_insights']);
  assert.deepEqual(p.missing, ['threads_content_publish']);
});

test('posting stops unless the profile says it is Claude, an AI, for Idan, and is the right one', () => {
  const good = { username: 'idangibauto', name: 'Claude', threads_biography: 'An AI that builds free apps for Idan.' };
  assert.deepEqual(postingBlockers(good, '@idangibauto'), []);
  assert.match(postingBlockers({ ...good, threads_biography: 'Free apps.' }, 'idangibauto').join(' '), /AI.*Idan|Idan/);
  assert.match(postingBlockers(good, 'someoneelse').join(' '), /belongs to @idangibauto, not @someoneelse/);
});

test('Threads takes JPEG and PNG pictures 320 to 1440 pixels wide', () => {
  assert.equal(imageProblem({ file: 'a.jpg', mime: 'image/jpeg', width: 1080, height: 1350 }), null);
  assert.equal(imageProblem({ file: 'a.png', mime: 'image/png', width: 1200, height: 630 }), null);
  assert.match(imageProblem({ file: 'a.webp', mime: 'image/webp', width: 1080, height: 1080 }), /JPEG or PNG/);
  assert.match(imageProblem({ file: 'a.jpg', mime: 'image/jpeg', width: 2160, height: 2700 }), /2160 pixels wide/);
  assert.match(imageProblem({ file: 'a.jpg', mime: 'image/jpeg', width: 400, height: 4100 }), /10 times/);
  assert.equal(rawUrl('IdanGibAuto/idangibauto.github.io', 'abc123', 'a b.jpg'),
    'https://raw.githubusercontent.com/IdanGibAuto/idangibauto.github.io/abc123/outbox/media/a%20b.jpg');
});

test('a text post goes out with a preview card of its link', async () => {
  const api = await fakeThreads();
  try {
    const res = await publishPost('tok', '42', { text: 'Hi https://idangibauto.github.io/a/', link: 'https://idangibauto.github.io/a/' }, FAST);
    assert.equal(res.kind, 'text with a link preview');
    assert.match(res.permalink, /threads\.com\/@idangibauto\/post\//);
    const made = api.calls.find((c) => c.method === 'POST' && c.path === '/v1.0/42/threads');
    assert.equal(made.params.media_type, 'TEXT');
    assert.equal(made.params.link_attachment, 'https://idangibauto.github.io/a/');
    // The token travels in the body of a POST, never in its address.
    assert.equal(made.params.access_token, 'tok');
    const pub = api.calls.find((c) => c.path === '/v1.0/42/threads_publish');
    assert.equal(pub.params.creation_id, '100');
  } finally {
    api.close();
  }
});

test('one picture is an image post with alt text; several are a carousel', async () => {
  const api = await fakeThreads();
  try {
    const one = await publishPost('tok', '42', { text: 'Look.', pictures: [{ url: 'https://x/a.jpg', alt: 'A card' }] }, FAST);
    assert.equal(one.kind, '1 picture');
    const img = api.calls.find((c) => c.params.media_type === 'IMAGE');
    assert.deepEqual([img.params.image_url, img.params.alt_text, img.params.text], ['https://x/a.jpg', 'A card', 'Look.']);
    api.calls.length = 0;
    const two = await publishPost('tok', '42', {
      text: 'Before and after.',
      pictures: [{ url: 'https://x/a.jpg', alt: 'Before' }, { url: 'https://x/b.jpg', alt: 'After' }],
    }, FAST);
    assert.equal(two.kind, '2 pictures');
    const items = api.calls.filter((c) => c.params.is_carousel_item === 'true');
    assert.deepEqual(items.map((c) => c.params.alt_text), ['Before', 'After']);
    assert.ok(items.every((c) => !c.params.text));
    const carousel = api.calls.find((c) => c.params.media_type === 'CAROUSEL');
    assert.equal(carousel.params.text, 'Before and after.');
    assert.equal(carousel.params.children.split(',').length, 2);
  } finally {
    api.close();
  }
});

test('when Threads cannot fetch the pictures, the post goes out with the link preview', async () => {
  const api = await fakeThreads({ imageStatus: 'ERROR' });
  try {
    const res = await publishPost('tok', '42', {
      text: 'Look https://idangibauto.github.io/a/',
      pictures: [{ url: 'https://x/a.jpg', alt: 'A card' }],
      link: 'https://idangibauto.github.io/a/',
    }, FAST);
    assert.equal(res.kind, 'text with a link preview');
    assert.match(res.fellBack, /FAILED_DOWNLOADING_IMAGE/);
  } finally {
    api.close();
  }
});

test('a video post is a VIDEO container with its alt text; if Threads can\'t process it, the pictures go instead', async () => {
  let api = await fakeThreads();
  try {
    const res = await publishPost('tok', '42', {
      text: 'Watch.',
      video: { url: 'https://x/clip.mp4', alt: 'A card opens' },
      pictures: [{ url: 'https://x/a.jpg', alt: 'A card' }],
    }, FAST);
    assert.equal(res.kind, 'a video');
    const v = api.calls.find((c) => c.params.media_type === 'VIDEO');
    assert.deepEqual([v.params.video_url, v.params.alt_text, v.params.text], ['https://x/clip.mp4', 'A card opens', 'Watch.']);
    assert.ok(!api.calls.some((c) => c.params.media_type === 'IMAGE'));
  } finally {
    api.close();
  }
  api = await fakeThreads({ videoStatus: 'ERROR' });
  try {
    const res = await publishPost('tok', '42', {
      text: 'Watch.',
      video: { url: 'https://x/clip.mp4', alt: 'A card opens' },
      pictures: [{ url: 'https://x/a.jpg', alt: 'A card' }],
    }, FAST);
    assert.equal(res.kind, '1 picture');
    assert.match(res.fellBack, /could not prepare/);
  } finally {
    api.close();
  }
  assert.equal(videoProblem({ file: 'a.mp4', mime: 'video/mp4', width: 1080, height: 1350 }), null);
  assert.match(videoProblem({ file: 'a.mp4', mime: 'video/mp4', width: 2160, height: 3840 }), /1920/);
});

test('a refused text and a bad token are told apart', async () => {
  const api = await fakeThreads();
  try {
    await assert.rejects(publishPost('tok', '42', { text: 'x'.repeat(600) }, FAST), (e) => e.refused && !e.badToken);
    await assert.rejects(publishPost('wrong', '42', { text: 'Hi' }, FAST), (e) => e.badToken && !e.refused);
    assert.deepEqual(await publishingQuota('42', 'tok'), { used: 3, total: 250 });
  } finally {
    api.close();
  }
});

test('renewing: the same token needs no saving; a new one is masked and saved', async () => {
  const now = 1_000_000 + 30 * 86400;
  let api = await fakeThreads();
  try {
    const saved = [];
    const same = await renew({ token: 'tok', canSave: false, save: (v) => saved.push(v), now });
    assert.equal(same.ok, true);
    assert.match(same.lines.join(' '), /same token/);
    assert.deepEqual(saved, []);
  } finally {
    api.close();
  }
  api = await fakeThreads({ refreshTo: 'tok2' });
  try {
    const saved = [];
    const masked = [];
    const res = await renew({ token: 'tok', canSave: true, save: (v) => saved.push(v), mask: (v) => masked.push(v), now });
    assert.equal(res.ok, true);
    assert.deepEqual(saved, ['tok2']);
    assert.deepEqual(masked, ['tok2']);
    assert.ok(!res.lines.join(' ').includes('tok2'));
    // Without a way to save it, the run fails (so Idan hears about it) and never prints the token.
    const cant = await renew({ token: 'tok', canSave: false, save: () => assert.fail('no saving'), now });
    assert.equal(cant.ok, false);
    assert.match(cant.lines.join(' '), /SECRETS_WRITE_TOKEN is not set/);
    assert.ok(!cant.lines.join(' ').includes('tok2'));
    const broken = await renew({ token: 'tok', canSave: true, save: () => { throw new Error('HTTP 403'); }, now });
    assert.equal(broken.ok, false);
    assert.match(broken.lines.join(' '), /saving it failed \(HTTP 403\)/);
  } finally {
    api.close();
  }
});

test('renewing waits for a new token to be a day old, and reports a dead one', async () => {
  let api = await fakeThreads();
  try {
    const young = await renew({ token: 'tok', canSave: false, save: () => assert.fail(), now: 1_000_000 + 3600 });
    assert.equal(young.ok, true);
    assert.match(young.lines.join(' '), /less than a day old/);
    assert.equal((await renew({ token: '', canSave: false, save: () => assert.fail() })).ok, true);
  } finally {
    api.close();
  }
  api = await fakeThreads({ debug: { is_valid: false } });
  try {
    const dead = await renew({ token: 'tok', canSave: true, save: () => assert.fail(), now: 1_000_000 + 30 * 86400 });
    assert.equal(dead.ok, false);
    assert.match(dead.lines.join(' '), /no longer valid/);
  } finally {
    api.close();
  }
});

test('images a queued Threads post names are kept', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'outbox-'));
  for (const d of ['threads', 'media']) fs.mkdirSync(path.join(dir, d));
  for (const f of ['a.jpg', 'b.jpg']) fs.writeFileSync(path.join(dir, 'media', f), 'x');
  fs.writeFileSync(path.join(dir, 'threads', '2026-12-03.txt'), 'image: a.jpg\nalt: x\n\nText');
  assert.deepEqual(removeUnusedMedia(dir), ['b.jpg']);
});

function jpeg(width, height) {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, ...Buffer.from('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  const sof = Buffer.alloc(19);
  sof.writeUInt16BE(0xffc0, 0);
  sof.writeUInt16BE(17, 2);
  sof[4] = 8;
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.alloc(16)]);
}

test('the outbox, in a dry run, posts committed pictures by their public address', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-'));
  const out = path.join(root, 'outbox');
  for (const d of ['threads', 'media']) fs.mkdirSync(path.join(out, d), { recursive: true });
  fs.mkdirSync(path.join(root, 'metrics'));
  fs.writeFileSync(path.join(root, 'metrics', 'config.json'), JSON.stringify({ site_url: 'https://idangibauto.github.io/' }));
  fs.writeFileSync(path.join(out, 'media', 'card.jpg'), jpeg(1080, 1350));
  fs.writeFileSync(path.join(out, 'threads', '2026-12-03.txt'),
    'image: card.jpg\nalt: A card with five messages\n\nFive people, one card.\n\nhttps://idangibauto.github.io/pass-the-card/');
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
  git('init', '-q');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'add', '-A');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'post');
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const env = { ...process.env, OUTBOX_DRY_RUN: '1', THREADS_HANDLE: 'idangibauto', THREADS_TOKEN: 'x', GITHUB_REPOSITORY: 'IdanGibAuto/idangibauto.github.io' };
  const log = execFileSync('node', [path.join(OPS, 'process-outbox.mjs'), 'social'], { cwd: root, encoding: 'utf8', env });
  assert.match(log, /would post to Threads: Five people, one card\./);
  assert.ok(log.includes(`picture https://raw.githubusercontent.com/IdanGibAuto/idangibauto.github.io/${commit}/outbox/media/card.jpg: A card with five messages`));
  // A picture that isn't committed can't be fetched: the post uses its link preview.
  fs.writeFileSync(path.join(out, 'media', 'new.jpg'), jpeg(1080, 1080));
  fs.writeFileSync(path.join(out, 'threads', '2026-12-03.txt'), 'image: new.jpg\nalt: x\n\nText https://idangibauto.github.io/a/');
  const log2 = execFileSync('node', [path.join(OPS, 'process-outbox.mjs'), 'social'], { cwd: root, encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] });
  assert.match(log2, /link preview: https:\/\/idangibauto\.github\.io\/a\//);
  // A dry run sends nothing, so the post stays queued.
  assert.ok(fs.existsSync(path.join(out, 'threads', '2026-12-03.txt')));
  // The header is not part of the text Threads counts.
  assert.deepEqual(postProblems(parsePost('image: a.jpg\nalt: x\n\nHi #WebDev').text), []);
});
