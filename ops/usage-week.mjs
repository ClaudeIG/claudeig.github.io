// Builds the "Claude usage, last 7 days" section that the pipeline adds to the
// Sunday report issue. It adds up the per-run records in metrics/usage/, which
// ops/usage-summary.mjs writes after every run.
//
//   node usage-week.mjs [dir] [end-date]     prints the section (for testing)
import fs from 'node:fs';
import path from 'node:path';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ROWS = 30;
const STOPPED = {
  turn_cap: 'Stopped at the turn cap',
  budget_cap: 'Stopped at the budget cap',
  no_result: 'Stopped early (partial numbers)',
  no_log: 'Stopped, no usage recorded',
};

const num = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : '–');
const usd = (n) => (Number.isFinite(n) ? `$${n.toFixed(2)}` : '–');
const mins = (ms) => (Number.isFinite(ms) ? `${(ms / 60000).toFixed(1)} min` : '–');
const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
const clean = (s, max) => {
  const t = String(s ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/[|<>`[\]*_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};
// Adds up the values that are numbers; NaN when none is.
const add = (values) => {
  const known = values.filter(Number.isFinite);
  return known.length ? known.reduce((a, b) => a + b, 0) : NaN;
};

export function today(timeZone = 'Asia/Jerusalem') {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function shift(day, days) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function readRun(file) {
  let r;
  try {
    r = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
  if (!r || typeof r !== 'object' || !Array.isArray(r.attempts) || !r.attempts.length) return null;
  const date = DAY.test(r.date) ? r.date : path.basename(file).slice(0, 10);
  if (!DAY.test(date)) return null;
  const attempts = r.attempts.filter((a) => a && typeof a === 'object').slice(0, 2);
  if (!attempts.length) return null;

  const last = attempts[attempts.length - 1];
  let result;
  if (last.finished === true) result = attempts.length > 1 ? 'Finished on the fallback' : 'Finished';
  else if (attempts.length > 1) result = 'Both attempts stopped';
  else result = STOPPED[last.status] || clean(last.outcome, 60) || 'Stopped';

  const total = (key) => add(attempts.map((a) => finite(a[key])));
  return {
    date,
    model: attempts
      .map((a) => `${clean(a.model, 40) || 'default model'}${clean(a.effort, 10) ? ` (${clean(a.effort, 10)})` : ''}`)
      .join(' → '),
    result,
    turns: total('turns'),
    ms: total('ms'),
    tokensIn: add([total('input'), total('cache_read'), total('cache_write')]),
    tokensOut: total('output'),
    cost: total('cost_usd'),
  };
}

// Markdown for the runs of the `days` days ending on `end`, or '' when there
// is nothing to report.
export function weekUsage(dir, end = today(), days = 7) {
  if (!DAY.test(end) || !fs.existsSync(dir)) return '';
  const start = shift(end, -(days - 1));
  const runs = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => readRun(path.join(dir, f)))
    .filter((r) => r && r.date >= start && r.date <= end);
  if (!runs.length) return '';

  const shown = runs.slice(-MAX_ROWS);
  const sum = (key) => add(runs.map((r) => r[key]));
  const out = [
    `## Claude usage, last ${days} days`,
    '',
    '| Date | Model | Result | Turns | Time | Tokens in | Tokens out | Cost at API prices |',
    '|---|---|---|---|---|---|---|---|',
    ...shown.map((r) =>
      `| ${r.date} | ${r.model} | ${r.result} | ${num(r.turns)} | ${mins(r.ms)} | ${num(r.tokensIn)} | ${num(r.tokensOut)} | ${usd(r.cost)} |`),
    `| **Total: ${runs.length} ${runs.length === 1 ? 'run' : 'runs'}** | | | **${num(sum('turns'))}** | **${mins(sum('ms'))}** | **${num(sum('tokensIn'))}** | **${num(sum('tokensOut'))}** | **${usd(sum('cost'))}** |`,
    '',
  ];
  if (runs.length > shown.length) {
    out.push(`Only the latest ${shown.length} runs are listed; the total covers all ${runs.length}.`, '');
  }
  out.push(
    `Added by the pipeline from the run records in \`metrics/usage/\`, ${start} to ${end}. "Tokens in" includes cached tokens. The cost is Claude Code's own estimate at API prices: on a subscription it is not billed, it shows how much of the plan the week used.`,
  );
  return out.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(weekUsage(path.resolve(process.argv[2] || 'metrics/usage'), process.argv[3] || today()));
}
