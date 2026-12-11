// Tests for spotting a run that stopped on Claude's usage limit.
//   node --test ops/*.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { isUsageLimit, lastResultText, resetAt, retryAt } from './usage-limit.mjs';

const WEEKLY = "You've hit your weekly limit · resets 4pm (Asia/Jerusalem) ";
const DATED = "You've hit your weekly limit · resets Dec 11, 4pm (Asia/Jerusalem) ";

test('the usage limit is told apart from other ways a run stops', () => {
  assert.ok(isUsageLimit(WEEKLY));
  assert.ok(isUsageLimit(DATED));
  assert.ok(isUsageLimit("You've hit your limit · resets 2:30am (Europe/London)"));
  assert.ok(isUsageLimit('Claude usage limit reached.'));
  assert.ok(!isUsageLimit('the run reached its cap (error_max_turns)'));
  assert.ok(!isUsageLimit('API Error: 529 Overloaded'));
  assert.ok(!isUsageLimit(''));
});

test('the reset time is read in its own time zone', () => {
  // 2026-12-11 02:55 UTC is 04:55 in Israel (UTC+2): 4pm there is 14:00 UTC.
  assert.equal(resetAt(WEEKLY, new Date('2026-12-11T02:55:00Z')).toISOString(), '2026-12-11T14:00:00.000Z');
  // Past 4pm there, it means tomorrow.
  assert.equal(resetAt(WEEKLY, new Date('2026-12-11T15:00:00Z')).toISOString(), '2026-12-12T14:00:00.000Z');
  assert.equal(resetAt(DATED, new Date('2026-12-10T00:23:00Z')).toISOString(), '2026-12-11T14:00:00.000Z');
  assert.equal(resetAt('resets 4:30pm (Asia/Jerusalem)', new Date('2026-12-11T02:55:00Z')).toISOString(), '2026-12-11T14:30:00.000Z');
  assert.equal(resetAt('resets 12am (UTC)', new Date('2026-12-11T02:55:00Z')).toISOString(), '2026-12-12T00:00:00.000Z');
  // Summer time: Israel is UTC+3 in July.
  assert.equal(resetAt('resets 4pm (Asia/Jerusalem)', new Date('2026-07-10T02:00:00Z')).toISOString(), '2026-07-10T13:00:00.000Z');
  // A date early next year, read in December.
  assert.equal(resetAt('resets Jan 2, 9am (UTC)', new Date('2026-12-30T10:00:00Z')).toISOString(), '2027-01-02T09:00:00.000Z');
  assert.equal(resetAt("You've hit your limit", new Date()), null);
  assert.equal(resetAt('resets 4pm (Not/AZone)', new Date()), null);
  assert.equal(resetAt('resets 13pm (UTC)', new Date()), null);
});

test('a retry is planned only when the limit resets later the same day (UTC)', () => {
  // 2026-12-11: hit at 02:55 UTC, resets 14:00 UTC → try again at 14:05.
  assert.equal(retryAt(WEEKLY, new Date('2026-12-11T02:55:00Z')).toISOString(), '2026-12-11T14:05:00.000Z');
  // 2026-12-10: hit at 00:23 UTC, resets the next day → no retry today.
  assert.equal(retryAt(DATED, new Date('2026-12-10T00:23:00Z')), null);
  // Resets in a few minutes: still at least 30 minutes away, so it can't loop.
  assert.equal(retryAt('resets 3pm (UTC)', new Date('2026-12-11T14:58:00Z')).toISOString(), '2026-12-11T15:28:00.000Z');
  // The 30 minutes would cross midnight UTC: no retry.
  assert.equal(retryAt('resets 11:50pm (UTC)', new Date('2026-12-11T23:45:00Z')), null);
  assert.equal(retryAt("You've hit your limit", new Date('2026-12-11T02:55:00Z')), null);
});

test("the last result's text is read from the run log", () => {
  assert.equal(lastResultText([{ type: 'system' }, { type: 'result', result: 'first' }, { type: 'result', result: WEEKLY }]), WEEKLY);
  assert.equal(lastResultText([{ type: 'result', errors: ['a', 'b'] }]), 'a; b');
  assert.equal(lastResultText([]), '');
  assert.equal(lastResultText(null), '');
});

test('the script writes what the workflow reads', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'usage-limit-'));
  const script = fileURLToPath(new URL('./usage-limit.mjs', import.meta.url));
  const run = (log) => {
    const logFile = path.join(dir, 'log.json');
    const out = path.join(dir, `out-${Math.random()}`);
    fs.writeFileSync(logFile, JSON.stringify(log));
    execFileSync(process.execPath, [script, logFile], { env: { ...process.env, GITHUB_OUTPUT: out }, stdio: 'pipe' });
    return Object.fromEntries(fs.readFileSync(out, 'utf8').trim().split('\n').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  };
  const limited = run([{ type: 'result', is_error: true, result: DATED }]);
  assert.equal(limited.hit, 'true');
  assert.match(limited.reason, /weekly limit/);
  const other = run([{ type: 'result', subtype: 'error_max_turns', result: '' }]);
  assert.equal(other.hit, 'false');
  assert.equal(other.retry_at, undefined);
  assert.equal(run('not a log').hit, 'false');
});
