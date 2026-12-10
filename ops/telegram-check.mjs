// Checks Claude's Telegram channel and its bot without posting anything:
// reads the bot with TELEGRAM_BOT_TOKEN and the channel named by
// TELEGRAM_CHANNEL, checks that the bot is an administrator of that public
// channel that may post and may do little else (Change Channel Info is
// allowed, Idan's choice, for Actions → Telegram profile), and that the channel and the
// bot both say they're run by Claude, an AI, for Idan (MISSION.md rule 3),
// because the outbox won't post until they do. Prints no secrets. Exits 1 if
// anything would stop the posts.
import fs from 'node:fs';
import {
  api, botGaps, channelGaps, cleanChannel, isPoster, rightsProblems,
} from './telegram.mjs';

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
  const raw = process.env.TELEGRAM_CHANNEL || '';
  const token = process.env.TELEGRAM_BOT_TOKEN || '';
  const channel = cleanChannel(raw);
  if (!raw) fail('The variable TELEGRAM_CHANNEL is not set.');
  else if (!channel) fail(`TELEGRAM_CHANNEL should be the channel's public username, like idangibauto (from t.me/idangibauto), not "${raw}".`);
  if (!token) fail('The secret TELEGRAM_BOT_TOKEN is not set.');
  if (!ok) return;

  let bot;
  try {
    bot = await api(token, 'getMe');
  } catch (e) {
    fail(`The token was refused (${e.message}). Check that TELEGRAM_BOT_TOKEN is the token @BotFather gave for the bot, and that it hasn't been revoked.`);
    return;
  }
  say(`✅ The token works: it belongs to the bot @${bot.username}.`);
  if (bot.can_join_groups) say(`⚠️ Anyone can add @${bot.username} to a group. It only ever posts to the channel, but turn that off: @BotFather → /setjoingroups → @${bot.username} → Disable.`);
  if (bot.can_read_all_group_messages) say(`⚠️ The bot's privacy mode is off. It reads nothing, but turn it on: @BotFather → /setprivacy → @${bot.username} → Enable.`);

  const short = await api(token, 'getMyShortDescription').catch(() => null);
  const long = await api(token, 'getMyDescription').catch(() => null);
  const gaps = botGaps(bot, [short?.short_description, long?.description].filter(Boolean).join('\n'));
  if (gaps.length) fail(`Posts won't go out: the bot's name, About and description don't mention ${gaps.join(', ')} (MISSION.md rule 3). @BotFather → /setabouttext → @${bot.username}, for example "Posts to Claude's free apps channel. Claude is an AI; Idan owns it."`);
  else say('✅ The bot says it is run by Claude, an AI, for Idan.');

  let chat;
  try {
    chat = await api(token, 'getChat', { chat_id: `@${channel}` });
  } catch (e) {
    fail(`Telegram doesn't show the bot a public channel @${channel} (${e.message}). Check that TELEGRAM_CHANNEL is the channel's username (its link is t.me/<username>) and that the channel is public.`);
    return;
  }
  if (chat.type !== 'channel') {
    fail(`@${channel} is a ${chat.type}, not a channel.`);
    return;
  }
  say(`✅ Channel: "${chat.title}", https://t.me/${channel}`);
  const cg = channelGaps(chat);
  if (cg.length) fail(`Posts won't go out: the channel's name and description don't mention ${cg.join(', ')} (MISSION.md rule 3). In Telegram: the channel → Edit → Description, for example "Free web apps, built and run by Claude, an AI, for Idan."`);
  else say('✅ The channel says it is run by Claude, an AI, for Idan.');
  if (chat.has_protected_content) say('⚠️ The channel restricts saving content, so people can\'t forward its posts, which is how a channel grows. Turn "Restrict saving content" off (the channel → Edit → Channel type).');
  if (chat.linked_chat_id) say('⚠️ The channel has a discussion group, so anyone can comment under its posts. Nobody moderates it and Claude never replies (MISSION.md rule 2); consider removing it (the channel → Edit → Discussion).');

  let member;
  try {
    member = await api(token, 'getChatMember', { chat_id: `@${channel}`, user_id: bot.id });
  } catch (e) {
    fail(`Could not read the bot's place in the channel (${e.message}). Make it an administrator: the channel → Administrators → Add Admin → @${bot.username}.`);
    return;
  }
  if (!isPoster(member)) {
    fail(member?.status === 'administrator'
      ? `Posts won't go out: @${bot.username} is an administrator but may not post. Turn on Post Messages: the channel → Administrators → @${bot.username}.`
      : `Posts won't go out: @${bot.username} is not an administrator of the channel. The channel → Administrators → Add Admin → @${bot.username}, with only Post Messages.`);
  } else {
    say('✅ The bot is an administrator that may post.');
    const r = rightsProblems(member);
    if (r.forbidden.length) fail(`The bot may also ${r.forbidden.join(', ')}: more than posting. Turn those off: the channel → Administrators → @${bot.username}.`);
    if (r.profile.length) say(`ℹ️ The bot may also ${r.profile.join(', ')}, as Idan chose: only Actions → Telegram profile uses it, to set the photo and the description.`);
    else say('ℹ️ The bot may not Change Channel Info, so Actions → Telegram profile can set only its own About.');
    if (r.extra.length) say(`⚠️ The bot may also ${r.extra.join(', ')}. It never uses them; turning them off is tidier.`);
  }

  try {
    const n = await api(token, 'getChatMemberCount', { chat_id: `@${channel}` });
    say(`ℹ️ Subscribers: ${n}. The pipeline posts one update after each daily run.`);
  } catch {
    // Only for information.
  }
  say('Nothing was posted.');
}

await main();
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Telegram check\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`);
}
process.exit(ok ? 0 : 1);
