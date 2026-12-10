// Tests for clips in posts, links marked with their channel, and Bluesky's
// video service (against a fake one).
//   node --test ops/*.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { postEmbed, trackFacets, uploadVideo, videoLimits } from './bluesky.mjs';
import { articlePayload, parseArticle } from './devto.mjs';
import {
  loadImages, loadVideo, MAX_VIDEO_BYTES, parsePost, postLang, removeUnusedMedia, tagSiteLinks, trackedUrl, videoInfo,
} from './social.mjs';

const OPS = path.dirname(fileURLToPath(import.meta.url));
const SITE = 'https://idangibauto.github.io/';

// A minimal MP4: ftyp, then moov (mvhd, one video trak) and mdat, in the
// order asked. Enough for videoInfo; no player would play it.
function box(type, ...parts) {
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(8 + body.length, 0);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, body]);
}
function mp4({ width = 1080, height = 1350, seconds = 8, faststart = true, mdat = 64 } = {}) {
  const mvhd = Buffer.alloc(100);
  mvhd.writeUInt32BE(1000, 12); // timescale
  mvhd.writeUInt32BE(Math.round(seconds * 1000), 16); // duration
  const tkhd = Buffer.alloc(84);
  tkhd.writeUInt32BE(width * 65536, 76);
  tkhd.writeUInt32BE(height * 65536, 80);
  const hdlr = Buffer.alloc(24);
  hdlr.write('vide', 8, 'latin1');
  const moov = box('moov', box('mvhd', mvhd), box('trak', box('tkhd', tkhd), box('mdia', box('hdlr', hdlr))));
  const ftyp = box('ftyp', Buffer.from('isom\0\0\x02\0isomiso2avc1mp41', 'latin1'));
  const data = box('mdat', Buffer.alloc(mdat));
  return Buffer.concat(faststart ? [ftyp, moov, data] : [ftyp, data, moov]);
}

function tmpRepo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-'));
  const out = path.join(root, 'outbox');
  for (const d of ['bluesky', 'mastodon', 'threads', 'telegram', 'devto', 'media']) fs.mkdirSync(path.join(out, d), { recursive: true });
  fs.mkdirSync(path.join(root, 'metrics'));
  fs.writeFileSync(path.join(root, 'metrics', 'config.json'), JSON.stringify({ site_url: SITE }));
  return { root, out };
}

test('a post can name one video with its alt text, and stand-in pictures', () => {
  const p = parsePost('video: clip.mp4\nalt: A card opens\nimage: card.jpg\nalt: The open card\n\nWatch it open.');
  assert.deepEqual(p.video, { file: 'clip.mp4', alt: 'A card opens' });
  assert.deepEqual(p.images, [{ file: 'card.jpg', alt: 'The open card' }]);
  assert.equal(p.text, 'Watch it open.');
  assert.deepEqual(p.problems, []);
  assert.match(parsePost('video: a.mp4\nalt: x\nvideo: b.mp4\nalt: y\n\nTwo.').problems.join(' '), /Too many videos/);
  assert.match(parsePost('video: a.mp4\n\nNo alt.').problems.join(' '), /a\.mp4 has no "alt:" line/);
});

test('reads an MP4\'s size, length and whether it can start playing at once', () => {
  assert.deepEqual(videoInfo(mp4()), { mime: 'video/mp4', width: 1080, height: 1350, duration: 8, faststart: true });
  assert.equal(videoInfo(mp4({ faststart: false })).faststart, false);
  assert.equal(videoInfo(Buffer.from('not a video, not at all, really')), null);
  // An MP4 with no video track (sound only) is not a clip.
  const noVideo = mp4().toString('latin1').replace('vide', 'soun');
  assert.equal(videoInfo(Buffer.from(noVideo, 'latin1')), null);
});

test('loads a clip and refuses a missing, heavy or long one', () => {
  const { out } = tmpRepo();
  fs.writeFileSync(path.join(out, 'media', 'ok.mp4'), mp4());
  fs.writeFileSync(path.join(out, 'media', 'long.mp4'), mp4({ seconds: 75 }));
  fs.writeFileSync(path.join(out, 'media', 'heavy.mp4'), mp4({ mdat: MAX_VIDEO_BYTES }));
  fs.writeFileSync(path.join(out, 'media', 'fake.mp4'), 'nope');
  assert.equal(loadVideo(out, { file: 'ok.mp4', alt: 'x' }).video.width, 1080);
  assert.deepEqual(loadVideo(out, null), { video: null, problems: [] });
  assert.match(loadVideo(out, { file: 'long.mp4', alt: 'x' }).problems[0], /75 seconds/);
  assert.match(loadVideo(out, { file: 'heavy.mp4', alt: 'x' }).problems[0], /at most 2000000/);
  assert.match(loadVideo(out, { file: 'fake.mp4', alt: 'x' }).problems[0], /not an MP4/);
  assert.match(loadVideo(out, { file: 'gone.mp4', alt: 'x' }).problems[0], /does not exist/);
});

test('a GIF is refused in a post (a feed shows it still) and allowed where asked', () => {
  const { out } = tmpRepo();
  const gif = Buffer.from('GIF89a' + '.'.repeat(30), 'latin1');
  gif.writeUInt16LE(640, 6);
  gif.writeUInt16LE(400, 8);
  fs.writeFileSync(path.join(out, 'media', 'loop.gif'), gif);
  assert.match(loadImages(out, [{ file: 'loop.gif', alt: 'x' }]).problems[0], /video:/);
  assert.equal(loadImages(out, [{ file: 'loop.gif', alt: 'x' }], { allowGif: true }).images[0].mime, 'image/gif');
});

test('links into the site are marked with their channel; other links are left alone', () => {
  assert.equal(trackedUrl('https://idangibauto.github.io/pass-the-card/', SITE, 'bluesky'), 'https://idangibauto.github.io/pass-the-card/?ref=bluesky');
  assert.equal(trackedUrl('https://idangibauto.github.io/a/#card', SITE, 'telegram'), 'https://idangibauto.github.io/a/?ref=telegram#card');
  assert.equal(trackedUrl('https://idangibauto.github.io/a/?ref=launch', SITE, 'telegram'), 'https://idangibauto.github.io/a/?ref=launch');
  assert.equal(trackedUrl('https://example.org/', SITE, 'bluesky'), 'https://example.org/');
  assert.equal(
    tagSiteLinks('Open it: https://idangibauto.github.io/a/. Code: https://github.com/IdanGibAuto/idangibauto.github.io', SITE, 'mastodon'),
    'Open it: https://idangibauto.github.io/a/?ref=mastodon. Code: https://github.com/IdanGibAuto/idangibauto.github.io',
  );
  const facets = trackFacets([
    { index: { byteStart: 0, byteEnd: 5 }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'https://idangibauto.github.io/a/' }] },
    { index: { byteStart: 6, byteEnd: 10 }, features: [{ $type: 'app.bsky.richtext.facet#tag', tag: 'WebDev' }] },
  ], (u) => trackedUrl(u, SITE, 'bluesky'));
  assert.equal(facets[0].features[0].uri, 'https://idangibauto.github.io/a/?ref=bluesky');
  assert.deepEqual(facets[1].features[0], { $type: 'app.bsky.richtext.facet#tag', tag: 'WebDev' });
});

test('a DEV article\'s links into the site are marked ?ref=devto', () => {
  const body = `${'A real paragraph about how it works. '.repeat(30)}\n\nOpen one here: https://idangibauto.github.io/pass-the-card/. The code: https://github.com/IdanGibAuto/idangibauto.github.io`;
  const a = parseArticle(`title: A test\ntags: webdev\n\n${body}`, SITE);
  assert.deepEqual(a.problems, []);
  const md = articlePayload(a, (f) => f, (u) => trackedUrl(u, SITE, 'devto')).article.body_markdown;
  assert.match(md, /https:\/\/idangibauto\.github\.io\/pass-the-card\/\?ref=devto\. The code: https:\/\/github\.com\/IdanGibAuto\/idangibauto\.github\.io/);
});

test('a post in Hebrew is marked as Hebrew for feeds that filter by language', () => {
  assert.equal(postLang('Six people, one card.'), 'en');
  assert.equal(postLang('כרטיס אחד, שש כתבי יד'), 'he');
});

test('Bluesky: a processed clip becomes a video embed with its alt text and shape', async () => {
  const embed = await postEmbed({}, [], null, { blob: { ref: 'b' }, alt: 'A card opens', width: 1080, height: 1350 });
  assert.deepEqual(embed, {
    $type: 'app.bsky.embed.video', video: { ref: 'b' }, alt: 'A card opens', aspectRatio: { width: 1080, height: 1350 },
  });
});

// A fake video.bsky.app. The job is done after `polls` status checks.
async function fakeVideoService({ polls = 2, limits = { canUpload: true }, upload = null } = {}) {
  const calls = [];
  let seen = 0;
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    let size = 0;
    for await (const c of req) size += c.length;
    calls.push({ path: url.pathname, query: Object.fromEntries(url.searchParams), auth: req.headers.authorization, type: req.headers['content-type'], size });
    const send = (status, data) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(data));
    };
    if (url.pathname.endsWith('getUploadLimits')) return send(200, limits);
    if (url.pathname.endsWith('uploadVideo')) {
      if (upload) return upload(send);
      return send(200, { jobId: 'job-1', did: url.searchParams.get('did'), state: 'JOB_STATE_CREATED' });
    }
    if (url.pathname.endsWith('getJobStatus')) {
      seen += 1;
      if (seen < polls) return send(200, { jobStatus: { jobId: 'job-1', state: 'JOB_STATE_ENCODING', progress: 50 } });
      return send(200, { jobStatus: { jobId: 'job-1', state: 'JOB_STATE_COMPLETED', blob: { $type: 'blob', ref: { $link: 'bafy' }, mimeType: 'video/mp4', size: 10 } } });
    }
    send(404, { error: 'NotFound' });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  process.env.BSKY_VIDEO_SERVICE = `http://127.0.0.1:${server.address().port}`;
  return { calls, close: () => server.close() };
}

const fakeAgent = (session = {}) => {
  const auths = [];
  return {
    auths,
    session: { did: 'did:plc:me', emailConfirmed: true, ...session },
    pdsUrl: new URL('https://pds.example.host.bsky.network'),
    com: { atproto: { server: { getServiceAuth: async (p) => { auths.push(p); return { data: { token: `svc-${p.lxm}` } }; } } } },
  };
};

test('Bluesky: a clip is sent to the video service for the account\'s PDS, then waited for', async () => {
  const svc = await fakeVideoService({ polls: 2 });
  try {
    const agent = fakeAgent();
    assert.equal((await videoLimits(agent)).canUpload, true);
    const blob = await uploadVideo(agent, { file: 'clip.mp4', data: mp4(), mime: 'video/mp4' }, { pollMs: 1 });
    assert.equal(blob.ref.$link, 'bafy');
    const up = svc.calls.find((c) => c.path.endsWith('uploadVideo'));
    assert.deepEqual(up.query, { did: 'did:plc:me', name: 'clip.mp4' });
    assert.equal(up.auth, 'Bearer svc-com.atproto.repo.uploadBlob');
    assert.equal(up.type, 'video/mp4');
    assert.ok(up.size > 0);
    const uploadAuth = agent.auths.find((a) => a.lxm === 'com.atproto.repo.uploadBlob');
    assert.equal(uploadAuth.aud, 'did:web:pds.example.host.bsky.network');
    assert.equal(svc.calls.filter((c) => c.path.endsWith('getJobStatus')).length, 2);
  } finally {
    svc.close();
  }
});

test('Bluesky: an unconfirmed email, a used-up limit or a failed job is reported, never hidden', async () => {
  assert.match((await videoLimits(fakeAgent({ emailConfirmed: false }))).message, /email/);
  let svc = await fakeVideoService({ limits: { canUpload: false, message: 'daily limit reached' } });
  try {
    assert.deepEqual(await videoLimits(fakeAgent()), { canUpload: false, message: 'daily limit reached' });
  } finally {
    svc.close();
  }
  svc = await fakeVideoService({ upload: (send) => send(400, { error: 'InvalidRequest', message: 'unsupported codec' }) });
  try {
    await assert.rejects(uploadVideo(fakeAgent(), { file: 'c.mp4', data: mp4(), mime: 'video/mp4' }, { pollMs: 1 }), /unsupported codec/);
  } finally {
    svc.close();
  }
  // A clip the service already has: it answers with its job, and the blob follows.
  svc = await fakeVideoService({ polls: 1, upload: (send) => send(409, { error: 'already_exists', jobId: 'job-1' }) });
  try {
    const blob = await uploadVideo(fakeAgent(), { file: 'c.mp4', data: mp4(), mime: 'video/mp4' }, { pollMs: 1 });
    assert.equal(blob.ref.$link, 'bafy');
  } finally {
    svc.close();
  }
});

test('the outbox, in a dry run: a clip on every channel, with each link marked for its channel', () => {
  const { root, out } = tmpRepo();
  fs.writeFileSync(path.join(out, 'media', 'clip.mp4'), mp4());
  const post = 'video: clip.mp4\nalt: A card opens and six notes drop in\n\nSix handwritings, one card.\n\nhttps://idangibauto.github.io/pass-the-card/';
  // Telegram's daily update is named by its day (one older than 3 days is set aside).
  const today = `${new Date().toISOString().slice(0, 10)}.txt`;
  for (const ch of ['bluesky', 'mastodon', 'threads']) fs.writeFileSync(path.join(out, ch, '2026-12-06.txt'), post);
  fs.writeFileSync(path.join(out, 'telegram', today), post);
  // The posting-hour run, then the daily update (sent right after the deploy).
  const log = ['social', 'telegram'].map((part) => execFileSync('node', [path.join(OPS, 'process-outbox.mjs'), part], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...process.env,
      OUTBOX_DRY_RUN: '1',
      BSKY_HANDLE: 'x', BSKY_APP_PASSWORD: 'x',
      MASTODON_HANDLE: '@x@example.org', MASTODON_TOKEN: 'x',
      THREADS_HANDLE: 'x', THREADS_TOKEN: 'x',
      TELEGRAM_CHANNEL: 'idangibauto', TELEGRAM_BOT_TOKEN: 'x',
      GITHUB_REPOSITORY: '',
    },
  })).join('\n');
  assert.match(log, /would post to Bluesky: Six handwritings, one card\.\n\nhttps:\/\/idangibauto\.github\.io\/pass-the-card\/\n/);
  assert.match(log, /video clip\.mp4 \(1080×1350, 8\.0 s, \d+ KB\): A card opens/);
  assert.match(log, /link → https:\/\/idangibauto\.github\.io\/pass-the-card\/\?ref=bluesky/);
  assert.match(log, /would post to Mastodon: [^\n]*\n\nhttps:\/\/idangibauto\.github\.io\/pass-the-card\/\?ref=mastodon/);
  assert.match(log, /would post to Threads: [^\n]*\n\nhttps:\/\/idangibauto\.github\.io\/pass-the-card\/\?ref=threads/);
  assert.match(log, /would post to Telegram \(@idangibauto\): [^\n]*\n\nhttps:\/\/idangibauto\.github\.io\/pass-the-card\/\?ref=telegram/);
  assert.match(log, /\[dry run\]\s+video clip\.mp4 \(1080×1350\)/);
  // The clip is still named by queued posts, so it stays.
  assert.deepEqual(removeUnusedMedia(out), []);
  fs.rmSync(path.join(out, 'bluesky', '2026-12-06.txt'));
  for (const ch of ['mastodon', 'threads']) fs.rmSync(path.join(out, ch, '2026-12-06.txt'));
  fs.rmSync(path.join(out, 'telegram', today));
  assert.deepEqual(removeUnusedMedia(out), ['clip.mp4']);
});
