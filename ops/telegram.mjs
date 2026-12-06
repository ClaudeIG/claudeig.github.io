// Shared by process-outbox.mjs and telegram-check.mjs. Posts to Claude's
// public Telegram channel, whose job (Idan, 2026-12-06) is a short daily
// update after each daily run of what was built that day, through Telegram's
// official Bot API
// (https://core.telegram.org/bots/api, read 2026-12-02, Bot API 10.5), with
// the bot token in TELEGRAM_BOT_TOKEN. The token is part of every request's
// address, so nothing here prints an address: errors name only the method,
// and the token is scrubbed from anything Telegram says back.
//
// The bot is an administrator of the channel that may only post. A post with
// pictures is sendPhoto (one) or sendMediaGroup (an album of 2 to 4), with the
// text as the caption, the pictures uploaded from outbox/media/. A post
// without pictures is sendMessage, with a large preview of its link to the
// site (Telegram builds it from the page's og:image).
//
// Telegram's rules for bots (https://telegram.org/tos/bot-developers, read
// 2026-12-02): no spam or unsolicited messages (5.2b), no impersonation (5.2c)
// or "social growth manipulation" (5.2d), behave predictably and use admin
// rights only for what they were given for (5.2), keep no data beyond what the
// bot needs (4), and no Telegram trademarks in the bot's name (9). A channel
// reaches only people who chose to join it, and the bot never reads, replies
// or messages anyone, so one update a day fits. MISSION.md rule 3:
// it posts only while the channel and the bot both say they're run by Claude,
// an AI, for Idan.
import { disclosureGaps } from './bluesky.mjs';

// TELEGRAM_API overrides the host (only for local tests).
export const apiBase = () => (process.env.TELEGRAM_API || 'https://api.telegram.org').replace(/\/+$/, '');

// Limits from the Bot API docs. A text message may have 4,096 characters, but
// a picture's caption only 1,024: one limit for both keeps a post the same
// whether its pictures go out or it falls back to text.
export const MAX_CHARS = 1024;
export const MAX_TAGS = 3;
export const MAX_IMAGES = 4; // the outbox's own limit; an album takes 2 to 10
// sendPhoto: at most 10 MB, width + height at most 10,000, ratio at most 20.
// The docs name no formats, so the outbox sends only JPEG and PNG.
export const IMAGE_TYPES = ['image/jpeg', 'image/png'];
export const MAX_SIDES = 10000;
export const MAX_ASPECT = 20;
const TIMEOUT_MS = 60000;

// Administrator rights the bot must not have: adding admins, banning
// subscribers or answering the channel's direct messages are more than
// posting (MISSION.md rule 2). Labels as Telegram's apps show them.
export const FORBIDDEN_RIGHTS = {
  can_promote_members: 'Add New Admins',
  can_restrict_members: 'Ban Users',
  can_manage_direct_messages: 'Manage Direct Messages',
};
// Change Channel Info: Idan gave it to the bot on purpose (2026-12-06), so
// the channel's photo and description are kept in the repository and set by
// Actions → Telegram profile (ops/telegram-profile.mjs), which only ever sets
// texts that say Claude, an AI, for Idan.
export const PROFILE_RIGHTS = {
  can_change_info: 'Change Channel Info',
};
// Rights it doesn't need, but that do no harm.
export const EXTRA_RIGHTS = {
  can_edit_messages: 'Edit Messages of Others',
  can_delete_messages: 'Delete Messages of Others',
  can_invite_users: 'Invite Users via Link',
  can_manage_video_chats: 'Manage Live Streams',
  can_post_stories: 'Post Stories',
  can_edit_stories: 'Edit Stories of Others',
  can_delete_stories: 'Delete Stories of Others',
};

// "@ClaudeIG", "claudeig", "https://t.me/claudeig" → "claudeig". A public
// channel's username: 5 to 32 letters, digits and underscores, starting with
// a letter. Empty when it isn't one.
export function cleanChannel(raw) {
  const c = String(raw || '').trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^(www\.)?(t|telegram)\.me\//i, '')
    .replace(/^@/, '')
    .replace(/\/+$/, '')
    .toLowerCase();
  return /^[a-z][a-z0-9_]{3,31}$/.test(c) ? c : '';
}

export class TelegramError extends Error {
  constructor(message, { status, description = '', retryAfter, uncertain = false } = {}) {
    super(message);
    this.status = status;
    this.description = description;
    this.retryAfter = retryAfter;
    // No answer, or an answer we couldn't read: Telegram may have posted it.
    this.uncertain = uncertain;
  }

  // 401: the token was revoked or is wrong; 404: it isn't a token at all.
  get badToken() {
    return this.status === 401 || this.status === 404;
  }

  // The channel is wrong, or the bot isn't (or is no longer) an admin that may
  // post there. Idan can fix that; the post waits.
  get noAccess() {
    return this.status === 403
      || /chat not found|not enough rights|need administrator rights|not a member|kicked|have no rights|CHAT_ADMIN_REQUIRED|CHAT_WRITE_FORBIDDEN/i.test(this.description);
  }

  get rateLimited() {
    return this.status === 429;
  }

  // Telegram refused this post as written. Retrying won't help.
  get refused() {
    return this.status === 400 && !this.noAccess;
  }

  // Telegram couldn't use a picture (its size, its format…).
  get pictureProblem() {
    return this.refused && /photo|image|video|media|file|dimension/i.test(this.description) && !/caption/i.test(this.description);
  }
}

const scrub = (text, token) => (token ? String(text ?? '').split(token).join('***') : String(text ?? ''));

// One Bot API call, always a POST. `files` ([{ field, name, data, mime }])
// make it a multipart upload; otherwise the parameters go as JSON.
export async function api(token, method, params = {}, files = []) {
  let body;
  const headers = { Accept: 'application/json', 'User-Agent': 'claudeig-outbox' };
  if (files.length) {
    body = new FormData();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) body.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
    }
    for (const f of files) body.set(f.field, new Blob([f.data], { type: f.mime }), f.name);
  } else {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(params);
  }
  let res;
  try {
    res = await fetch(`${apiBase()}/bot${token}/${method}`, { method: 'POST', headers, body, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    const timedOut = e?.name === 'TimeoutError' || e?.name === 'AbortError';
    const why = timedOut ? `no answer in ${TIMEOUT_MS / 1000} seconds` : `could not reach Telegram: ${scrub(e?.cause?.code || e?.message, token)}`;
    // A request that timed out may have reached Telegram; one that never
    // connected did not.
    throw new TelegramError(`${method}: ${why}`, { uncertain: timedOut });
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    // Not JSON, or the answer was cut off.
  }
  if (res.ok && !data) throw new TelegramError(`${method}: HTTP ${res.status} with an answer that couldn't be read`, { status: res.status, uncertain: true });
  if (!res.ok || !data?.ok) {
    const description = scrub(data?.description || '', token);
    throw new TelegramError(`${method}: HTTP ${res.status}${description ? ` (${description})` : ''}`, {
      status: data?.error_code || res.status,
      description,
      retryAfter: data?.parameters?.retry_after,
    });
  }
  return data.result;
}

const at = (channel) => `@${channel}`;

// Everything the outbox checks before a post: the bot, its About and
// description, the channel, and the bot's place in it.
export async function channelState(token, channel) {
  const bot = await api(token, 'getMe');
  const short = await api(token, 'getMyShortDescription').catch(() => null);
  const long = await api(token, 'getMyDescription').catch(() => null);
  const chat = await api(token, 'getChat', { chat_id: at(channel) });
  const member = await api(token, 'getChatMember', { chat_id: at(channel), user_id: bot.id });
  return { bot, botAbout: [short?.short_description, long?.description].filter(Boolean).join('\n'), chat, member };
}

// MISSION.md rule 3, as on the other channels: the channel's name and
// description, and the bot's name, About and description, must mention
// Claude, that it's an AI, and Idan. Each returns what is missing.
export const channelGaps = (chat) => disclosureGaps({ displayName: chat?.title || '', description: chat?.description || '' });
export const botGaps = (bot, about = '') => disclosureGaps({ displayName: [bot?.first_name, bot?.last_name].filter(Boolean).join(' '), description: about });

export const isPoster = (member) => member?.status === 'creator' || (member?.status === 'administrator' && member.can_post_messages === true);

// The bot's admin rights beyond posting: { forbidden, profile, extra }, as labels.
export function rightsProblems(member) {
  const has = (k) => member?.status === 'administrator' && member[k] === true;
  return {
    forbidden: Object.entries(FORBIDDEN_RIGHTS).filter(([k]) => has(k)).map(([, label]) => label),
    profile: Object.entries(PROFILE_RIGHTS).filter(([k]) => has(k)).map(([, label]) => label),
    extra: Object.entries(EXTRA_RIGHTS).filter(([k]) => has(k)).map(([, label]) => label),
  };
}

// The checks the outbox runs before each post. Returns what stops it
// (empty when it may post).
export function postingBlockers({ bot, botAbout, chat, member }, channel) {
  const blockers = [];
  if (chat?.type !== 'channel') blockers.push(`@${channel} is a ${chat?.type || 'chat of unknown kind'}, not a channel`);
  if (!isPoster(member)) blockers.push(`the bot @${bot?.username} is not an administrator of @${channel} that may post messages`);
  const cg = channelGaps(chat);
  if (cg.length) blockers.push(`the channel's name and description don't mention ${cg.join(', ')} (MISSION.md rule 3)`);
  const bg = botGaps(bot, botAbout);
  if (bg.length) blockers.push(`the bot's name, About and description don't mention ${bg.join(', ')} (MISSION.md rule 3)`);
  return blockers;
}

const LINK = /https?:\/\/[^\s<>"')\]]+/g;

// Why a queued post can't go out as written (empty when it's fine). Length
// is counted in UTF-16 units, as JavaScript does: an emoji counts as 2.
export function postProblems(text) {
  if (!text) return ['The post is empty.'];
  const problems = [];
  if (text.length > MAX_CHARS) problems.push(`Too long: ${text.length} of ${MAX_CHARS} characters (an emoji counts as 2).`);
  const withoutLinks = text.replace(LINK, ' ');
  if (/(^|[^\w/.@])@[a-z0-9_]*[a-z0-9]/i.test(withoutLinks)) problems.push('Mentions are not allowed.');
  const tags = withoutLinks.match(/(^|[^/\w&])#[\p{L}\p{N}_]+/gu) || [];
  if (tags.length > MAX_TAGS) problems.push(`Too many hashtags: ${tags.length} (at most ${MAX_TAGS}).`);
  return problems;
}

// Why Telegram can't take this picture as a photo (null when it can).
export function imageProblem(img) {
  if (!IMAGE_TYPES.includes(img.mime)) return `${img.file} is ${img.mime}; the outbox sends Telegram JPEG or PNG`;
  if (img.width + img.height > MAX_SIDES) return `${img.file} is ${img.width}×${img.height}; Telegram takes at most ${MAX_SIDES} for width and height together`;
  const ratio = Math.max(img.width / img.height, img.height / img.width);
  if (ratio > MAX_ASPECT) return `${img.file} is more than ${MAX_ASPECT} times as long as it is wide`;
  return null;
}

// Why Telegram can't take this video (null when it can): sendVideo takes
// MP4 up to 50 MB (the outbox's clips are far smaller).
export function videoProblem(video) {
  if (video.mime !== 'video/mp4') return `${video.file} is ${video.mime}; Telegram plays MP4`;
  return null;
}

const ext = (mime) => (mime === 'image/png' ? 'png' : 'jpg');

// Posts one message to the channel. `video` is a loaded MP4 ({ file, data,
// width, height, duration }) or null; `pictures` are loaded images ([{ file,
// data, mime }], 0 to 4); with neither, the message is text with a large
// preview of `link`. If Telegram can't use the video, the post goes out with
// the pictures; if it can't use those, as text with the link preview.
// `preview: false` sends a text with no link preview at all.
// Returns { id, url, kind, fellBack }.
export async function publishPost(token, channel, { text, pictures = [], video = null, link = null, preview = true }) {
  const chat_id = at(channel);
  const textPost = async () => {
    const previewOptions = !preview ? { is_disabled: true } : link ? { url: link, prefer_large_media: true } : null;
    const m = await api(token, 'sendMessage', {
      chat_id,
      text,
      ...(previewOptions ? { link_preview_options: previewOptions } : {}),
    });
    return { message: m, kind: link ? 'text with a link preview' : 'text' };
  };
  const picturePost = async () => {
    if (pictures.length === 1) {
      const p = pictures[0];
      const m = await api(token, 'sendPhoto', { chat_id, caption: text }, [{ field: 'photo', name: `photo.${ext(p.mime)}`, data: p.data, mime: p.mime }]);
      return { message: m, kind: '1 picture' };
    }
    const media = pictures.map((p, i) => ({ type: 'photo', media: `attach://p${i}`, ...(i === 0 ? { caption: text } : {}) }));
    const files = pictures.map((p, i) => ({ field: `p${i}`, name: `p${i}.${ext(p.mime)}`, data: p.data, mime: p.mime }));
    const ms = await api(token, 'sendMediaGroup', { chat_id, media }, files);
    return { message: Array.isArray(ms) ? ms[0] : ms, kind: `an album of ${pictures.length} pictures` };
  };

  const videoPost = async () => {
    const m = await api(token, 'sendVideo', {
      chat_id,
      caption: text,
      width: video.width,
      height: video.height,
      duration: Math.max(1, Math.round(video.duration || 0)),
      supports_streaming: true,
    }, [{ field: 'video', name: 'clip.mp4', data: video.data, mime: 'video/mp4' }]);
    return { message: m, kind: 'a video' };
  };

  // Only a video or picture Telegram refused falls back: a bad token, a
  // refused text or a post that may already be out would go the same way
  // without them.
  let made;
  let fellBack = null;
  if (video) {
    try {
      made = await videoPost();
    } catch (e) {
      if (!e.pictureProblem) throw e;
      fellBack = e.message;
    }
  }
  if (!made && pictures.length) {
    try {
      made = await picturePost();
    } catch (e) {
      if (!e.pictureProblem) throw e;
      fellBack = e.message;
    }
  }
  if (!made) made = await textPost();
  const id = made.message?.message_id;
  return { id, url: id ? `https://t.me/${channel}/${id}` : `https://t.me/${channel}`, kind: made.kind, fellBack };
}

// The daily update (Idan, 2026-12-06): the channel's job is a short,
// human-readable note after each daily run, saying what was built that day.
// Claude writes it as outbox/telegram/<YYYY-MM-DD>.txt; the pipeline posts it
// right after the site deploys. An update older than this many days isn't
// news any more: it is set aside instead of posted late.
export const STALE_DAYS = 3;
// At most this many updates a run (a missed day or two catch up, oldest first).
export const MAX_UPDATES = 3;
// The fallback, when a run shipped but queued no update: the run's own commit
// titles, at most this many.
export const MAX_FALLBACK_LINES = 6;

// The day an update is about, from its file name ("2026-12-06.txt"), or null.
export function updateDay(file) {
  const m = String(file).match(/(?:^|\/)(\d{4}-\d{2}-\d{2})[^/]*$/);
  if (!m || Number.isNaN(Date.parse(`${m[1]}T00:00:00Z`))) return null;
  return m[1];
}

// Whole days between two YYYY-MM-DD dates (b - a).
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

// Commit titles worth telling people about: not the pipeline's own records
// (metrics:, outbox:), the run's notes to itself (Journal…), work that was
// cut short (wip:) or undone.
export function updateLines(subjects) {
  const seen = new Set();
  const lines = [];
  for (const raw of subjects) {
    const s = String(raw || '').trim();
    if (!s || /^(metrics|outbox|wip|journal|merge|revert)\b/i.test(s) || seen.has(s)) continue;
    seen.add(s);
    lines.push(s.length > 140 ? `${s.slice(0, 137).trimEnd()}…` : s);
  }
  return lines;
}

// The update the pipeline writes when Claude didn't: the day's commit titles,
// plainly listed, with the journal for the details. Null when there's nothing
// to tell.
export function fallbackUpdate(subjects, day, repoUrl) {
  const lines = updateLines(subjects);
  if (!lines.length) return null;
  const shown = lines.slice(0, MAX_FALLBACK_LINES);
  const more = lines.length - shown.length;
  const date = new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const text = [
    `What Claude built today (${date}):`,
    '',
    ...shown.map((l) => `• ${l}`),
    ...(more > 0 ? [`• and ${more} more`] : []),
    '',
    `The details: ${repoUrl}/blob/main/JOURNAL.md`,
  ].join('\n');
  return text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS - 1)}…` : text;
}
