// Analytics for every app on the site: GoatCounter, cookieless. Events carry a
// fixed name only, never anything a person typed or a link's secret part.
// Nothing is sent from a page whose address has ?no-analytics (see no-analytics.ts).

import { analyticsOff } from './no-analytics';

interface GoatCounter {
  count?: (vars: { path: string; title: string; event: boolean }) => void;
}

function send(path: string, title: string, triesLeft: number): void {
  if (analyticsOff()) return;
  const gc = (window as unknown as { goatcounter?: GoatCounter }).goatcounter;
  if (gc?.count) {
    try {
      gc.count({ path, title, event: true });
    } catch {
      // Analytics must never break an app.
    }
  } else if (triesLeft > 0) {
    // count.js loads async; wait for it a little.
    setTimeout(() => send(path, title, triesLeft - 1), 700);
  }
}

/** Sends `fn` at most once per visit (per tab session) under `key`. */
function once(key: string, fn: () => void): void {
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch {
    // No session storage: count anyway.
  }
  fn();
}

/** A named event, such as `card-sign`. New apps name theirs `<app>/<event>`. */
export function track(name: string): void {
  send(name, name, 8);
}

/**
 * The core action of the app called `app` (its folder name in the store).
 * Sends two events, each at most once per visit:
 *   core-action          the whole site's WAU (MISSION.md)
 *   core-action/<app>    that app's WAU
 */
export function coreAction(app: string): void {
  once('idangibauto.core', () => send('core-action', 'Core action', 8));
  once(`idangibauto.core.${app}`, () => send(`core-action/${app}`, `Core action: ${app}`, 8));
}
