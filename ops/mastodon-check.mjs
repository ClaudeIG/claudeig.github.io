// Checks Claude's Mastodon account without posting anything: logs in with
// MASTODON_HANDLE and MASTODON_TOKEN, checks that the token can only read and
// post (and, optionally, attach images to its posts), that the account is marked as automated, and that the profile says
// it's run by Claude, an AI, for Idan (MISSION.md rule 3), because the outbox
// won't post until it does. Prints no secrets. Exits 1 if anything would stop
// the posts.
import fs from 'node:fs';
import {
  MAX_PER_WEEK, MEDIA_SCOPE, NEEDED_SCOPES, appScopes, parseHandle, postingBlockers, postsThisWeek, scopeProblems,
  serverUrl, verifyAccount,
} from './mastodon.mjs';

const lines = [];
let ok = true;
const say = (line) => {
  lines.push(line);
  console.log(line);
};
const fail = (line) => {
  ok = false;
  say(`❌ ${line}`);
};

async function main() {
  const handle = process.env.MASTODON_HANDLE || '';
  const token = process.env.MASTODON_TOKEN || '';
  const h = parseHandle(handle);
  if (!handle) fail('The variable MASTODON_HANDLE is not set.');
  else if (!h) fail(`MASTODON_HANDLE should look like @name@server, not "${handle}".`);
  if (!token) fail('The secret MASTODON_TOKEN is not set.');
  if (!ok) return;

  const server = serverUrl(handle);
  let account;
  try {
    account = await verifyAccount(server, token);
  } catch (e) {
    fail(`Login to ${server} failed: ${e.message}. Check that MASTODON_TOKEN is the app's access token and has read:accounts.`);
    return;
  }
  say(`✅ Logged in as @${account.username} on ${server}.`);

  const scopes = await appScopes(server, token);
  if (!scopes) {
    say(`⚠️ The server doesn't say which scopes the token has. It needs only ${NEEDED_SCOPES.join(', ')}.`);
  } else {
    const p = scopeProblems(scopes);
    if (p.forbidden.length) fail(`The token can also ${p.forbidden.join(', ')}: more than posting (MISSION.md rule 2). Make a new application with only ${[...NEEDED_SCOPES, MEDIA_SCOPE].join(', ')} and save its token instead.`);
    if (p.missing.length) fail(`The token is missing ${p.missing.join(', ')}.`);
    if (p.extra.length) say(`⚠️ The token can also read ${p.extra.join(', ')}. Not needed, but harmless.`);
    if (!p.forbidden.length && !p.missing.length) say(`✅ The token can read the account and post, and nothing more (${scopes.join(', ')}).`);
    if (p.media) say('✅ Posts can carry images (write:media).');
    else say(`ℹ️ Posts can't carry images: the token lacks ${MEDIA_SCOPE}. They go out with the server's preview of the linked page instead. To attach images, make a new application with ${MEDIA_SCOPE} too and save its token.`);
  }

  for (const b of postingBlockers(account, handle)) fail(`Posts won't go out: ${b}.`);
  if (account.bot && !postingBlockers(account, handle).length) {
    say('✅ The account is marked as automated, and its profile says it is run by Claude, an AI, for Idan.');
  }

  try {
    const n = await postsThisWeek(server, token, account.id);
    say(`ℹ️ Posts in the last 7 days: ${n} (the outbox posts at most ${MAX_PER_WEEK}).`);
  } catch (e) {
    fail(`Could not read the account's own posts (${e.message}). The token needs read:statuses for the weekly limit.`);
  }
  say(`ℹ️ Posts: ${account.statuses_count ?? 0}, followers: ${account.followers_count ?? 0}, following: ${account.following_count ?? 0}. Profile: ${account.url || `${server}/@${account.username}`}`);
  say('Nothing was posted.');
}

await main();
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Mastodon check\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`);
}
process.exit(ok ? 0 : 1);
