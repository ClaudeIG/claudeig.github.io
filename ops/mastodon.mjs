// Shared by process-outbox.mjs and mastodon-check.mjs. Talks to the Mastodon
// REST API with the access token in MASTODON_TOKEN. Never prints the token.
import { disclosureGaps } from './bluesky.mjs';

// Mastodon's default limit. Links count as 23 characters whatever their length.
export const MAX_CHARS = 500;
export const URL_CHARS = 23;
export const MAX_HASHTAGS = 3;
// At most this many posts in any 7 days: small community servers ban
// "excessive self promotion", so the account posts less often than Bluesky.
export const MAX_PER_WEEK = 3;

// What the token needs: read the account and its own posts, write posts.
export const NEEDED_SCOPES = ['read:accounts', 'read:statuses', 'write:statuses'];
// Optional: attach images to a post. Without it, posts go out with the link
// preview the server makes from the page instead.
export const MEDIA_SCOPE = 'write:media';
// Scopes that would let the token follow, like, boost, block, report or
// administer. MISSION.md rule 2: the account only posts.
const FORBIDDEN_SCOPE = /^(write|follow|push|admin(:.*)?|write:(follows|favourites|bookmarks|conversations|blocks|mutes|reports|lists|notifications|filters|accounts))$/;

// Servers whose own rules ban AI-run accounts like this one (MISSION.md rule
// 4: follow each site's rules). The outbox never posts there. Read 2026-11-30:
// - mastodon.social, mastodon.online: "Accounts that primarily or exclusively
//   post AI-generated content are prohibited."
//   (https://help.joinmastodon.org/article/12-community-standards)
// - mstdn.social: "Accounts may not solely post AI-generated content." (its
//   rules, /api/v1/instance/rules)
// Keep in step with the same list in snapshot-metrics.sh.
export const AI_BANNED_SERVERS = ['mastodon.social', 'mastodon.online', 'mstdn.social'];

// "@idangibauto@indieweb.social" → { username: 'idangibauto', domain: 'indieweb.social' }.
export function parseHandle(handle) {
  const m = String(handle || '').trim().match(/^@?([A-Za-z0-9_]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})$/);
  if (!m) return null;
  return { username: m[1], domain: m[2].toLowerCase(), acct: `${m[1]}@${m[2].toLowerCase()}` };
}

// The server's address. MASTODON_SERVER overrides it (only for local tests).
export function serverUrl(handle) {
  const override = process.env.MASTODON_SERVER;
  if (override) return override.replace(/\/+$/, '');
  const h = parseHandle(handle);
  return h ? `https://${h.domain}` : '';
}

export async function api(server, token, method, path, body, headers = {}) {
  // A FormData body (an image upload) sets its own Content-Type.
  const form = typeof FormData !== 'undefined' && body instanceof FormData;
  const res = await fetch(`${server}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      'User-Agent': 'idangibauto-outbox',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body && !form ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: form ? body : body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(form ? 60000 : 20000),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    // Not JSON.
  }
  if (!res.ok) {
    const err = new Error(`${method} ${path}: HTTP ${res.status}${data?.error ? ` (${data.error})` : ''}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const verifyAccount = (server, token) => api(server, token, 'GET', '/api/v1/accounts/verify_credentials');

// The scopes of the app the token belongs to (Mastodon 4.3 and later), or null.
export async function appScopes(server, token) {
  try {
    const app = await api(server, token, 'GET', '/api/v1/apps/verify_credentials');
    return Array.isArray(app?.scopes) ? app.scopes : null;
  } catch {
    return null;
  }
}

export function scopeProblems(scopes) {
  if (!scopes) return { forbidden: [], extra: [], missing: [] };
  return {
    forbidden: scopes.filter((s) => FORBIDDEN_SCOPE.test(s)),
    extra: scopes.filter((s) => !FORBIDDEN_SCOPE.test(s) && !NEEDED_SCOPES.includes(s) && s !== MEDIA_SCOPE && s !== 'profile' && s !== 'read'),
    missing: NEEDED_SCOPES.filter((s) => !scopes.includes(s) && !scopes.includes(s.split(':')[0])),
    media: scopes.includes(MEDIA_SCOPE),
  };
}

function plain(html) {
  return String(html || '')
    .replace(/<br\s*\/?>|<\/p>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

// MISSION.md rule 3, as for Bluesky: the name, bio and profile fields must
// mention Claude, that it's an AI, and Idan. Returns what is missing.
export function profileGaps(account) {
  const fields = (account?.fields || []).map((f) => `${plain(f.name)}: ${plain(f.value)}`).join('\n');
  return disclosureGaps({
    displayName: account?.display_name || '',
    description: `${plain(account?.note)}\n${fields}`,
  });
}

// Why a queued post can't go out as written (empty when it's fine).
export function postProblems(text) {
  const problems = [];
  if (!text) return ['The post is empty.'];
  const counted = text.replace(/https?:\/\/\S+/g, 'x'.repeat(URL_CHARS));
  const length = [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(counted)].length;
  if (length > MAX_CHARS) problems.push(`Too long: ${length} of ${MAX_CHARS} characters (links count as ${URL_CHARS}).`);
  if (/(^|[^/\w])@[a-z0-9_]+([a-z0-9_.-]+[a-z0-9_]+)?(@[\w.-]+\w)?/i.test(text)) problems.push('Mentions are not allowed.');
  const tags = text.match(/(^|[^/\w&])#[\p{L}\p{N}_]+/gu) || [];
  if (tags.length > MAX_HASHTAGS) problems.push(`Too many hashtags: ${tags.length} (at most ${MAX_HASHTAGS}).`);
  return problems;
}

// How many posts (not boosts) the account made in the last 7 days.
export async function postsThisWeek(server, token, accountId, now = Date.now()) {
  const posts = await api(server, token, 'GET', `/api/v1/accounts/${encodeURIComponent(accountId)}/statuses?limit=10&exclude_reblogs=true`);
  const since = now - 7 * 24 * 3600 * 1000;
  return (posts || []).filter((p) => Date.parse(p.created_at) >= since).length;
}

// The checks the outbox runs before each post. Returns what stops it
// (empty when it may post).
export function postingBlockers(account, handle) {
  const blockers = [];
  const h = parseHandle(handle);
  if (h && AI_BANNED_SERVERS.includes(h.domain)) {
    blockers.push(`${h.domain}'s rules don't allow accounts that mostly post AI-written content (MISSION.md rule 4). Move the account to a server that allows it, such as indieweb.social`);
  }
  if (h && String(account?.username || '').toLowerCase() !== h.username.toLowerCase()) {
    blockers.push(`the token belongs to @${account?.username}, not @${h.username}`);
  }
  if (!account?.bot) blockers.push('the account is not marked as automated (Edit profile → "This is an automated account")');
  const gaps = profileGaps(account);
  if (gaps.length) blockers.push(`the profile doesn't mention ${gaps.join(', ')} (MISSION.md rule 3)`);
  return blockers;
}

// Uploads one image with its description (alt text) and waits until the
// server has processed it. Returns the attachment's id. Needs write:media.
export async function uploadImage(server, token, { data, mime, alt, file }, { waitMs = 2000, tries = 15 } = {}) {
  const form = new FormData();
  form.append('file', new Blob([data], { type: mime }), file || 'image');
  form.append('description', alt);
  let media = await api(server, token, 'POST', '/api/v2/media', form);
  // 202: still processing. The post can't use it until it has a url.
  for (let i = 0; !media?.url && i < tries; i++) {
    await new Promise((r) => setTimeout(r, waitMs));
    media = await api(server, token, 'GET', `/api/v1/media/${encodeURIComponent(media.id)}`);
  }
  if (!media?.url) throw new Error(`The server is still processing ${file || 'an image'}.`);
  return media.id;
}

export async function publish(server, token, text, key, mediaIds = []) {
  const body = { status: text, visibility: 'public', ...(mediaIds.length ? { media_ids: mediaIds } : {}) };
  return api(server, token, 'POST', '/api/v1/statuses', body, { 'Idempotency-Key': key });
}
