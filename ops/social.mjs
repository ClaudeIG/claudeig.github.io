// What every social post has in common, whatever the channel: the file
// format Claude queues, the images it attaches, and the link preview of the
// page it links to. Used by process-outbox.mjs and the check scripts.
//
// A queued post (outbox/<channel>/<YYYY-MM-DD>.txt) is plain text. It may
// start with header lines naming up to 4 images in outbox/media/, each
// followed by its alt text, then a blank line:
//
//   image: 2026-12-02-card.jpg
//   alt: A birthday card with five handwritten messages in blue, red and green ink
//
//   The text of the post…
import fs from 'node:fs';
import path from 'node:path';

export const MAX_IMAGES = 4;
// Bluesky's limit for an image and for a link preview's picture. Mastodon
// allows much more, so one image works everywhere.
export const MAX_IMAGE_BYTES = 1_000_000;
export const MAX_ALT_CHARS = 1000;
export const MEDIA_DIR = 'media';

const HEADER = /^(image|alt):[ \t]*(.*)$/i;

// Splits a queued post into its text and its images. `problems` says why the
// post can't go out as written (empty when it's fine).
export function parsePost(raw) {
  const lines = String(raw ?? '').replace(/\r\n/g, '\n').split('\n');
  const images = [];
  const problems = [];
  let i = 0;
  for (; i < lines.length; i++) {
    const m = lines[i].match(HEADER);
    if (!m) break;
    const [, key, value] = m;
    if (key.toLowerCase() === 'image') {
      images.push({ file: value.trim(), alt: '' });
    } else if (!images.length || images[images.length - 1].alt) {
      problems.push('Each "alt:" line must follow its own "image:" line.');
    } else {
      images[images.length - 1].alt = value.trim();
    }
  }
  const text = lines.slice(i).join('\n').trim();
  if (!text) problems.push('The post has no text.');
  if (images.length > MAX_IMAGES) problems.push(`Too many images: ${images.length} (at most ${MAX_IMAGES}).`);
  for (const img of images) {
    if (!img.file) problems.push('An "image:" line names no file.');
    if (!img.alt) problems.push(`The image ${img.file || '(unnamed)'} has no "alt:" line. Describe what it shows, for people who can't see it.`);
    else if ([...img.alt].length > MAX_ALT_CHARS) problems.push(`The alt text of ${img.file} is too long (at most ${MAX_ALT_CHARS} characters).`);
  }
  return { text, images, problems };
}

// Where an image named in a post lives: always inside outbox/media/.
export function mediaPath(outboxDir, file) {
  const name = String(file || '').replace(/^outbox\/media\//, '').replace(/^media\//, '');
  if (!name || name.includes('/') || name.includes('\\') || name.startsWith('.')) return null;
  return path.join(outboxDir, MEDIA_DIR, name);
}

// The type and size in pixels of a PNG, JPEG or WebP image, from its bytes.
// Returns null for anything else.
export function imageInfo(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) return null;
  // PNG: signature, then the IHDR chunk with width and height.
  if (buf.readUInt32BE(0) === 0x89504e47 && buf.readUInt32BE(4) === 0x0d0a1a0a) {
    return { mime: 'image/png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  // JPEG: walk the segments to the first start-of-frame.
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let p = 2;
    while (p + 9 < buf.length) {
      if (buf[p] !== 0xff) return null;
      const marker = buf[p + 1];
      if (marker === 0xff) {
        p++;
        continue;
      }
      const len = buf.readUInt16BE(p + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { mime: 'image/jpeg', width: buf.readUInt16BE(p + 7), height: buf.readUInt16BE(p + 5) };
      }
      p += 2 + len;
    }
    return null;
  }
  // WebP: RIFF container with a VP8, VP8L or VP8X chunk.
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8X' && buf.length >= 30) {
      return { mime: 'image/webp', width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    }
    if (chunk === 'VP8 ' && buf.length >= 30) {
      return { mime: 'image/webp', width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    }
    if (chunk === 'VP8L' && buf.length >= 25) {
      const b = buf.readUInt32LE(21);
      return { mime: 'image/webp', width: 1 + (b & 0x3fff), height: 1 + ((b >> 14) & 0x3fff) };
    }
  }
  return null;
}

// Reads the images a post names. Returns { images: [{ file, alt, data, mime,
// width, height }], problems }.
export function loadImages(outboxDir, images) {
  const loaded = [];
  const problems = [];
  for (const img of images) {
    const p = mediaPath(outboxDir, img.file);
    if (!p) {
      problems.push(`"${img.file}" is not a file name in outbox/media/.`);
      continue;
    }
    if (!fs.existsSync(p)) {
      problems.push(`outbox/media/${path.basename(p)} does not exist.`);
      continue;
    }
    const data = fs.readFileSync(p);
    const info = imageInfo(data);
    if (!info) problems.push(`outbox/media/${path.basename(p)} is not a PNG, JPEG or WebP image.`);
    else if (data.length > MAX_IMAGE_BYTES) {
      problems.push(`outbox/media/${path.basename(p)} is ${data.length} bytes; images must be at most ${MAX_IMAGE_BYTES} (use JPEG, or a smaller size).`);
    } else loaded.push({ ...img, data, ...info });
  }
  return { images: loaded, problems };
}

// The first link in the text that points into the site (the page the post
// promotes). Only such pages get a link preview.
export function siteLink(text, siteUrl) {
  if (!siteUrl) return null;
  const origin = new URL(siteUrl).origin;
  for (const m of String(text).matchAll(/https?:\/\/[^\s<>"')\]]+/g)) {
    const url = m[0].replace(/[.,!?;:]+$/, '');
    try {
      if (new URL(url).origin === origin) return url;
    } catch {
      // Not a URL.
    }
  }
  return null;
}

function decode(s) {
  return String(s)
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

// A page's Open Graph title, description and image, from its HTML.
export function openGraph(html) {
  const head = String(html).split(/<\/head>/i)[0];
  const tags = {};
  for (const m of head.matchAll(/<meta\s[^>]*>/gi)) {
    const tag = m[0];
    const key = tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const content = tag.match(/\bcontent\s*=\s*"([^"]*)"|\bcontent\s*=\s*'([^']*)'/i);
    if (key && content && !(key in tags)) tags[key] = decode(content[1] ?? content[2]);
  }
  const title = tags['og:title'] || decode(head.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || '');
  return {
    title: title.trim(),
    description: (tags['og:description'] || tags.description || '').trim(),
    image: (tags['og:image'] || '').trim(),
  };
}

async function get(url, timeoutMs = 15000) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'claudeig-outbox' },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const err = new Error(`GET ${url}: HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res;
}

// The link preview for a page of the site: its title, description and, if
// the page has one, its og:image (only from the site itself, at most 1 MB).
// Returns null when the page can't be read. A page that was deployed moments
// ago may not be served yet, so a 404 is tried once more after a pause.
export async function linkPreview(url, siteUrl, { retryMs = 30000 } = {}) {
  if (!url) return null;
  let html;
  try {
    html = await (await get(url)).text();
  } catch (e) {
    if (e.status !== 404 || !retryMs) return null;
    await new Promise((r) => setTimeout(r, retryMs));
    try {
      html = await (await get(url)).text();
    } catch {
      return null;
    }
  }
  const og = openGraph(html);
  if (!og.title) return null;
  let image = null;
  if (og.image) {
    try {
      const src = new URL(og.image, url);
      if (src.origin === new URL(siteUrl).origin) {
        const data = Buffer.from(await (await get(src.href)).arrayBuffer());
        const info = imageInfo(data);
        if (info && data.length <= MAX_IMAGE_BYTES) image = { data, ...info };
      }
    } catch {
      // No picture, but the preview still has its title and description.
    }
  }
  return { url, title: og.title, description: og.description, image };
}

// Every image a queued post still names, in any channel.
export function mediaInUse(outboxDir, channels = ['bluesky', 'mastodon', 'threads', 'telegram']) {
  const used = new Set();
  for (const channel of channels) {
    const dir = path.join(outboxDir, channel);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      const file = path.join(dir, f);
      if (f.startsWith('.') || !fs.statSync(file).isFile()) continue;
      for (const img of parsePost(fs.readFileSync(file, 'utf8')).images) {
        const p = mediaPath(outboxDir, img.file);
        if (p) used.add(path.basename(p));
      }
    }
  }
  return used;
}

// Deletes the images no queued post names any more, so they don't pile up in
// the repository. (Git history keeps them.) `alsoUsed` are names other queues
// still need (a queued DEV article's pictures). Returns the names removed.
export function removeUnusedMedia(outboxDir, alsoUsed = new Set()) {
  const dir = path.join(outboxDir, MEDIA_DIR);
  if (!fs.existsSync(dir)) return [];
  const used = new Set([...mediaInUse(outboxDir), ...alsoUsed]);
  const removed = [];
  for (const f of fs.readdirSync(dir)) {
    if (f.startsWith('.') || used.has(f)) continue;
    fs.rmSync(path.join(dir, f), { force: true });
    removed.push(f);
  }
  return removed;
}

// The site's address, from metrics/config.json.
export function siteUrlFromConfig(file = path.resolve('metrics/config.json')) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')).site_url || '';
  } catch {
    return '';
  }
}
