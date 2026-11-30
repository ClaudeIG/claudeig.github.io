// The store's list of apps lives in app/apps.json. This module checks it and
// renders the home page's tiles from it at build time (see vite.config.ts), so
// the grid is plain HTML that search engines and slow phones see at once.
// No DOM access here: it runs in Node during the build and in the tests.

export type AppStatus = 'active' | 'maintained';

export interface StoreApp {
  /** Folder name and address: the app lives in app/<slug>/ and at /<slug>/. */
  slug: string;
  name: string;
  /** One emoji, shown on the tile. */
  icon: string;
  /** A few words, shown under the name. */
  tagline: string;
  /** One or two sentences: what a visitor gets from it. Not shown on the tile (the tagline is). */
  description: string;
  /** active: Claude works on it. maintained: kept live and fixed, no new work. Apps are never removed. */
  status: AppStatus;
  /** First public launch, YYYY-MM-DD. Its day-30 review is due 30 days later. */
  launched: string;
  /** What counts as this app's core action (its `core-action/<slug>` event). */
  core_action: string;
  /**
   * Optional: event names this app sends without the `<slug>/` prefix, so the
   * pipeline's per-app summary can file them under it. Only Pass the Card needs
   * this (its names predate the store); new apps name events `<slug>/<event>`.
   */
  events?: string[];
}

/** Top-level paths that already mean something on the site. */
export const RESERVED_SLUGS = ['about', 'card', 'src', 'assets', 'public', 'scripts', 'dist', 'node_modules'];

/** An app counts as new on the home page for this many days after its launch. */
export const NEW_FOR_DAYS = 21;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TEXT_LIMITS: Record<string, number> = { name: 40, tagline: 60, description: 200, core_action: 300 };

/** Every problem with the list, in plain words. An empty array means it is fine. */
export function validateApps(data: unknown): string[] {
  const problems: string[] = [];
  const apps = (data as { apps?: unknown } | null)?.apps;
  if (!Array.isArray(apps) || apps.length === 0) return ['apps.json needs a non-empty "apps" list'];
  const seen = new Set<string>();
  apps.forEach((raw, i) => {
    const a = (raw ?? {}) as Record<string, unknown>;
    const where = `apps[${i}]${typeof a.slug === 'string' ? ` (${a.slug})` : ''}`;
    if (typeof a.slug !== 'string' || !SLUG.test(a.slug) || a.slug.length > 40) {
      problems.push(`${where}: slug must be lower-case words joined by hyphens`);
    } else {
      if (RESERVED_SLUGS.includes(a.slug)) problems.push(`${where}: "${a.slug}" is a reserved path`);
      if (seen.has(a.slug)) problems.push(`${where}: duplicate slug`);
      seen.add(a.slug);
    }
    for (const field of ['name', 'icon', 'tagline', 'description', 'core_action']) {
      const v = a[field];
      if (typeof v !== 'string' || !v.trim()) problems.push(`${where}: ${field} is missing`);
      else if (TEXT_LIMITS[field] && [...v].length > TEXT_LIMITS[field]) {
        problems.push(`${where}: ${field} is longer than ${TEXT_LIMITS[field]} characters`);
      }
    }
    if (a.events !== undefined && (!Array.isArray(a.events) || a.events.some((e) => typeof e !== 'string' || !e))) {
      problems.push(`${where}: events must be a list of event names`);
    }
    if (a.status !== 'active' && a.status !== 'maintained') problems.push(`${where}: status must be "active" or "maintained"`);
    if (typeof a.launched !== 'string' || !DATE.test(a.launched) || Number.isNaN(Date.parse(a.launched))) {
      problems.push(`${where}: launched must be a date like 2026-11-30`);
    }
  });
  return problems;
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

export function isNew(app: StoreApp, today: Date): boolean {
  const age = (today.getTime() - Date.parse(`${app.launched}T00:00:00Z`)) / 86_400_000;
  return age >= 0 && age < NEW_FOR_DAYS;
}

/** The home page's tiles, in the order of apps.json. */
export function renderTiles(apps: StoreApp[], today: Date): string {
  return apps
    .map((app) => {
      const badge = isNew(app, today) ? ' <span class="badge">New</span>' : '';
      return `<li>
          <a class="tile" href="/${app.slug}/">
            <span class="tile-icon" aria-hidden="true">${escapeHtml(app.icon)}</span>
            <span class="tile-text">
              <span class="tile-name">${escapeHtml(app.name)}${badge}</span>
              <span class="tile-tagline">${escapeHtml(app.tagline)}</span>
            </span>
            <span class="tile-open" aria-hidden="true">Open</span>
          </a>
        </li>`;
    })
    .join('\n        ');
}
