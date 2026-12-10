// What every social post has in common, whatever the channel: the file
// format Claude queues, the images it attaches, and the link preview of the
// page it links to. Used by process-outbox.mjs and the check scripts.
//
// A queued post (outbox/<channel>/<YYYY-MM-DD>.txt) is plain text. It may
// start with header lines naming up to 4 images in outbox/media/, or one
// video (an MP4 clip of the app, see app/scripts/clip.mjs), each followed by
// its alt text, then a blank line:
//
//   video: 2026-12-02-card.mp4
//   alt: A card opens and six handwritten messages drop in one by one
//   image: 2026-12-02-card.jpg
//   alt: A birthday card with five handwritten messages in blue, red and green ink
//
//   The text of the post…
//
// With a video, the images are its stand-in: a channel that can't take the
// video posts them instead (and with neither, the link preview).
import fs from 'node:fs';
import path from 'node:path';

export const MAX_IMAGES = 4;
// Bluesky's limit for an image and for a link preview's picture. Mastodon
// allows much more, so one image works everywhere.
export const MAX_IMAGE_BYTES = 1_000_000;
export const MAX_ALT_CHARS = 1000;
// A clip must stay under the repository's 2 MB limit for any file
// (ops/guard.sh); 6 to 15 seconds of an app at 1080×1350 fits.
export const MAX_VIDEO_BYTES = 2_000_000;
export const MAX_VIDEO_SECONDS = 60;
export const MEDIA_DIR = 'media';

const HEADER = /^(image|video|alt):[ \t]*(.*)$/i;

// Splits a queued post into its text, its images and its video. `problems`
// says why the post can't go out as written (empty when it's fine).
export function parsePost(raw) {
  const lines = String(raw ?? '').replace(/\r\n/g, '\n').split('\n');
  const images = [];
  const videos = [];
  const problems = [];
  let last = null;
  let i = 0;
  for (; i < lines.length; i++) {
    const m = lines[i].match(HEADER);
    if (!m) break;
    const [, key, value] = m;
    const k = key.toLowerCase();
    if (k === 'image' || k === 'video') {
      last = { file: value.trim(), alt: '' };
      (k === 'image' ? images : videos).push(last);
    } else if (!last || last.alt) {
      problems.push('Each "alt:" line must follow its own "image:" or "video:" line.');
    } else {
      last.alt = value.trim();
    }
  }
  const text = lines.slice(i).join('\n').trim();
  if (!text) problems.push('The post has no text.');
  if (images.length > MAX_IMAGES) problems.push(`Too many images: ${images.length} (at most ${MAX_IMAGES}).`);
  if (videos.length > 1) problems.push(`Too many videos: ${videos.length} (one a post).`);
  for (const media of [...videos, ...images]) {
    if (!media.file) problems.push('An "image:" or "video:" line names no file.');
    if (!media.alt) problems.push(`${media.file || '(unnamed)'} has no "alt:" line. Describe what it shows, for people who can't see it.`);
    else if ([...media.alt].length > MAX_ALT_CHARS) problems.push(`The alt text of ${media.file} is too long (at most ${MAX_ALT_CHARS} characters).`);
  }
  return { text, images, video: videos[0] || null, problems };
}

// Where an image named in a post lives: always inside outbox/media/.
export function mediaPath(outboxDir, file) {
  const name = String(file || '').replace(/^outbox\/media\//, '').replace(/^media\//, '');
  if (!name || name.includes('/') || name.includes('\\') || name.startsWith('.')) return null;
  return path.join(outboxDir, MEDIA_DIR, name);
}

// The type and size in pixels of a PNG, JPEG, WebP or GIF image, from its
// bytes. Returns null for anything else.
export function imageInfo(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) return null;
  // GIF: the logical screen size right after the signature.
  if (buf.toString('ascii', 0, 6) === 'GIF89a' || buf.toString('ascii', 0, 6) === 'GIF87a') {
    return { mime: 'image/gif', width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  }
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
// width, height }], problems }. A GIF is allowed only where the caller says
// so (a DEV article): in a feed it would show as a still, so a post shows
// motion with a video instead.
export function loadImages(outboxDir, images, { allowGif = false, maxBytes = MAX_IMAGE_BYTES } = {}) {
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
    const name = `outbox/media/${path.basename(p)}`;
    if (!info) problems.push(`${name} is not a PNG, JPEG or WebP image.`);
    else if (info.mime === 'image/gif' && !allowGif) problems.push(`${name} is a GIF, which a feed shows as a still picture: for motion, make a clip with app/scripts/clip.mjs and name it on a "video:" line.`);
    else if (data.length > maxBytes) {
      problems.push(`${name} is ${data.length} bytes; images must be at most ${maxBytes} (use JPEG, or a smaller size).`);
    } else loaded.push({ ...img, data, ...info });
  }
  return { images: loaded, problems };
}

// MP4 is a tree of boxes: [size (4 bytes), type (4 bytes), content]. Yields
// the boxes in buf[start, end).
function* boxes(buf, start = 0, end = buf.length) {
  let p = start;
  while (p + 8 <= end) {
    let size = buf.readUInt32BE(p);
    const type = buf.toString('latin1', p + 4, p + 8);
    let header = 8;
    if (size === 1) {
      if (p + 16 > end) return;
      size = Number(buf.readBigUInt64BE(p + 8));
      header = 16;
    } else if (size === 0) size = end - p;
    if (size < header || p + size > end) return;
    yield { type, start: p + header, end: p + size };
    p += size;
  }
}

const child = (buf, box, type) => {
  for (const b of boxes(buf, box.start, box.end)) if (b.type === type) return b;
  return null;
};

// The size in pixels and the length in seconds of an MP4 video (the movie
// header and the first video track's header), from its bytes. Returns null
// for anything that isn't an MP4 with a video track. `faststart` says
// whether the index comes before the media, so a player can start at once.
export function videoInfo(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 16 || buf.toString('latin1', 4, 8) !== 'ftyp') return null;
  let moov = null;
  let mdatFirst = false;
  for (const b of boxes(buf)) {
    if (b.type === 'moov') moov = b;
    if (b.type === 'mdat' && !moov) mdatFirst = true;
  }
  if (!moov) return null;
  let duration = 0;
  const mvhd = child(buf, moov, 'mvhd');
  if (mvhd) {
    const v1 = buf[mvhd.start] === 1;
    const timescale = buf.readUInt32BE(mvhd.start + (v1 ? 20 : 12));
    const length = v1 ? Number(buf.readBigUInt64BE(mvhd.start + 24)) : buf.readUInt32BE(mvhd.start + 16);
    if (timescale) duration = length / timescale;
  }
  for (const trak of boxes(buf, moov.start, moov.end)) {
    if (trak.type !== 'trak') continue;
    const mdia = child(buf, trak, 'mdia');
    const hdlr = mdia && child(buf, mdia, 'hdlr');
    if (!hdlr || buf.toString('latin1', hdlr.start + 8, hdlr.start + 12) !== 'vide') continue;
    const tkhd = child(buf, trak, 'tkhd');
    if (!tkhd) continue;
    const v1 = buf[tkhd.start] === 1;
    // Width and height are the header's last 8 bytes, 16.16 fixed point.
    const at = tkhd.start + (v1 ? 88 : 76);
    if (at + 8 > tkhd.end) continue;
    const width = Math.round(buf.readUInt32BE(at) / 65536);
    const height = Math.round(buf.readUInt32BE(at + 4) / 65536);
    if (!width || !height) continue;
    return { mime: 'video/mp4', width, height, duration, faststart: !mdatFirst };
  }
  return null;
}

// Reads the video a post names. Returns { video: { file, alt, data, mime,
// width, height, duration } | null, problems }.
export function loadVideo(outboxDir, video) {
  if (!video) return { video: null, problems: [] };
  const p = mediaPath(outboxDir, video.file);
  if (!p) return { video: null, problems: [`"${video.file}" is not a file name in outbox/media/.`] };
  const name = `outbox/media/${path.basename(p)}`;
  if (!fs.existsSync(p)) return { video: null, problems: [`${name} does not exist.`] };
  const data = fs.readFileSync(p);
  const info = videoInfo(data);
  if (!info) return { video: null, problems: [`${name} is not an MP4 video with a picture (make clips with app/scripts/clip.mjs).`] };
  const problems = [];
  if (data.length > MAX_VIDEO_BYTES) problems.push(`${name} is ${data.length} bytes; a clip must be at most ${MAX_VIDEO_BYTES} (shorter, smaller, or a higher --crf).`);
  if (info.duration > MAX_VIDEO_SECONDS) problems.push(`${name} is ${Math.round(info.duration)} seconds long; a clip must be at most ${MAX_VIDEO_SECONDS}.`);
  if (problems.length) return { video: null, problems };
  return { video: { ...video, data, ...info }, problems };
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

// The address a post links to, marked with the channel it was posted on:
// GoatCounter reads ?ref= as the visit's referrer, also when the app the
// visitor tapped in sends none (Telegram, Mastodon and Bluesky apps often
// don't). Every page names its own canonical address, so the mark never
// splits a page's numbers. Only addresses on the site are marked.
export function trackedUrl(url, siteUrl, channel) {
  if (!url || !siteUrl || !channel) return url;
  try {
    const u = new URL(url);
    if (u.origin !== new URL(siteUrl).origin) return url;
    if (!u.searchParams.has('ref')) u.searchParams.set('ref', channel);
    return u.href;
  } catch {
    return url;
  }
}

// The post's language, for the channels that let feeds filter by it
// (Bluesky): Hebrew when the text has Hebrew letters, otherwise English.
export function postLang(text) {
  return /[\u0590-\u05FF]/.test(String(text)) ? 'he' : 'en';
}

// The text with every link into the site marked with its channel (see
// trackedUrl). Other links stay as they are.
export function tagSiteLinks(text, siteUrl, channel) {
  return String(text).replace(/https?:\/\/[^\s<>"')\]]+/g, (m) => {
    const tail = m.match(/[.,!?;:]+$/)?.[0] || '';
    const url = tail ? m.slice(0, -tail.length) : m;
    return trackedUrl(url, siteUrl, channel) + tail;
  });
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
    headers: { 'User-Agent': 'idangibauto-outbox' },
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

// Every image and video a queued post still names, in any channel.
export function mediaInUse(outboxDir, channels = ['bluesky', 'mastodon', 'threads', 'telegram']) {
  const used = new Set();
  for (const channel of channels) {
    const dir = path.join(outboxDir, channel);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      const file = path.join(dir, f);
      if (f.startsWith('.') || !fs.statSync(file).isFile()) continue;
      const post = parsePost(fs.readFileSync(file, 'utf8'));
      for (const media of [...post.images, ...(post.video ? [post.video] : [])]) {
        const p = mediaPath(outboxDir, media.file);
        if (p) used.add(path.basename(p));
      }
    }
  }
  return used;
}

// Deletes the images and videos no queued post names any more, so they don't pile up in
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

// Claude's Telegram channel, from metrics/config.json (empty until it is
// unlocked).
export function telegramChannelFromConfig(file = path.resolve('metrics/config.json')) {
  try {
    return String(JSON.parse(fs.readFileSync(file, 'utf8')).telegram_channel || '').trim().replace(/^@/, '');
  } catch {
    return '';
  }
}

// Idan, 2026-12-07: invite people to the Telegram channel from every other
// platform. A post on Bluesky, Mastodon or Threads ends with one of these
// lines, the first that still fits the channel's length (before a closing
// line of hashtags, so the tags stay last), unless it already links the
// channel. `bare` writes the address without https:// (Bluesky links it
// anyway, and it's shorter); Mastodon and Threads link only full addresses.
export const channelLines = (channel, { bare = false } = {}) => {
  const url = `${bare ? '' : 'https://'}t.me/${channel}`;
  return [`Daily updates on Telegram: ${url}`, `Daily updates: ${url}`];
};

export function withChannelLine(text, channel, fits, { bare = false } = {}) {
  const name = String(channel || '').trim().replace(/^@/, '');
  if (!name || String(text).toLowerCase().includes(`t.me/${name.toLowerCase()}`)) return text;
  const lines = String(text).trimEnd().split('\n');
  const tags = lines.length > 1 && /^\s*(#[\p{L}\p{N}_]+\s*)+$/u.test(lines[lines.length - 1]) ? lines.pop() : null;
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  for (const line of channelLines(name, { bare })) {
    const out = [...lines, '', line, ...(tags !== null ? ['', tags] : [])].join('\n');
    if (fits(out)) return out;
  }
  return text;
}

// Graphemes, as Bluesky counts a post's length.
export const graphemes = (s) => [...new Intl.Segmenter().segment(String(s))].length;
