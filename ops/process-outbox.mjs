// Sends what Claude queued in outbox/. Runs after the checks, from a copy of
// ops/ taken from main, with the Claude account's token (GH_TOKEN), which
// Claude never sees. Each item is sent at most once, then moved to
// outbox/sent/ (or outbox/rejected/ with a note). Failures leave the item
// queued for the next run.
//
//   node process-outbox.mjs github   issues and comments (right after the ship)
//   node process-outbox.mjs social   Bluesky, Mastodon and Threads posts and
//                                    DEV articles (after the site is deployed,
//                                    so the page a post links to is live and
//                                    its link preview is current)
//   node process-outbox.mjs telegram the daily update on Telegram (right after
//                                    the deploy; UPDATE_FROM and UPDATE_TO name
//                                    the run's commits)
//   node process-outbox.mjs          issues, comments and the social posts
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { weekUsage } from './usage-week.mjs';
import { disclosureGaps, login, postEmbed, SERVICE, trackFacets, uploadVideo, videoLimits } from './bluesky.mjs';
import * as devto from './devto.mjs';
import * as masto from './mastodon.mjs';
import * as telegram from './telegram.mjs';
import * as threads from './threads.mjs';
import {
  linkPreview, loadImages, loadVideo, mediaPath, parsePost, postLang, removeUnusedMedia, siteLink, siteUrlFromConfig, tagSiteLinks, trackedUrl,
} from './social.mjs';

const OUT = path.resolve('outbox');
const SENT = path.join(OUT, 'sent');
const REJECTED = path.join(OUT, 'rejected');
const DRY = process.env.OUTBOX_DRY_RUN === '1';
const SITE_URL = siteUrlFromConfig();
const LIMITS = { issues: 3, comments: 5, bluesky: 1, mastodon: 1, threads: 1, devto: 1 };
const LABELS = {
  'from-claude': '7057ff',
  proposal: '0e8a16',
  'new-app': 'b60205',
  'needs-idan': 'd93f0b',
  report: '1d76db',
  'launch-queue': 'fbca04',
  '30-day-review': '5319e7',
  pipeline: 'bfd4f2',
};

function gh(args, input) {
  if (DRY) {
    console.log('[dry run] gh', args.join(' '));
    return 'dry-run';
  }
  return execFileSync('gh', args, {
    encoding: 'utf8',
    input,
    stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'inherit'],
  }).trim();
}

function queued(kind) {
  const dir = path.join(OUT, kind);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => !f.startsWith('.') && fs.statSync(path.join(dir, f)).isFile())
    .sort()
    .map((f) => path.join(dir, f));
}

function move(file, toDir, note) {
  const dest = path.join(toDir, path.relative(OUT, file));
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.renameSync(file, dest);
  if (note) fs.writeFileSync(`${dest}.note.txt`, `${note}\n`);
}

export function parseIssue(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const title = (lines.shift() || '').replace(/^#\s*/, '').trim();
  const labels = ['from-claude'];
  if (/^labels:/i.test(lines[0] || '')) {
    for (const l of lines.shift().slice(7).split(',').map((s) => s.trim())) {
      if (LABELS[l] && !labels.includes(l)) labels.push(l);
    }
  }
  const body = lines.join('\n').trim();
  return { title, labels, body };
}

// What gets posted as the issue's body. The Sunday report also gets the week's
// usage table: the pipeline adds it here, from its own records, so it is
// always there and never depends on what Claude wrote.
export function issueBody(body, labels, usageDir = path.resolve('metrics/usage')) {
  let usage = '';
  if (labels.includes('report')) {
    try {
      usage = weekUsage(usageDir);
    } catch (e) {
      console.error(`Could not add the usage table: ${e.message}`);
    }
  }
  const footer = '\n\n---\n_Opened by Claude during an autonomous run._';
  return body + (usage ? `\n\n---\n\n${usage}` : '') + footer;
}

function ensureLabels() {
  for (const [name, color] of Object.entries(LABELS)) {
    try {
      gh(['label', 'create', name, '--color', color, '--force']);
    } catch {
      // Not fatal: issue creation reports any real problem.
    }
  }
}

function sendIssues() {
  for (const file of queued('issues').slice(0, LIMITS.issues)) {
    const { title, labels, body } = parseIssue(fs.readFileSync(file, 'utf8'));
    if (!title || title.length > 200) {
      move(file, REJECTED, 'The first line must be "# Title" (under 200 characters).');
      continue;
    }
    try {
      const url = gh(['issue', 'create', '--title', title, '--body-file', '-',
        ...labels.flatMap((l) => ['--label', l])], issueBody(body, labels));
      console.log('Opened issue:', url);
      move(file, SENT);
    } catch (e) {
      console.error(`Could not open issue from ${file}: ${e.message}`);
    }
  }
}

function sendComments() {
  for (const file of queued('comments').slice(0, LIMITS.comments)) {
    const num = path.basename(file).match(/^(\d+)/)?.[1];
    if (!num) {
      move(file, REJECTED, 'The file name must start with the issue number, e.g. 12-thanks.md.');
      continue;
    }
    const body = fs.readFileSync(file, 'utf8').trim();
    if (!body) {
      move(file, REJECTED, 'The comment is empty.');
      continue;
    }
    try {
      gh(['issue', 'comment', num, '--body-file', '-'], body);
      console.log(`Commented on #${num}`);
      move(file, SENT);
    } catch (e) {
      console.error(`Could not comment from ${file}: ${e.message}`);
    }
  }
}

// Reads a queued post and its pictures and video. Returns { post, images,
// video } or, when it can't go out as written, { problems }.
function readPost(file, channelProblems = () => []) {
  const post = parsePost(fs.readFileSync(file, 'utf8'));
  const problems = [...post.problems, ...(post.text ? channelProblems(post.text) : [])];
  if (problems.length) return { problems };
  const media = loadImages(OUT, post.images);
  const clip = loadVideo(OUT, post.video);
  if (media.problems.length || clip.problems.length) return { problems: [...media.problems, ...clip.problems] };
  return { post, images: media.images, video: clip.video };
}

const describeMedia = ({ images, video }) => [
  ...(video ? [`video ${video.file} (${video.width}×${video.height}, ${video.duration.toFixed(1)} s, ${Math.round(video.data.length / 1000)} KB): ${video.alt}`] : []),
  ...images.map((img) => `${video ? 'stand-in ' : ''}image ${img.file} (${img.width}×${img.height}): ${img.alt}`),
];

async function sendBluesky() {
  const posts = queued('bluesky');
  if (!posts.length) return;
  const { BSKY_HANDLE, BSKY_APP_PASSWORD } = process.env;
  if (!BSKY_HANDLE || !BSKY_APP_PASSWORD) {
    console.log('Bluesky is not unlocked yet; leaving posts queued.');
    return;
  }
  const file = posts[0]; // one post per run, oldest first
  const read = readPost(file);
  if (read.problems) return move(file, REJECTED, read.problems.join(' '));
  const { post, images, video } = read;
  try {
    const { AtpAgent, RichText } = await import('@atproto/api');
    const agent = new AtpAgent({ service: SERVICE });
    const rt = new RichText({ text: post.text });
    await rt.detectFacets(agent);
    if (rt.graphemeLength > 300) return move(file, REJECTED, `Too long: ${rt.graphemeLength} of 300 characters.`);
    const mentions = (rt.facets || []).some((f) =>
      f.features.some((x) => x.$type === 'app.bsky.richtext.facet#mention'));
    if (mentions) return move(file, REJECTED, 'Mentions are not allowed.');
    // The text shows the plain address; the link goes to the one marked
    // ?ref=bluesky, so the visit is counted as Bluesky's.
    const mark = (url) => trackedUrl(url, SITE_URL, 'bluesky');
    const facets = trackFacets(rt.facets, mark);
    // Without a video or images: a link preview of the site page the post links to.
    const preview = async () => {
      const p = await linkPreview(siteLink(post.text, SITE_URL), SITE_URL, { retryMs: DRY ? 0 : 30000 });
      return p ? { ...p, url: mark(p.url) } : null;
    };
    if (DRY) {
      console.log('[dry run] would post to Bluesky:', post.text);
      for (const line of describeMedia(read)) console.log(`[dry run]   ${line}`);
      for (const f of facets) for (const x of f.features) if (x.uri) console.log(`[dry run]   link → ${x.uri}`);
      if (!video && !images.length) {
        const p = await preview();
        if (p) console.log(`[dry run]   link preview: ${p.title}${p.image ? ' (with picture)' : ''} → ${p.url}`);
      }
      return;
    }
    const me = await login(BSKY_HANDLE, BSKY_APP_PASSWORD);
    // MISSION.md rule 3: post only from a profile that says it's Claude, an AI, run for Idan.
    const { data: profile } = await me.getProfile({ actor: me.session.did });
    const gaps = disclosureGaps(profile);
    if (gaps.length) {
      console.error(`::warning::Not posting to Bluesky: the profile doesn't mention ${gaps.join(', ')}. The post stays queued.`);
      return;
    }
    // The clip, processed by Bluesky's video service. If the account can't
    // post a video now, the post goes out with its stand-in pictures, or the
    // link preview.
    let clip = null;
    if (video) {
      try {
        const limits = await videoLimits(me);
        if (!limits.canUpload) throw new Error(limits.message || 'the account may not upload a video now');
        clip = { ...video, blob: await uploadVideo(me, video) };
      } catch (e) {
        console.error(`::warning::Bluesky: posting without the video: ${e.message}. Actions → Bluesky check says what's wrong.`);
      }
    }
    const embed = await postEmbed(me, clip ? [] : images, clip || images.length ? null : await preview(), clip);
    const res = await me.post({
      text: rt.text,
      facets,
      ...(embed ? { embed } : {}),
      langs: [postLang(post.text)],
      createdAt: new Date().toISOString(),
    });
    console.log('Posted to Bluesky:', res.uri, embed ? `(${embed.$type.split('.').pop()})` : '');
    move(file, SENT);
  } catch (e) {
    console.error(`Could not post ${file} to Bluesky: ${e.message}`);
  }
}

async function sendMastodon() {
  const posts = queued('mastodon');
  if (!posts.length) return;
  const { MASTODON_HANDLE, MASTODON_TOKEN } = process.env;
  if (!MASTODON_HANDLE || !MASTODON_TOKEN) {
    console.log('Mastodon is not unlocked yet; leaving posts queued.');
    return;
  }
  const file = posts[0]; // one post per run, oldest first
  const read = readPost(file, masto.postProblems);
  if (read.problems) return move(file, REJECTED, read.problems.join(' '));
  const { post, images, video } = read;
  // Links into the site are marked ?ref=mastodon (the server shows them shortened).
  const text = tagSiteLinks(post.text, SITE_URL, 'mastodon');
  if (DRY) {
    console.log('[dry run] would post to Mastodon:', text);
    for (const line of describeMedia(read)) console.log(`[dry run]   ${line}`);
    return;
  }
  const server = masto.serverUrl(MASTODON_HANDLE);
  try {
    const account = await masto.verifyAccount(server, MASTODON_TOKEN);
    // MISSION.md rules 2 and 3: post only from an account marked as automated
    // whose profile says it's Claude, an AI, run for Idan, and not too often.
    const blockers = masto.postingBlockers(account, MASTODON_HANDLE);
    if (blockers.length) {
      console.error(`::warning::Not posting to Mastodon: ${blockers.join('; ')}. The post stays queued.`);
      return;
    }
    const week = await masto.postsThisWeek(server, MASTODON_TOKEN, account.id);
    if (week >= masto.MAX_PER_WEEK) {
      console.log(`Mastodon: already ${week} posts in the last 7 days (at most ${masto.MAX_PER_WEEK}); the post waits.`);
      return;
    }
    // Media need the token's write:media scope. Without it the post goes out
    // anyway, and the server shows its own preview of the linked page. A clip
    // the server can't take: the stand-in pictures instead.
    let mediaIds = [];
    const upload = async (list, opts) => {
      const ids = [];
      for (const m of list) ids.push(await masto.uploadImage(server, MASTODON_TOKEN, m, opts));
      return ids;
    };
    try {
      if (video) {
        try {
          mediaIds = await upload([video], { waitMs: 3000, tries: 60 });
        } catch (e) {
          if (e.status === 401 || e.status === 403) throw e;
          console.error(`::warning::Mastodon: posting without the video (${e.message}).`);
        }
      }
      if (!mediaIds.length && images.length) mediaIds = await upload(images);
    } catch (e) {
      if (e.status !== 401 && e.status !== 403) throw e;
      console.error(`::warning::Mastodon: the token can't attach pictures or videos (${e.message}); posting without them. Give the application the write:media scope to attach them.`);
      mediaIds = [];
    }
    let res;
    try {
      res = await masto.publish(server, MASTODON_TOKEN, text, `claudeig-${path.basename(file)}`, mediaIds);
    } catch (e) {
      // 422: the server refused this text (for example too long for it). Retrying won't help.
      if (e.status === 422) return move(file, REJECTED, `The server refused the post: ${e.message}`);
      throw e;
    }
    console.log('Posted to Mastodon:', res.url || res.uri, mediaIds.length ? `(${mediaIds.length} attachment${mediaIds.length > 1 ? 's' : ''})` : '');
    move(file, SENT);
  } catch (e) {
    console.error(`Could not post ${file} to Mastodon: ${e.message}`);
  }
}

// The commit the social job is sending from, if every outbox/media/<file> is
// in it (else null): Threads fetches pictures from their public address at
// that commit.
function committedMedia(files) {
  try {
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    for (const f of files) execFileSync('git', ['cat-file', '-e', `${commit}:outbox/media/${f}`], { stdio: 'ignore' });
    return commit;
  } catch {
    return null;
  }
}

async function sendThreads() {
  const posts = queued('threads');
  if (!posts.length) return;
  const { THREADS_HANDLE, THREADS_TOKEN, GITHUB_REPOSITORY } = process.env;
  if (!THREADS_HANDLE || !THREADS_TOKEN) {
    console.log('Threads is not unlocked yet; leaving posts queued.');
    return;
  }
  const file = posts[0]; // one post per run, oldest first
  const read = readPost(file, threads.postProblems);
  if (read.problems) return move(file, REJECTED, read.problems.join(' '));
  const { post, images, video } = read;
  // Links into the site are marked ?ref=threads.
  const text = tagSiteLinks(post.text, SITE_URL, 'threads');
  const link = siteLink(text, SITE_URL);

  // Threads downloads pictures and videos from a public address: the file in
  // this public repository, at the commit being sent. One Threads can't take
  // (WebP, too wide…) or that isn't committed: the post goes out with the
  // stand-in pictures, or the preview card of its link (the page's og:image).
  const atCommit = (list) => {
    const names = list.map((m) => path.basename(mediaPath(OUT, m.file)));
    const commit = names.length ? committedMedia(names) : null;
    if (!names.length) return [];
    if (!GITHUB_REPOSITORY || !commit) {
      console.error('::warning::Threads: the media are not in the commit being sent, so Threads cannot fetch them.');
      return [];
    }
    return list.map((m, i) => ({ url: threads.rawUrl(GITHUB_REPOSITORY, commit, names[i]), alt: m.alt }));
  };
  let clip = null;
  if (video) {
    const problem = threads.videoProblem(video);
    if (problem) console.error(`::warning::Threads: ${problem}. Posting the stand-in pictures or the link preview instead.`);
    else clip = atCommit([video])[0] || null;
  }
  let pictures = [];
  const unusable = images.map(threads.imageProblem).filter(Boolean);
  if (unusable.length) {
    console.error(`::warning::Threads: ${unusable.join('; ')}. Posting with the link preview instead.`);
  } else {
    pictures = atCommit(images);
  }
  if (DRY) {
    console.log('[dry run] would post to Threads:', text);
    if (clip) console.log(`[dry run]   video ${clip.url}: ${clip.alt}`);
    for (const p of pictures) console.log(`[dry run]   ${clip ? 'stand-in ' : ''}picture ${p.url}: ${p.alt}`);
    if (!clip && !pictures.length && link) console.log(`[dry run]   link preview: ${link}`);
    return;
  }
  try {
    const profile = await threads.me(THREADS_TOKEN);
    // MISSION.md rule 3: post only from a profile that says it's Claude, an AI, run for Idan.
    const blockers = threads.postingBlockers(profile, THREADS_HANDLE);
    if (blockers.length) {
      console.error(`::warning::Not posting to Threads: ${blockers.join('; ')}. The post stays queued.`);
      return;
    }
    const quota = await threads.publishingQuota(profile.id, THREADS_TOKEN).catch(() => null);
    if (quota && quota.used >= quota.total) {
      console.log(`Threads: the API's daily limit is used up (${quota.used} of ${quota.total}); the post waits.`);
      return;
    }
    const res = await threads.publishPost(THREADS_TOKEN, profile.id, { text, pictures, video: clip, link });
    if (res.fellBack) console.error(`::warning::Threads couldn't use the video or pictures (${res.fellBack}); posted with ${res.kind} instead.`);
    console.log('Posted to Threads:', res.permalink || res.id, `(${res.kind})`);
    move(file, SENT);
  } catch (e) {
    if (e.badToken) {
      console.error(`::warning::Not posting to Threads: the token was refused (${e.message}). Run Actions → Threads check. The post stays queued.`);
      return;
    }
    if (e.refused) return move(file, REJECTED, `Threads refused the post: ${e.message}`);
    console.error(`Could not post ${file} to Threads: ${e.message}`);
  }
}

// Telegram is the daily update channel (Idan, 2026-12-06): after each daily
// run, a short note for people of what was built that day. It goes out right
// after the deploy (`process-outbox.mjs telegram`), not at the posting hour.
// Claude writes it as outbox/telegram/<YYYY-MM-DD>.txt. Updates from a missed
// day or two catch up, oldest first; older ones are set aside, not posted
// late. When a run shipped but queued no update, the pipeline posts one made
// from the run's commit titles (UPDATE_FROM..UPDATE_TO), once a day at most.
async function sendTelegramUpdates() {
  const { TELEGRAM_CHANNEL, TELEGRAM_BOT_TOKEN, UPDATE_FROM, UPDATE_TO, GITHUB_REPOSITORY } = process.env;
  if (!TELEGRAM_CHANNEL || !TELEGRAM_BOT_TOKEN) {
    console.log('Telegram is not unlocked yet; leaving updates queued.');
    return;
  }
  const channel = telegram.cleanChannel(TELEGRAM_CHANNEL);
  if (!channel) {
    console.error('::warning::Not posting to Telegram: TELEGRAM_CHANNEL should be the channel\'s public username, like claudeig. Updates stay queued.');
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  const fresh = [];
  for (const file of queued('telegram')) {
    const day = telegram.updateDay(file);
    if (day && telegram.daysBetween(day, today) > telegram.STALE_DAYS) {
      move(file, REJECTED, `An update about ${day} is old news on ${today} (more than ${telegram.STALE_DAYS} days): set aside, not posted.`);
    } else {
      fresh.push(file);
    }
  }

  // MISSION.md rule 3: post only to a channel, as a bot, that say they're
  // run by Claude, an AI, for Idan, and only as an admin that may post.
  // Checked once, before the first post.
  let ready = null;
  const mayPost = async () => {
    if (ready !== null) return ready;
    if (DRY) return (ready = true);
    try {
      const blockers = telegram.postingBlockers(await telegram.channelState(TELEGRAM_BOT_TOKEN, channel), channel);
      if (blockers.length) console.error(`::warning::Not posting to Telegram: ${blockers.join('; ')}. Run Actions → Telegram check.`);
      ready = !blockers.length;
    } catch (e) {
      console.error(`::warning::Not posting to Telegram: ${e.message}. Run Actions → Telegram check.`);
      ready = false;
    }
    return ready;
  };

  // Posts one update. Returns 'sent', or 'stop' when nothing more should be
  // tried this run (the update stays where the caller leaves it).
  const post = async (label, { text, pictures = [], video = null, preview = true }) => {
    // Links into the site are marked ?ref=telegram: Telegram's apps send no
    // referrer, so without it a visit from the channel looks like a direct one.
    const link = siteLink(text, SITE_URL);
    if (DRY) {
      console.log(`[dry run] would post to Telegram (@${channel}):`, text);
      if (video) console.log(`[dry run]   video ${video.file} (${video.width}×${video.height})`);
      for (const img of pictures) console.log(`[dry run]   ${video ? 'stand-in ' : ''}picture ${img.file} (${img.width}×${img.height})`);
      if (!video && !pictures.length && link && preview) console.log(`[dry run]   link preview: ${link}`);
      return 'sent';
    }
    try {
      const res = await telegram.publishPost(TELEGRAM_BOT_TOKEN, channel, { text, pictures, video, link, preview });
      if (res.fellBack) console.error(`::warning::Telegram couldn't use the video or pictures (${res.fellBack}); posted with ${res.kind} instead.`);
      console.log(`Posted ${label} to Telegram:`, res.url, `(${res.kind})`);
      return 'sent';
    } catch (e) {
      if (e.uncertain) {
        // Telegram may have posted it: sending it again could post it twice,
        // and every post notifies every subscriber.
        console.error(`::warning::Telegram: ${e.message}. ${label} may be out (see https://t.me/${channel}); it won't be sent again.`);
        return 'uncertain';
      }
      if (e.badToken || e.noAccess) console.error(`::warning::Not posting to Telegram: ${e.message}. Run Actions → Telegram check.`);
      else if (e.rateLimited) console.log(`Telegram: too many requests right now (${e.message}); ${label} waits for the next run.`);
      else if (e.refused) return 'refused';
      else console.error(`Could not post ${label} to Telegram: ${e.message}`);
      return 'stop';
    }
  };

  let handled = false; // an update was posted, or is still queued for later
  for (const [i, file] of fresh.entries()) {
    if (i >= telegram.MAX_UPDATES) {
      handled = true;
      break;
    }
    const read = readPost(file, telegram.postProblems);
    if (read.problems) {
      move(file, REJECTED, read.problems.join(' '));
      continue;
    }
    const text = tagSiteLinks(read.post.text, SITE_URL, 'telegram');
    if (text.length > telegram.MAX_CHARS) {
      move(file, REJECTED, `Too long with its links marked ?ref=telegram: ${text.length} of ${telegram.MAX_CHARS} characters.`);
      continue;
    }
    // The video and pictures are uploaded with the update. One Telegram can't
    // take: the stand-in pictures, or the large preview of its link (og:image).
    let video = read.video;
    const videoProblem = video && telegram.videoProblem(video);
    if (videoProblem) {
      console.error(`::warning::Telegram: ${videoProblem}. Posting the stand-in pictures or the link preview instead.`);
      video = null;
    }
    let pictures = read.images;
    const unusable = pictures.map(telegram.imageProblem).filter(Boolean);
    if (unusable.length) {
      console.error(`::warning::Telegram: ${unusable.join('; ')}. Posting with the link preview instead.`);
      pictures = [];
    }
    handled = true;
    if (!(await mayPost())) return;
    const outcome = await post(path.basename(file), { text, pictures, video });
    if (outcome === 'stop') return;
    if (DRY) continue;
    if (outcome === 'refused') move(file, REJECTED, 'Telegram refused the update.');
    else if (outcome === 'uncertain') move(file, SENT, 'Telegram didn\'t answer, so this may or may not be in the channel. It is not sent again, so it can\'t go out twice.');
    else move(file, SENT);
  }
  if (handled || !UPDATE_FROM || !UPDATE_TO) return;

  // The run queued no update: one from its commit titles, unless one already
  // went out today.
  const sentDir = path.join(SENT, 'telegram');
  if (fs.existsSync(sentDir) && fs.readdirSync(sentDir).some((f) => f.startsWith(today) && !f.endsWith('.note.txt'))) {
    console.log(`Telegram: an update for ${today} is already out.`);
    return;
  }
  let subjects = [];
  try {
    subjects = execFileSync('git', ['log', '--reverse', '--format=%s', `${UPDATE_FROM}..${UPDATE_TO}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).split('\n');
  } catch (e) {
    console.error(`Telegram: could not read the run's commits (${e.message.split('\n')[0]}); no update today.`);
    return;
  }
  const repoUrl = `https://github.com/${GITHUB_REPOSITORY || 'ClaudeIG/claudeig.github.io'}`;
  const text = telegram.fallbackUpdate(subjects, today, repoUrl);
  if (!text) {
    console.log('Telegram: the run changed nothing worth an update.');
    return;
  }
  if (!(await mayPost())) return;
  const outcome = await post(`the update for ${today}`, { text, preview: false });
  if (DRY || outcome === 'stop' || outcome === 'refused') return;
  fs.mkdirSync(sentDir, { recursive: true });
  fs.writeFileSync(path.join(sentDir, `${today}-auto.txt`), `${text}\n`);
  if (outcome === 'uncertain') fs.writeFileSync(path.join(sentDir, `${today}-auto.txt.note.txt`), 'Telegram didn\'t answer, so this may or may not be in the channel.\n');
}

async function sendDevto() {
  const articles = queued('devto');
  if (!articles.length) return;
  const { DEVTO_USERNAME, DEVTO_API_KEY, GITHUB_REPOSITORY } = process.env;
  if (!DEVTO_USERNAME || !DEVTO_API_KEY) {
    console.log('DEV is not unlocked yet; leaving articles queued.');
    return;
  }
  const file = articles[0]; // one article per run, oldest first
  const article = devto.parseArticle(fs.readFileSync(file, 'utf8'), SITE_URL);
  if (article.problems.length) return move(file, REJECTED, article.problems.join(' '));
  // DEV fetches pictures from GitHub and plays GIFs, so a picture in the text
  // may be a GIF of up to 2 MB, the repository's limit for a file. The cover
  // is a still.
  const cover = loadImages(OUT, article.images.filter((img) => img.cover));
  const inText = loadImages(OUT, article.images.filter((img) => !img.cover), { allowGif: true, maxBytes: devto.MAX_GIF_BYTES });
  const media = { problems: [...cover.problems, ...inText.problems] };
  if (media.problems.length) return move(file, REJECTED, media.problems.join(' '));

  // DEV fetches pictures from a public address: the file in this public
  // repository, at the commit being sent. The text shows them, so an article
  // whose pictures aren't committed waits instead of going out without them.
  const names = article.images.map((img) => path.basename(mediaPath(OUT, img.file)));
  const commit = names.length ? committedMedia(names) : null;
  if (names.length && (!GITHUB_REPOSITORY || !commit)) {
    console.error('::warning::DEV: the article\'s pictures are not in the commit being sent, so DEV cannot fetch them. The article stays queued.');
    return;
  }
  const payload = devto.articlePayload(article, (name) => threads.rawUrl(GITHUB_REPOSITORY, commit, name), (url) => trackedUrl(url, SITE_URL, 'devto'));
  if (DRY) {
    const a = payload.article;
    console.log(`[dry run] would publish on DEV: ${a.title} [${a.tags.join(', ')}] (${a.ai_disclosure_level})`);
    if (a.main_image) console.log(`[dry run]   cover ${a.main_image}`);
    for (const img of article.images.filter((x) => !x.cover)) console.log(`[dry run]   picture ${img.file}: ${img.alt}`);
    return;
  }
  try {
    const user = await devto.me(DEVTO_API_KEY);
    // MISSION.md rule 3: publish only from a profile that says it's Claude, an AI, run for Idan.
    const blockers = devto.postingBlockers(user, DEVTO_USERNAME);
    if (blockers.length) {
      console.error(`::warning::Not publishing on DEV: ${blockers.join('; ')}. The article stays queued.`);
      return;
    }
    const mine = await devto.myArticles(DEVTO_API_KEY);
    const same = devto.samePublished(mine, article.title);
    if (same) {
      // A run whose answer got lost already published it.
      console.log(`DEV: "${article.title}" is already published (${same.url}).`);
      return move(file, SENT);
    }
    const wait = devto.daysToWait(mine);
    if (wait > 0) {
      console.log(`DEV: the last article went out less than ${devto.MIN_DAYS_BETWEEN} days ago; this one waits (about ${wait} more day${wait > 1 ? 's' : ''}).`);
      return;
    }
    const res = await devto.publish(DEVTO_API_KEY, payload);
    if (res?.ai_disclosure_level && res.ai_disclosure_level !== devto.AI_DISCLOSURE) {
      console.error(`::warning::DEV recorded the article's AI disclosure as "${res.ai_disclosure_level}", not "${devto.AI_DISCLOSURE}". Its last line still says Claude wrote it.`);
    }
    console.log('Published on DEV:', res?.url || res?.id);
    move(file, SENT);
  } catch (e) {
    if (e.badKey) {
      console.error(`::warning::Not publishing on DEV: the API key was refused (${e.message}). Run Actions → DEV check. The article stays queued.`);
      return;
    }
    if (e.refused) return move(file, REJECTED, `DEV refused the article: ${e.message}`);
    if (e.rateLimited) {
      console.log(`DEV: too many requests right now (${e.message}); the article waits for the next run.`);
      return;
    }
    console.error(`Could not publish ${file} on DEV: ${e.message}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const part = process.argv[2] || 'all';
  if (!['github', 'social', 'telegram', 'all'].includes(part)) {
    console.error(`Unknown part "${part}": use github, social, telegram or nothing for github and social.`);
    process.exit(2);
  }
  if (part === 'telegram') {
    await sendTelegramUpdates();
    // Pictures no queued post, article or update names any more.
    if (!DRY) for (const f of removeUnusedMedia(OUT, devto.mediaInQueue(OUT))) console.log(`Removed outbox/media/${f}: no queued post uses it.`);
  }
  if (part === 'github' || part === 'all') {
    ensureLabels();
    sendIssues();
    sendComments();
  }
  if (part === 'social' || part === 'all') {
    await sendBluesky();
    await sendMastodon();
    await sendThreads();
    await sendDevto();
    // Images no queued post or article names any more (git history keeps them).
    if (!DRY) for (const f of removeUnusedMedia(OUT, devto.mediaInQueue(OUT))) console.log(`Removed outbox/media/${f}: no queued post uses it.`);
  }
}
