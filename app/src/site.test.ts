import { existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import registry from '../apps.json';
import sitemap from '../public/sitemap.xml?raw';
import robots from '../public/robots.txt?raw';
import { RESERVED_SLUGS, isNew, validateApps, type StoreApp } from './store/apps';
import { pageModule, prerender } from './ui/prerender';
import { OCCASION_PAGES } from '../pass-the-card/src/occasions';

const SITE = 'https://idangibauto.github.io/';
const FEEDBACK = 'https://github.com/IdanGibAuto/idangibauto.github.io/issues/new';
const REPO = 'https://github.com/IdanGibAuto/idangibauto.github.io';

// Every page's source, keyed by its address: '/', '/about/', '/pass-the-card/card/' and so on.
const sources = import.meta.glob(
  ['../index.html', '../404.html', '../**/index.html', '!../node_modules/**', '!../dist/**', '!../public/**'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;
// The React components the pages name (data-page), so each page can be rendered the way the build does it.
const modules = import.meta.glob(['/src/**/*.tsx', '/*/src/**/*.tsx', '!/node_modules/**']) as Record<
  string,
  () => Promise<Record<string, unknown>>
>;
const load = (src: string) => {
  const module = modules[src];
  if (!module) throw new Error(`${src} does not exist`);
  return module();
};

// `sources` is what is in the repository; `pages` is what visitors get.
const pages: Record<string, string> = {};
for (const [file, html] of Object.entries(sources)) {
  pages[file.replace(/^\.\.\//, '/').replace(/index\.html$/, '')] = await prerender(html, load);
}

const apps = (registry as { apps: StoreApp[] }).apps;
// The addresses in app/public/sitemap.xml, which Google Search Console reads
// as https://idangibauto.github.io/sitemap.xml.
const sitemapLocs = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
const home = pages['/'];
const about = pages['/about/'];
const head = (html: string) => html.slice(0, html.indexOf('</head>'));
const body = (html: string) => html.slice(html.indexOf('</head>'));
/** A page's visible words, without tags and with characters such as ' decoded. */
const text = (html: string) =>
  body(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

describe('the pages', () => {
  it('are React components rendered to HTML when the site is built', () => {
    for (const [address, html] of Object.entries(pages)) {
      if (address === '/card/') continue; // Only forwards old links.
      expect(pageModule(sources[address === '/404.html' ? '../404.html' : `..${address}index.html`]), address).not.toBeNull();
      expect(body(html), address).toContain('<main id="main"');
      expect(html, address).not.toContain('data-page=');
    }
  });

  it('use the design system: one stylesheet, the shared header and footer', () => {
    for (const [address, html] of Object.entries(pages)) {
      if (address === '/card/') continue;
      expect(head(html), address).toContain('<link rel="stylesheet" href="/src/ui/theme.css" />');
      expect(body(html), address).toContain('<header');
      expect(body(html), address).toContain('<footer');
      expect(body(html), address).toContain('href="/"');
    }
  });

  it('send JavaScript only where a page asks for it', () => {
    expect(home).not.toContain('<script type="module"');
    expect(about).not.toContain('<script type="module"');
    expect(pages['/pass-the-card/']).toContain('hydrate(Page)');
  });

  it('keep text that looks like a replacement pattern as it is', async () => {
    const html = await prerender('<head></head><div id="root" data-page="/x.tsx"></div>', async () => ({
      default: () => "$& costs $1, or $'",
    }));
    expect(html).toContain("$&amp; costs $1, or $&#x27;");
  });

  it('show a not-found page that leads back to the store', () => {
    const page = pages['/404.html'];
    expect(head(page)).toMatch(/name="robots" content="noindex/);
    expect(page).toContain('Nothing at this address');
  });
});

describe('search setup', () => {
  // Idan's Google Search Console property is verified by this tag. If it goes,
  // Google drops the site's verification. See "Tech contract" in CLAUDE.md.
  it('keeps the Search Console verification tag in the home page head', () => {
    expect(head(home)).toContain(
      '<meta name="google-site-verification" content="VLggYZMFdEfIuKBPd70NtVpqQX-PVGxG_rbzrk9CiCM" />',
    );
  });

  // Idan removed this token (his old idangibly.dev Google account) from the
  // property on 2026-12-02. If it came back, that account could regain access.
  it('does not bring back the retired Search Console token', () => {
    expect(home).not.toContain('wcyHG1LcH6Hv_zRN3Ty_rSJpC6wX8V_0sS1IyYbStWQ');
  });

  it('points robots.txt at the sitemap and blocks nothing it lists', () => {
    expect(robots).toContain(`Sitemap: ${SITE}sitemap.xml`);
    const blocked = [...robots.matchAll(/^Disallow:\s*(\S+)/gim)].map((m) => m[1]);
    for (const loc of sitemapLocs) {
      const path = loc.slice(SITE.length - 1);
      expect(blocked.filter((rule) => path.startsWith(rule)), `robots.txt blocks ${loc}`).toEqual([]);
    }
  });
});

// If the sitemap isn't strict sitemap XML, Search Console reports "Sitemap could
// not be read" and finds no pages through it; if it misses a page, Google may
// never find that page.
describe('the sitemap', () => {
  it('is plain sitemap XML that Google can read', () => {
    // The whole file: the XML declaration, one <urlset>, and <url> entries with
    // a <loc> and an optional <lastmod> date. Nothing else, so it is always
    // well-formed. No byte-order mark, no comments, no characters that XML
    // would need escaped (& < > " ') in an address.
    const shape =
      /^<\?xml version="1\.0" encoding="UTF-8"\?>\s*<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">(\s*<url>\s*<loc>[^\s<>&"']+<\/loc>\s*(<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>\s*)?<\/url>)+\s*<\/urlset>\s*$/;
    expect(shape.test(sitemap), 'app/public/sitemap.xml must hold only <url><loc>…</loc></url> entries').toBe(true);
    expect(sitemapLocs.length).toBeGreaterThan(0);
    expect(sitemapLocs.length).toBeLessThanOrEqual(50000);
    expect(new Set(sitemapLocs).size, 'an address is listed twice').toBe(sitemapLocs.length);
  });

  it('lists only real pages, each by its own canonical address', () => {
    for (const loc of sitemapLocs) {
      expect(loc.startsWith(SITE), `${loc} is not on ${SITE}`).toBe(true);
      expect(loc.endsWith('/'), `${loc} must end in / (the address GitHub Pages serves without a redirect)`).toBe(true);
      const page = pages[loc.slice(SITE.length - 1)];
      expect(page, `${loc} has no index.html`).toBeDefined();
      expect(head(page), `${loc} is noindex`).not.toMatch(/name="robots" content="noindex/);
      expect(head(page), `${loc} must name itself as canonical`).toContain(`<link rel="canonical" href="${loc}" />`);
    }
  });

  it('lists every page search engines may index: the home page, About, every app and its pages', () => {
    expect(sitemapLocs).toContain(SITE);
    expect(sitemapLocs).toContain(`${SITE}about/`);
    for (const app of apps) expect(sitemapLocs).toContain(`${SITE}${app.slug}/`);
    for (const [address, html] of Object.entries(pages)) {
      if (/name="robots" content="noindex/.test(head(html))) continue;
      expect(sitemapLocs, `${address} is missing from app/public/sitemap.xml (or give it a noindex tag)`).toContain(
        `${SITE}${address.slice(1)}`,
      );
    }
  });

  it('keeps private card links out', () => {
    expect(sitemapLocs.some((loc) => loc.includes('/card/'))).toBe(false);
    expect(sitemap).not.toContain('#');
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
    expect(validateApps({ apps: [{ ...good, requested_by_idan: 'yes' }] })[0]).toMatch(/requested_by_idan/);
    expect(validateApps({ apps: [{ ...good, requested_by_idan: true }] })).toEqual([]);
    expect(validateApps({ apps: [{ ...good, itchio: 'no' }] })[0]).toMatch(/itchio/);
    expect(validateApps({ apps: [{ ...good, itchio: false }] })).toEqual([]);
  });

  it('shows a tile for each app on the home page', () => {
    for (const app of apps) {
      expect(home).toContain(`href="/${app.slug}/"`);
      expect(text(home)).toContain(app.name);
      expect(text(home)).toContain(app.tagline);
    }
    // Each app shows as a button.
    expect(home.match(/class="app-open /g)).toHaveLength(apps.length);
  });

  // Idan's choice (CLAUDE.md, "Sponsor link"): a plain link, so the page loads nothing from GitHub.
  it('links to the GitHub Sponsors page without loading anything from GitHub', () => {
    expect(body(home)).toContain('href="https://github.com/sponsors/IdanGib"');
    expect(text(home)).toContain('Sponsor');
    expect(home).not.toMatch(/<iframe|github\.com\/sponsors\/[^"]*\/(button|card)/);
  });

  it('marks an app as new for three weeks after its launch', () => {
    const app = { ...apps[0], launched: '2026-11-30' };
    expect(isNew(app, new Date('2026-12-10T00:00:00Z'))).toBe(true);
    expect(isNew(app, new Date('2026-12-21T00:00:00Z'))).toBe(false);
  });

  it('accepts only a known tint for an icon', () => {
    expect(validateApps({ apps: [{ ...apps[0], tint: 'mint' }] })).toEqual([]);
    expect(validateApps({ apps: [{ ...apps[0], tint: 'neon' }] })[0]).toMatch(/tint/);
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

      it('has a home page at its own address, in the site\'s frame', () => {
        expect(page).toBeDefined();
        expect(head(page)).toContain(`<link rel="canonical" href="${SITE}${app.slug}/" />`);
        // <PageShell app="…"> puts the app's name in the header.
        expect(body(page)).toContain(`href="/${app.slug}/"`);
        expect(text(page)).toContain(app.name);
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

      // A shared link shows a picture: in chats, in search and in every post (PROMOTION.md).
      it('shows a picture of itself when its link is shared', () => {
        const image = head(page).match(/<meta property="og:image" content="([^"]+)" \/>/)?.[1] ?? '';
        expect(image, 'add <meta property="og:image" content="https://idangibauto.github.io/og/<app>.jpg" />').toMatch(/^https:\/\/idangibauto\.github\.io\/og\/.+\.(jpg|png)$/);
        const file = fileURLToPath(new URL(`../public/${image.slice(SITE.length)}`, import.meta.url));
        expect(existsSync(file), `${image} must be a file in app/public/`).toBe(true);
        // Bluesky shows a link preview's picture only up to 1 MB.
        expect(statSync(file).size).toBeLessThanOrEqual(1_000_000);
        expect(head(page)).toMatch(/<meta property="og:image:alt" content="[^"]{10,}" \/>/);
        expect(head(page)).toContain('<meta name="twitter:card" content="summary_large_image" />');
      });
    });
  }
});

describe('Pass the Card: the occasion pages', () => {
  // One page per kind of card, for people who search for it (pass-the-card/src/occasions.ts).
  for (const occasion of OCCASION_PAGES) {
    const address = `/pass-the-card/${occasion.slug}/`;
    it(`${address} starts that card, shows ideas and can be found`, () => {
      const page = pages[address];
      expect(page, `${address} has no index.html`).toBeDefined();
      const decoded = head(page).replace(/&amp;/g, '&');
      expect(decoded).toContain(`<title>${occasion.title}</title>`);
      expect(decoded).toContain(`<meta name="description" content="${occasion.description}" />`);
      expect(head(page)).toContain(`<link rel="canonical" href="${SITE}${address.slice(1)}" />`);
      expect(head(page)).toContain('<script data-goatcounter="GOATCOUNTER_ENDPOINT" async src="//gc.zgo.at/count.js"></script>');
      expect(page).toContain('hydrate(Page)');
      // The form starts on this page's occasion.
      const chosen = (body(page).match(/<input[^>]*name="occasion"[^>]*>/g) ?? []).filter((tag) => /\schecked/.test(tag));
      expect(chosen).toHaveLength(1);
      expect(chosen[0]).toContain(`value="${occasion.id}"`);
      expect(text(page)).toContain(`A free group ${occasion.card} everyone signs by link`);
      for (const idea of occasion.ideas) expect(text(page)).toContain(idea);
      // The frame's links, and the way to the other cards.
      expect(page).toContain('href="/about/#pass-the-card"');
      expect(page).toContain(`href="${FEEDBACK}"`);
      expect(body(page)).toContain('href="/pass-the-card/"');
      expect(sitemap).toContain(`<loc>${SITE}${address.slice(1)}</loc>`);
      // The app's home page links to it.
      expect(pages['/pass-the-card/']).toContain(`href="${address}"`);
    });
  }

  it('are the only pages in their folders', () => {
    const folders = Object.keys(pages).filter((a) => /^\/pass-the-card\/[^/]+\/$/.test(a) && a !== '/pass-the-card/card/');
    expect(folders.sort()).toEqual(OCCASION_PAGES.map((o) => `/pass-the-card/${o.slug}/`).sort());
  });
});

describe('the About page', () => {
  // MISSION.md rule 3: the About page says the apps are built and run by Claude, an AI.
  it('says the apps are built and run by Claude, an AI, for Idan, and links to the repository and feedback', () => {
    expect(about).toMatch(/Claude, an AI/);
    expect(about).toMatch(/Idan/);
    expect(about).toContain(`href="${REPO}"`);
    expect(about).toContain(`href="${FEEDBACK}"`);
  });

  // The build writes this file (vite.config.ts): open-source licences ask us to pass their notices on.
  it('links to the licences of the open-source software the site ships', () => {
    expect(about).toContain('href="/third-party-licenses.txt"');
  });
});

describe('links from before the store', () => {
  // Pass the Card used to live at the root. Its card links (/card/#<id>, /open,
  // /m/<key>) are in group chats and emails for a year, so /card/ forwards them.
  it('forwards an old card link with everything after the #, and ?no-analytics if it has it', () => {
    const legacy = pages['/card/'];
    expect(legacy).toBeDefined();
    expect(head(legacy)).toContain('noindex');
    expect(legacy).not.toContain('goatcounter');
    const script = /<script>([\s\S]*?)<\/script>/.exec(head(legacy))?.[1] ?? '';
    for (const search of ['', '?no-analytics']) {
      for (const hash of ['#Ab3dEf6hIj9lMn2p', '#Ab3dEf6hIj9lMn2p/open', `#Ab3dEf6hIj9lMn2p/m/${'k'.repeat(24)}`]) {
        let target = '';
        new Function('location', script)({ search, hash, replace: (url: string) => (target = url) });
        expect(target).toBe(`/pass-the-card/card/${search}${hash}`);
      }
    }
  });
});
