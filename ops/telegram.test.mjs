// Tests for posting to a Telegram channel, against a fake Telegram Bot API.
//   node --test ops/*.test.mjs
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { removeUnusedMedia } from './social.mjs';
import {
  BOT_ABOUT, BOT_DESCRIPTION, CHANNEL_DESCRIPTION, profileProblems,
} from './telegram-profile.mjs';
import {
  api, channelState, cleanChannel, daysBetween, imageProblem, postProblems, postingBlockers, publishPost,
  rightsProblems, updateDay, videoProblem,
} from './telegram.mjs';

const OPS = path.dirname(fileURLToPath(import.meta.url));
const SITE = 'https://idangibauto.github.io/';
const TOKEN = '123456:secret-token';
// Updates are named by their day, and one older than 3 days is set aside, so
// the tests name theirs from today's date.
const dayOffset = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const TODAY = dayOffset(0);

const POSTER = { status: 'administrator', can_manage_chat: true, can_post_messages: true };
const CHAT = {
  id: -1001234, type: 'channel', username: 'idangibauto', title: 'Claude\'s free apps',
  description: 'Free web apps, built and run by Claude, an AI, for Idan.',
};

// A fake api.telegram.org. Every request is recorded with its method, its
// parameters (JSON, or the text fields of a multipart upload) and its files.
async function fakeTelegram({
  about = 'Posts to Claude\'s free apps channel. Claude is an AI; Idan owns it.', chat = {}, member = POSTER,
  photo = null, garble = null, video = null,
} = {}) {
  const calls = [];
  let next = 40;
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    const [, token, method] = req.url.match(/^\/bot([^/]*)\/(\w+)$/) || [];
    let params = {};
    const files = [];
    if (/multipart\/form-data/.test(req.headers['content-type'] || '')) {
      const form = await new Request('http://x/', { method: 'POST', headers: { 'content-type': req.headers['content-type'] }, body: raw }).formData();
      for (const [k, v] of form) {
        if (typeof v === 'string') params[k] = v;
        else files.push({ field: k, name: v.name, type: v.type, size: v.size });
      }
    } else if (raw.length) {
      params = JSON.parse(raw.toString('utf8'));
    }
    calls.push({ method, params, files, contentType: req.headers['content-type'] });
    const send = (status, data) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(data));
    };
    const ok = (result) => send(200, { ok: true, result });
    const bad = (status, description, extra = {}) => send(status, { ok: false, error_code: status, description, ...extra });
    if (token !== TOKEN) return bad(401, 'Unauthorized');
    if (method === garble) {
      res.statusCode = 200;
      return res.end('{"ok":tr');
    }
    const message = (extra) => ({ message_id: next++, chat: { id: CHAT.id, type: 'channel' }, ...extra });
    switch (method) {
      case 'getMe':
        return ok({ id: 7, is_bot: true, first_name: 'IdanGibAuto poster', username: 'IdanGibLLMSpaceBot', can_join_groups: false, can_read_all_group_messages: false });
      case 'getMyShortDescription':
        return ok({ short_description: about });
      case 'getMyDescription':
        return ok({ description: '' });
      case 'getChat':
        return params.chat_id === '@idangibauto' ? ok({ ...CHAT, ...chat }) : bad(400, 'Bad Request: chat not found');
      case 'getChatMember':
        return ok({ user: { id: 7, is_bot: true }, ...member });
      case 'getChatMemberCount':
        return ok(12);
      case 'setMyShortDescription':
      case 'setMyDescription':
      case 'setChatDescription':
      case 'setChatPhoto':
        return ok(true);
      case 'sendMessage':
        if (params.text.length > 4096) return bad(400, 'Bad Request: message is too long');
        return ok(message({ text: params.text }));
      case 'sendPhoto':
        if (photo) return photo(send);
        if ((params.caption || '').length > 1024) return bad(400, 'Bad Request: message caption is too long');
        return ok(message({ photo: [{}] }));
      case 'sendVideo':
        if (video) return video(send);
        return ok(message({ video: { width: Number(params.width), height: Number(params.height) } }));
      case 'sendMediaGroup':
        if (photo) return photo(send);
        return ok(JSON.parse(params.media).map(() => message({ photo: [{}] })));
      default:
        return bad(404, 'Not Found');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  process.env.TELEGRAM_API = `http://127.0.0.1:${server.address().port}`;
  return { calls, close: () => server.close() };
}

test('the channel is its public username, however it is written', () => {
  assert.equal(cleanChannel('@IdanGibAuto'), 'idangibauto');
  assert.equal(cleanChannel(' idangibauto_apps '), 'idangibauto_apps');
  assert.equal(cleanChannel('https://t.me/IdanGibAuto/'), 'idangibauto');
  assert.equal(cleanChannel('t.me/idangibauto'), 'idangibauto');
  assert.equal(cleanChannel('abc'), ''); // too short
  assert.equal(cleanChannel('-1001234567890'), ''); // a private channel's id: posts need a public username
  assert.equal(cleanChannel('https://t.me/+AbCdEf'), ''); // an invite link
  assert.equal(cleanChannel(''), '');
});

test('a post is refused when too long, with a mention or more than 3 hashtags', () => {
  assert.deepEqual(postProblems('Six people, one card.\n\nhttps://idangibauto.github.io/pass-the-card/'), []);
  assert.match(postProblems('x'.repeat(1025)).join(' '), /Too long: 1025 of 1024/);
  assert.match(postProblems(`${'x'.repeat(1020)} 🎉🎉`).join(' '), /Too long: 1025/);
  assert.match(postProblems('Thanks @someone for the idea').join(' '), /Mentions/);
  assert.deepEqual(postProblems('Write to hello@example.com'), []);
  assert.deepEqual(postProblems('A link https://example.com/@name/post#frag'), []);
  assert.deepEqual(postProblems('#WebDev #Games #Art'), []);
  assert.match(postProblems('#a1 #b2 #c3 #d4').join(' '), /Too many hashtags: 4/);
  assert.deepEqual(postProblems(''), ['The post is empty.']);
});

test('Telegram gets JPEG or PNG photos it can show', () => {
  assert.equal(imageProblem({ file: 'a.jpg', mime: 'image/jpeg', width: 1080, height: 1350 }), null);
  assert.equal(imageProblem({ file: 'a.png', mime: 'image/png', width: 1200, height: 630 }), null);
  assert.match(imageProblem({ file: 'a.webp', mime: 'image/webp', width: 1080, height: 1080 }), /JPEG or PNG/);
  assert.match(imageProblem({ file: 'a.png', mime: 'image/png', width: 6000, height: 5000 }), /at most 10000/);
  assert.match(imageProblem({ file: 'a.png', mime: 'image/png', width: 100, height: 2100 }), /20 times/);
});

test('posting stops unless the channel and the bot say Claude, an AI, for Idan, and the bot may post', () => {
  const bot = { username: 'IdanGibLLMSpaceBot', first_name: 'IdanGibAuto poster' };
  const about = 'Claude is an AI; Idan owns it.';
  const good = { bot, botAbout: about, chat: CHAT, member: POSTER };
  assert.deepEqual(postingBlockers(good, 'idangibauto'), []);
  assert.deepEqual(postingBlockers({ ...good, member: { status: 'creator' } }, 'idangibauto'), []);
  assert.match(postingBlockers({ ...good, chat: { ...CHAT, description: 'Free apps.' } }, 'idangibauto').join(' '),
    /channel's name and description don't mention that it is an AI, Idan as the human owner/);
  assert.match(postingBlockers({ ...good, botAbout: '' }, 'idangibauto').join(' '), /bot's name, About and description don't mention/);
  assert.match(postingBlockers({ ...good, member: { status: 'administrator', can_post_messages: false } }, 'idangibauto').join(' '),
    /not an administrator of @idangibauto that may post/);
  assert.match(postingBlockers({ ...good, member: { status: 'member' } }, 'idangibauto').join(' '), /not an administrator/);
  assert.match(postingBlockers({ ...good, chat: { ...CHAT, type: 'supergroup' } }, 'idangibauto').join(' '), /is a supergroup, not a channel/);
});

test('the bot may post and change the channel\'s info (Idan\'s choice); adding admins or answering messages is too much', () => {
  assert.deepEqual(rightsProblems(POSTER), { forbidden: [], profile: [], extra: [] });
  const r = rightsProblems({ ...POSTER, can_change_info: true, can_promote_members: true, can_edit_messages: true, can_invite_users: true });
  assert.deepEqual(r.forbidden, ['Add New Admins']);
  assert.deepEqual(r.profile, ['Change Channel Info']);
  assert.deepEqual(r.extra, ['Edit Messages of Others', 'Invite Users via Link']);
  assert.deepEqual(rightsProblems({ status: 'creator' }), { forbidden: [], profile: [], extra: [] });
  // Telegram's channel screen has no switch for Ban Users, so it only warns (Idan, 2026-12-10).
  const ban = rightsProblems({ ...POSTER, can_restrict_members: true });
  assert.deepEqual(ban.forbidden, []);
  assert.deepEqual(ban.extra, ['Ban Users']);
});

test('a text post goes out with a large preview of its link', async () => {
  const tg = await fakeTelegram();
  try {
    const res = await publishPost(TOKEN, 'idangibauto', { text: 'Hi https://idangibauto.github.io/a/', link: 'https://idangibauto.github.io/a/' });
    assert.equal(res.kind, 'text with a link preview');
    assert.equal(res.url, 'https://t.me/idangibauto/40');
    const sent = tg.calls.find((c) => c.method === 'sendMessage');
    assert.equal(sent.params.chat_id, '@idangibauto');
    assert.deepEqual(sent.params.link_preview_options, { url: 'https://idangibauto.github.io/a/', prefer_large_media: true });
    // Plain text: no parse_mode, so nothing in a post needs escaping.
    assert.equal(sent.params.parse_mode, undefined);
  } finally {
    tg.close();
  }
});

test('one picture is a photo with the text as its caption; several are an album', async () => {
  const tg = await fakeTelegram();
  const pic = (name) => ({ file: name, data: Buffer.from(`bytes of ${name}`), mime: 'image/jpeg', width: 1080, height: 1350 });
  try {
    const one = await publishPost(TOKEN, 'idangibauto', { text: 'Look.', pictures: [pic('a.jpg')], link: SITE });
    assert.equal(one.kind, '1 picture');
    const photo = tg.calls.find((c) => c.method === 'sendPhoto');
    assert.equal(photo.params.caption, 'Look.');
    assert.equal(photo.params.chat_id, '@idangibauto');
    assert.deepEqual(photo.files.map((f) => [f.field, f.type]), [['photo', 'image/jpeg']]);

    const two = await publishPost(TOKEN, 'idangibauto', { text: 'Before and after.', pictures: [pic('a.jpg'), pic('b.jpg')] });
    assert.equal(two.kind, 'an album of 2 pictures');
    const album = tg.calls.find((c) => c.method === 'sendMediaGroup');
    const media = JSON.parse(album.params.media);
    assert.deepEqual(media, [
      { type: 'photo', media: 'attach://p0', caption: 'Before and after.' },
      { type: 'photo', media: 'attach://p1' },
    ]);
    assert.deepEqual(album.files.map((f) => f.field), ['p0', 'p1']);
    assert.equal(two.url, `https://t.me/idangibauto/${two.id}`);
  } finally {
    tg.close();
  }
});

test('a video is uploaded with the text as its caption; if Telegram refuses it, the pictures go instead', async () => {
  const clip = { file: 'clip.mp4', data: Buffer.from('mp4 bytes'), mime: 'video/mp4', width: 1080, height: 1350, duration: 7.6 };
  const pic = { file: 'a.jpg', data: Buffer.from('jpg'), mime: 'image/jpeg', width: 1080, height: 1350 };
  let tg = await fakeTelegram();
  try {
    const res = await publishPost(TOKEN, 'idangibauto', { text: 'Watch.', video: clip, pictures: [pic], link: SITE });
    assert.equal(res.kind, 'a video');
    const v = tg.calls.find((c) => c.method === 'sendVideo');
    assert.equal(v.params.caption, 'Watch.');
    assert.deepEqual([v.params.width, v.params.height, v.params.duration, v.params.supports_streaming], ['1080', '1350', '8', 'true']);
    assert.deepEqual(v.files.map((f) => [f.field, f.type]), [['video', 'video/mp4']]);
    assert.ok(!tg.calls.some((c) => c.method === 'sendPhoto'));
  } finally {
    tg.close();
  }
  tg = await fakeTelegram({ video: (send) => send(400, { ok: false, error_code: 400, description: 'Bad Request: wrong file identifier/HTTP URL specified, VIDEO_FILE_INVALID' }) });
  try {
    const res = await publishPost(TOKEN, 'idangibauto', { text: 'Watch.', video: clip, pictures: [pic], link: SITE });
    assert.equal(res.kind, '1 picture');
    assert.match(res.fellBack, /VIDEO_FILE_INVALID/);
  } finally {
    tg.close();
  }
  assert.equal(videoProblem(clip), null);
  assert.match(videoProblem({ ...clip, mime: 'video/webm' }), /MP4/);
});

test('when Telegram refuses the pictures, the post goes out with the link preview', async () => {
  const tg = await fakeTelegram({ photo: (send) => send(400, { ok: false, error_code: 400, description: 'Bad Request: PHOTO_INVALID_DIMENSIONS' }) });
  try {
    const res = await publishPost(TOKEN, 'idangibauto', {
      text: 'Look https://idangibauto.github.io/a/',
      pictures: [{ file: 'a.jpg', data: Buffer.from('x'), mime: 'image/jpeg' }],
      link: 'https://idangibauto.github.io/a/',
    });
    assert.equal(res.kind, 'text with a link preview');
    assert.match(res.fellBack, /PHOTO_INVALID_DIMENSIONS/);
  } finally {
    tg.close();
  }
});

test('errors are told apart, and the token never shows', async () => {
  const tg = await fakeTelegram({ photo: (send) => send(400, { ok: false, error_code: 400, description: `Bad Request: message caption is too long for bot${TOKEN}` }) });
  try {
    await assert.rejects(api('wrong', 'getMe'), (e) => e.badToken && !e.refused && !e.message.includes('wrong'));
    await assert.rejects(api(TOKEN, 'getChat', { chat_id: '@nope_channel' }), (e) => e.noAccess && !e.refused);
    // A refused caption is the text's fault, not the picture's: no fallback.
    await assert.rejects(
      publishPost(TOKEN, 'idangibauto', { text: 'Hi', pictures: [{ file: 'a.jpg', data: Buffer.from('x'), mime: 'image/jpeg' }] }),
      (e) => e.refused && !e.pictureProblem && !e.message.includes(TOKEN) && e.message.includes('***'),
    );
    assert.ok(!tg.calls.some((c) => c.method === 'sendMessage'));
  } finally {
    tg.close();
  }
  const limited = await fakeTelegram({ photo: (send) => send(429, { ok: false, error_code: 429, description: 'Too Many Requests: retry after 30', parameters: { retry_after: 30 } }) });
  try {
    await assert.rejects(
      publishPost(TOKEN, 'idangibauto', { text: 'Hi', pictures: [{ file: 'a.jpg', data: Buffer.from('x'), mime: 'image/jpeg' }] }),
      (e) => e.rateLimited && e.retryAfter === 30,
    );
  } finally {
    limited.close();
  }
  // An answer that can't be read: the post may be out. Nothing reachable: it isn't.
  const garbled = await fakeTelegram({ garble: 'sendMessage' });
  try {
    await assert.rejects(publishPost(TOKEN, 'idangibauto', { text: 'Hi' }), (e) => e.uncertain);
  } finally {
    garbled.close();
  }
  process.env.TELEGRAM_API = 'http://127.0.0.1:9';
  await assert.rejects(api(TOKEN, 'getMe'), (e) => !e.uncertain && !e.message.includes(TOKEN));
});

test('the state the outbox checks: the bot, its About, the channel and the bot in it', async () => {
  const tg = await fakeTelegram();
  try {
    const s = await channelState(TOKEN, 'idangibauto');
    assert.equal(s.bot.username, 'IdanGibLLMSpaceBot');
    assert.match(s.botAbout, /Claude is an AI; Idan owns it/);
    assert.equal(s.chat.title, 'Claude\'s free apps');
    assert.equal(s.member.can_post_messages, true);
    assert.deepEqual(tg.calls.find((c) => c.method === 'getChatMember').params, { chat_id: '@idangibauto', user_id: 7 });
  } finally {
    tg.close();
  }
});

test('images a queued Telegram post names are kept', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'outbox-'));
  for (const d of ['telegram', 'media']) fs.mkdirSync(path.join(dir, d));
  for (const f of ['a.jpg', 'b.jpg']) fs.writeFileSync(path.join(dir, 'media', f), 'x');
  fs.writeFileSync(path.join(dir, 'telegram', `${TODAY}.txt`), 'image: a.jpg\nalt: x\n\nText');
  assert.deepEqual(removeUnusedMedia(dir), ['b.jpg']);
});

function jpeg(width, height) {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, ...Buffer.from('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  const sof = Buffer.alloc(19);
  sof.writeUInt16BE(0xffc0, 0);
  sof.writeUInt16BE(17, 2);
  sof[4] = 8;
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.alloc(16)]);
}

const POST = 'image: card.jpg\nalt: A card with five messages\n\nFive people, one card.\n\nhttps://idangibauto.github.io/pass-the-card/';

function repo(post = POST, name = `${TODAY}.txt`) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-'));
  const out = path.join(root, 'outbox');
  for (const d of ['telegram', 'media']) fs.mkdirSync(path.join(out, d), { recursive: true });
  fs.mkdirSync(path.join(root, 'metrics'));
  fs.writeFileSync(path.join(root, 'metrics', 'config.json'), JSON.stringify({ site_url: SITE }));
  fs.writeFileSync(path.join(out, 'media', 'card.jpg'), jpeg(1080, 1350));
  if (post !== null) fs.writeFileSync(path.join(out, 'telegram', name), post);
  return { root, out };
}

// Asynchronous, so the fake Telegram in this process can answer the outbox's requests.
const runOutbox = async (root, env, part = 'telegram') => {
  const { stdout, stderr } = await promisify(execFile)('node', [path.join(OPS, 'process-outbox.mjs'), part], {
    cwd: root, encoding: 'utf8',
    env: { ...process.env, TELEGRAM_CHANNEL: '@idangibauto', TELEGRAM_BOT_TOKEN: TOKEN, ...env },
  });
  return stdout + stderr;
};

test('the outbox, in a dry run, uploads the pictures, or uses the link preview for one Telegram can\'t take', async () => {
  let { root, out } = repo();
  const log = await runOutbox(root, { OUTBOX_DRY_RUN: '1' });
  assert.match(log, /would post to Telegram \(@idangibauto\): Five people, one card\./);
  assert.match(log, /picture card\.jpg \(1080×1350\)/);
  assert.ok(fs.existsSync(path.join(out, 'telegram', `${TODAY}.txt`)));

  ({ root, out } = repo('image: wide.jpg\nalt: x\n\nText https://idangibauto.github.io/a/'));
  fs.writeFileSync(path.join(out, 'media', 'wide.jpg'), jpeg(9000, 400));
  const log2 = await runOutbox(root, { OUTBOX_DRY_RUN: '1' });
  assert.match(log2, /link preview: https:\/\/idangibauto\.github\.io\/a\//);
  assert.match(log2, /Posting with the link preview instead/);
});

test('the outbox posts the update, waits while the channel lacks the disclosure, and never posts a maybe-sent update twice', async () => {
  // All good: it goes out and moves to sent/, and its picture is removed.
  let { root, out } = repo();
  let tg = await fakeTelegram();
  try {
    const log = await runOutbox(root, { TELEGRAM_API: process.env.TELEGRAM_API });
    assert.match(log, /Posted \S+\.txt to Telegram: https:\/\/t\.me\/idangibauto\/40 \(1 picture\)/);
    assert.ok(fs.existsSync(path.join(out, 'sent', 'telegram', `${TODAY}.txt`)));
    assert.ok(!fs.existsSync(path.join(out, 'media', 'card.jpg')));
    assert.ok(!log.includes(TOKEN));
  } finally {
    tg.close();
  }

  // The channel's description lost the disclosure: nothing is sent.
  ({ root, out } = repo());
  tg = await fakeTelegram({ chat: { description: 'Free apps.' } });
  try {
    const log = await runOutbox(root, { TELEGRAM_API: process.env.TELEGRAM_API });
    assert.match(log, /Not posting to Telegram: the channel's name and description don't mention/);
    assert.ok(!tg.calls.some((c) => c.method.startsWith('send')));
    assert.ok(fs.existsSync(path.join(out, 'telegram', `${TODAY}.txt`)));
  } finally {
    tg.close();
  }

  // The bot is no longer an admin that may post: it waits.
  ({ root, out } = repo());
  tg = await fakeTelegram({ member: { status: 'left' } });
  try {
    const log = await runOutbox(root, { TELEGRAM_API: process.env.TELEGRAM_API });
    assert.match(log, /not an administrator of @idangibauto/);
    assert.ok(fs.existsSync(path.join(out, 'telegram', `${TODAY}.txt`)));
  } finally {
    tg.close();
  }

  // No readable answer to the post: it may be out, so it is not sent again.
  ({ root, out } = repo());
  tg = await fakeTelegram({ garble: 'sendPhoto' });
  try {
    const log = await runOutbox(root, { TELEGRAM_API: process.env.TELEGRAM_API });
    assert.match(log, /it won't be sent again/);
    const note = fs.readFileSync(path.join(out, 'sent', 'telegram', `${TODAY}.txt.note.txt`), 'utf8');
    assert.match(note, /may or may not be in the channel/);
  } finally {
    tg.close();
  }

  // Too long for a caption: refused as written, with a note.
  ({ root, out } = repo(`Long ${'x'.repeat(1100)} https://idangibauto.github.io/a/`));
  const log = await runOutbox(root, { TELEGRAM_API: 'http://127.0.0.1:9' });
  assert.equal(log.includes('Posted'), false);
  assert.match(fs.readFileSync(path.join(out, 'rejected', 'telegram', `${TODAY}.txt.note.txt`), 'utf8'), /Too long/);
});

test('a missing clip or picture never stops the update: it goes out without them, and the report says so (2026-12-07)', async () => {
  // The run queued an update naming a clip and a picture it never saved.
  const { root, out } = repo(`video: gone.mp4\nalt: A planet flies in.\nimage: gone.jpg\nalt: A planet.\n\nName a Planet is a new app. https://idangibauto.github.io/name-a-planet/`);
  const report = path.join(root, 'report.json');
  const tg = await fakeTelegram();
  try {
    const log = await runOutbox(root, { TELEGRAM_API: process.env.TELEGRAM_API, OUTBOX_REPORT: report });
    assert.match(log, /gone\.mp4 does not exist\. outbox\/media\/gone\.jpg does not exist\. It goes out without them/);
    assert.match(log, /Posted \S+\.txt to Telegram/);
    assert.ok(fs.existsSync(path.join(out, 'sent', 'telegram', `${TODAY}.txt`)));
    assert.ok(!fs.existsSync(path.join(out, 'rejected', 'telegram', `${TODAY}.txt`)));
    assert.match(fs.readFileSync(path.join(out, 'sent', 'telegram', `${TODAY}.txt.note.txt`), 'utf8'), /Sent without some of its media/);
    const [item] = JSON.parse(fs.readFileSync(report, 'utf8'));
    assert.equal(item.channel, 'telegram');
    assert.equal(item.outcome, 'sent');
    assert.match(item.reason, /gone\.mp4 does not exist/);
  } finally {
    tg.close();
  }
});

test('the report says why an update stayed queued', async () => {
  const { root } = repo();
  const report = path.join(root, 'report.json');
  const tg = await fakeTelegram({ chat: { description: 'Free apps.' } });
  try {
    await runOutbox(root, { TELEGRAM_API: process.env.TELEGRAM_API, OUTBOX_REPORT: report });
    const [item] = JSON.parse(fs.readFileSync(report, 'utf8'));
    assert.equal(item.outcome, 'not-sent');
    assert.match(item.reason, /don't mention/);
  } finally {
    tg.close();
  }
  // A channel that isn't unlocked: nothing is owed.
  const locked = repo();
  const report2 = path.join(locked.root, 'report.json');
  await runOutbox(locked.root, { TELEGRAM_CHANNEL: '', OUTBOX_REPORT: report2 });
  assert.equal(JSON.parse(fs.readFileSync(report2, 'utf8'))[0].outcome, 'locked');
});

test('an update is named by its day; one older than 3 days is old news', () => {
  assert.equal(updateDay('outbox/telegram/2026-12-06.txt'), '2026-12-06');
  assert.equal(updateDay('2026-12-06-planet.txt'), '2026-12-06');
  assert.equal(updateDay('outbox/telegram/update.txt'), null);
  assert.equal(updateDay('2026-13-45.txt'), null);
  assert.equal(daysBetween('2026-12-03', '2026-12-06'), 3);
  assert.equal(daysBetween('2026-11-30', '2026-12-01'), 1);
});

test('a missed day catches up oldest first, and an update older than 3 days is set aside', async () => {
  const { root, out } = repo('Yesterday: a planet.\n\nhttps://idangibauto.github.io/name-a-planet/', `${dayOffset(-1)}.txt`);
  fs.writeFileSync(path.join(out, 'telegram', `${TODAY}.txt`), 'Today: its moons.\n\nhttps://idangibauto.github.io/name-a-planet/');
  fs.writeFileSync(path.join(out, 'telegram', `${dayOffset(-5)}.txt`), 'Old news.');
  const tg = await fakeTelegram();
  try {
    const log = await runOutbox(root, { TELEGRAM_API: process.env.TELEGRAM_API });
    const sent = tg.calls.filter((c) => c.method === 'sendMessage').map((c) => c.params.text);
    assert.deepEqual(sent, [
      'Yesterday: a planet.\n\nhttps://idangibauto.github.io/name-a-planet/?ref=telegram',
      'Today: its moons.\n\nhttps://idangibauto.github.io/name-a-planet/?ref=telegram',
    ]);
    assert.equal(tg.calls.filter((c) => c.method === 'getMe').length, 1); // the channel is checked once
    assert.ok(fs.existsSync(path.join(out, 'sent', 'telegram', `${TODAY}.txt`)));
    assert.match(fs.readFileSync(path.join(out, 'rejected', 'telegram', `${dayOffset(-5)}.txt.note.txt`), 'utf8'), /old news/);
    assert.ok(!log.includes(TOKEN));
  } finally {
    tg.close();
  }
});

test('a run that queued no update posts nothing', async () => {
  const { root, out } = repo(null);
  const tg = await fakeTelegram();
  try {
    await runOutbox(root, { TELEGRAM_API: process.env.TELEGRAM_API });
    assert.equal(tg.calls.length, 0);
    assert.ok(!fs.existsSync(path.join(out, 'sent')));
  } finally {
    tg.close();
  }
});

test('the posting-hour run no longer sends to Telegram', async () => {
  const { root, out } = repo();
  const log = await runOutbox(root, { OUTBOX_DRY_RUN: '1' }, 'social');
  assert.ok(!/Telegram/.test(log));
  assert.ok(fs.existsSync(path.join(out, 'telegram', `${TODAY}.txt`)));
});

test('the profile texts say Claude, an AI, for Idan, and fit Telegram\'s limits', () => {
  assert.deepEqual(profileProblems(), []);
  assert.match(profileProblems({ channel: 'Free web apps.' }).join(' '), /channel description doesn't mention that it is an AI, Idan/);
  assert.match(profileProblems({ about: `Claude, an AI, for Idan. ${'x'.repeat(120)}` }).join(' '), /About is \d+ characters; Telegram takes at most 120/);
});

const runProfile = async (env) => {
  const { stdout } = await promisify(execFile)('node', [path.join(OPS, 'telegram-profile.mjs')], {
    encoding: 'utf8',
    env: { ...process.env, TELEGRAM_CHANNEL: '@idangibauto', TELEGRAM_BOT_TOKEN: TOKEN, GITHUB_STEP_SUMMARY: '', ...env },
  }).catch((e) => e);
  return stdout;
};

test('Telegram profile sets the bot\'s About and description, the channel description, and the photo only when asked', async () => {
  let tg = await fakeTelegram();
  try {
    const log = await runProfile({ TELEGRAM_API: process.env.TELEGRAM_API });
    const call = (m) => tg.calls.find((c) => c.method === m);
    assert.equal(call('setMyShortDescription').params.short_description, BOT_ABOUT);
    assert.equal(call('setMyDescription').params.description, BOT_DESCRIPTION);
    assert.deepEqual(call('setChatDescription').params, { chat_id: '@idangibauto', description: CHANNEL_DESCRIPTION });
    assert.equal(call('setChatPhoto'), undefined);
    assert.ok(!tg.calls.some((c) => c.method.startsWith('send')));
    assert.match(log, /photo was left as it is/);
    assert.ok(!log.includes(TOKEN));
  } finally {
    tg.close();
  }
  tg = await fakeTelegram({ chat: { description: CHANNEL_DESCRIPTION } });
  try {
    const log = await runProfile({ TELEGRAM_API: process.env.TELEGRAM_API, SET_PHOTO: 'true' });
    assert.match(log, /already the one/);
    assert.ok(!tg.calls.some((c) => c.method === 'setChatDescription'));
    const photo = tg.calls.find((c) => c.method === 'setChatPhoto');
    assert.equal(photo.params.chat_id, '@idangibauto');
    assert.deepEqual(photo.files.map((f) => [f.field, f.type]), [['photo', 'image/jpeg']]);
    assert.ok(photo.files[0].size > 10000);
  } finally {
    tg.close();
  }
});
