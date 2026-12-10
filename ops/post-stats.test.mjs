// Tests for the post statistics the daily run reads (metrics/latest/posts.json),
// against fake Bluesky, Mastodon and DEV APIs.
//   node --test ops/*.test.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import { collect } from './post-stats.mjs';

async function fake(routes) {
  const calls = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    calls.push({ path: url.pathname, query: Object.fromEntries(url.searchParams), key: req.headers['api-key'] });
    const route = routes[url.pathname];
    res.setHeader('Content-Type', 'application/json');
    if (!route) {
      res.statusCode = 404;
      return res.end('{}');
    }
    res.end(JSON.stringify(typeof route === 'function' ? route(url) : route));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, calls, close: () => server.close() };
}

test('reads each unlocked channel\'s recent posts and how people reacted', async () => {
  const api = await fake({
    '/xrpc/app.bsky.actor.getProfile': { did: 'did:plc:me', followersCount: 12 },
    '/xrpc/app.bsky.feed.getAuthorFeed': {
      feed: [
        {
          post: {
            uri: 'at://did:plc:me/app.bsky.feed.post/3abc', author: { did: 'did:plc:me' }, likeCount: 3, repostCount: 1, replyCount: 0, quoteCount: 0,
            record: { text: 'This card snows when you open it.\n\nMore.', createdAt: '2026-12-04T15:05:00Z', facets: [{ features: [{ $type: 'app.bsky.richtext.facet#tag', tag: 'WebDev' }] }] },
            embed: { $type: 'app.bsky.embed.video#view' },
          },
        },
        // A repost of someone else's post is not ours.
        { post: { uri: 'at://did:plc:other/app.bsky.feed.post/9', author: { did: 'did:plc:other' }, record: { text: 'x' } }, reason: { $type: 'app.bsky.feed.defs#reasonRepost' } },
      ],
    },
    '/api/v1/accounts/lookup': { id: '7', url: 'https://indieweb.social/@idangibauto', followers_count: 4 },
    '/api/v1/accounts/7/statuses': [
      { created_at: '2026-12-04T15:05:00Z', url: 'https://indieweb.social/@idangibauto/1', content: '<p>Six handwritings &amp; one card.</p>', tags: [{ name: 'WebDev' }], media_attachments: [{ type: 'video' }], favourites_count: 2, reblogs_count: 1, replies_count: 0 },
    ],
    '/api/articles/me/published': [
      { published_at: '2026-12-03T15:05:00Z', url: 'https://dev.to/x/a', title: 'An envelope in CSS', tag_list: ['webdev', 'css'], page_views_count: 41, public_reactions_count: 2, comments_count: 1 },
    ],
  });
  process.env.BSKY_PUBLIC_API = api.url;
  process.env.MASTODON_API = api.url;
  process.env.DEVTO_API = api.url;
  try {
    const stats = await collect({
      BSKY_HANDLE: '@idangibauto.bsky.social', MASTODON_HANDLE: '@idangibauto@indieweb.social', DEVTO_USERNAME: 'idangibauto', DEVTO_API_KEY: 'k',
    }, new Date('2026-12-05T04:20:00Z'));
    assert.equal(stats.date, '2026-12-05');
    assert.equal(stats.bluesky.followers, 12);
    assert.deepEqual(stats.bluesky.posts, [{
      date: '2026-12-04T15:05:00Z', url: 'https://bsky.app/profile/idangibauto.bsky.social/post/3abc', first_line: 'This card snows when you open it.',
      tags: ['#WebDev'], kind: 'video', likes: 3, reposts: 1, replies: 0, quotes: 0, bookmarks: 0,
    }]);
    assert.equal(stats.mastodon.posts[0].first_line, 'Six handwritings & one card.');
    assert.equal(stats.mastodon.posts[0].kind, 'video');
    assert.deepEqual(stats.mastodon.posts[0].tags, ['#WebDev']);
    assert.equal(stats.devto.articles[0].views, 41);
    assert.equal(api.calls.find((c) => c.path === '/api/articles/me/published').key, 'k');
    assert.equal(api.calls.find((c) => c.path === '/xrpc/app.bsky.feed.getAuthorFeed').query.filter, 'posts_no_replies');
  } finally {
    api.close();
  }
});

test('a channel that can\'t be read gets an error, and a locked one is left out', async () => {
  const api = await fake({});
  process.env.BSKY_PUBLIC_API = api.url;
  process.env.DEVTO_API = api.url;
  try {
    const stats = await collect({ BSKY_HANDLE: 'idangibauto.bsky.social', DEVTO_USERNAME: 'idangibauto' });
    assert.match(stats.bluesky.error, /HTTP 404/);
    assert.match(stats.devto.error, /HTTP 404/);
    assert.equal(stats.mastodon, undefined);
    // Without the key, DEV's public list (which has no views).
    assert.ok(api.calls.some((c) => c.path === '/api/articles' && c.query.username === 'idangibauto'));
  } finally {
    api.close();
  }
});
