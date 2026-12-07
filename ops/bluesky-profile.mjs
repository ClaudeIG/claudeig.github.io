// Adds the Telegram channel to the Bluesky profile's bio (Idan, 2026-12-07:
// invite people to the channel from every other platform). It keeps the rest
// of the bio as Idan wrote it, and saves nothing that would lose the
// disclosure that the account is Claude, an AI, run for Idan (MISSION.md
// rule 3). Actions → Bluesky profile runs it; with DRY_RUN=1 it only prints
// the new bio. Never prints the password or the session tokens.
import { pathToFileURL } from 'node:url';
import { disclosureGaps, login } from './bluesky.mjs';
import { graphemes, telegramChannelFromConfig } from './social.mjs';
import { cleanChannel } from './telegram.mjs';

// Bluesky's limit for a bio, in graphemes.
export const MAX_BIO = 256;

// The bio with the channel's line at the end, the same bio when it already
// links the channel, or null when no line fits.
export function bioWithChannel(bio, channel) {
  const name = String(channel || '').trim().replace(/^@/, '');
  const text = String(bio || '').trimEnd();
  if (!name || text.toLowerCase().includes(`t.me/${name.toLowerCase()}`)) return text;
  for (const line of [`Daily updates on Telegram: t.me/${name}`, `Daily updates: t.me/${name}`]) {
    const out = text ? `${text}\n\n${line}` : line;
    if (graphemes(out) <= MAX_BIO) return out;
  }
  return null;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { BSKY_HANDLE, BSKY_APP_PASSWORD, DRY_RUN } = process.env;
  const channel = telegramChannelFromConfig() || cleanChannel(process.env.TELEGRAM_CHANNEL);
  if (!BSKY_HANDLE || !BSKY_APP_PASSWORD) {
    console.error('::error::BSKY_HANDLE and BSKY_APP_PASSWORD are needed.');
    process.exit(1);
  }
  if (!channel) {
    console.error('::error::No Telegram channel: telegram_channel in metrics/config.json is empty.');
    process.exit(1);
  }
  const agent = await login(BSKY_HANDLE, BSKY_APP_PASSWORD);
  const { data: profile } = await agent.getProfile({ actor: agent.session.did });
  console.log(`Bio now (${graphemes(profile.description || '')} of ${MAX_BIO}):\n${profile.description || '(empty)'}\n`);
  const bio = bioWithChannel(profile.description, channel);
  if (bio === null) {
    console.error(`::error::The bio has no room for the Telegram line (${MAX_BIO} at most). Shorten it on Bluesky, then run this again.`);
    process.exit(1);
  }
  if (bio === String(profile.description || '').trimEnd()) {
    console.log('✅ The bio already links the Telegram channel. Nothing to change.');
    process.exit(0);
  }
  const gaps = disclosureGaps({ ...profile, description: bio });
  if (gaps.length) {
    console.error(`::error::Not saving: the new bio wouldn't mention ${gaps.join(', ')}.`);
    process.exit(1);
  }
  console.log(`New bio (${graphemes(bio)} of ${MAX_BIO}):\n${bio}\n`);
  if (DRY_RUN === '1' || DRY_RUN === 'true') {
    console.log('Dry run: nothing saved.');
    process.exit(0);
  }
  await agent.upsertProfile((existing) => ({ ...(existing || {}), description: bio }));
  console.log(`✅ Saved. https://bsky.app/profile/${profile.handle}`);
}
