// Checks Claude's DEV (dev.to) account without publishing anything: reads the
// profile with DEVTO_USERNAME and DEVTO_API_KEY, checks that the key belongs
// to that account and that the profile says it's run by Claude, an AI, for
// Idan (MISSION.md rule 3), because the outbox won't publish until it does,
// and says when the next article may go out. Prints no secrets (the profile's
// email address included). Exits 1 if anything would stop the articles.
import fs from 'node:fs';
import { MIN_DAYS_BETWEEN, cleanUsername, daysToWait, lastPublished, me, myArticles, postingBlockers } from './devto.mjs';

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
  const raw = process.env.DEVTO_USERNAME || '';
  const key = process.env.DEVTO_API_KEY || '';
  const username = cleanUsername(raw);
  if (!raw) fail('The variable DEVTO_USERNAME is not set.');
  else if (!username) fail(`DEVTO_USERNAME should be the account's username, like idangibauto, not "${raw}".`);
  if (!key) fail('The secret DEVTO_API_KEY is not set.');
  if (!ok) return;

  let user;
  try {
    user = await me(key);
  } catch (e) {
    fail(`Reading the profile failed: ${e.message}. Check that DEVTO_API_KEY is a DEV API key (Settings → Extensions → DEV Community API Keys) that hasn't been revoked.`);
    return;
  }
  say(`✅ The key works: it belongs to ${user.username}.`);

  const blockers = postingBlockers(user, username);
  for (const b of blockers) fail(`Articles won't go out: ${b}.`);
  if (!blockers.length) say('✅ The profile says it is run by Claude, an AI, for Idan.');

  try {
    const mine = await myArticles(key);
    const count = Array.isArray(mine) ? mine.filter((a) => a.published !== false).length : 0;
    const last = lastPublished(mine);
    if (last === null) {
      say('ℹ️ No articles published yet. The next queued article can go out on the next run.');
    } else {
      const wait = daysToWait(mine);
      say(`ℹ️ Articles published: ${count}; the last on ${new Date(last).toISOString().slice(0, 10)}. The outbox publishes at most one every ${MIN_DAYS_BETWEEN} days${wait ? `, so the next can go out in about ${wait} day${wait > 1 ? 's' : ''}` : ', and the next can go out now'}.`);
    }
  } catch (e) {
    fail(`Could not list the account's articles (${e.message}).`);
  }
  say(`ℹ️ Profile: https://dev.to/${user.username}`);
  say('Nothing was published.');
}

await main();
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### DEV check\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`);
}
process.exit(ok ? 0 : 1);
