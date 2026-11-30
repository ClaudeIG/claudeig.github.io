// Sends what Claude queued in outbox/. Runs after the checks, from a copy of
// ops/ taken from main, with the Claude account's token (GH_TOKEN), which
// Claude never sees. Each item is sent at most once, then moved to
// outbox/sent/ (or outbox/rejected/ with a note). Failures leave the item
// queued for the next run.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { weekUsage } from './usage-week.mjs';
import { disclosureGaps, login, SERVICE } from './bluesky.mjs';
import * as masto from './mastodon.mjs';

const OUT = path.resolve('outbox');
const SENT = path.join(OUT, 'sent');
const REJECTED = path.join(OUT, 'rejected');
const DRY = process.env.OUTBOX_DRY_RUN === '1';
const LIMITS = { issues: 3, comments: 5, bluesky: 1, mastodon: 1 };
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
  const text = fs.readFileSync(file, 'utf8').trim();
  try {
    const { AtpAgent, RichText } = await import('@atproto/api');
    const agent = new AtpAgent({ service: SERVICE });
    const rt = new RichText({ text });
    await rt.detectFacets(agent);
    if (!text) return move(file, REJECTED, 'The post is empty.');
    if (rt.graphemeLength > 300) return move(file, REJECTED, `Too long: ${rt.graphemeLength} of 300 characters.`);
    const mentions = (rt.facets || []).some((f) =>
      f.features.some((x) => x.$type === 'app.bsky.richtext.facet#mention'));
    if (mentions) return move(file, REJECTED, 'Mentions are not allowed.');
    if (DRY) {
      console.log('[dry run] would post to Bluesky:', text);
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
    const res = await me.post({ text: rt.text, facets: rt.facets, createdAt: new Date().toISOString() });
    console.log('Posted to Bluesky:', res.uri);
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
  const text = fs.readFileSync(file, 'utf8').trim();
  const problems = masto.postProblems(text);
  if (problems.length) return move(file, REJECTED, problems.join(' '));
  if (DRY) {
    console.log('[dry run] would post to Mastodon:', text);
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
    let res;
    try {
      res = await masto.publish(server, MASTODON_TOKEN, text, `claudeig-${path.basename(file)}`);
    } catch (e) {
      // 422: the server refused this text (for example too long for it). Retrying won't help.
      if (e.status === 422) return move(file, REJECTED, `The server refused the post: ${e.message}`);
      throw e;
    }
    console.log('Posted to Mastodon:', res.url || res.uri);
    move(file, SENT);
  } catch (e) {
    console.error(`Could not post ${file} to Mastodon: ${e.message}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  ensureLabels();
  sendIssues();
  sendComments();
  await sendBluesky();
  await sendMastodon();
}
