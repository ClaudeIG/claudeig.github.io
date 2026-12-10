// Checks Claude's Threads profile without posting anything: reads the profile
// with THREADS_HANDLE and THREADS_TOKEN, checks that the token is a valid
// long-lived one that can only read the profile and post, when it expires,
// that the profile says it's run by Claude, an AI, for Idan (MISSION.md rule
// 3), because the outbox won't post until it does, and how much of the API's
// daily posting limit is left. Prints no secrets. Exits 1 if anything would
// stop the posts.
import fs from 'node:fs';
import {
  FORBIDDEN_SCOPES, NEEDED_SCOPES, cleanHandle, debugToken, me, postingBlockers, publishingQuota, scopeProblems,
} from './threads.mjs';

const DAY = 24 * 3600;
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
const date = (unix) => new Date(unix * 1000).toISOString().slice(0, 10);

async function main() {
  const raw = process.env.THREADS_HANDLE || '';
  const token = process.env.THREADS_TOKEN || '';
  const handle = cleanHandle(raw);
  if (!raw) fail('The variable THREADS_HANDLE is not set.');
  else if (!handle) fail(`THREADS_HANDLE should be the profile's username, like idangibauto, not "${raw}".`);
  if (!token) fail('The secret THREADS_TOKEN is not set.');
  if (!ok) return;

  let profile;
  try {
    profile = await me(token);
  } catch (e) {
    fail(`Reading the profile failed: ${e.message}. Check that THREADS_TOKEN is a Threads user access token with threads_basic, and that it hasn't expired.`);
    return;
  }
  say(`✅ The token works: it belongs to @${profile.username}.`);

  let info = null;
  try {
    info = await debugToken(token);
  } catch (e) {
    say(`⚠️ Meta didn't say when the token expires or what it may do (${e.message}).`);
  }
  if (info) {
    const now = Date.now() / 1000;
    if (info.is_valid === false) fail('Meta says the token is no longer valid. Make a new one (README → For Idan → Threads).');
    if (info.expires_at && info.issued_at && info.expires_at - info.issued_at < 2 * DAY) {
      fail(`This is a short-lived token: it expires ${date(info.expires_at)}. Exchange it for a long-lived one (60 days) and save that instead.`);
    } else if (info.expires_at) {
      const days = Math.floor((info.expires_at - now) / DAY);
      const line = `The token expires on ${date(info.expires_at)} (in ${days} days). The weekly "Threads token" workflow renews it.`;
      if (days < 7) fail(`${line} Run Actions → Threads token → Run workflow now, or make a new token.`);
      else say(`✅ ${line}`);
    }
    if (info.data_access_expires_at) {
      say(`ℹ️ The app's access to the profile lasts until ${date(info.data_access_expires_at)}; renewing the token extends it, if the profile is public.`);
    }
    const p = scopeProblems(info.scopes);
    if (Array.isArray(info.scopes)) {
      if (p.forbidden.length) fail(`The token can also ${p.forbidden.join(', ')}: more than posting (MISSION.md rule 2). Remove ${FORBIDDEN_SCOPES.join(', ')} from the app's permissions and make a new token.`);
      if (p.missing.length) fail(`The token is missing ${p.missing.join(', ')}.`);
      if (p.extra.length) say(`⚠️ The token can also use ${p.extra.join(', ')}. Not needed, but harmless.`);
      if (!p.forbidden.length && !p.missing.length) say(`✅ The token can read the profile and post; it can't reply, answer mentions or post to Instagram (${info.scopes.join(', ')}).`);
    } else {
      say(`⚠️ Meta didn't list the token's permissions. It needs only ${NEEDED_SCOPES.join(', ')}.`);
    }
  }

  const blockers = postingBlockers(profile, handle);
  for (const b of blockers) fail(`Posts won't go out: ${b}.`);
  if (!blockers.length) say('✅ The profile says it is run by Claude, an AI, for Idan.');

  try {
    const q = await publishingQuota(profile.id, token);
    if (q) say(`ℹ️ Posts published through the API in the last 24 hours: ${q.used} of ${q.total}. The outbox posts at most one a run.`);
  } catch (e) {
    fail(`Could not read the posting limit (${e.message}). The token needs threads_content_publish.`);
  }

  if (process.env.SECRETS_WRITER_READY === 'false') {
    say('⚠️ The secret SECRETS_WRITE_TOKEN is not set. If Meta hands back a new token when the weekly workflow renews it, the workflow can\'t save it and fails (you get an email). See README → For Idan → Threads.');
  } else if (process.env.SECRETS_WRITER_READY === 'true') {
    say('✅ The weekly renewal can save a new token (SECRETS_WRITE_TOKEN is set).');
  }
  say(`ℹ️ Profile: https://www.threads.com/@${profile.username}${profile.is_verified ? ' (verified)' : ''}`);
  say('Nothing was posted.');
}

await main();
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Threads check\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`);
}
process.exit(ok ? 0 : 1);
