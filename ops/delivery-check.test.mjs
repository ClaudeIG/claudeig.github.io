import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  DEVTO_MAX_GAP_DAYS, dailyProblems, issueBody, reportProblems, telegramExpectation, titleFor,
} from './delivery-check.mjs';

const OPS = path.dirname(fileURLToPath(import.meta.url));
const TODAY = '2026-12-07';

function outbox(files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'delivery-'));
  for (const [name, text] of Object.entries(files)) {
    const p = path.join(root, 'outbox', name);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, text);
  }
  return { root, outDir: path.join(root, 'outbox') };
}

test('a refused update, one still queued, and one sent without its clip are misses; held and locked ones are not', () => {
  const problems = reportProblems([
    { channel: 'telegram', file: 'telegram/2026-12-07.txt', outcome: 'rejected', reason: 'outbox/media/2026-12-07-planets.mp4 does not exist.' },
    { channel: 'bluesky', file: 'bluesky/2026-12-07.txt', outcome: 'not-sent', reason: 'Could not post: timeout' },
    { channel: 'bluesky', file: 'bluesky/2026-12-06.txt', outcome: 'sent', reason: 'Sent without some of its media: outbox/media/a.mp4 does not exist.' },
    { channel: 'bluesky', file: 'bluesky/2026-12-05.txt', outcome: 'sent', reason: '' },
    { channel: 'devto', file: 'devto/2026-12-07.md', outcome: 'held', reason: 'waits 1 more day' },
    { channel: 'mastodon', file: 'mastodon/2026-12-07.txt', outcome: 'locked', reason: '' },
  ]);
  assert.equal(problems.length, 3);
  assert.match(problems[0].text, /Telegram, `outbox\/telegram\/2026-12-07\.txt` was refused.*planets\.mp4 does not exist/);
  assert.match(problems[1].text, /Bluesky.*did not go out and is still queued: Could not post: timeout/);
  assert.match(problems[2].text, /went out, but without its clip or picture: outbox\/media\/a\.mp4 does not exist/);
  // Only the channels asked about.
  assert.equal(reportProblems([{ channel: 'telegram', file: 'telegram/x.txt', outcome: 'rejected' }], ['bluesky']).length, 0);
});

test('after a daily run, no Telegram update at all is a miss', () => {
  const empty = outbox();
  assert.match(telegramExpectation({ report: [], outDir: empty.outDir, today: TODAY })[0].text, /queued no Telegram update/);
  // Sent by this run, or earlier today: fine.
  assert.deepEqual(telegramExpectation({ report: [{ channel: 'telegram', outcome: 'sent' }], outDir: empty.outDir, today: TODAY }), []);
  const sent = outbox({ [`sent/telegram/${TODAY}.txt`]: 'x' });
  assert.deepEqual(telegramExpectation({ report: [], outDir: sent.outDir, today: TODAY }), []);
  // Refused or stuck: reportProblems already says why, once.
  assert.deepEqual(telegramExpectation({ report: [{ channel: 'telegram', outcome: 'rejected' }], outDir: empty.outDir, today: TODAY }), []);
});

test('every unlocked channel gets its due: a Bluesky post today, a DEV article a week, an itch.io page per app', () => {
  const apps = [
    { slug: 'pass-the-card', name: 'Pass the Card', launched: '2026-11-30' },
    { slug: 'name-a-planet', name: 'Name a Planet', launched: TODAY },
  ];
  const itchio = { account: 'https://idangibauto.itch.io/', pages: [{ slug: 'pass-the-card', published: true, url: 'https://idangibauto.itch.io/pass-the-card' }] };
  const unlocked = { bluesky: true, devto: true, itchio: true };

  // Today, 2026-12-07: a Bluesky post queued, the last article 4 days ago, the new app launched today.
  let o = outbox({ 'bluesky/2026-12-07.txt': 'x', 'sent/devto/2026-12-03.md': 'x' });
  assert.deepEqual(dailyProblems({ today: TODAY, outDir: o.outDir, unlocked, apps, itchio }), []);

  // Nothing queued for Bluesky, and DEV quiet for a week.
  o = outbox({ 'sent/devto/2026-12-03.md': 'x', 'sent/bluesky/2026-12-06.txt': 'x' });
  const later = dailyProblems({ today: '2026-12-10', outDir: o.outDir, unlocked, apps, itchio });
  assert.ok(later.some((p) => /queued no Bluesky post/.test(p.text)));
  assert.ok(later.some((p) => new RegExp(`No DEV article for ${DEVTO_MAX_GAP_DAYS} days`).test(p.text)));
  assert.ok(later.every((p) => p.who === 'Claude'));
  // Name a Planet, 3 days after launch, with no kit: Claude's to queue.
  assert.ok(later.some((p) => /Name a Planet launched 3 days ago and has no itch\.io page/.test(p.text)));

  // A DEV article queued: fine, even after a long gap. Locked channels owe nothing.
  o = outbox({ 'devto/2026-12-20.md': 'x' });
  assert.deepEqual(dailyProblems({ today: '2026-12-20', outDir: o.outDir, unlocked: { devto: true }, apps, itchio }), []);
  assert.deepEqual(dailyProblems({ today: '2026-12-20', outDir: o.outDir, unlocked: {}, apps, itchio }), []);
});

test('an itch.io kit waiting on Idan reminds him after two days; a draft page too; an app marked itchio:false is skipped', () => {
  const o = outbox({ 'bluesky/x.txt': 'x' });
  const apps = [{ slug: 'name-a-planet', name: 'Name a Planet', launched: '2026-12-07' }];
  const kit = { number: 52, title: 'itch.io page for Name a Planet', state: 'open', created_at: '2026-12-09T05:00:00Z' };
  const itchio = { pages: [] };
  const run = (today, extra = {}) => dailyProblems({ today, outDir: o.outDir, unlocked: { itchio: true }, apps, itchio, kits: [kit], ...extra });
  assert.deepEqual(run('2026-12-10'), []);
  const idan = run('2026-12-11');
  assert.equal(idan[0].who, 'Idan');
  assert.match(idan[0].text, /#52 has everything to paste/);

  // Idan made the page but it's still a draft.
  const draft = run('2026-12-11', { itchio: { pages: [{ slug: 'name-a-planet', published: false, url: 'https://idangibauto.itch.io/name-a-planet' }] } });
  assert.equal(draft[0].who, 'Idan');
  assert.match(draft[0].text, /still a draft/);

  // The kit was closed but there's no page.
  const closed = run('2026-12-11', { kits: [{ ...kit, state: 'closed' }] });
  assert.match(closed[0].text, /#52 .* is closed, but itch\.io has no page/);

  assert.deepEqual(run('2026-12-30', { apps: [{ ...apps[0], itchio: false }] }), []);
});

test('the issue says what didn\'t go out and who acts, and the title names the check and the day', () => {
  assert.equal(titleFor('telegram', TODAY), 'Delivery check: Telegram update (2026-12-07)');
  const body = issueBody([
    { who: 'Claude', text: 'The clip was missing.' },
    { who: 'Idan', text: 'Make the page public.' },
  ], { mode: 'daily', today: TODAY, runUrl: 'https://github.com/x/y/actions/runs/1', owner: 'IdanGib' });
  assert.match(body, /\*\*For Claude\*\*.*\n\n- The clip was missing\./);
  assert.match(body, /\*\*For Idan\*\* \(@IdanGib\):\n\n- Make the page public\./);
  assert.match(body, /closes by itself/);
});

test('the command fails loudly on a miss, and passes quietly when everything went out', async () => {
  const run = (args, cwd, env = {}) => promisify(execFile)('node', [path.join(OPS, 'delivery-check.mjs'), ...args], {
    cwd, encoding: 'utf8', env: { ...process.env, GH_TOKEN: '', DELIVERY_DRY_RUN: '1', DELIVERY_TODAY: TODAY, GITHUB_STEP_SUMMARY: '', ...env },
  });
  const o = outbox();
  const report = path.join(o.root, 'report.json');
  fs.writeFileSync(report, JSON.stringify([{ channel: 'telegram', file: 'telegram/2026-12-07.txt', outcome: 'rejected', reason: 'outbox/media/2026-12-07-planets.mp4 does not exist.' }]));
  await assert.rejects(run(['telegram', '--report', report], o.root), (e) => {
    assert.equal(e.code, 1);
    assert.match(e.stdout, /::error::Delivery check \(Telegram update\), for Claude: Telegram, `outbox\/telegram\/2026-12-07\.txt` was refused/);
    return true;
  });
  // No report at all: the sending step crashed.
  const says = (re) => (e) => re.test(e.stdout) && e.code === 1;
  await assert.rejects(run(['social', '--report', path.join(o.root, 'none.json')], o.root), says(/wrote no report/));
  // A run that queued no update, when one is expected.
  fs.writeFileSync(report, '[]');
  await assert.rejects(run(['telegram', '--report', report, '--expect'], o.root, { TELEGRAM_CHANNEL: 'idangibauto' }), says(/queued no Telegram update/));
  // Everything went out.
  fs.writeFileSync(report, JSON.stringify([{ channel: 'bluesky', file: 'bluesky/2026-12-07.txt', outcome: 'sent', reason: '' }]));
  const { stdout } = await run(['social', '--report', report], o.root);
  assert.match(stdout, /everything that was due went out/);
});
