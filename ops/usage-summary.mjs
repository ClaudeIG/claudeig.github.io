#!/usr/bin/env node
// Prints a usage report for the run as Markdown: one column per attempt
// (the first attempt and, if it ran, the fallback), plus a total.
//
// It reads the run logs that the Claude Code action saves. Environment:
//   LOG_1, LOG_2          paths of the run logs of the two attempts
//   FLAGS_1, FLAGS_2      the model and effort flags each attempt ran with
//   OUTCOME_1, OUTCOME_2  success | failure | skipped | cancelled | ''
//   USAGE_RECORD          optional: also save the numbers as JSON at this path
//                         (the weekly report adds these records up)
//   USAGE_DATE            the run's date for that record (YYYY-MM-DD)
//
// Token counts and cost come from the last result's `modelUsage`, which
// covers every model call of the run. They are Claude Code's own estimates.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const env = process.env;
const num = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString("en-US") : "–");
const usd = (n) => (Number.isFinite(n) ? `$${n.toFixed(2)}` : "–");
const mins = (ms) => (Number.isFinite(ms) ? `${(ms / 60000).toFixed(1)} min` : "–");
const clean = (s, max = 160) => {
  const t = String(s ?? "")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/[|<>`[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

function describeFlags(flags) {
  const parts = String(flags ?? "").trim().split(/\s+/);
  const value = (name) => {
    const i = parts.indexOf(name);
    return i >= 0 && parts[i + 1] ? parts[i + 1] : "";
  };
  const model = clean(value("--model"), 60);
  const effort = clean(value("--effort"), 10);
  return { model, effort, text: `${model || "default model"}, ${effort || "default"} effort` };
}

function readLog(path) {
  if (!path) return null;
  try {
    const data = JSON.parse(readFileSync(path, "utf8"));
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

function attempt(label, logPath, flags, outcome) {
  const settings = describeFlags(flags);
  const a = {
    label,
    model: settings.model,
    effort: settings.effort,
    settings: settings.text,
    finished: outcome === "success",
    outcome: "",
    turns: NaN,
    ms: NaN,
    input: NaN,
    cacheRead: NaN,
    cacheWrite: NaN,
    output: NaN,
    searches: NaN,
    cost: NaN,
    models: {},
    partial: false,
  };
  const log = readLog(logPath);
  const result = log ? log.filter((m) => m && m.type === "result").pop() : null;

  if (result) {
    a.turns = Number(result.num_turns);
    a.ms = Number(result.duration_ms);
    a.cost = Number(result.total_cost_usd);
    const perModel = result.modelUsage && typeof result.modelUsage === "object" ? result.modelUsage : {};
    const names = Object.keys(perModel);
    if (names.length) {
      a.input = a.cacheRead = a.cacheWrite = a.output = a.searches = 0;
      for (const name of names) {
        const u = perModel[name] ?? {};
        a.input += Number(u.inputTokens) || 0;
        a.cacheRead += Number(u.cacheReadInputTokens) || 0;
        a.cacheWrite += Number(u.cacheCreationInputTokens) || 0;
        a.output += Number(u.outputTokens) || 0;
        a.searches += Number(u.webSearchRequests) || 0;
        a.models[clean(name, 60)] = Number(u.costUSD) || 0;
      }
    } else if (result.usage) {
      // Older format: the main loop's usage only.
      const u = result.usage;
      a.input = Number(u.input_tokens) || 0;
      a.cacheRead = Number(u.cache_read_input_tokens) || 0;
      a.cacheWrite = Number(u.cache_creation_input_tokens) || 0;
      a.output = Number(u.output_tokens) || 0;
      a.searches = Number(u.server_tool_use?.web_search_requests) || 0;
    }
  } else if (log) {
    // The run ended without a final result: add up what its messages report.
    const seen = new Set();
    a.input = a.cacheRead = a.cacheWrite = a.output = 0;
    for (const m of log) {
      const msg = m && m.type === "assistant" ? m.message : null;
      if (!msg || !msg.usage || seen.has(msg.id)) continue;
      seen.add(msg.id);
      a.input += Number(msg.usage.input_tokens) || 0;
      a.cacheRead += Number(msg.usage.cache_read_input_tokens) || 0;
      a.cacheWrite += Number(msg.usage.cache_creation_input_tokens) || 0;
      a.output += Number(msg.usage.output_tokens) || 0;
    }
    a.turns = seen.size;
    a.partial = true;
  }

  // `status` is the short, fixed form of the outcome that the weekly table uses.
  if (outcome === "success") {
    a.status = "finished";
    a.outcome = "Finished";
  } else if (result && result.subtype === "error_max_turns") {
    a.status = "turn_cap";
    a.outcome = "Stopped at the turn cap";
  } else if (result && result.subtype === "error_max_budget_usd") {
    a.status = "budget_cap";
    a.outcome = "Stopped at the budget cap";
  } else if (result) {
    const why = clean(result.result || (Array.isArray(result.errors) ? result.errors.join("; ") : "") || result.subtype);
    a.status = "error";
    a.outcome = `Stopped: ${why || "unknown reason"}`;
  } else if (log) {
    a.status = "no_result";
    a.outcome = "Stopped before it reported totals (the numbers below are partial)";
  } else {
    a.status = "no_log";
    a.outcome = "Stopped with no usage recorded (it timed out or failed before reporting)";
  }
  return a;
}

const ran = (o) => o === "success" || o === "failure";
const attempts = [];
if (ran(env.OUTCOME_1)) attempts.push(attempt("First attempt", env.LOG_1, env.FLAGS_1, env.OUTCOME_1));
if (ran(env.OUTCOME_2)) attempts.push(attempt("Fallback attempt", env.LOG_2, env.FLAGS_2, env.OUTCOME_2));

const out = ["### Claude usage for this run", ""];
if (!attempts.length) {
  out.push("Claude did not run in this job.");
  console.log(out.join("\n"));
  process.exit(0);
}
if (attempts.length === 1) attempts[0].label = "This run";

const sum = (key) => {
  const values = attempts.map((a) => a[key]).filter(Number.isFinite);
  return values.length ? values.reduce((x, y) => x + y, 0) : NaN;
};

if (env.USAGE_RECORD) {
  const n = (v) => (Number.isFinite(v) ? v : null);
  const numbers = (get) => ({
    turns: n(get("turns")),
    ms: n(get("ms")),
    input: n(get("input")),
    cache_read: n(get("cacheRead")),
    cache_write: n(get("cacheWrite")),
    output: n(get("output")),
    web_searches: n(get("searches")),
    cost_usd: n(get("cost")),
  });
  const record = {
    date: /^\d{4}-\d{2}-\d{2}$/.test(env.USAGE_DATE ?? "") ? env.USAGE_DATE : new Date().toISOString().slice(0, 10),
    run_id: clean(env.GITHUB_RUN_ID, 30),
    run_attempt: clean(env.GITHUB_RUN_ATTEMPT, 5),
    event: clean(env.GITHUB_EVENT_NAME, 30),
    attempts: attempts.map((a) => ({
      model: a.model,
      effort: a.effort,
      finished: a.finished,
      status: a.status,
      outcome: a.outcome,
      partial: a.partial,
      ...numbers((key) => a[key]),
      models: a.models,
    })),
    total: numbers(sum),
  };
  try {
    mkdirSync(dirname(env.USAGE_RECORD), { recursive: true });
    writeFileSync(env.USAGE_RECORD, `${JSON.stringify(record, null, 2)}\n`);
  } catch (e) {
    console.error(`Could not save the usage record: ${e.message}`);
  }
}
const withTotal = attempts.length > 1;
const row = (name, key, fmt) =>
  `| ${name} | ${attempts.map((a) => fmt(a[key])).join(" | ")} |${withTotal ? ` ${fmt(sum(key))} |` : ""}`;
const text = (name, key) => `| ${name} | ${attempts.map((a) => a[key]).join(" | ")} |${withTotal ? " |" : ""}`;

out.push(`| | ${attempts.map((a) => a.label).join(" | ")} |${withTotal ? " Total |" : ""}`);
out.push(`|---|${attempts.map(() => "---").join("|")}|${withTotal ? "---|" : ""}`);
out.push(text("Model and effort", "settings"));
out.push(text("Outcome", "outcome"));
out.push(row("Turns", "turns", num));
out.push(row("Time", "ms", mins));
out.push(row("Input tokens", "input", num));
out.push(row("Cached input tokens read", "cacheRead", num));
out.push(row("Cache tokens written", "cacheWrite", num));
out.push(row("Output tokens", "output", num));
out.push(row("Web searches", "searches", num));
out.push(row("Cost at API prices", "cost", usd));

const models = {};
for (const a of attempts) for (const [name, cost] of Object.entries(a.models)) models[name] = (models[name] ?? 0) + cost;
const names = Object.keys(models).sort((x, y) => models[y] - models[x]);
if (names.length) {
  out.push("", `Models used: ${names.map((n) => `${n} (${usd(models[n])})`).join(", ")}.`);
}
out.push(
  "",
  "These are Claude Code's own estimates. The cost is what the run would cost at API prices: on a subscription it is not billed, it shows how much of the plan's limits the run used.",
);
console.log(out.join("\n"));
