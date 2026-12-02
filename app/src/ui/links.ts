// Addresses every page uses.
export const SITE_URL = 'https://claudeig.github.io/';
export const REPO_URL = 'https://github.com/ClaudeIG/claudeig.github.io';
export const FEEDBACK_URL = `${REPO_URL}/issues/new`;
/** Idan's GitHub Sponsors page, linked from the store's home page (CLAUDE.md, "Sponsor link"). */
export const SPONSOR_URL = 'https://github.com/sponsors/IdanGib';

/** An app's home page, its About section, and the store. */
export const appHref = (slug: string) => `/${slug}/`;
export const aboutHref = (slug?: string) => (slug ? `/about/#${slug}` : '/about/');
export const STORE_HREF = '/';
