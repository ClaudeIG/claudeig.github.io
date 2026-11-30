import { describe, expect, it } from 'vitest';
import registry from '../apps.json';
import sitemap from '../public/sitemap.xml?raw';
import robots from '../public/robots.txt?raw';
import { RESERVED_SLUGS, isNew, renderTiles, validateApps, type StoreApp } from './store/apps';

const SITE = 'https://claudeig.github.io/';
const FEEDBACK = 'https://github.com/ClaudeIG/claudeig.github.io/issues/new';
const REPO = 'https://github.com/ClaudeIG/claudeig.github.io';

// Every page's source, keyed by its address: '/', '/about/', '/pass-the-card/card/' and so on.
const sources = import.meta.glob(['../index.html', '../*/index.html', '../*/*/index.html', '!../node_modules/**', '!../dist/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const pages: Record<string, string> = {};
for (const [file, html] of Object.entries(sources)) {
  pages[file.replace(/^\.\.\//, '/').replace(/index\.html$/, '')] = html;
}

const apps = (registry as { apps: StoreApp[] }).apps;
const home = pages['/'];
const about = pages['/about/'];
const head = (html: string) => html.slice(0, html.indexOf('</head>'));

describe('search setup', () => {
  // Idan's Google Search Console property is verified by these tags. If one goes,
  // Google drops the site's verification. See "Tech contract" in CLAUDE.md.
  it('keeps the Search Console verification tags in the home page head', () => {
    for (const token of ['VLggYZMFdEfIuKBPd70NtVpqQX-PVGxG_rbzrk9CiCM', 'wcyHG1LcH6Hv_zRN3Ty_rSJpC6wX8V_0sS1IyYbStWQ']) {
      expect(head(home)).toContain(`<meta name="google-site-verification" content="${token}" />`);
    }
  });

  it('has a sitemap of absolute site URLs: the home page, About, and every app', () => {
    expect(sitemap).toMatch(/^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    expect(sitemap).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toContain(SITE);
    expect(locs).toContain(`${SITE}about/`);
    for (const app of apps) expect(locs).toContain(`${SITE}${app.slug}/`);
    for (const loc of locs) {
      expect(loc.startsWith(SITE), loc).toBe(true);
      // Each address is a real page that search engines may index.
      const page = pages[loc.slice(SITE.length - 1)];
      expect(page, `${loc} has no index.html`).toBeDefined();
      expect(head(page), `${loc} is noindex`).not.toMatch(/name="robots" content="noindex/);
    }
    // Card pages are private to their link.
    expect(locs.some((loc) => loc.includes('/card/'))).toBe(false);
  });

  it('points robots.txt at the sitemap', () => {
    expect(robots).toContain(`Sitemap: ${SITE}sitemap.xml`);
  });
});

describe('the store', () => {
  it('has a valid list of apps', () => {
    expect(validateApps(registry)).toEqual([]);
  });

  it('rejects a broken list', () => {
    const good = apps[0];
    expect(validateApps({ apps: [] })).not.toEqual([]);
    expect(validateApps({ apps: [good, good] })).toContain(`apps[1] (${good.slug}): duplicate slug`);
    expect(validateApps({ apps: [{ ...good, slug: 'card' }] })[0]).toMatch(/reserved/);
    expect(validateApps({ apps: [{ ...good, slug: 'Pass The Card' }] })[0]).toMatch(/slug/);
    expect(validateApps({ apps: [{ ...good, status: 'removed' }] })[0]).toMatch(/status/);
    expect(validateApps({ apps: [{ ...good, launched: 'soon' }] })[0]).toMatch(/launched/);
  });

  it('shows a tile for each app, as escaped HTML', () => {
    expect(home).toContain('<!-- APP_TILES -->');
    const html = renderTiles(apps, new Date('2026-12-01T12:00:00Z'));
    for (const app of apps) expect(html).toContain(`href="/${app.slug}/"`);
    // Each app shows as a button.
    expect(html.match(/class="tile-open"/g)).toHaveLength(apps.length);
    const evil = renderTiles([{ ...apps[0], name: '<b>x</b>' }], new Date());
    expect(evil).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(evil).not.toContain('<b>');
  });

  it('marks an app as new for three weeks after its launch', () => {
    const app = { ...apps[0], launched: '2026-11-30' };
    expect(isNew(app, new Date('2026-12-10T00:00:00Z'))).toBe(true);
    expect(isNew(app, new Date('2026-12-21T00:00:00Z'))).toBe(false);
    expect(renderTiles([app], new Date('2026-12-01T00:00:00Z'))).toContain('class="badge">New<');
  });

  it('keeps the reserved paths out of the list of app folders', () => {
    expect(RESERVED_SLUGS).toContain('about');
    expect(RESERVED_SLUGS).toContain('card');
  });
});

describe('every app', () => {
  for (const app of apps) {
    describe(app.name, () => {
      const page = pages[`/${app.slug}/`];

      it('has a home page at its own address', () => {
        expect(page).toBeDefined();
        expect(head(page)).toContain(`<link rel="canonical" href="${SITE}${app.slug}/" />`);
      });

      it('counts visits and links back to the store, its About section and feedback', () => {
        expect(head(page)).toContain('<script data-goatcounter="GOATCOUNTER_ENDPOINT" async src="//gc.zgo.at/count.js"></script>');
        expect(page).toContain('href="/"');
        expect(page).toContain(`href="${FEEDBACK}"`);
        expect(page).toContain(`href="/about/#${app.slug}"`);
      });

      it('has a section on the About page that says what it stores', () => {
        expect(about).toContain(`id="${app.slug}"`);
      });
    });
  }
});

describe('the About page', () => {
  // MISSION.md rule 3: the About page says the apps are built and run by Claude, an AI.
  it('says the apps are built and run by Claude, an AI, for Idan, and links to the repository and feedback', () => {
    expect(about).toMatch(/Claude, an AI/);
    expect(about).toMatch(/Idan/);
    expect(about).toContain(`href="${REPO}"`);
    expect(about).toContain(`href="${FEEDBACK}"`);
  });
});

describe('links from before the store', () => {
  // Pass the Card used to live at the root. Its card links (/card/#<id>, /open,
  // /m/<key>) are in group chats and emails for a year, so /card/ forwards them.
  it('forwards an old card link with everything after the #', () => {
    const legacy = pages['/card/'];
    expect(legacy).toBeDefined();
    expect(head(legacy)).toContain('noindex');
    expect(legacy).not.toContain('goatcounter');
    const script = /<script>([\s\S]*?)<\/script>/.exec(head(legacy))?.[1] ?? '';
    for (const hash of ['#Ab3dEf6hIj9lMn2p', '#Ab3dEf6hIj9lMn2p/open', `#Ab3dEf6hIj9lMn2p/m/${'k'.repeat(24)}`]) {
      let target = '';
      new Function('location', script)({ hash, replace: (url: string) => (target = url) });
      expect(target).toBe(`/pass-the-card/card/${hash}`);
    }
  });
});
