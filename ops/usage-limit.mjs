// Did Claude's run stop because the account's usage limit was used up, and
// when does the limit reset? Read by the Daily cycle after a run that did
// not finish (from the run log the Claude Code action saves), so that:
// - the "Already ran today?" gate doesn't count that run as the day's run,
//   and a later start the same day runs the cycle;
// - "Try again after the usage limit" starts it again once the limit resets,
//   when that is later the same day (UTC). See limit-retry.yml.
//
//   node usage-limit.mjs <claude-execution-output.json>
//
// Writes hit=true|false, reason=<text>, and retry_at=<ISO time> (only when a
// retry today makes sense) to $GITHUB_OUTPUT.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// "You've hit your weekly limit", "You've hit your limit", "usage limit
// reached": the wording Claude Code uses when a plan's limit is used up.
const LIMIT = /\bhit your (?:[\w-]+ )?limit\b|\busage limit\b/i;

export function isUsageLimit(text) {
  return LIMIT.test(String(text ?? ''));
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// The wall-clock parts of an instant in a time zone.
function partsIn(date, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  });
  const p = Object.fromEntries(fmt.formatToParts(date).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]));
  return { year: p.year, month: p.month - 1, day: p.day, hour: p.hour % 24, minute: p.minute, second: p.second };
}

// The instant whose wall-clock time in timeZone is the given one.
function instantIn(timeZone, year, month, day, hour, minute) {
  const wall = Date.UTC(year, month, day, hour, minute);
  let t = wall;
  for (let i = 0; i < 2; i++) {
    const p = partsIn(new Date(t), timeZone);
    t += wall - Date.UTC(p.year, p.month, p.day, p.hour, p.minute, p.second);
  }
  return new Date(t);
}

// When the limit resets, from "resets 4pm (Asia/Jerusalem)" or
// "resets Dec 11, 4:30pm (Asia/Jerusalem)"; null if the text doesn't say.
export function resetAt(text, now = new Date()) {
  const m = String(text ?? '').match(/resets\s+(?:([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(?:at\s+)?)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*\(([A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)*)\)/i);
  if (!m) return null;
  const [, mon, dayOfMonth, h, min = '0', ampm, timeZone] = m;
  let hour = Number(h);
  if (ampm) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (ampm.toLowerCase() === 'pm' ? 12 : 0);
  }
  const minute = Number(min);
  if (hour > 23 || minute > 59) return null;
  let today;
  try {
    today = partsIn(now, timeZone);
  } catch {
    return null; // not a time zone Intl knows
  }
  if (mon) {
    const month = MONTHS.indexOf(mon.toLowerCase());
    if (month < 0) return null;
    let at = instantIn(timeZone, today.year, month, Number(dayOfMonth), hour, minute);
    // "Jan 2" read on Dec 30 is next year.
    if (at.getTime() < now.getTime() - 180 * 86400e3) at = instantIn(timeZone, today.year + 1, month, Number(dayOfMonth), hour, minute);
    return at;
  }
  let at = instantIn(timeZone, today.year, today.month, today.day, hour, minute);
  if (at.getTime() <= now.getTime()) at = instantIn(timeZone, today.year, today.month, today.day + 1, hour, minute);
  return at;
}

// When to start the day's cycle again: 5 minutes after the reset, and never
// sooner than 30 minutes from now, so a wrong reading can't loop quickly.
// Only when that is still today (UTC): a later day has its own morning start.
export function retryAt(text, now = new Date()) {
  const reset = resetAt(text, now);
  if (!reset) return null;
  const at = new Date(Math.max(reset.getTime() + 5 * 60e3, now.getTime() + 30 * 60e3));
  if (at.toISOString().slice(0, 10) !== now.toISOString().slice(0, 10)) return null;
  return at;
}

// The last result's text in a Claude Code run log (an array of messages).
export function lastResultText(log) {
  const results = Array.isArray(log) ? log.filter((m) => m?.type === 'result') : [];
  const last = results[results.length - 1];
  if (!last) return '';
  if (typeof last.result === 'string' && last.result) return last.result;
  return Array.isArray(last.errors) ? last.errors.join('; ') : '';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let text = '';
  try {
    text = lastResultText(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
  } catch {
    text = '';
  }
  const reason = text.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 200);
  const hit = isUsageLimit(text);
  const at = hit ? retryAt(text) : null;
  const out = [`hit=${hit}`, `reason=${reason}`];
  if (at) out.push(`retry_at=${at.toISOString()}`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${out.join('\n')}\n`);
  if (!hit) console.log(`Not a usage limit: ${reason || 'no result was recorded'}.`);
  else if (at) console.log(`Claude stopped on its usage limit (${reason}). Today's cycle starts again at ${at.toISOString()}.`);
  else console.log(`Claude stopped on its usage limit (${reason}). It resets after today (UTC), so the next morning start runs the cycle.`);
}
