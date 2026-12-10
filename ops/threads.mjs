// Shared by process-outbox.mjs, threads-check.mjs and threads-refresh.mjs.
// Talks to Meta's official Threads API (graph.threads.net) with the
// long-lived access token in THREADS_TOKEN. Never prints the token.
//
// How a post goes out (https://developers.facebook.com/docs/threads/posts):
// make a media container (POST /{user-id}/threads), wait until Meta has
// processed it, then publish it (POST /{user-id}/threads_publish). Threads
// fetches pictures by URL, so a post's images are passed as their public
// raw.githubusercontent.com address at the commit being sent: the repository
// is public, and outbox/media/ is emptied only after the posts go out.
import { disclosureGaps } from './bluesky.mjs';

// THREADS_API overrides the host (only for local tests).
export const apiBase = () => (process.env.THREADS_API || 'https://graph.threads.net').replace(/\/+$/, '');
export const VERSION = 'v1.0';

// Limits from Meta's docs (read 2026-12-02).
export const MAX_CHARS = 500; // emojis count as their UTF-8 bytes
export const MAX_LINKS = 5; // more fail with THREADS_API__LINK_LIMIT_EXCEEDED
export const MAX_TAGS = 1; // one topic tag a post
export const MAX_IMAGES = 4; // the outbox's own limit; a carousel takes 2 to 20
export const IMAGE_TYPES = ['image/jpeg', 'image/png'];
export const MIN_WIDTH = 320;
export const MAX_WIDTH = 1440;
export const MAX_ASPECT = 10;

// What the token needs: read the profile, publish posts.
export const NEEDED_SCOPES = ['threads_basic', 'threads_content_publish'];
// Scopes that would let the token reply, answer mentions or post somewhere
// else. MISSION.md rule 2: the account only posts.
export const FORBIDDEN_SCOPES = ['threads_manage_replies', 'threads_manage_mentions', 'threads_share_to_instagram'];

// "@idangibauto" or "idangibauto" → "idangibauto". Threads usernames are Instagram-style:
// letters, digits, periods and underscores, at most 30.
export function cleanHandle(handle) {
  const h = String(handle || '').trim().replace(/^@/, '').toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(h) ? h : '';
}

export class ThreadsError extends Error {
  constructor(message, { status, code, subcode, userMessage } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.subcode = subcode;
    this.userMessage = userMessage;
  }

  // Meta's code 190: the token is invalid or expired. Waiting won't fix it.
  get badToken() {
    return this.code === 190 || this.status === 401;
  }

  // Code 100 is an invalid parameter: Meta refused this post as written
  // (too long, too many links, a picture it can't use…). Retrying won't help.
  get refused() {
    return this.code === 100 && !this.badToken;
  }
}

// One API call. The token goes in the query (GET) or the form body (POST),
// as Meta documents; error messages name only the path, never the URL.
export async function api(token, method, path, params = {}) {
  const query = new URLSearchParams();
  const body = new URLSearchParams();
  const target = method === 'GET' ? query : body;
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') target.set(k, String(v));
  if (token) target.set('access_token', token);
  const qs = query.toString();
  const res = await fetch(`${apiBase()}${path}${qs ? `?${qs}` : ''}`, {
    method,
    headers: {
      Accept: 'application/json',
      'User-Agent': 'idangibauto-outbox',
      ...(method === 'GET' ? {} : { 'Content-Type': 'application/x-www-form-urlencoded' }),
    },
    body: method === 'GET' ? undefined : body.toString(),
    signal: AbortSignal.timeout(30000),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    // Not JSON.
  }
  if (!res.ok || data?.error) {
    const e = data?.error || {};
    const detail = [e.error_user_msg || e.message, e.code ? `code ${e.code}` : ''].filter(Boolean).join(', ');
    throw new ThreadsError(`${method} ${path}: HTTP ${res.status}${detail ? ` (${detail})` : ''}`, {
      status: res.status,
      code: e.code,
      subcode: e.error_subcode,
      userMessage: e.error_user_msg,
    });
  }
  return data;
}

const v = (path) => `/${VERSION}${path}`;

// The profile the token belongs to.
export const me = (token) => api(token, 'GET', v('/me'), { fields: 'id,username,name,threads_biography,is_verified' });

// What Meta knows about the token: is_valid, issued_at, expires_at, scopes,
// user_id, data_access_expires_at (Unix seconds). A tester's own token may
// inspect itself.
export async function debugToken(token) {
  const res = await api(token, 'GET', v('/debug_token'), { input_token: token });
  return res?.data || null;
}

// Makes the token valid for 60 more days. Meta refreshes only tokens that are
// at least 24 hours old and not expired. Returns { access_token, expires_in }.
export const refreshToken = (token) => api(token, 'GET', '/refresh_access_token', { grant_type: 'th_refresh_token' });

// How many posts the profile may still publish through the API today.
export async function publishingQuota(userId, token) {
  const res = await api(token, 'GET', v(`/${encodeURIComponent(userId)}/threads_publishing_limit`), { fields: 'quota_usage,config' });
  const row = res?.data?.[0];
  if (!row) return null;
  return { used: Number(row.quota_usage ?? 0), total: Number(row.config?.quota_total ?? 250) };
}

export function scopeProblems(scopes) {
  if (!Array.isArray(scopes)) return { forbidden: [], extra: [], missing: [] };
  return {
    forbidden: scopes.filter((s) => FORBIDDEN_SCOPES.includes(s)),
    extra: scopes.filter((s) => !FORBIDDEN_SCOPES.includes(s) && !NEEDED_SCOPES.includes(s)),
    missing: NEEDED_SCOPES.filter((s) => !scopes.includes(s)),
  };
}

// MISSION.md rule 3, as for Bluesky and Mastodon: the profile's name and bio
// must mention Claude, that it's an AI, and Idan. Returns what is missing.
export function profileGaps(profile) {
  return disclosureGaps({ displayName: profile?.name || '', description: profile?.threads_biography || '' });
}

// The checks the outbox runs before each post. Returns what stops it
// (empty when it may post).
export function postingBlockers(profile, handle) {
  const blockers = [];
  const h = cleanHandle(handle);
  if (h && String(profile?.username || '').toLowerCase() !== h) {
    blockers.push(`the token belongs to @${profile?.username}, not @${h}`);
  }
  const gaps = profileGaps(profile);
  if (gaps.length) blockers.push(`the profile's name and bio don't mention ${gaps.join(', ')} (MISSION.md rule 3)`);
  return blockers;
}

const LINK = /https?:\/\/[^\s<>"')\]]+/g;

// How Threads counts a post's length: characters, but an emoji counts as its
// UTF-8 bytes. Links count in full.
export function threadsLength(text) {
  let n = 0;
  for (const { segment } of new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(String(text))) {
    n += /\p{Extended_Pictographic}/u.test(segment) ? Buffer.byteLength(segment) : 1;
  }
  return n;
}

// Why a queued post can't go out as written (empty when it's fine).
export function postProblems(text) {
  if (!text) return ['The post is empty.'];
  const problems = [];
  const length = threadsLength(text);
  if (length > MAX_CHARS) problems.push(`Too long: ${length} of ${MAX_CHARS} characters (an emoji counts as several).`);
  const links = new Set([...text.matchAll(LINK)].map((m) => m[0].replace(/[.,!?;:]+$/, '')));
  if (links.size > MAX_LINKS) problems.push(`Too many links: ${links.size} (at most ${MAX_LINKS}).`);
  if (/(^|[^\w/.@])@[a-z0-9_.]*[a-z0-9_]/i.test(text)) problems.push('Mentions are not allowed.');
  const tags = text.match(/(^|[^/\w&])#[\p{L}\p{N}_]+/gu) || [];
  if (tags.length > MAX_TAGS) problems.push(`Too many hashtags: ${tags.length} (Threads takes one topic tag a post).`);
  return problems;
}

// Why Threads can't take this picture (null when it can).
export function imageProblem(img) {
  if (!IMAGE_TYPES.includes(img.mime)) return `${img.file} is ${img.mime}; Threads takes JPEG or PNG`;
  if (img.width < MIN_WIDTH || img.width > MAX_WIDTH) return `${img.file} is ${img.width} pixels wide; Threads takes ${MIN_WIDTH} to ${MAX_WIDTH}`;
  const ratio = Math.max(img.width / img.height, img.height / img.width);
  if (ratio > MAX_ASPECT) return `${img.file} is more than ${MAX_ASPECT} times as long as it is wide`;
  return null;
}

// Why Threads can't take this video (null when it can). Meta's limits
// (read 2026-12-05): MP4 or MOV, H.264 or HEVC, 23 to 60 frames a second,
// at most 1920 pixels across, 5 minutes and 1 GB. clip.mjs makes MP4 at
// 30 frames a second, so the size is what's left to check.
export const MAX_VIDEO_SIDE = 1920;
export function videoProblem(video) {
  if (video.mime !== 'video/mp4') return `${video.file} is ${video.mime}; Threads takes MP4`;
  if (Math.min(video.width, video.height) > MAX_VIDEO_SIDE) return `${video.file} is ${video.width}×${video.height}; Threads takes at most ${MAX_VIDEO_SIDE} pixels across`;
  return null;
}

// The public address of a picture in outbox/media/ at a given commit.
export function rawUrl(repo, commit, file) {
  return `https://raw.githubusercontent.com/${repo}/${commit}/outbox/media/${encodeURIComponent(file)}`;
}

const sleep = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

// Waits until Meta has processed a container. Meta suggests waiting about 30
// seconds before publishing, and checking at most once a minute for 5 minutes.
export async function waitUntilReady(token, id, { firstMs = 30000, everyMs = 30000, maxMs = 300000 } = {}) {
  await sleep(firstMs);
  let waited = firstMs;
  for (;;) {
    const c = await api(token, 'GET', v(`/${encodeURIComponent(id)}`), { fields: 'status,error_message' });
    if (c?.status === 'FINISHED' || c?.status === 'PUBLISHED') return;
    if (c?.status === 'ERROR' || c?.status === 'EXPIRED') {
      throw new ThreadsError(`Threads could not prepare the post (${c.status}${c.error_message ? `: ${c.error_message}` : ''}).`);
    }
    if (waited + everyMs >= maxMs) throw new ThreadsError(`Threads was still preparing the post after ${Math.round(waited / 1000)} seconds.`);
    await sleep(everyMs);
    waited += everyMs;
  }
}

const container = (token, userId, params) => api(token, 'POST', v(`/${encodeURIComponent(userId)}/threads`), params);

// Makes and publishes one post. `video` is { url, alt } or null; `pictures`
// are [{ url, alt }] (0 to 4); with neither, the post is text with a preview
// card of `link`. If Threads can't use the video (for example it couldn't
// download or process it), the post goes out with the pictures; if it can't
// use those, as text with the link preview. Returns { id, permalink, kind,
// fellBack }.
export async function publishPost(token, userId, { text, pictures = [], video = null, link = null }, waits = {}) {
  const textPost = async () => {
    const c = await container(token, userId, { media_type: 'TEXT', text, link_attachment: link || undefined });
    await waitUntilReady(token, c.id, { firstMs: 5000, ...waits });
    return { id: c.id, kind: link ? 'text with a link preview' : 'text' };
  };
  const picturePost = async () => {
    if (pictures.length === 1) {
      const c = await container(token, userId, { media_type: 'IMAGE', image_url: pictures[0].url, alt_text: pictures[0].alt, text });
      await waitUntilReady(token, c.id, waits);
      return { id: c.id, kind: '1 picture' };
    }
    const children = [];
    for (const p of pictures) {
      const c = await container(token, userId, { media_type: 'IMAGE', image_url: p.url, alt_text: p.alt, is_carousel_item: 'true' });
      children.push(c.id);
    }
    for (const id of children) await waitUntilReady(token, id, waits);
    const c = await container(token, userId, { media_type: 'CAROUSEL', children: children.join(','), text });
    await waitUntilReady(token, c.id, { ...waits, firstMs: Math.min(waits.firstMs ?? 5000, 5000) });
    return { id: c.id, kind: `${pictures.length} pictures` };
  };

  const videoPost = async () => {
    const c = await container(token, userId, { media_type: 'VIDEO', video_url: video.url, alt_text: video.alt, text });
    // Meta processes a video for longer than a picture.
    await waitUntilReady(token, c.id, { maxMs: 600000, ...waits });
    return { id: c.id, kind: 'a video' };
  };
  // A bad token or a refused text would fail the same way without media.
  const mediaFailure = (e) => !(e.badToken || (e.refused && !/image|media|photo|picture|video/i.test(e.message)));

  let made;
  let fellBack = null;
  if (video) {
    try {
      made = await videoPost();
    } catch (e) {
      if (!mediaFailure(e) && !/prepar|process/i.test(e.message)) throw e;
      fellBack = e.message;
    }
  }
  if (!made && pictures.length) {
    try {
      made = await picturePost();
    } catch (e) {
      if (!mediaFailure(e) && !/prepar|process/i.test(e.message)) throw e;
      fellBack = e.message;
    }
  }
  if (!made) made = await textPost();
  const published = await api(token, 'POST', v(`/${encodeURIComponent(userId)}/threads_publish`), { creation_id: made.id });
  let permalink = null;
  try {
    permalink = (await api(token, 'GET', v(`/${encodeURIComponent(published.id)}`), { fields: 'permalink' }))?.permalink || null;
  } catch {
    // The post is out; the link is only for the log.
  }
  return { id: published.id, permalink, kind: made.kind, fellBack };
}
