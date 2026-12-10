// How Claude's recent posts did, for the daily run to learn from: likes,
// reposts, replies and quotes on Bluesky and Mastodon, and views, reactions
// and comments on DEV. Writes metrics/latest/posts.json. Runs in the
// snapshot step, before Claude, with the DEV key in its environment (Claude
// never sees it); Bluesky and Mastodon are read from their public APIs.
// A channel that can't be read gets an "error" instead; it never fails the run.
//
//   node ops/post-stats.mjs [out.json]
//
// Visits from each post's link are in GoatCounter's referrers (toprefs-7d),
// under the channel's name: the outbox marks every link ?ref=<channel>.
import fs from 'node:fs';
import path from 'node:path';
import { cleanHandle } from './bluesky.mjs';
import { parseHandle } from './mastodon.mjs';

// Overrides for local tests only.
const BSKY_API = () => (process.env.BSKY_PUBLIC_API || 'https://public.api.bsky.app').replace(/\/+$/, '');
const DEVTO_API = () => (process.env.DEVTO_API || 'https://dev.to').replace(/\/+$/, '');
const MASTODON_API = (server) => (process.env.MASTODON_API || `https://${server}`).replace(/\/+$/, '');

const LIMIT = 20;

async function getJson(url, headers = {}) {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'idangibauto-metrics', ...headers },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return res.json();
}

const firstLine = (text) => String(text || '').split('\n').find((l) => l.trim())?.trim().slice(0, 140) || '';
const stripHtml = (html) => String(html || '').replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

function bskyKind(embed) {
  const t = String(embed?.$type || '');
  if (t.includes('video')) return 'video';
  if (t.includes('images')) return `${embed.images?.length || 1} picture${embed.images?.length > 1 ? 's' : ''}`;
  if (t.includes('external')) return 'link preview';
  if (t.includes('record')) return 'quote';
  return 'text';
}

export async function bluesky(handle) {
  const actor = cleanHandle(handle);
  const profile = await getJson(`${BSKY_API()}/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(actor)}`);
  const feed = await getJson(`${BSKY_API()}/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(actor)}&limit=${LIMIT}&filter=posts_no_replies`);
  const posts = (feed.feed || [])
    .filter((item) => !item.reason && item.post?.author?.did === profile.did)
    .map(({ post }) => ({
      date: post.record?.createdAt || post.indexedAt,
      url: `https://bsky.app/profile/${actor}/post/${post.uri.split('/').pop()}`,
      first_line: firstLine(post.record?.text),
      tags: (post.record?.facets || []).flatMap((f) => f.features).filter((x) => x.tag).map((x) => `#${x.tag}`),
      kind: bskyKind(post.embed),
      likes: post.likeCount ?? 0,
      reposts: post.repostCount ?? 0,
      replies: post.replyCount ?? 0,
      quotes: post.quoteCount ?? 0,
      bookmarks: post.bookmarkCount ?? 0,
    }));
  return { profile: `https://bsky.app/profile/${actor}`, followers: profile.followersCount ?? 0, posts };
}

export async function mastodon(handle) {
  const parsed = parseHandle(handle);
  if (!parsed) throw new Error(`"${handle}" is not a handle like @name@server`);
  const api = MASTODON_API(parsed.domain);
  const account = await getJson(`${api}/api/v1/accounts/lookup?acct=${encodeURIComponent(parsed.username)}`);
  const statuses = await getJson(`${api}/api/v1/accounts/${encodeURIComponent(account.id)}/statuses?limit=${LIMIT}&exclude_replies=true&exclude_reblogs=true`);
  return {
    profile: account.url,
    followers: account.followers_count ?? 0,
    posts: statuses.map((s) => ({
      date: s.created_at,
      url: s.url,
      first_line: firstLine(stripHtml(s.content)),
      tags: (s.tags || []).map((t) => `#${t.name}`),
      kind: s.media_attachments?.length ? s.media_attachments.map((m) => m.type).join(', ') : s.card ? 'link preview' : 'text',
      favourites: s.favourites_count ?? 0,
      boosts: s.reblogs_count ?? 0,
      replies: s.replies_count ?? 0,
    })),
  };
}

export async function devto(username, key) {
  // With the key: the account's own list, which has each article's views.
  const articles = key
    ? await getJson(`${DEVTO_API()}/api/articles/me/published?per_page=${LIMIT}`, { 'api-key': key, Accept: 'application/vnd.forem.api-v1+json' })
    : await getJson(`${DEVTO_API()}/api/articles?username=${encodeURIComponent(username)}&per_page=${LIMIT}`);
  return {
    profile: `https://dev.to/${username}`,
    articles: articles.map((a) => ({
      date: a.published_at,
      url: a.url,
      title: a.title,
      tags: a.tag_list,
      views: a.page_views_count ?? null,
      reactions: a.public_reactions_count ?? a.positive_reactions_count ?? 0,
      comments: a.comments_count ?? 0,
    })),
  };
}

export async function collect(env = process.env, now = new Date()) {
  const out = {
    date: now.toISOString().slice(0, 10),
    note: 'Each channel\'s last posts and how people reacted. Visits from the links are in toprefs-7d.json under ref names like "bluesky".',
  };
  const tries = [
    ['bluesky', env.BSKY_HANDLE, () => bluesky(env.BSKY_HANDLE)],
    ['mastodon', env.MASTODON_HANDLE, () => mastodon(env.MASTODON_HANDLE)],
    ['devto', env.DEVTO_USERNAME, () => devto(env.DEVTO_USERNAME, env.DEVTO_API_KEY)],
  ];
  for (const [channel, handle, read] of tries) {
    if (!handle) continue;
    try {
      out[channel] = await read();
    } catch (e) {
      out[channel] = { error: `could not read the posts: ${e.message}` };
    }
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = path.resolve(process.argv[2] || 'metrics/latest/posts.json');
  const stats = await collect();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(stats, null, 2)}\n`);
  const summary = ['bluesky', 'mastodon', 'devto']
    .filter((c) => stats[c])
    .map((c) => `${c}: ${stats[c].error ? 'error' : `${(stats[c].posts || stats[c].articles || []).length} posts`}`);
  console.log(`Wrote ${path.relative(process.cwd(), file)} (${summary.join(', ') || 'no channel unlocked'}).`);
}
