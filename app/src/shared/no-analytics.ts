// A marker in the address that turns analytics off, so Idan's own visits aren't
// counted (Idan, 2026-12-04). The address is the only switch: a page whose own
// address has ?no-analytics, such as https://claudeig.github.io/?no-analytics or
// https://claudeig.github.io/pass-the-card/card/?no-analytics#<card>, counts nothing.
// Nothing is saved in the browser and the address is left as it is, so the next
// page is counted unless its address has the marker too. A marked page shows a small
// "Analytics off" badge in its top corner, just under the header (Idan asked for it).
//
// The build puts NO_ANALYTICS_SCRIPT just before GoatCounter's count.js on every
// page that counts visits (withAnalytics, called from vite.config.ts). It runs before
// count.js and, on a marked address, tells it not to count the page or any click
// (no_onload, no_events); analytics.ts checks the address too before each event.

export const NO_ANALYTICS_PARAM = 'no-analytics';
export const NO_ANALYTICS_BADGE = 'Analytics off';

/** True when this page's address has ?no-analytics. */
export function analyticsOff(): boolean {
  return new URLSearchParams(location.search).has(NO_ANALYTICS_PARAM);
}

// Plain old JavaScript, inlined into each page's <head>: pages that send no other
// JavaScript have nothing to import it from. The badge goes in <body>, outside the
// page's #root, so React never sees it.
export const NO_ANALYTICS_SCRIPT = `if (new URLSearchParams(location.search).has('${NO_ANALYTICS_PARAM}')) {
  window.goatcounter = Object.assign(window.goatcounter || {}, { no_onload: true, no_events: true });
  document.addEventListener('DOMContentLoaded', function () {
    var badge = document.createElement('span');
    badge.className = 'badge badge-sm badge-neutral no-print absolute top-[4.5rem] right-3 z-50 font-medium';
    badge.textContent = '${NO_ANALYTICS_BADGE}';
    document.body.append(badge);
  }, { once: true });
}`;

const TAG = /(\s*)<script data-goatcounter="GOATCOUNTER_ENDPOINT"/;

/**
 * Fills in GoatCounter's tag on a page as the build ships it: the endpoint from
 * metrics/config.json, NO_ANALYTICS_SCRIPT just before it, and allow_frame, so
 * visits are also counted where an app runs inside another page's frame, such as
 * its page on itch.io (count.js skips frames unless told otherwise). Without an
 * endpoint (analytics not set up yet) the tag is removed.
 */
export function withAnalytics(html: string, endpoint: string): string {
  if (!endpoint) return html.replace(/\s*<script data-goatcounter=[^>]*><\/script>/, '');
  return html.replace(
    TAG,
    (_, space: string) =>
      `${space}<script>${NO_ANALYTICS_SCRIPT}</script>` +
      `${space}<script data-goatcounter-settings='{"allow_frame": true}' data-goatcounter="${endpoint}"`,
  );
}
