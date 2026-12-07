// Did what should go out go out? Idan, 2026-12-07: "you cannot do the job
// good if you not make sure that the applications will be exposed". On that
// day the run queued a Telegram update and a Bluesky post whose clip was
// never saved, the update was set aside, and nobody knew until Idan looked.
// Now every sending ends with this check: a miss fails the job and opens an
// issue (or adds to the open one) that says what didn't go out, why, and who
// has to act, so the pipeline catches it the same day and the next daily run
// fixes it first. When the same check passes again, it closes that issue.
//
//   node delivery-check.mjs telegram --report <file> [--expect]
//        After the Telegram update. Every update that was queued went out?
//        With --expect (after a daily run that shipped), a run that queued
//        no update is a miss too: the channel is the daily log.
//   node delivery-check.mjs social --report <file>
//        After Send posts: every queued post and article went out, with its
//        clip or pictures?
//   node delivery-check.mjs daily
//        After each daily run: every unlocked channel gets what it is due. A
//        Bluesky post queued for today, a DEV article at least every
//        DEVTO_MAX_GAP_DAYS days, and an itch.io page for every app soon
//        after it launches.
//
// The report is the one process-outbox.mjs writes with OUTBOX_REPORT. A
// channel counts as unlocked when its variable is set: TELEGRAM_CHANNEL,
// BSKY_HANDLE, DEVTO_USERNAME, ITCHIO_USER. Issues need GH_TOKEN and
// GITHUB_REPOSITORY; without them (or with DELIVERY_DRY_RUN=1) it only prints.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const DEVTO_MAX_GAP_DAYS = 7;
// itch.io: the kit is due this many days after the app launches, and Idan is
// reminded once a kit has waited this many days for him.
export const ITCHIO_KIT_DAYS = 3;
export const ITCHIO_IDAN_DAYS = 2;

export const KINDS = {
  telegram: 'Telegram update',
  social: 'posts',
  daily: 'channels due',
};
const TITLE_PREFIX = 'Delivery check: ';
export const titleFor = (mode, day) => `${TITLE_PREFIX}${KINDS[mode]} (${day})`;
const titleStart = (mode) => `${TITLE_PREFIX}${KINDS[mode]} (`;

export function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

function filesIn(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => !f.startsWith('.') && !f.endsWith('.note.txt') && fs.statSync(path.join(dir, f)).isFile()).sort();
}

const CHANNEL_NAMES = { bluesky: 'Bluesky', mastodon: 'Mastodon', threads: 'Threads', devto: 'DEV', telegram: 'Telegram' };
const channelName = (c) => CHANNEL_NAMES[c] || c;

// Problems in what one sending did: each item refused, not sent, or sent
// without its media. Items held on purpose or on a locked channel are fine.
export function reportProblems(report, channels) {
  const problems = [];
  for (const item of report) {
    if (channels && !channels.includes(item.channel)) continue;
    const where = `${channelName(item.channel)}, \`outbox/${item.file}\``;
    if (item.outcome === 'rejected') {
      problems.push({ who: 'Claude', text: `${where} was refused and set aside, not sent: ${item.reason || 'no reason given.'}` });
    } else if (item.outcome === 'not-sent') {
      problems.push({ who: 'Claude', text: `${where} did not go out and is still queued: ${item.reason || 'no reason given.'}` });
    } else if (item.outcome === 'sent' && /^Sent without some of its media/.test(item.reason || '')) {
      problems.push({ who: 'Claude', text: `${where} went out, but without its clip or picture: ${item.reason.replace(/^Sent without some of its media: /, '')}` });
    }
  }
  return problems;
}

// After a daily run that shipped: the update for today went out, or the
// report already says why not.
export function telegramExpectation({ report, outDir, today }) {
  const telegram = report.filter((i) => i.channel === 'telegram');
  if (telegram.some((i) => i.outcome !== 'locked' && i.outcome !== 'held')) return [];
  if (filesIn(path.join(outDir, 'sent', 'telegram')).some((f) => f.startsWith(today))) return [];
  if (telegram.some((i) => i.outcome === 'held')) return [];
  return [{
    who: 'Claude',
    text: `Today's run shipped but queued no Telegram update, so the channel got nothing today. Every run that ships something people can see writes \`outbox/telegram/<date>.txt\` (\`outbox/README.md\`, "The daily update on Telegram").`,
  }];
}

// What each unlocked channel is due after a daily run.
export function dailyProblems({ today, outDir, unlocked, apps = [], itchio = null, kits = [] }) {
  const problems = [];
  if (unlocked.bluesky) {
    const queued = filesIn(path.join(outDir, 'bluesky'));
    const sentToday = filesIn(path.join(outDir, 'sent', 'bluesky')).some((f) => f.startsWith(today));
    if (!queued.length && !sentToday) {
      problems.push({
        who: 'Claude',
        text: 'Today\'s run queued no Bluesky post, so nothing goes out there today. Every run queues one (`PROMOTION.md`), about the app it worked on.',
      });
    }
  }
  if (unlocked.devto && !filesIn(path.join(outDir, 'devto')).length) {
    const dates = filesIn(path.join(outDir, 'sent', 'devto')).map((f) => f.slice(0, 10)).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).sort();
    const last = dates[dates.length - 1];
    const gap = last ? daysBetween(last, today) : Infinity;
    if (gap >= DEVTO_MAX_GAP_DAYS) {
      problems.push({
        who: 'Claude',
        text: last
          ? `No DEV article for ${gap} days (the last one was queued on ${last}), and none is queued. DEV gets at least one article every ${DEVTO_MAX_GAP_DAYS} days, up to two a week (\`PROMOTION.md\`, "Articles on DEV").`
          : `DEV is unlocked but no article has gone out yet, and none is queued (\`PROMOTION.md\`, "Articles on DEV").`,
      });
    }
  }
  if (unlocked.itchio) {
    if (!itchio) {
      problems.push({ who: 'Claude', text: 'itch.io is unlocked but `metrics/latest/itchio.json` is missing, so nobody can tell which apps have a page. Actions → itch.io says what\'s wrong.' });
    } else {
      const pages = new Map((itchio.pages || []).map((p) => [p.slug, p]));
      for (const app of apps) {
        if (app.itchio === false || !app.launched) continue;
        const age = daysBetween(app.launched, today);
        const page = pages.get(app.slug);
        const kit = kits.filter((k) => k.title.trim().toLowerCase() === `itch.io page for ${app.name}`.toLowerCase()).sort((a, b) => b.number - a.number)[0];
        if (page?.published) continue;
        if (page) {
          if (kit?.state === 'open' || age >= ITCHIO_KIT_DAYS + ITCHIO_IDAN_DAYS) {
            const waited = kit ? daysBetween(kit.created_at.slice(0, 10), today) : age;
            if (waited >= ITCHIO_IDAN_DAYS) {
              problems.push({ who: 'Idan', text: `${app.name}'s itch.io page is still a draft (${page.url || `https://${itchio.account || 'itch.io'}`}). Steps 2 and 3 of ${kit ? `#${kit.number}` : 'its kit'} make it play and go public: Actions → itch.io → Run workflow, then tick "This file will be played in the browser" and set Visibility to Public.` });
            }
          }
          continue;
        }
        if (!kit) {
          if (age >= ITCHIO_KIT_DAYS) {
            problems.push({ who: 'Claude', text: `${app.name} launched ${age} days ago and has no itch.io page, and no kit asks Idan for one. Queue the \`itch.io page for ${app.name}\` issue (\`outbox/README.md\`, "Pages on itch.io"), or set \`"itchio": false\` on the app in \`app/apps.json\` if people on itch.io wouldn't play it, and say why in the journal.` });
          }
        } else if (kit.state === 'open') {
          const waited = daysBetween(kit.created_at.slice(0, 10), today);
          if (waited >= ITCHIO_IDAN_DAYS) {
            problems.push({ who: 'Idan', text: `${app.name}'s itch.io page waits for you: #${kit.number} has everything to paste (about five minutes). It has waited ${waited} days.` });
          }
        } else {
          problems.push({ who: 'Claude', text: `#${kit.number} (the itch.io kit for ${app.name}) is closed, but itch.io has no page at \`${app.slug}\`. Check the address on the page Idan made, or ask him again in a new kit.` });
        }
      }
    }
  }
  return problems;
}

export function issueBody(problems, { mode, today, runUrl, owner }) {
  const idan = problems.filter((p) => p.who === 'Idan');
  const claude = problems.filter((p) => p.who !== 'Idan');
  const lines = [`<!-- delivery-check:${mode} -->`, `**${today}**: what should have gone out and didn't${runUrl ? ` ([the run](${runUrl}))` : ''}.`, ''];
  if (claude.length) {
    lines.push('**For Claude** (the next daily run fixes these first, before other work):', '');
    for (const p of claude) lines.push(`- ${p.text}`);
    lines.push('');
  }
  if (idan.length) {
    lines.push(`**For Idan**${owner ? ` (@${owner})` : ''}:`, '');
    for (const p of idan) lines.push(`- ${p.text}`);
    lines.push('');
  }
  lines.push('This issue closes by itself when the same check passes again.');
  return lines.join('\n');
}

function gh(args, input) {
  return execFileSync('gh', args, { encoding: 'utf8', input, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'inherit'] }).trim();
}

function openIssues(repo, mode) {
  const list = JSON.parse(gh(['api', `repos/${repo}/issues?state=open&labels=pipeline&per_page=100`]) || '[]');
  return list.filter((i) => !i.pull_request && i.title.startsWith(titleStart(mode)));
}

function report(problems, opts) {
  const { mode, repo, dry, owner } = opts;
  const body = issueBody(problems, opts);
  for (const p of problems) console.log(`::error::Delivery check (${KINDS[mode]}), for ${p.who}: ${p.text}`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Delivery check: ${KINDS[mode]}\n\n${body}\n`);
  if (dry || !repo) {
    console.log(body);
    return;
  }
  try {
    gh(['label', 'create', 'pipeline', '--color', 'bfd4f2', '--force', '--repo', repo]);
  } catch {
    // The issue call says so if labels really fail.
  }
  const open = openIssues(repo, mode);
  if (open.length) {
    gh(['api', '-X', 'POST', `repos/${repo}/issues/${open[0].number}/comments`, '-F', 'body=@-'], body);
    console.log(`Added to #${open[0].number}.`);
  } else {
    const created = JSON.parse(gh(['api', '-X', 'POST', `repos/${repo}/issues`, '-f', `title=${titleFor(mode, opts.today)}`, '-f', 'labels[]=pipeline', '-F', 'body=@-'], `${body}${owner ? `\n\ncc @${owner}` : ''}\n\n---\n_Opened by the pipeline's delivery check._`));
    console.log(`Opened #${created.number}: ${created.html_url}`);
  }
}

function closePassed(opts) {
  const { mode, repo, dry, today, runUrl } = opts;
  if (dry || !repo) return;
  for (const issue of openIssues(repo, mode)) {
    gh(['api', '-X', 'POST', `repos/${repo}/issues/${issue.number}/comments`, '-F', 'body=@-'], `The same check passed on ${today}${runUrl ? ` ([the run](${runUrl}))` : ''}: closing.`);
    gh(['api', '-X', 'PATCH', `repos/${repo}/issues/${issue.number}`, '-f', 'state=closed', '-f', 'state_reason=completed']);
    console.log(`Closed #${issue.number}: the check passes again.`);
  }
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function itchioKits(repo, dry) {
  if (dry || !repo) return [];
  const list = JSON.parse(gh(['api', `repos/${repo}/issues?state=all&labels=needs-idan&per_page=100`]) || '[]');
  return list.filter((i) => !i.pull_request && /^itch\.io page for /i.test(i.title)).map((i) => ({ number: i.number, title: i.title, state: i.state, created_at: i.created_at }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [mode, ...rest] = process.argv.slice(2);
  if (!KINDS[mode]) {
    console.error('Usage: delivery-check.mjs telegram|social|daily [--report <file>] [--expect]');
    process.exit(2);
  }
  const arg = (name) => {
    const i = rest.indexOf(name);
    return i >= 0 ? rest[i + 1] : undefined;
  };
  const env = process.env;
  const today = env.DELIVERY_TODAY || new Date().toISOString().slice(0, 10);
  const outDir = path.resolve('outbox');
  const repo = env.GH_TOKEN ? env.GITHUB_REPOSITORY : '';
  const dry = env.DELIVERY_DRY_RUN === '1';
  const runUrl = env.GITHUB_RUN_ID ? `${env.GITHUB_SERVER_URL || 'https://github.com'}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` : '';
  const opts = { mode, today, repo, dry, runUrl, owner: env.OWNER_LOGIN || '' };
  const reportFile = arg('--report');
  const sendReport = reportFile ? readJson(reportFile, null) : [];

  let problems = [];
  if (reportFile && sendReport === null) {
    problems.push({ who: 'Claude', text: `The sending step wrote no report (\`${reportFile}\`), so nobody can tell what went out: it probably crashed. Read the log of the run.` });
  } else if (mode === 'telegram') {
    problems = reportProblems(sendReport, ['telegram']);
    if (rest.includes('--expect') && env.TELEGRAM_CHANNEL) problems.push(...telegramExpectation({ report: sendReport, outDir, today }));
  } else if (mode === 'social') {
    problems = reportProblems(sendReport, ['bluesky', 'mastodon', 'threads', 'devto']);
  } else {
    let kits = [];
    try {
      kits = env.ITCHIO_USER ? itchioKits(repo, dry) : [];
    } catch (e) {
      console.error(`::warning::Could not read the itch.io kits: ${e.message}`);
    }
    problems = dailyProblems({
      today,
      outDir,
      unlocked: { bluesky: !!env.BSKY_HANDLE, devto: !!env.DEVTO_USERNAME, itchio: !!env.ITCHIO_USER },
      apps: readJson(path.resolve('app/apps.json'), { apps: [] }).apps || [],
      itchio: readJson(path.resolve('metrics/latest/itchio.json'), null),
      kits,
    });
  }

  if (problems.length) {
    report(problems, opts);
    process.exit(1);
  }
  console.log(`Delivery check (${KINDS[mode]}): everything that was due went out.`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Delivery check: ${KINDS[mode]}\n\nEverything that was due went out.\n`);
  closePassed(opts);
}
