// Tests for the shared post format, images and link previews.
//   node --test ops/*.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { postEmbed } from './bluesky.mjs';
import { postProblems, scopeProblems } from './mastodon.mjs';
import {
  imageInfo, linkPreview, loadImages, mediaPath, openGraph, parsePost, removeUnusedMedia, siteLink,
} from './social.mjs';

const OPS = path.dirname(fileURLToPath(import.meta.url));

function png(width, height) {
  const b = Buffer.alloc(33);
  b.writeUInt32BE(0x89504e47, 0);
  b.writeUInt32BE(0x0d0a1a0a, 4);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}

function jpeg(width, height) {
  // SOI, an APP0 segment, then a baseline start-of-frame.
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, ...Buffer.from('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  const sof = Buffer.alloc(19);
  sof.writeUInt16BE(0xffc0, 0);
  sof.writeUInt16BE(17, 2);
  sof[4] = 8;
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.alloc(16)]);
}

function tmpOutbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'outbox-'));
  for (const d of ['bluesky', 'mastodon', 'media']) fs.mkdirSync(path.join(dir, d));
  return dir;
}

test('a post without a header is all text, as before', () => {
  const p = parsePost('Hello there.\n\nhttps://idangibauto.github.io/pass-the-card/\n');
  assert.deepEqual(p, { text: 'Hello there.\n\nhttps://idangibauto.github.io/pass-the-card/', images: [], video: null, problems: [] });
});

test('a post can name images, each with its alt text', () => {
  const p = parsePost('image: a.jpg\nalt: A card with five messages\nimage: media/b.png\nALT:  The card opening \n\nLook.\n');
  assert.equal(p.text, 'Look.');
  assert.deepEqual(p.images, [
    { file: 'a.jpg', alt: 'A card with five messages' },
    { file: 'media/b.png', alt: 'The card opening' },
  ]);
  assert.deepEqual(p.problems, []);
});

test('a post is refused without alt text, with too many images, or without text', () => {
  assert.match(parsePost('image: a.jpg\n\nText').problems.join(' '), /no "alt:" line/);
  assert.match(parsePost('alt: nothing\n\nText').problems.join(' '), /must follow/);
  const five = Array.from({ length: 5 }, (_, i) => `image: ${i}.jpg\nalt: x`).join('\n');
  assert.match(parsePost(`${five}\n\nText`).problems.join(' '), /Too many images/);
  assert.match(parsePost('image: a.jpg\nalt: x\n\n').problems.join(' '), /no text/);
  assert.match(parsePost(`image: a.jpg\nalt: ${'x'.repeat(1001)}\n\nT`).problems.join(' '), /too long/);
});

test('images are only read from outbox/media/', () => {
  assert.equal(mediaPath('/o', 'a.jpg'), path.join('/o', 'media', 'a.jpg'));
  assert.equal(mediaPath('/o', 'outbox/media/a.jpg'), path.join('/o', 'media', 'a.jpg'));
  assert.equal(mediaPath('/o', '../secrets.png'), null);
  assert.equal(mediaPath('/o', '/etc/passwd'), null);
  assert.equal(mediaPath('/o', '.hidden.png'), null);
});

test('reads the type and size of PNG, JPEG, WebP and GIF images', () => {
  assert.deepEqual(imageInfo(png(1080, 1350)), { mime: 'image/png', width: 1080, height: 1350 });
  assert.deepEqual(imageInfo(jpeg(1200, 630)), { mime: 'image/jpeg', width: 1200, height: 630 });
  const webp = Buffer.alloc(30);
  webp.write('RIFF', 0, 'ascii');
  webp.write('WEBPVP8X', 8, 'ascii');
  webp.writeUIntLE(799, 24, 3);
  webp.writeUIntLE(599, 27, 3);
  assert.deepEqual(imageInfo(webp), { mime: 'image/webp', width: 800, height: 600 });
  const gif = Buffer.from('GIF89a' + '.'.repeat(30), 'latin1');
  gif.writeUInt16LE(640, 6);
  gif.writeUInt16LE(400, 8);
  assert.deepEqual(imageInfo(gif), { mime: 'image/gif', width: 640, height: 400 });
  assert.equal(imageInfo(Buffer.from('not an image at all, really not')), null);
});

test('loads the images a post names and refuses missing, wrong or heavy files', () => {
  const dir = tmpOutbox();
  fs.writeFileSync(path.join(dir, 'media', 'ok.png'), png(1200, 1200));
  fs.writeFileSync(path.join(dir, 'media', 'fake.png'), 'hello, this is plain text, not a PNG');
  fs.writeFileSync(path.join(dir, 'media', 'big.jpg'), Buffer.concat([jpeg(4000, 3000), Buffer.alloc(1_000_001)]));
  const ok = loadImages(dir, [{ file: 'ok.png', alt: 'x' }]);
  assert.deepEqual(ok.problems, []);
  assert.equal(ok.images[0].width, 1200);
  assert.equal(ok.images[0].mime, 'image/png');
  const bad = loadImages(dir, [{ file: 'gone.png', alt: 'x' }, { file: 'fake.png', alt: 'x' }, { file: 'big.jpg', alt: 'x' }]);
  assert.equal(bad.images.length, 0);
  assert.match(bad.problems.join(' '), /gone\.png does not exist/);
  assert.match(bad.problems.join(' '), /fake\.png is not a PNG/);
  assert.match(bad.problems.join(' '), /big\.jpg is \d+ bytes/);
});

test('finds the first link into the site', () => {
  const site = 'https://idangibauto.github.io/';
  assert.equal(siteLink('See https://example.com/x and https://idangibauto.github.io/pass-the-card/.', site), 'https://idangibauto.github.io/pass-the-card/');
  assert.equal(siteLink('Nothing here https://example.com/', site), null);
  assert.equal(siteLink('https://idangibauto.github.io/a/', ''), null);
});

test('reads a page\'s Open Graph tags', () => {
  const html = `<html><head><title>Fallback</title>
    <meta property="og:title" content="Pass the Card: a group card &amp; more" />
    <meta content="Sign by link. It&#x27;s free." property="og:description">
    <meta property="og:image" content="https://idangibauto.github.io/og/pass-the-card.jpg" />
    </head><body><meta property="og:title" content="not in the head"></body></html>`;
  assert.deepEqual(openGraph(html), {
    title: 'Pass the Card: a group card & more',
    description: "Sign by link. It's free.",
    image: 'https://idangibauto.github.io/og/pass-the-card.jpg',
  });
  assert.deepEqual(openGraph('<head><title>Only a title</title><meta name="description" content="d"></head>'), {
    title: 'Only a title', description: 'd', image: '',
  });
});

test('builds a link preview with the page\'s picture, only from the site itself', async () => {
  const picture = png(1200, 630);
  const server = http.createServer((req, res) => {
    if (req.url === '/app/') {
      res.end(`<head><meta property="og:title" content="App"><meta property="og:description" content="Does a thing">
        <meta property="og:image" content="/og/app.png"></head>`);
    } else if (req.url === '/other/') {
      res.end('<head><meta property="og:title" content="Other"><meta property="og:image" content="https://example.com/x.png"></head>');
    } else if (req.url === '/og/app.png') res.end(picture);
    else {
      res.statusCode = 404;
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const site = `http://127.0.0.1:${server.address().port}/`;
  try {
    const p = await linkPreview(`${site}app/`, site, { retryMs: 0 });
    assert.equal(p.title, 'App');
    assert.equal(p.description, 'Does a thing');
    assert.equal(p.image.width, 1200);
    const other = await linkPreview(`${site}other/`, site, { retryMs: 0 });
    assert.equal(other.title, 'Other');
    assert.equal(other.image, null);
    assert.equal(await linkPreview(`${site}missing/`, site, { retryMs: 0 }), null);
    assert.equal(await linkPreview(null, site), null);
  } finally {
    server.close();
  }
});

test('Bluesky: images become an image embed, otherwise a link preview with its picture', async () => {
  const uploads = [];
  const agent = {
    uploadBlob: async (data, { encoding }) => {
      uploads.push(encoding);
      return { data: { blob: { ref: `blob-${uploads.length}`, mimeType: encoding, size: data.length } } };
    },
  };
  const img = { data: png(1080, 1350), mime: 'image/png', width: 1080, height: 1350, alt: 'A card' };
  const images = await postEmbed(agent, [img], { url: 'u', title: 't', description: 'd', image: null });
  assert.equal(images.$type, 'app.bsky.embed.images');
  assert.deepEqual(images.images[0].aspectRatio, { width: 1080, height: 1350 });
  assert.equal(images.images[0].alt, 'A card');
  const card = await postEmbed(agent, [], { url: 'https://x/', title: 'T', description: 'D', image: img });
  assert.equal(card.$type, 'app.bsky.embed.external');
  assert.deepEqual(Object.keys(card.external).sort(), ['description', 'thumb', 'title', 'uri']);
  const bare = await postEmbed(agent, [], { url: 'https://x/', title: 'T', description: 'D', image: null });
  assert.equal(bare.external.thumb, undefined);
  assert.equal(await postEmbed(agent, [], null), undefined);
  assert.equal(uploads.length, 2);
});

test('Mastodon: write:media is allowed and reported; following and liking still are not', () => {
  const p = scopeProblems(['read:accounts', 'read:statuses', 'write:statuses', 'write:media']);
  assert.deepEqual(p.forbidden, []);
  assert.deepEqual(p.extra, []);
  assert.equal(p.media, true);
  assert.equal(scopeProblems(['read:accounts', 'read:statuses', 'write:statuses']).media, false);
  assert.deepEqual(scopeProblems(['write:follows', 'write:favourites', 'write']).forbidden, ['write:follows', 'write:favourites', 'write']);
  // The header is not part of the text Mastodon counts.
  assert.deepEqual(postProblems(parsePost('image: a.jpg\nalt: x\n\nHi #One #Two #Three').text), []);
});

test('images no queued post names are removed after sending', () => {
  const dir = tmpOutbox();
  for (const f of ['a.jpg', 'b.jpg', 'c.jpg']) fs.writeFileSync(path.join(dir, 'media', f), 'x');
  fs.writeFileSync(path.join(dir, 'bluesky', '2026-12-02.txt'), 'image: a.jpg\nalt: x\n\nText');
  fs.writeFileSync(path.join(dir, 'mastodon', '2026-12-02.txt'), 'image: outbox/media/b.jpg\nalt: x\n\nText');
  assert.deepEqual(removeUnusedMedia(dir), ['c.jpg']);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'media')).sort(), ['a.jpg', 'b.jpg']);
});

test('the outbox, in a dry run, reads a post with an image and refuses one without alt text', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-'));
  const out = path.join(root, 'outbox');
  for (const d of ['bluesky', 'mastodon', 'media']) fs.mkdirSync(path.join(out, d), { recursive: true });
  fs.writeFileSync(path.join(out, 'media', 'card.png'), png(1080, 1350));
  fs.writeFileSync(path.join(out, 'bluesky', '2026-12-02.txt'), 'image: card.png\nalt: A card with five messages\n\nFive people, one card.');
  fs.writeFileSync(path.join(out, 'mastodon', '2026-12-02.txt'), 'image: card.png\n\nNo alt text here.');
  const log = execFileSync('node', [path.join(OPS, 'process-outbox.mjs'), 'social'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, OUTBOX_DRY_RUN: '1', BSKY_HANDLE: 'x', BSKY_APP_PASSWORD: 'x', MASTODON_HANDLE: '@x@example.org', MASTODON_TOKEN: 'x' },
  });
  assert.match(log, /would post to Bluesky: Five people, one card\./);
  assert.match(log, /image card\.png \(1080×1350\): A card with five messages/);
  assert.ok(fs.existsSync(path.join(out, 'rejected', 'mastodon', '2026-12-02.txt')));
  assert.match(fs.readFileSync(path.join(out, 'rejected', 'mastodon', '2026-12-02.txt.note.txt'), 'utf8'), /no "alt:" line/);
  // A dry run sends nothing, so the Bluesky post stays queued.
  assert.ok(fs.existsSync(path.join(out, 'bluesky', '2026-12-02.txt')));
});
