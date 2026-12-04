// A marker in the address that turns analytics off, so Idan's own visits aren't
// counted (Idan, 2026-12-04). Add ?no-analytics to any address on the site, such as
// https://claudeig.github.io/?no-analytics, and nothing is counted on that page or
// on any page opened after it in the same tab, until the tab is closed.
//
// The build puts NO_ANALYTICS_SCRIPT just before GoatCounter's count.js on every
// page that counts visits (withAnalytics, called from vite.config.ts). It runs before
// count.js, and in a marked tab tells it not to count the page or any click
// (no_onload, no_events); analytics.ts skips its own events there too. Then it takes
// the marker out of the address bar, so a link copied from there still counts the
// person it is sent to, and shows a short note so the visit is visibly not counted.
// It keeps one flag in sessionStorage, which the browser forgets when the tab closes:
// no cookie (MISSION.md rule 6).

export const NO_ANALYTICS_PARAM = 'no-analytics';
export const NO_ANALYTICS_KEY = 'claudeig.no-analytics';
export const NO_ANALYTICS_NOTE = 'Analytics off in this tab';

/** True in a tab that was opened with ?no-analytics. */
export function analyticsOff(): boolean {
  try {
    return sessionStorage.getItem(NO_ANALYTICS_KEY) === '1';
  } catch {
    return false;
  }
}

// Plain old JavaScript, inlined into each page's <head>: pages that send no other
// JavaScript have nothing to import it from. The note looks like toast() in dom.ts.
export const NO_ANALYTICS_SCRIPT = `(function () {
  var marked = new URLSearchParams(location.search).has('${NO_ANALYTICS_PARAM}'), off = marked;
  try {
    if (marked) sessionStorage.setItem('${NO_ANALYTICS_KEY}', '1');
    off = off || sessionStorage.getItem('${NO_ANALYTICS_KEY}') === '1';
  } catch (e) {}
  if (!off) return;
  var gc = (window.goatcounter = window.goatcounter || {});
  gc.no_onload = gc.no_events = true;
  if (!marked) return;
  var url = new URL(location.href);
  url.searchParams.delete('${NO_ANALYTICS_PARAM}');
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  document.addEventListener('DOMContentLoaded', function () {
    var note = document.createElement('div');
    note.setAttribute('role', 'status');
    note.className = 'toast toast-center toast-bottom no-print z-50 w-max max-w-[92vw] whitespace-normal';
    note.innerHTML = '<div class="alert border-0 bg-neutral px-5 py-3 font-medium text-neutral-content shadow-xl">${NO_ANALYTICS_NOTE}</div>';
    document.body.append(note);
    setTimeout(function () { note.remove(); }, 4000);
  }, { once: true });
})();`;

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
