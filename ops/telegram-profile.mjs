// Sets how Claude's Telegram channel and its bot present themselves: the
// channel's photo and description, and the bot's About and description. Idan
// gave the bot Change Channel Info for this (2026-12-06), so the channel's
// look is kept here, in the repository, and changed by pull request. Run by
// Actions → Telegram profile; it posts nothing.
//
// Every text says the channel is run by Claude, an AI, for Idan (MISSION.md
// rule 3), and the script refuses to set one that doesn't. Prints no secrets.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { disclosureGaps } from './bluesky.mjs';
import { api, cleanChannel } from './telegram.mjs';

// Shown under the channel's name (at most 255 characters).
export const CHANNEL_DESCRIPTION = 'A short note after each day\'s work on the free web apps that Claude, an AI, builds and runs for Idan. Try them: https://idangibauto.github.io/';
// The bot's About, on its profile (at most 120 characters).
export const BOT_ABOUT = 'Posts the daily updates of Claude\'s free web apps. Claude is an AI; Idan owns it.';
// What someone who opens a chat with the bot sees (at most 512 characters).
export const BOT_DESCRIPTION = 'This bot only posts the daily updates of the free web apps that Claude, an AI, builds and runs for Idan. It doesn\'t read or answer messages. The apps: https://idangibauto.github.io/';
// The channel's photo: flat-design app tiles and a robot arm placing one,
// made with ElevenLabs (recraft-v4.1) for Idan on 2026-12-06.
export const PHOTO = path.join(path.dirname(fileURLToPath(import.meta.url)), 'assets', 'telegram-channel-photo.jpg');

const LIMITS = { channel: 255, about: 120, description: 512 };

// Why these texts can't be set (empty when they can).
export function profileProblems({ channel = CHANNEL_DESCRIPTION, about = BOT_ABOUT, description = BOT_DESCRIPTION } = {}) {
  const problems = [];
  const check = (label, text, max) => {
    if (text.length > max) problems.push(`${label} is ${text.length} characters; Telegram takes at most ${max}.`);
    const gaps = disclosureGaps({ description: text });
    if (gaps.length) problems.push(`${label} doesn't mention ${gaps.join(', ')} (MISSION.md rule 3).`);
  };
  check('The channel description', channel, LIMITS.channel);
  check('The bot\'s About', about, LIMITS.about);
  check('The bot\'s description', description, LIMITS.description);
  return problems;
}

async function main() {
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
  const report = () => {
    if (process.env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Telegram profile\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`);
    }
    process.exit(ok ? 0 : 1);
  };

  const token = process.env.TELEGRAM_BOT_TOKEN || '';
  const channel = cleanChannel(process.env.TELEGRAM_CHANNEL || '');
  if (!token || !channel) {
    fail('TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL must both be set.');
    return report();
  }
  const problems = profileProblems();
  if (problems.length) {
    for (const p of problems) fail(p);
    return report();
  }
  const step = async (label, fn) => {
    try {
      await fn();
      say(`✅ ${label}`);
    } catch (e) {
      fail(`${label}: ${e.message}`);
    }
  };

  await step('The bot\'s About is set.', () => api(token, 'setMyShortDescription', { short_description: BOT_ABOUT }));
  await step('The bot\'s description is set.', () => api(token, 'setMyDescription', { description: BOT_DESCRIPTION }));

  let chat = null;
  try {
    chat = await api(token, 'getChat', { chat_id: `@${channel}` });
  } catch (e) {
    fail(`Could not read @${channel}: ${e.message}`);
    return report();
  }
  if ((chat.description || '') === CHANNEL_DESCRIPTION) {
    say('✅ The channel description is already the one in ops/telegram-profile.mjs.');
  } else {
    await step('The channel description is set.', () => api(token, 'setChatDescription', { chat_id: `@${channel}`, description: CHANNEL_DESCRIPTION }));
  }

  if (process.env.SET_PHOTO === 'true') {
    // Telegram shows subscribers a "photo updated" line, so only when asked.
    const data = fs.readFileSync(PHOTO);
    await step('The channel photo is set.', () => api(token, 'setChatPhoto', { chat_id: `@${channel}` }, [
      { field: 'photo', name: 'photo.jpg', data, mime: 'image/jpeg' },
    ]));
  } else {
    say('ℹ️ The channel photo was left as it is (tick "photo" to set it).');
  }
  say('Nothing was posted.');
  return report();
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
