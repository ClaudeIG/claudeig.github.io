// Runs right after the analytics snapshot, from the trusted copy of ops/. It
// only reads JSON (app/apps.json and the GoatCounter results); it never runs
// code from app/. Writes metrics/latest/apps-7d.json (and a copy in today's
// metrics/history/ folder) so the daily run sees every app's numbers at once:
//
//   site.wau                visitors who did any app's core action (`core-action`)
//   apps[].wau              visitors who did that app's core action (`core-action/<slug>`)
//   apps[].visitors         page visitors on the app's own pages (/<slug>/...)
//   apps[].events           that app's other events, by name
//   unassigned_events       events no app claims (for example older event names)
//
// Usage: node ops/apps-summary.mjs [repo root]
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || '.');
const latest = path.join(root, 'metrics/latest');

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

/** Unique visitors of one row in a GoatCounter `stats/hits` result. */
function visitors(hit) {
  for (const key of ['count', 'count_unique', 'visitors']) {
    if (Number.isFinite(hit?.[key])) return hit[key];
  }
  return 0;
}

export function summarize(registry, hitsResult, status, today) {
  const apps = Array.isArray(registry?.apps) ? registry.apps.filter((a) => a && typeof a.slug === 'string') : [];
  const hits = Array.isArray(hitsResult?.hits) ? hitsResult.hits : [];
  const rows = apps.map((a) => ({
    slug: a.slug,
    name: a.name ?? a.slug,
    status: a.status ?? 'active',
    launched: a.launched ?? null,
    wau: 0,
    visitors: 0,
    events: {},
  }));
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  // Event names an app sends without its `<slug>/` prefix (Pass the Card's predate the store).
  const owner = new Map();
  for (const a of apps) for (const e of Array.isArray(a.events) ? a.events : []) owner.set(String(e), a.slug);
  const site = { wau: 0, store_visitors: 0, about_visitors: 0 };
  const unassigned = {};

  for (const hit of hits) {
    // Event names have no leading slash; tolerate one anyway.
    const p = hit?.event ? String(hit?.path ?? '').replace(/^\/+/, '') : String(hit?.path ?? '');
    const n = visitors(hit);
    if (hit?.event) {
      if (p === 'core-action') {
        site.wau += n;
        continue;
      }
      const core = /^core-action\/(.+)$/.exec(p);
      if (core && bySlug.has(core[1])) {
        bySlug.get(core[1]).wau += n;
        continue;
      }
      const prefixed = /^([a-z0-9-]+)\/(.+)$/.exec(p);
      if (prefixed && bySlug.has(prefixed[1])) {
        bySlug.get(prefixed[1]).events[prefixed[2]] = (bySlug.get(prefixed[1]).events[prefixed[2]] ?? 0) + n;
        continue;
      }
      if (owner.has(p)) {
        const row = bySlug.get(owner.get(p));
        row.events[p] = (row.events[p] ?? 0) + n;
        continue;
      }
      unassigned[p] = (unassigned[p] ?? 0) + n;
      continue;
    }
    if (p === '/' || p === '') site.store_visitors += n;
    else if (p.startsWith('/about')) site.about_visitors += n;
    const slug = p.split('/')[1];
    if (bySlug.has(slug)) bySlug.get(slug).visitors += n;
  }

  return {
    date: today,
    period: 'last 7 days',
    analytics: status?.status ?? 'unknown',
    note: 'Visitor numbers are summed per page, so one person who opened two pages of an app counts twice in "visitors". "wau" is exact: unique visitors of that core-action event.',
    site,
    apps: rows,
    unassigned_events: unassigned,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const today = new Date().toISOString().slice(0, 10);
  const registry = readJson(path.join(root, 'app/apps.json'), { apps: [] });
  const hits = readJson(path.join(latest, 'hits-7d.json'), { hits: [] });
  const status = readJson(path.join(latest, 'status.json'), {});
  const summary = summarize(registry, hits, status, today);
  fs.mkdirSync(latest, { recursive: true });
  const text = `${JSON.stringify(summary, null, 2)}\n`;
  fs.writeFileSync(path.join(latest, 'apps-7d.json'), text);
  const history = path.join(root, 'metrics/history', today);
  if (fs.existsSync(history)) fs.writeFileSync(path.join(history, 'apps-7d.json'), text);
  console.log(`Per-app summary: site WAU ${summary.site.wau}; ${summary.apps.map((a) => `${a.slug} ${a.wau}`).join(', ') || 'no apps'}.`);
}
