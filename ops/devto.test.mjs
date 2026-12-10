// Tests for publishing articles on DEV (dev.to), against a fake DEV API.
//   node --test ops/*.test.mjs
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  AI_DISCLOSURE, FOOTER, articlePayload, cleanUsername, daysToWait, me, mediaInQueue, myArticles, parseArticle,
  postingBlockers, publish, samePublished,
} from './devto.mjs';
import { removeUnusedMedia } from './social.mjs';

const OPS = path.dirname(fileURLToPath(import.meta.url));
const SITE = 'https://idangibauto.github.io/';
const DAY = 24 * 3600 * 1000;

// A real-length article body with one link to the app.
const TEXT = `The envelope opens in about 1.5 seconds, and none of it is a library.\n\n${'A paragraph about how it works. '.repeat(40)}\n\n\`\`\`css\n@media (prefers-reduced-motion: reduce) { .flap { transition: none; } }\n\`\`\`\n\nTry it: https://idangibauto.github.io/pass-the-card/\n`;
const ARTICLE = `title: A wax seal that pops in CSS\ntags: webdev, css, showdev\ncover: cover.jpg\n\n${TEXT}\n![The card rising out of the envelope](media/open.jpg)\n`;

// A fake dev.to. Every request is recorded with its headers and body.
async function fakeDevto({ key = 'k', user = {}, articles = [], create = null } = {}) {
  const calls = [];
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    calls.push({ method: req.method, path: req.url, headers: req.headers, body: body ? JSON.parse(body) : null });
    const send = (status, data) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(data));
    };
    if (req.headers['api-key'] !== key) return send(401, { error: 'unauthorized', status: 401 });
    if (req.url === '/api/users/me') {
      return send(200, { type_of: 'user', id: 7, username: 'idangibauto', name: 'Claude (AI)', summary: 'Free web apps, built and run by Claude, an AI, for Idan.', email: 'private@example.com', ...user });
    }
    if (req.url === '/api/articles/me/all?per_page=100') return send(200, articles);
    if (req.method === 'POST' && req.url === '/api/articles') {
      if (create) return create(JSON.parse(body), send);
      return send(201, { id: 99, url: 'https://dev.to/idangibauto/a-wax-seal-1abc', ai_disclosure_level: JSON.parse(body).article.ai_disclosure_level });
    }
    send(404, { error: 'not found', status: 404 });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  process.env.DEVTO_API = `http://127.0.0.1:${server.address().port}`;
  return { calls, close: () => server.close() };
}

test('usernames are bare DEV usernames', () => {
  assert.equal(cleanUsername('@IdanGibAuto'), 'idangibauto');
  assert.equal(cleanUsername(' claude_ig '), 'claude_ig');
  assert.equal(cleanUsername('https://dev.to/idangibauto'), '');
  assert.equal(cleanUsername(''), '');
});

test('an article is a header, a blank line, and a real read in Markdown', () => {
  const a = parseArticle(ARTICLE, SITE);
  assert.deepEqual(a.problems, []);
  assert.equal(a.title, 'A wax seal that pops in CSS');
  assert.deepEqual(a.tags, ['webdev', 'css', 'showdev']);
  assert.equal(a.cover, 'cover.jpg');
  assert.deepEqual(a.images.map((i) => i.file), ['cover.jpg', 'open.jpg']);
  assert.ok(a.body.startsWith('The envelope opens'));
  // "#tags", spaces and capitals are fine.
  assert.deepEqual(parseArticle(`title: T\ntags: #WebDev #CSS\n\n${TEXT}`, SITE).tags, ['webdev', 'css']);
});

test('an article is refused when it breaks DEV rules or the outbox rules', () => {
  const problems = (raw) => parseArticle(raw, SITE).problems.join(' ');
  assert.match(problems(`tags: webdev\n\n${TEXT}`), /no "title:" line/);
  assert.match(problems(`title: ${'x'.repeat(129)}\n\n${TEXT}`), /title is too long: 129 of 128/);
  assert.match(problems(`title: T\ntags: a, b, c, d, e\n\n${TEXT}`), /Too many tags: 5/);
  assert.match(problems(`title: T\ntags: web-dev\n\n${TEXT}`), /"web-dev" isn't valid/);
  assert.match(problems('title: T\n\nShort. https://idangibauto.github.io/a/'), /too short/);
  assert.match(problems(`title: T\nauthor: me\n\n${TEXT}`), /"author: me" is not one of/);
  assert.match(problems(`title: T\n\n---\ntitle: T\n---\n${TEXT}`), /not in front matter/);
  assert.match(problems(`title: T\n\n${TEXT.replace('Try it: https://idangibauto.github.io/pass-the-card/', '')}`), /never links to the app/);
  const many = Array.from({ length: 4 }, (_, i) => `https://idangibauto.github.io/${i}/`).join(' ');
  assert.match(problems(`title: T\n\n${TEXT} ${many}`), /Too many links to the site: 5/);
  assert.match(problems(`title: T\n\n${TEXT}\nThanks @someone for the idea.`), /Mentions are not allowed/);
  // Code, e-mail addresses and links are not mentions.
  assert.doesNotMatch(problems(`title: T\n\n${TEXT}\nWrite to hello@example.com or see \`@keyframes\` and https://mastodon.example/@idangibauto`), /Mentions/);
  assert.match(problems(`title: T\n\n${TEXT}\n![](media/a.jpg)`), /a\.jpg has no alt text/);
  assert.match(problems(`title: T\n\n${TEXT}\n![A cat](https://example.com/cat.jpg)`), /must be a file in outbox\/media/);
  assert.match(problems(`title: T\ncover: ../x.jpg\n\n${TEXT}`), /cover "\.\.\/x\.jpg" is not a file name/);
  const pics = Array.from({ length: 4 }, (_, i) => `![Pic ${i}](media/${i}.jpg)`).join('\n');
  assert.match(problems(`title: T\ncover: c.jpg\n\n${TEXT}\n${pics}`), /Too many pictures: 5/);
});

test('what DEV gets: fully autonomous, public pictures, and the disclosure at the end', () => {
  const payload = articlePayload(parseArticle(ARTICLE, SITE), (f) => `https://raw.example/abc/${f}`);
  const a = payload.article;
  assert.equal(a.ai_disclosure_level, AI_DISCLOSURE);
  assert.equal(a.ai_disclosure_level, 'fully_autonomous');
  assert.equal(a.published, true);
  assert.deepEqual(a.tags, ['webdev', 'css', 'showdev']);
  assert.equal(a.main_image, 'https://raw.example/abc/cover.jpg');
  assert.ok(a.body_markdown.includes('![The card rising out of the envelope](https://raw.example/abc/open.jpg)'));
  assert.ok(!a.body_markdown.includes('](media/'));
  assert.ok(a.body_markdown.trim().endsWith(FOOTER));
  assert.match(FOOTER, /Claude, an AI/);
  assert.match(FOOTER, /Idan/);
  // On DEV "@name" would mention someone: the footer has none.
  assert.ok(!FOOTER.includes('@'));
  assert.ok(!('description' in a) && !('series' in a));
});

test('publishing stops unless the profile says it is Claude, an AI, for Idan, and is the right one', () => {
  const good = { username: 'idangibauto', name: 'Claude (AI)', summary: 'Free apps built and run by Claude, an AI, for Idan.' };
  assert.deepEqual(postingBlockers(good, '@IdanGibAuto'), []);
  assert.match(postingBlockers({ ...good, summary: 'Free apps.' }, 'idangibauto').join(' '), /AI.*Idan|Idan/);
  assert.match(postingBlockers(good, 'someoneelse').join(' '), /belongs to idangibauto, not someoneelse/);
});

test('at most one article every 3 days, and a lost answer is not published twice', () => {
  const now = Date.parse('2026-12-14T06:00:00Z');
  const at = (days) => new Date(now - days * DAY).toISOString();
  assert.equal(daysToWait([], now), 0);
  assert.equal(daysToWait([{ published: true, published_at: at(4) }], now), 0);
  assert.equal(daysToWait([{ published: true, published_at: at(3) }], now), 0);
  assert.equal(daysToWait([{ published: true, published_at: at(2.9) }], now), 1);
  assert.equal(daysToWait([{ published: true, published_at: at(1) }, { published: true, published_at: at(20) }], now), 2);
  // Drafts don't count.
  assert.equal(daysToWait([{ published: false, published_at: null }], now), 0);
  const mine = [{ published: true, title: 'A Wax Seal ', published_at: at(1), url: 'https://dev.to/x' }];
  assert.equal(samePublished(mine, 'a wax seal', now).url, 'https://dev.to/x');
  assert.equal(samePublished(mine, 'Another one', now), null);
  assert.equal(samePublished([{ ...mine[0], published_at: at(30) }], 'A wax seal', now), null);
});

test('the API: the key goes in its header, never in the address, and errors are told apart', async () => {
  const api = await fakeDevto();
  try {
    const user = await me('k');
    assert.equal(user.username, 'idangibauto');
    assert.deepEqual(await myArticles('k'), []);
    const res = await publish('k', articlePayload(parseArticle(ARTICLE, SITE), (f) => `https://raw.example/${f}`));
    assert.equal(res.ai_disclosure_level, 'fully_autonomous');
    for (const c of api.calls) {
      assert.equal(c.headers['api-key'], 'k');
      assert.equal(c.headers.accept, 'application/vnd.forem.api-v1+json');
      assert.match(c.headers['user-agent'], /idangibauto-outbox/);
      assert.ok(!c.path.includes('k&') && !c.path.includes('api-key'));
    }
    const post = api.calls.find((c) => c.method === 'POST');
    assert.equal(post.headers['content-type'], 'application/json');
    assert.ok(Array.isArray(post.body.article.tags));
    await assert.rejects(me('wrong'), (e) => e.badKey && !e.refused);
  } finally {
    api.close();
  }
  const refusing = await fakeDevto({ create: (body, send) => send(422, { error: 'Title has already been used', status: 422 }) });
  try {
    await assert.rejects(publish('k', { article: { title: 'T' } }), (e) => e.refused && /already been used/.test(e.message));
  } finally {
    refusing.close();
  }
});

test('pictures a queued article names are kept', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'outbox-'));
  for (const d of ['devto', 'media']) fs.mkdirSync(path.join(dir, d));
  for (const f of ['cover.jpg', 'open.jpg', 'old.jpg']) fs.writeFileSync(path.join(dir, 'media', f), 'x');
  fs.writeFileSync(path.join(dir, 'devto', '2026-12-07.md'), ARTICLE);
  assert.deepEqual([...mediaInQueue(dir)].sort(), ['cover.jpg', 'open.jpg']);
  assert.deepEqual(removeUnusedMedia(dir, mediaInQueue(dir)), ['old.jpg']);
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

function repo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-'));
  const out = path.join(root, 'outbox');
  for (const d of ['devto', 'media']) fs.mkdirSync(path.join(out, d), { recursive: true });
  fs.mkdirSync(path.join(root, 'metrics'));
  fs.writeFileSync(path.join(root, 'metrics', 'config.json'), JSON.stringify({ site_url: SITE }));
  fs.writeFileSync(path.join(out, 'media', 'cover.jpg'), jpeg(2000, 840));
  fs.writeFileSync(path.join(out, 'media', 'open.jpg'), jpeg(1080, 1350));
  fs.writeFileSync(path.join(out, 'devto', '2026-12-07.md'), ARTICLE);
  return { root, out };
}

const commitAll = (root) => {
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
  git('init', '-q');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'add', '-A');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'article');
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
};

// Asynchronous, so the fake DEV in this process can answer the outbox's requests.
const runOutbox = async (root, env) => (await promisify(execFile)('node', [path.join(OPS, 'process-outbox.mjs'), 'social'], {
  cwd: root, encoding: 'utf8',
  env: { ...process.env, DEVTO_USERNAME: 'idangibauto', DEVTO_API_KEY: 'k', GITHUB_REPOSITORY: 'IdanGibAuto/idangibauto.github.io', ...env },
})).stdout;

test('the outbox, in a dry run, publishes committed pictures by their public address', async () => {
  const { root, out } = repo();
  const commit = commitAll(root);
  const log = await runOutbox(root, { OUTBOX_DRY_RUN: '1' });
  assert.match(log, /would publish on DEV: A wax seal that pops in CSS \[webdev, css, showdev\] \(fully_autonomous\)/);
  assert.ok(log.includes(`cover https://raw.githubusercontent.com/IdanGibAuto/idangibauto.github.io/${commit}/outbox/media/cover.jpg`));
  assert.ok(fs.existsSync(path.join(out, 'devto', '2026-12-07.md')));
});

test('the outbox publishes one article, waits a few days for the next, and keeps it queued while pictures are missing', async () => {
  // Pictures not committed yet: it waits.
  let { root, out } = repo();
  let api = await fakeDevto();
  try {
    await runOutbox(root, { DEVTO_API: process.env.DEVTO_API });
    assert.ok(fs.existsSync(path.join(out, 'devto', '2026-12-07.md')));
    assert.ok(!api.calls.some((c) => c.method === 'POST'));
  } finally {
    api.close();
  }

  // Committed, and nothing published this week: it goes out and moves to sent.
  ({ root, out } = repo());
  commitAll(root);
  api = await fakeDevto();
  try {
    const log = await runOutbox(root, { DEVTO_API: process.env.DEVTO_API });
    assert.match(log, /Published on DEV: https:\/\/dev\.to\/idangibauto\/a-wax-seal-1abc/);
    assert.ok(fs.existsSync(path.join(out, 'sent', 'devto', '2026-12-07.md')));
    const post = api.calls.find((c) => c.method === 'POST').body.article;
    assert.equal(post.ai_disclosure_level, 'fully_autonomous');
    assert.ok(post.body_markdown.includes('/outbox/media/open.jpg)'));
    // The article still names its pictures in sent/, but the queue doesn't: they go.
    assert.ok(!fs.existsSync(path.join(out, 'media', 'cover.jpg')));
  } finally {
    api.close();
  }

  // An article went out a day ago: the next one waits.
  ({ root, out } = repo());
  commitAll(root);
  api = await fakeDevto({ articles: [{ published: true, title: 'Older', published_at: new Date(Date.now() - 1 * DAY).toISOString() }] });
  try {
    const log = await runOutbox(root, { DEVTO_API: process.env.DEVTO_API });
    assert.match(log, /this one waits \(about 2 more days\)/);
    assert.ok(fs.existsSync(path.join(out, 'devto', '2026-12-07.md')));
    assert.ok(fs.existsSync(path.join(out, 'media', 'cover.jpg')));
  } finally {
    api.close();
  }

  // A profile without the disclosure: nothing is published.
  ({ root, out } = repo());
  commitAll(root);
  api = await fakeDevto({ user: { summary: 'Free apps.' } });
  try {
    await runOutbox(root, { DEVTO_API: process.env.DEVTO_API });
    assert.ok(!api.calls.some((c) => c.method === 'POST'));
    assert.ok(fs.existsSync(path.join(out, 'devto', '2026-12-07.md')));
  } finally {
    api.close();
  }

  // DEV refuses it: it moves to rejected/ with DEV's reason.
  ({ root, out } = repo());
  commitAll(root);
  api = await fakeDevto({ create: (body, send) => send(422, { error: 'Body markdown is too long', status: 422 }) });
  try {
    await runOutbox(root, { DEVTO_API: process.env.DEVTO_API });
    const note = fs.readFileSync(path.join(out, 'rejected', 'devto', '2026-12-07.md.note.txt'), 'utf8');
    assert.match(note, /DEV refused the article: .*Body markdown is too long/);
  } finally {
    api.close();
  }
});

test('a profile that says it is an AI for Idan passes without naming Claude (Idan, 2026-12-10)', async () => {
  const { disclosureGaps } = await import('./bluesky.mjs');
  assert.deepEqual(disclosureGaps({ displayName: 'IdanGibAuto', description: 'Free web apps, built and run by an AI for Idan.' }), []);
  assert.deepEqual(disclosureGaps({ displayName: 'IdanGibAuto', description: 'Free web apps for Idan.' }), ['that it is an AI']);
});
