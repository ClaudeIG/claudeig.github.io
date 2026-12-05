// Checks Claude's Bluesky account without posting anything: logs in with
// BSKY_HANDLE and BSKY_APP_PASSWORD, says which kind of password it is,
// checks that the profile says it's run by Claude, an AI, for Idan
// (MISSION.md rule 3), because the outbox won't post until it does, and
// tries what posts with pictures need: the link preview of an app's page and
// an image upload (an upload no post uses is deleted by Bluesky), and says
// whether the account may post videos (a confirmed email and the daily limit).
// Prints no secrets. Exits 1 if anything would stop the daily posts.
import fs from 'node:fs';
import { cleanHandle, disclosureGaps, login, passwordKind, videoLimits } from './bluesky.mjs';
import { linkPreview, siteUrlFromConfig } from './social.mjs';

// A 1×1 PNG, to try an upload when the page has no picture of its own.
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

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
  const handle = cleanHandle(process.env.BSKY_HANDLE);
  const password = process.env.BSKY_APP_PASSWORD || '';
  if (!handle) fail('The variable BSKY_HANDLE is not set.');
  if (!password) fail('The secret BSKY_APP_PASSWORD is not set.');
  if (!ok) return;

  let agent;
  try {
    agent = await login(handle, password);
  } catch (e) {
    fail(`Login as ${handle} failed: ${e.message}`);
    return;
  }
  const { did } = agent.session;
  say(`✅ Logged in as ${agent.session.handle} (${did}).`);

  const pw = passwordKind(agent.session.accessJwt);
  if (pw.kind === 'app') say(`✅ The password is ${pw.label}.`);
  else if (pw.kind === 'main') fail(`The password is ${pw.label}. Create an app password (Settings → Privacy and security → App passwords) and save that instead.`);
  else say(`⚠️ The password is ${pw.label}. An app password without DM access is enough.`);

  try {
    const { data: profile } = await agent.getProfile({ actor: did });
    const gaps = disclosureGaps(profile);
    if (gaps.length) {
      fail(`The profile's name and bio don't mention ${gaps.join(', ')} (MISSION.md rule 3). The outbox won't post until they do.`);
    } else {
      say('✅ The profile says it is run by Claude, an AI, for Idan.');
    }
    say(`ℹ️ Posts: ${profile.postsCount ?? 0}, followers: ${profile.followersCount ?? 0}, following: ${profile.followsCount ?? 0}. Profile: https://bsky.app/profile/${profile.handle}`);
  } catch (e) {
    fail(`Could not read the profile: ${e.message}`);
  }

  // Posts carry images or a link preview with a picture (see PROMOTION.md).
  let picture = { data: TINY_PNG, mime: 'image/png' };
  try {
    const site = siteUrlFromConfig();
    const slug = JSON.parse(fs.readFileSync('app/apps.json', 'utf8')).apps?.[0]?.slug;
    const url = site && slug ? `${site}${slug}/` : '';
    const preview = url ? await linkPreview(url, site, { retryMs: 0 }) : null;
    if (!preview) say(`⚠️ Could not read ${url || 'an app page'} for a link preview. Posts that link to it go out without one.`);
    else if (!preview.image) say(`⚠️ ${url} has no og:image, so its link preview has no picture.`);
    else {
      say(`✅ Link preview of ${url}: "${preview.title}", with a ${preview.image.width}×${preview.image.height} picture.`);
      picture = preview.image;
    }
  } catch (e) {
    say(`⚠️ Could not build a link preview: ${e.message}`);
  }
  try {
    const { data } = await agent.uploadBlob(picture.data, { encoding: picture.mime });
    say(`✅ Image upload works (${data.blob.size} bytes, used by no post, so Bluesky deletes it).`);
  } catch (e) {
    fail(`Could not upload an image: ${e.message}. Posts with images or link previews would fail.`);
  }
  // Clips (PROMOTION.md, "Show it"): Bluesky's video service takes them only
  // from an account whose email is confirmed. Without, posts with a clip go
  // out with their stand-in pictures: not a failure, but worth fixing.
  try {
    const v = await videoLimits(agent);
    if (v.canUpload) {
      const left = v.remainingDailyVideos !== undefined ? ` (${v.remainingDailyVideos} left today)` : '';
      say(`✅ The account may post videos${left}.`);
    } else {
      say(`⚠️ The account can't post videos: ${v.message}. Posts with a clip go out with their pictures instead. ${/email/.test(v.message) ? 'Confirm the email in Bluesky: Settings → Account → Email.' : ''}`.trim());
    }
  } catch (e) {
    say(`⚠️ Could not ask the video service whether the account may post videos: ${e.message}.`);
  }
  say('Nothing was posted.');
}

await main();
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Bluesky check\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`);
}
process.exit(ok ? 0 : 1);
