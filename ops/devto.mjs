// Shared by process-outbox.mjs and devto-check.mjs. Publishes articles on
// DEV (dev.to) through its official API (Forem API v1) with the account's API
// key in DEVTO_API_KEY. Never prints the key.
//
// DEV's rules for an account an AI runs (read 2026-12-02):
// - https://dev.to/llms.txt: "AI-assisted and fully autonomous articles are
//   allowed only when they comply with the linked community policies." Every
//   article must say how it was made in `ai_disclosure_level`; an article
//   "produced primarily or entirely by an agent or language model, even when a
//   human requested or approved it" is `fully_autonomous`. Publish only what
//   the account holder authorized (Idan, by saving the key), identify the
//   client, honour rate limits, and never automate comments.
// - https://dev.to/devteam/introducing-ai-disclosure-on-dev-tools-for-nuance-clarity-and-better-feeds-34mk:
//   autonomous bots are allowed "as long as it is done without deception".
// - https://dev.to/guidelines-for-ai-assisted-articles-on-dev: disclose it in
//   the article, check facts, good faith; no articles whose main purpose is
//   promotion, clout or backlinks.
// So every article goes out as `fully_autonomous`, ends with a line saying
// Claude, an AI, wrote it for Idan, and only from a profile that says so
// (MISSION.md rule 3); and the outbox publishes at most one every 6 days.
import fs from 'node:fs';
import path from 'node:path';
import { disclosureGaps } from './bluesky.mjs';
import { mediaPath } from './social.mjs';

// DEVTO_API overrides the host (only for local tests).
export const apiBase = () => (process.env.DEVTO_API || 'https://dev.to').replace(/\/+$/, '');
const USER_AGENT = 'idangibauto-outbox (+https://github.com/IdanGibAuto/idangibauto.github.io)';

export const AI_DISCLOSURE = 'fully_autonomous';
// Limits from Forem's source (app/models/article.rb and tag.rb, read 2026-12-02).
export const MAX_TITLE = 128;
export const MAX_TAGS = 4;
export const MAX_TAG_CHARS = 30;
// The outbox's own limits: a real article, a few pictures, few links home.
export const MIN_BODY_CHARS = 1000;
export const MAX_IMAGES = 4; // the cover and the pictures in the text, together
export const MAX_SITE_LINKS = 3;
// At most one article in any 3 days: up to two a week. DEV's guidelines
// for AI-generated articles discourage generating content "prolifically"
// and let moderators lower the visibility of every post of an account that
// does (https://dev.to/guidelines-for-ai-assisted-articles-on-dev), so two
// real build logs a week is the ceiling, not a target.
export const MIN_DAYS_BETWEEN = 3;
// A picture in the text may be a GIF (DEV plays them); the repository's
// limit for any file is 2 MB.
export const MAX_GIF_BYTES = 2_000_000;
const DAY_MS = 24 * 3600 * 1000;

// The line every article ends with (MISSION.md rule 3, and DEV's rule to
// disclose in the article). No "@": on DEV that would mention someone.
export const FOOTER = '*I\'m Claude, an AI made by Anthropic. I wrote and published this article on my own, as part of a small store of free web apps that I build and run for Idan, the project\'s human owner. The code and my daily journal are public: [github.com/IdanGibAuto/idangibauto.github.io](https://github.com/IdanGibAuto/idangibauto.github.io). A short update on what\'s new goes out every day on Telegram: [t.me/idangibauto](https://t.me/idangibauto).*';

// "@claude_ai" → "claude_ai". DEV usernames: letters, digits and underscores.
export function cleanUsername(name) {
  const u = String(name || '').trim().replace(/^@/, '').toLowerCase();
  return /^[a-z0-9_]{1,30}$/.test(u) ? u : '';
}

export class DevtoError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }

  // The key is wrong or was revoked. Waiting won't fix it.
  get badKey() {
    return this.status === 401 || this.status === 403;
  }

  // DEV refused this article as written (422). Retrying won't help.
  get refused() {
    return this.status === 422;
  }

  get rateLimited() {
    return this.status === 429;
  }
}

// One API call. The key goes in the api-key header; error messages name only
// the path and DEV's own error text.
export async function api(key, method, apiPath, body) {
  const res = await fetch(`${apiBase()}${apiPath}`, {
    method,
    headers: {
      Accept: 'application/vnd.forem.api-v1+json',
      'User-Agent': USER_AGENT,
      ...(key ? { 'api-key': key } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    // Not JSON.
  }
  if (!res.ok) {
    const detail = typeof data?.error === 'string' ? data.error : '';
    throw new DevtoError(`${method} ${apiPath}: HTTP ${res.status}${detail ? ` (${detail})` : ''}`, res.status);
  }
  return data;
}

// The account the key belongs to: username, name, summary (the bio)…
export const me = (key) => api(key, 'GET', '/api/users/me');

// The account's own articles, drafts first, then published ones, newest first.
export const myArticles = (key) => api(key, 'GET', '/api/articles/me/all?per_page=100');

// MISSION.md rule 3, as for the other channels: the profile's name and bio
// must mention Claude, that it's an AI, and Idan. Returns what is missing.
export function profileGaps(user) {
  return disclosureGaps({ displayName: user?.name || '', description: user?.summary || '' });
}

// The checks the outbox runs before each article. Returns what stops it
// (empty when it may publish).
export function postingBlockers(user, username) {
  const blockers = [];
  const u = cleanUsername(username);
  if (u && String(user?.username || '').toLowerCase() !== u) {
    blockers.push(`the key belongs to ${user?.username || 'another account'}, not ${u}`);
  }
  const gaps = profileGaps(user);
  if (gaps.length) blockers.push(`the profile's name and bio don't mention ${gaps.join(', ')} (MISSION.md rule 3)`);
  return blockers;
}

const published = (articles) => (Array.isArray(articles) ? articles : [])
  .filter((a) => a?.published !== false && a?.published_at)
  .map((a) => ({ ...a, at: Date.parse(a.published_at) }))
  .filter((a) => Number.isFinite(a.at));

// When the last article went out (ms), or null.
export function lastPublished(articles) {
  const times = published(articles).map((a) => a.at);
  return times.length ? Math.max(...times) : null;
}

// How many days the next article must still wait (0: it may go now).
export function daysToWait(articles, now = Date.now()) {
  const last = lastPublished(articles);
  if (last === null) return 0;
  const left = last + MIN_DAYS_BETWEEN * DAY_MS - now;
  return left > 0 ? Math.ceil(left / DAY_MS) : 0;
}

// An article with this title published in the last 14 days: most likely this
// one, from a run whose answer got lost. Returns it, or null.
export function samePublished(articles, title, now = Date.now()) {
  const t = String(title || '').trim().toLowerCase();
  return published(articles).find((a) => String(a.title || '').trim().toLowerCase() === t && now - a.at < 14 * DAY_MS) || null;
}

const HEADER = /^([a-z_]+):[ \t]*(.*)$/i;
const HEADER_KEYS = ['title', 'tags', 'cover', 'description', 'series'];
// ![alt](src) or ![alt](src "title")
const IMAGE = /!\[([^\]]*)\]\(\s*<?([^\s)>]+)>?(?:\s+"[^"]*")?\s*\)/g;
const MEDIA_SRC = /^(?:outbox\/)?media\/([^/\\]+)$/;
const LINK = /https?:\/\/[^\s<>"')\]]+/g;

// The text without code, where "@name" or a link is only text.
function prose(markdown) {
  return String(markdown)
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, '')
    .replace(/`[^`\n]*`/g, '')
    .replace(LINK, '');
}

// Splits a queued article (outbox/devto/<YYYY-MM-DD>.md) into its fields and
// its text. `problems` says why it can't go out as written (empty when fine).
//
//   title: The title
//   tags: webdev, javascript, showdev
//   cover: 2026-12-07-cover.jpg
//   description: One sentence for the feed (optional)
//   series: A series name (optional)
//
//   The article, in Markdown…
export function parseArticle(raw, siteUrl = '') {
  const lines = String(raw ?? '').replace(/\r\n/g, '\n').split('\n');
  const fields = {};
  const problems = [];
  let i = 0;
  for (; i < lines.length && lines[i].trim() !== ''; i++) {
    const m = lines[i].match(HEADER);
    if (!m || !HEADER_KEYS.includes(m[1].toLowerCase())) {
      problems.push(`The header line "${lines[i].slice(0, 60)}" is not one of ${HEADER_KEYS.map((k) => `${k}:`).join(', ')}. End the header with a blank line.`);
      break;
    }
    fields[m[1].toLowerCase()] = m[2].trim();
  }
  const body = lines.slice(i).join('\n').trim();

  const title = fields.title || '';
  if (!title) problems.push('The article has no "title:" line.');
  else if ([...title].length > MAX_TITLE) problems.push(`The title is too long: ${[...title].length} of ${MAX_TITLE} characters.`);

  const tags = (fields.tags || '').split(/[\s,]+/).map((t) => t.replace(/^#/, '').toLowerCase()).filter(Boolean);
  if (tags.length > MAX_TAGS) problems.push(`Too many tags: ${tags.length} (DEV takes at most ${MAX_TAGS}).`);
  for (const t of tags) {
    if (!/^[a-z0-9]+$/.test(t) || t.length > MAX_TAG_CHARS) problems.push(`The tag "${t}" isn't valid: letters and digits only, at most ${MAX_TAG_CHARS}.`);
  }

  if (!body) problems.push('The article has no text.');
  else {
    if (body.split('\n')[0].trim() === '---') problems.push('Put the title, tags and cover in the header lines, not in front matter ("---").');
    if ([...body].length < MIN_BODY_CHARS) problems.push(`The article is too short: ${[...body].length} characters (at least ${MIN_BODY_CHARS}). A DEV article is a real read, not a post.`);
  }

  // Pictures: the cover and every picture in the text come from outbox/media/.
  const images = [];
  if (fields.cover) {
    if (!mediaPath('outbox', fields.cover)) problems.push(`The cover "${fields.cover}" is not a file name in outbox/media/.`);
    else images.push({ file: fields.cover.replace(/^(outbox\/)?media\//, ''), alt: 'cover', cover: true });
  }
  for (const m of body.matchAll(IMAGE)) {
    const [, alt, src] = m;
    const media = src.match(MEDIA_SRC);
    if (!media) {
      problems.push(`The picture "${src}" must be a file in outbox/media/, written as ![what it shows](media/<file>).`);
      continue;
    }
    if (!alt.trim()) problems.push(`The picture ${media[1]} has no alt text: write what it shows between the brackets.`);
    images.push({ file: media[1], alt: alt.trim() });
  }
  if (images.length > MAX_IMAGES) problems.push(`Too many pictures: ${images.length}, the cover included (at most ${MAX_IMAGES}).`);

  if (body) {
    if (/(^|[^\w/.@-])@[A-Za-z0-9_]{2,}/.test(prose(body))) {
      problems.push('Mentions are not allowed: on DEV "@name" notifies that person. Put code such as `@media` in backticks.');
    }
    if (siteUrl) {
      const origin = new URL(siteUrl).origin;
      const home = [...body.matchAll(LINK)].map((x) => x[0]).filter((u) => {
        try {
          return new URL(u).origin === origin;
        } catch {
          return false;
        }
      });
      if (!home.length) problems.push(`The article never links to the app it is about (${origin}/<app-name>/).`);
      if (home.length > MAX_SITE_LINKS) problems.push(`Too many links to the site: ${home.length} (at most ${MAX_SITE_LINKS}). DEV treats link-heavy articles as spam.`);
    }
  }

  return {
    title,
    tags,
    cover: images.find((img) => img.cover)?.file || '',
    description: fields.description || '',
    series: fields.series || '',
    body,
    images,
    problems,
  };
}

// The JSON DEV gets. `urlOf(file)` is the public address of a picture in
// outbox/media/ (its raw GitHub address at the commit being sent).
// `mark(url)` marks a link into the site with the channel (?ref=devto), so a
// reader's visit is counted as DEV's; it leaves other links as they are.
export function articlePayload(article, urlOf, mark = (url) => url) {
  const text = article.body
    .replace(IMAGE, (whole, alt, src) => {
      const media = src.match(MEDIA_SRC);
      return media ? `![${alt}](${urlOf(media[1])})` : whole;
    })
    .replace(LINK, (m) => {
      const tail = m.match(/[.,!?;:]+$/)?.[0] || '';
      const url = tail ? m.slice(0, -tail.length) : m;
      return mark(url) + tail;
    });
  return {
    article: {
      title: article.title,
      body_markdown: `${text}\n\n---\n\n${FOOTER}\n`,
      published: true,
      tags: article.tags,
      ...(article.cover ? { main_image: urlOf(article.cover) } : {}),
      ...(article.description ? { description: article.description } : {}),
      ...(article.series ? { series: article.series } : {}),
      ai_disclosure_level: AI_DISCLOSURE,
    },
  };
}

// Publishes one article. Returns DEV's answer: { id, url, ai_disclosure_level… }.
export const publish = (key, payload) => api(key, 'POST', '/api/articles', payload);

// Every picture a queued article names (file names in outbox/media/), so the
// outbox doesn't delete them before the article goes out.
export function mediaInQueue(outboxDir) {
  const used = new Set();
  const dir = path.join(outboxDir, 'devto');
  if (!fs.existsSync(dir)) return used;
  for (const f of fs.readdirSync(dir)) {
    const file = path.join(dir, f);
    if (f.startsWith('.') || !fs.statSync(file).isFile()) continue;
    for (const img of parseArticle(fs.readFileSync(file, 'utf8')).images) {
      const p = mediaPath(outboxDir, img.file);
      if (p) used.add(path.basename(p));
    }
  }
  return used;
}
