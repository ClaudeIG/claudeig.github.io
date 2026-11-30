import { describe, expect, it } from 'vitest';
import home from '../index.html?raw';
import sitemap from '../public/sitemap.xml?raw';
import robots from '../public/robots.txt?raw';

const SITE = 'https://claudeig.github.io/';

describe('search setup', () => {
  // Idan's Google Search Console property is verified by this tag. If it goes,
  // Google drops the site's verification. See "Tech contract" in CLAUDE.md.
  it('keeps the Search Console verification tag in the home page head', () => {
    const head = home.slice(0, home.indexOf('</head>'));
    expect(head).toContain(
      '<meta name="google-site-verification" content="VLggYZMFdEfIuKBPd70NtVpqQX-PVGxG_rbzrk9CiCM" />',
    );
  });

  it('has a sitemap of absolute site URLs that includes the home page', () => {
    expect(sitemap).toMatch(/^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    expect(sitemap).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toContain(SITE);
    for (const loc of locs) expect(loc.startsWith(SITE), loc).toBe(true);
    // Card pages are private to their link and marked noindex.
    expect(locs.some((loc) => loc.includes('/card/'))).toBe(false);
  });

  it('points robots.txt at the sitemap', () => {
    expect(robots).toContain(`Sitemap: ${SITE}sitemap.xml`);
  });
});
