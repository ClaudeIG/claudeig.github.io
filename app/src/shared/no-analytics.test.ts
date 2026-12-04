// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import home from '../../index.html?raw';
import { coreAction, track } from './analytics';
import { NO_ANALYTICS_KEY, NO_ANALYTICS_NOTE, NO_ANALYTICS_SCRIPT, withAnalytics } from './no-analytics';

const ENDPOINT = 'https://claudeig.goatcounter.com/count';
type Settings = { no_onload?: boolean; no_events?: boolean; count?: (vars: unknown) => void };
const gc = () => (window as unknown as { goatcounter?: Settings }).goatcounter;

/** Loads `url` the way a page does: the inline script runs, then the page's HTML is ready. */
function open(url: string): void {
  (window as unknown as { happyDOM: { setURL(url: string): void } }).happyDOM.setURL(url);
  new Function(NO_ANALYTICS_SCRIPT)();
  document.dispatchEvent(new Event('DOMContentLoaded'));
}

beforeEach(() => {
  sessionStorage.clear();
  delete (window as unknown as { goatcounter?: Settings }).goatcounter;
  document.body.replaceChildren();
});
afterEach(() => vi.useRealTimers());

describe('the ?no-analytics marker', () => {
  it('stops count.js counting the page and clicks, and keeps the rest of the address', () => {
    open('https://claudeig.github.io/pass-the-card/card/?no-analytics&utm_source=x#Ab3dEf6hIj9lMn2p');
    expect(gc()).toMatchObject({ no_onload: true, no_events: true });
    expect(location.href).toBe('https://claudeig.github.io/pass-the-card/card/?utm_source=x#Ab3dEf6hIj9lMn2p');
    expect(document.body.textContent).toContain(NO_ANALYTICS_NOTE);
  });

  it('takes the marker out of the address bar, so a copied link still counts', () => {
    open('https://claudeig.github.io/?no-analytics');
    expect(location.href).toBe('https://claudeig.github.io/');
  });

  it('keeps analytics off for the next pages in the same tab, without the note', () => {
    open('https://claudeig.github.io/?no-analytics');
    delete (window as unknown as { goatcounter?: Settings }).goatcounter;
    document.body.replaceChildren();
    open('https://claudeig.github.io/pass-the-card/');
    expect(gc()).toMatchObject({ no_onload: true, no_events: true });
    expect(document.body.textContent).not.toContain(NO_ANALYTICS_NOTE);
  });

  it('changes nothing in a tab without it', () => {
    open('https://claudeig.github.io/pass-the-card/?utm_source=itch.io');
    expect(gc()).toBeUndefined();
    expect(location.href).toBe('https://claudeig.github.io/pass-the-card/?utm_source=itch.io');
    expect(document.body.textContent).toBe('');
  });

  it('hides the note after a few seconds', () => {
    vi.useFakeTimers();
    open('https://claudeig.github.io/?no-analytics');
    expect(document.body.textContent).toContain(NO_ANALYTICS_NOTE);
    vi.advanceTimersByTime(4000);
    expect(document.body.textContent).toBe('');
  });

  it("stops the apps' own events too", () => {
    const count = vi.fn();
    open('https://claudeig.github.io/?no-analytics');
    gc()!.count = count;
    track('card-share');
    coreAction('pass-the-card');
    expect(count).not.toHaveBeenCalled();

    sessionStorage.removeItem(NO_ANALYTICS_KEY);
    track('card-share');
    expect(count).toHaveBeenCalledWith({ path: 'card-share', title: 'card-share', event: true });
  });
});

describe('the GoatCounter tag as the build ships it', () => {
  it('runs the marker script before count.js and fills in the endpoint', () => {
    const html = withAnalytics(home, ENDPOINT);
    const script = html.indexOf(`<script>${NO_ANALYTICS_SCRIPT}</script>`);
    const tag = html.indexOf(
      `<script data-goatcounter-settings='{"allow_frame": true}' data-goatcounter="${ENDPOINT}" async src="//gc.zgo.at/count.js"></script>`,
    );
    expect(script).toBeGreaterThan(0);
    expect(tag).toBeGreaterThan(script);
    expect(html).not.toContain('GOATCOUNTER_ENDPOINT');
  });

  it('is left out until analytics is set up', () => {
    const html = withAnalytics(home, '');
    expect(html).not.toContain('goatcounter');
    expect(html).not.toContain('no-analytics');
  });
});
