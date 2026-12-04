// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import home from '../../index.html?raw';
import { coreAction, track } from './analytics';
import { NO_ANALYTICS_BADGE, NO_ANALYTICS_SCRIPT, withAnalytics } from './no-analytics';

const ENDPOINT = 'https://claudeig.goatcounter.com/count';
type Settings = { no_onload?: boolean; no_events?: boolean; count?: (vars: unknown) => void };
const win = window as unknown as { goatcounter?: Settings; happyDOM: { setURL(url: string): void } };

/** Loads `url` the way a page does: the inline script runs before count.js, then the page is ready. */
function open(url: string): void {
  delete win.goatcounter;
  sessionStorage.clear();
  document.body.replaceChildren();
  win.happyDOM.setURL(url);
  new Function(NO_ANALYTICS_SCRIPT)();
  document.dispatchEvent(new Event('DOMContentLoaded'));
}

beforeEach(() => document.body.replaceChildren());

describe('the ?no-analytics marker', () => {
  it('stops count.js counting the page and clicks on an address that has it, and says so in a badge', () => {
    open('https://claudeig.github.io/pass-the-card/card/?no-analytics#Ab3dEf6hIj9lMn2p');
    expect(win.goatcounter).toMatchObject({ no_onload: true, no_events: true });
    expect(document.body.textContent).toBe(NO_ANALYTICS_BADGE);
  });

  it('is the only switch: the address stays as it is and nothing is saved', () => {
    const url = 'https://claudeig.github.io/?utm_source=x&no-analytics';
    open(url);
    expect(location.href).toBe(url);
    expect(win.goatcounter).toMatchObject({ no_onload: true, no_events: true });
    expect(sessionStorage.length).toBe(0);
    expect(localStorage.length).toBe(0);
    // The next page, without the marker, is counted.
    open('https://claudeig.github.io/pass-the-card/');
    expect(win.goatcounter).toBeUndefined();
    expect(document.body.textContent).toBe('');
  });

  it('changes nothing on an address without it', () => {
    open('https://claudeig.github.io/pass-the-card/?utm_source=itch.io');
    expect(win.goatcounter).toBeUndefined();
    expect(document.body.textContent).toBe('');
  });

  it("stops the apps' own events on a marked address only", () => {
    const count = vi.fn();
    open('https://claudeig.github.io/pass-the-card/?no-analytics');
    win.goatcounter!.count = count;
    track('card-share');
    coreAction('pass-the-card');
    expect(count).not.toHaveBeenCalled();

    open('https://claudeig.github.io/pass-the-card/');
    win.goatcounter = { count };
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
