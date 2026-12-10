// A marker in the address that turns analytics off, so Idan's own visits aren't
// counted (Idan, 2026-12-04). The address is the only switch: a page whose own
// address has ?no-analytics, such as https://idangibauto.github.io/?no-analytics or
// https://idangibauto.github.io/pass-the-card/card/?no-analytics#<card>, counts nothing.
// Nothing is saved in the browser. A marked page shows a small "Analytics off" badge
// in its top corner, just under the header (Idan asked for it).
//
// The marker carries on through the site (Idan, 2026-12-05): on a marked page, every
// link to another page of this site gets ?no-analytics too, so the next page is off
// as well, and an app that moves this browser to another page in code passes the
// address through withMarker(). Links to other sites, and links made for other people
// (share and copy links), never get it, so the people who open those are counted.
// On a page without the marker nothing changes.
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

/**
 * The address to send this browser to: `href` with ?no-analytics added when this page's
 * own address has it and `href` is a page of this site, so the marker carries on.
 * Otherwise `href` as it is. Use it for navigations in code (`location.href = …`),
 * never for a link that is shared with or copied for someone else.
 */
export function withMarker(href: string): string {
  if (!analyticsOff()) return href;
  let url: URL;
  try {
    url = new URL(href, location.href);
  } catch {
    return href;
  }
  if (url.origin !== location.origin || url.searchParams.has(NO_ANALYTICS_PARAM)) return href;
  url.search += (url.search ? '&' : '?') + NO_ANALYTICS_PARAM;
  return url.pathname + url.search + url.hash;
}

// Plain old JavaScript, inlined into each page's <head>: pages that send no other
// JavaScript have nothing to import it from. The badge goes in <body>, outside the
// page's #root, so React never sees it. On a marked page it also adds the marker to
// every link to this site, as withMarker() does, keeping the rest of the query and
// the # part; a MutationObserver does the same for links an app adds or changes
// later. Only href attributes change, which React's hydration leaves alone.
export const NO_ANALYTICS_SCRIPT = `if (new URLSearchParams(location.search).has('${NO_ANALYTICS_PARAM}')) {
  window.goatcounter = Object.assign(window.goatcounter || {}, { no_onload: true, no_events: true });
  document.addEventListener('DOMContentLoaded', function () {
    var badge = document.createElement('span');
    badge.className = 'badge badge-sm badge-neutral no-print absolute top-[4.5rem] right-3 z-50 font-medium';
    badge.textContent = '${NO_ANALYTICS_BADGE}';
    document.body.append(badge);
    var markLinks = function () {
      document.querySelectorAll('a[href]').forEach(function (a) {
        var url;
        try {
          url = new URL(a.getAttribute('href'), location.href);
        } catch (e) {
          return;
        }
        if (url.origin !== location.origin || url.searchParams.has('${NO_ANALYTICS_PARAM}')) return;
        url.search += (url.search ? '&' : '?') + '${NO_ANALYTICS_PARAM}';
        a.setAttribute('href', url.pathname + url.search + url.hash);
      });
    };
    markLinks();
    new MutationObserver(markLinks).observe(document.body, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['href'],
    });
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
