// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import home from '../../index.html?raw';
import { coreAction, track } from './analytics';
import { NO_ANALYTICS_BADGE, NO_ANALYTICS_SCRIPT, withAnalytics, withMarker } from './no-analytics';

const ENDPOINT = 'https://idangibauto.goatcounter.com/count';
type Settings = { no_onload?: boolean; no_events?: boolean; count?: (vars: unknown) => void };
const win = window as unknown as { goatcounter?: Settings; happyDOM: { setURL(url: string): void } };

/** Loads `url` the way a page does: the inline script runs before count.js, then the page is ready. */
function open(url: string, body = ''): void {
  delete win.goatcounter;
  sessionStorage.clear();
  // A fresh <body> for each page, as a browser has: a page's observer goes with its own.
  const fresh = document.createElement('body');
  fresh.innerHTML = body;
  document.body.replaceWith(fresh);
  win.happyDOM.setURL(url);
  new Function(NO_ANALYTICS_SCRIPT)();
  document.dispatchEvent(new Event('DOMContentLoaded'));
}

beforeEach(() => document.body.replaceChildren());

describe('the ?no-analytics marker', () => {
  it('stops count.js counting the page and clicks on an address that has it, and says so in a badge', () => {
    open('https://idangibauto.github.io/pass-the-card/card/?no-analytics#Ab3dEf6hIj9lMn2p');
    expect(win.goatcounter).toMatchObject({ no_onload: true, no_events: true });
    expect(document.body.textContent).toBe(NO_ANALYTICS_BADGE);
  });

  it('is the only switch: the address stays as it is and nothing is saved', () => {
    const url = 'https://idangibauto.github.io/?utm_source=x&no-analytics';
    open(url);
    expect(location.href).toBe(url);
    expect(win.goatcounter).toMatchObject({ no_onload: true, no_events: true });
    expect(sessionStorage.length).toBe(0);
    expect(localStorage.length).toBe(0);
    // The next page, without the marker, is counted.
    open('https://idangibauto.github.io/pass-the-card/');
    expect(win.goatcounter).toBeUndefined();
    expect(document.body.textContent).toBe('');
  });

  it('changes nothing on an address without it', () => {
    open('https://idangibauto.github.io/pass-the-card/?utm_source=itch.io');
    expect(win.goatcounter).toBeUndefined();
    expect(document.body.textContent).toBe('');
  });

  it("stops the apps' own events on a marked address only", () => {
    const count = vi.fn();
    open('https://idangibauto.github.io/pass-the-card/?no-analytics');
    win.goatcounter!.count = count;
    track('card-share');
    coreAction('pass-the-card');
    expect(count).not.toHaveBeenCalled();

    open('https://idangibauto.github.io/pass-the-card/');
    win.goatcounter = { count };
    track('card-share');
    expect(count).toHaveBeenCalledWith({ path: 'card-share', title: 'card-share', event: true });
  });
});

// Each link on a page, as written, and what it should be on a page whose address has the marker.
const LINKS: [string, string][] = [
  ['/', '/?no-analytics'],
  ['/pass-the-card/', '/pass-the-card/?no-analytics'],
  ['/about/#pass-the-card', '/about/?no-analytics#pass-the-card'],
  ['/pass-the-card/card/#Ab3dEf6hIj9lMn2p/open', '/pass-the-card/card/?no-analytics#Ab3dEf6hIj9lMn2p/open'],
  ['https://idangibauto.github.io/pass-the-card/?ref=bluesky', '/pass-the-card/?ref=bluesky&no-analytics'],
  ['../about/', '/about/?no-analytics'],
  ['/?no-analytics', '/?no-analytics'],
  ['/about/?x=1&no-analytics#a', '/about/?x=1&no-analytics#a'],
  // The same page: already marked, as the address is.
  ['#main', '#main'],
  // Other sites, and links that aren't web pages, are never touched.
  ['https://github.com/IdanGibAuto/idangibauto.github.io/issues/new', 'https://github.com/IdanGibAuto/idangibauto.github.io/issues/new'],
  ['https://github.com/sponsors/IdanGib', 'https://github.com/sponsors/IdanGib'],
  ['http://idangibauto.github.io/', 'http://idangibauto.github.io/'],
  ['https://idangibauto.github.io.example.com/', 'https://idangibauto.github.io.example.com/'],
  ['mailto:someone@example.com', 'mailto:someone@example.com'],
];
const MARKED = 'https://idangibauto.github.io/pass-the-card/?no-analytics';
const anchors = () => [...document.querySelectorAll('a')].map((a) => a.getAttribute('href'));
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('links on a page whose address has the marker', () => {
  const page = LINKS.map(([href]) => `<a href="${href}">link</a>`).join('');

  it('carry the marker to every other page of the site, keeping the query and the # part', () => {
    open(MARKED, page);
    expect(anchors()).toEqual(LINKS.map(([, marked]) => marked));
  });

  it('carry it on links the app adds or changes later', async () => {
    open(MARKED, '<main id="root"><a href="/">store</a></main>');
    const root = document.getElementById('root')!;
    root.insertAdjacentHTML('beforeend', '<p><a href="/pass-the-card/card/#Ab3dEf6hIj9lMn2p">card</a></p>');
    root.querySelector('a')!.setAttribute('href', '/about/');
    await tick();
    expect(anchors()).toEqual(['/about/?no-analytics', '/pass-the-card/card/?no-analytics#Ab3dEf6hIj9lMn2p']);
  });

  it('stay as they are on a page without it', async () => {
    open('https://idangibauto.github.io/pass-the-card/?ref=bluesky', page);
    document.body.insertAdjacentHTML('beforeend', '<a href="/about/">about</a>');
    await tick();
    expect(anchors()).toEqual([...LINKS.map(([href]) => href), '/about/']);
  });
});

describe('withMarker, for navigations in code', () => {
  it('adds the marker to a page of the site just as the links get it', () => {
    win.happyDOM.setURL(MARKED);
    for (const [href, marked] of LINKS) expect(withMarker(href), href).toBe(marked);
  });

  it('leaves every address alone on a page without it', () => {
    win.happyDOM.setURL('https://idangibauto.github.io/pass-the-card/');
    for (const [href] of LINKS) expect(withMarker(href)).toBe(href);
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
