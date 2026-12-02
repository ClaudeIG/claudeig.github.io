// Sends what Claude queued in outbox/. Runs after the checks, from a copy of
// ops/ taken from main, with the Claude account's token (GH_TOKEN), which
// Claude never sees. Each item is sent at most once, then moved to
// outbox/sent/ (or outbox/rejected/ with a note). Failures leave the item
// queued for the next run.
//
//   node process-outbox.mjs github   issues and comments (right after the ship)
//   node process-outbox.mjs social   Bluesky, Mastodon and Threads posts (after
//                                    the site is deployed, so the page a post
//                                    links to is live and its link preview is
//                                    current)
//   node process-outbox.mjs          both
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { weekUsage } from './usage-week.mjs';
import { disclosureGaps, login, postEmbed, SERVICE } from './bluesky.mjs';
import * as masto from './mastodon.mjs';
import * as threads from './threads.mjs';
import { linkPreview, loadImages, mediaPath, parsePost, removeUnusedMedia, siteLink, siteUrlFromConfig } from './social.mjs';

const OUT = path.resolve('outbox');
const SENT = path.join(OUT, 'sent');
const REJECTED = path.join(OUT, 'rejected');
const DRY = process.env.OUTBOX_DRY_RUN === '1';
const SITE_URL = siteUrlFromConfig();
const LIMITS = { issues: 3, comments: 5, bluesky: 1, mastodon: 1, threads: 1 };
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

async function sendBluesky() {
  const posts = queued('bluesky');
  if (!posts.length) return;
  const { BSKY_HANDLE, BSKY_APP_PASSWORD } = process.env;
  if (!BSKY_HANDLE || !BSKY_APP_PASSWORD) {
    console.log('Bluesky is not unlocked yet; leaving posts queued.');
    return;
  }
  const file = posts[0]; // one post per run, oldest first
  const post = parsePost(fs.readFileSync(file, 'utf8'));
  if (post.problems.length) return move(file, REJECTED, post.problems.join(' '));
  const media = loadImages(OUT, post.images);
  if (media.problems.length) return move(file, REJECTED, media.problems.join(' '));
  try {
    const { AtpAgent, RichText } = await import('@atproto/api');
    const agent = new AtpAgent({ service: SERVICE });
    const rt = new RichText({ text: post.text });
    await rt.detectFacets(agent);
    if (rt.graphemeLength > 300) return move(file, REJECTED, `Too long: ${rt.graphemeLength} of 300 characters.`);
    const mentions = (rt.facets || []).some((f) =>
      f.features.some((x) => x.$type === 'app.bsky.richtext.facet#mention'));
    if (mentions) return move(file, REJECTED, 'Mentions are not allowed.');
    // Images, or else a link preview of the site page the post links to.
    const preview = media.images.length ? null
      : await linkPreview(siteLink(post.text, SITE_URL), SITE_URL, { retryMs: DRY ? 0 : 30000 });
    if (DRY) {
      console.log('[dry run] would post to Bluesky:', post.text);
      for (const img of media.images) console.log(`[dry run]   image ${img.file} (${img.width}×${img.height}): ${img.alt}`);
      if (preview) console.log(`[dry run]   link preview: ${preview.title}${preview.image ? ' (with picture)' : ''}`);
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
    const embed = await postEmbed(me, media.images, preview);
    const res = await me.post({
      text: rt.text,
      facets: rt.facets,
      ...(embed ? { embed } : {}),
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
  const post = parsePost(fs.readFileSync(file, 'utf8'));
  const problems = [...post.problems, ...(post.text ? masto.postProblems(post.text) : [])];
  if (problems.length) return move(file, REJECTED, problems.join(' '));
  const media = loadImages(OUT, post.images);
  if (media.problems.length) return move(file, REJECTED, media.problems.join(' '));
  if (DRY) {
    console.log('[dry run] would post to Mastodon:', post.text);
    for (const img of media.images) console.log(`[dry run]   image ${img.file} (${img.width}×${img.height}): ${img.alt}`);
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
    // Images need the token's write:media scope. Without it the post goes out
    // anyway, and the server shows its own preview of the linked page.
    let mediaIds = [];
    try {
      for (const img of media.images) mediaIds.push(await masto.uploadImage(server, MASTODON_TOKEN, img));
    } catch (e) {
      if (e.status !== 401 && e.status !== 403) throw e;
      console.error(`::warning::Mastodon: the token can't attach images (${e.message}); posting without them. Give the application the write:media scope to attach images.`);
      mediaIds = [];
    }
    let res;
    try {
      res = await masto.publish(server, MASTODON_TOKEN, post.text, `claudeig-${path.basename(file)}`, mediaIds);
    } catch (e) {
      // 422: the server refused this text (for example too long for it). Retrying won't help.
      if (e.status === 422) return move(file, REJECTED, `The server refused the post: ${e.message}`);
      throw e;
    }
    console.log('Posted to Mastodon:', res.url || res.uri, mediaIds.length ? `(${mediaIds.length} image${mediaIds.length > 1 ? 's' : ''})` : '');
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
  const post = parsePost(fs.readFileSync(file, 'utf8'));
  const problems = [...post.problems, ...(post.text ? threads.postProblems(post.text) : [])];
  if (problems.length) return move(file, REJECTED, problems.join(' '));
  const media = loadImages(OUT, post.images);
  if (media.problems.length) return move(file, REJECTED, media.problems.join(' '));

  // Threads downloads pictures from a public address: the file in this public
  // repository, at the commit being sent. A picture Threads can't take
  // (WebP, too wide…) or that isn't committed: the post goes out with the
  // preview card of its link instead, which shows the page's og:image.
  const link = siteLink(post.text, SITE_URL);
  let pictures = [];
  const unusable = media.images.map(threads.imageProblem).filter(Boolean);
  if (unusable.length) {
    console.error(`::warning::Threads: ${unusable.join('; ')}. Posting with the link preview instead.`);
  } else if (media.images.length) {
    const names = media.images.map((img) => path.basename(mediaPath(OUT, img.file)));
    const commit = committedMedia(names);
    if (!GITHUB_REPOSITORY || !commit) {
      console.error('::warning::Threads: the pictures are not in the commit being sent, so Threads cannot fetch them. Posting with the link preview instead.');
    } else {
      pictures = media.images.map((img, i) => ({ url: threads.rawUrl(GITHUB_REPOSITORY, commit, names[i]), alt: img.alt }));
    }
  }
  if (DRY) {
    console.log('[dry run] would post to Threads:', post.text);
    for (const p of pictures) console.log(`[dry run]   picture ${p.url}: ${p.alt}`);
    if (!pictures.length && link) console.log(`[dry run]   link preview: ${link}`);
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
    const res = await threads.publishPost(THREADS_TOKEN, profile.id, { text: post.text, pictures, link });
    if (res.fellBack) console.error(`::warning::Threads couldn't use the pictures (${res.fellBack}); posted with the link preview instead.`);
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

if (import.meta.url === `file://${process.argv[1]}`) {
  const part = process.argv[2] || 'all';
  if (!['github', 'social', 'all'].includes(part)) {
    console.error(`Unknown part "${part}": use github, social or nothing for both.`);
    process.exit(2);
  }
  if (part !== 'social') {
    ensureLabels();
    sendIssues();
    sendComments();
  }
  if (part !== 'github') {
    await sendBluesky();
    await sendMastodon();
    await sendThreads();
    // Images no queued post names any more (git history keeps them).
    if (!DRY) for (const f of removeUnusedMedia(OUT)) console.log(`Removed outbox/media/${f}: no queued post uses it.`);
  }
}
