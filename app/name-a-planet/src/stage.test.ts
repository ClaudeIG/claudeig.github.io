// @vitest-environment happy-dom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { linkTo, Stage } from './Stage';
import { planetOf, summaryOf } from './traits';

let root: Root | undefined;
let events: string[] = [];

async function open(hash = ''): Promise<HTMLElement> {
  history.replaceState(null, '', hash || location.pathname);
  const el = document.createElement('div');
  document.body.replaceChildren(el);
  root = createRoot(el);
  root.render(createElement(Stage));
  await vi.waitFor(() => expect(el.querySelector('.nap-word')).not.toBeNull());
  return el;
}

function type(field: HTMLInputElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

function submit(app: HTMLElement): void {
  (app.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

const shown = (app: HTMLElement) => app.querySelector('.nap-word')?.textContent;

beforeEach(() => {
  events = [];
  sessionStorage.clear();
  (window as unknown as { goatcounter: unknown }).goatcounter = { count: (v: { path: string }) => events.push(v.path) };
});

afterEach(() => {
  root?.unmount();
  root = undefined;
  history.replaceState(null, '', location.pathname);
});

describe('the stage of Name a Planet', () => {
  it('opens on a planet, and counts nothing for just looking', async () => {
    const app = await open();
    expect(shown(app)).toBe('Luna');
    expect(app.querySelector('.nap-kind')?.textContent).toBe(planetOf('Luna').kindName);
    expect(events).toEqual([]);
  });

  it('finds the planet of a typed word, puts the word in the link and counts the core action once', async () => {
    const app = await open();
    const field = app.querySelector('#nap-word') as HTMLInputElement;
    type(field, '  dana ');
    submit(app);
    await vi.waitFor(() => expect(shown(app)).toBe('dana'));
    expect(location.hash).toBe('#dana');
    expect(app.querySelector('.nap-kind')?.textContent).toBe('Lava world');
    expect(events).toEqual(['core-action', 'core-action/name-a-planet']);
    type(field, 'Tel Aviv');
    submit(app);
    await vi.waitFor(() => expect(shown(app)).toBe('Tel Aviv'));
    expect(location.hash).toBe('#Tel%20Aviv');
    expect(events.length).toBe(2);
  });

  it('does nothing for an empty word', async () => {
    const app = await open();
    type(app.querySelector('#nap-word') as HTMLInputElement, '   ');
    submit(app);
    expect(shown(app)).toBe('Luna');
    expect(events).toEqual([]);
  });

  it('shows the planet a link names, in any script, without counting a core action', async () => {
    const app = await open('#' + encodeURIComponent('שלום'));
    await vi.waitFor(() => expect(shown(app)).toBe('שלום'));
    expect(app.querySelector('.nap-word')?.getAttribute('dir')).toBe('auto');
    expect(events).toEqual([]);
  });

  it('never shows a typed word as HTML', async () => {
    const app = await open('#' + encodeURIComponent('<img src=x>'));
    await vi.waitFor(() => expect(shown(app)).toBe('<img src=x>'));
    expect(app.querySelector('.nap-word img')).toBeNull();
  });

  it('says so, and still shows the facts, where the planet cannot be drawn', async () => {
    // happy-dom has no WebGL, like an old browser.
    const app = await open();
    await vi.waitFor(() => expect(app.querySelector('.nap-still')).not.toBeNull());
    expect(app.textContent).toContain('WebGL 2');
    expect(app.textContent).toContain('Gravity');
  });

  it('makes links for other people that carry the word and nothing else', () => {
    expect(linkTo('Tel Aviv')).toBe('https://claudeig.github.io/name-a-planet/#Tel%20Aviv');
    expect(linkTo('Dana')).not.toContain('no-analytics');
    expect(summaryOf(planetOf('Luna'))).toBe('an ice world with rings and 2 moons');
    expect(summaryOf(planetOf('Dana'))).toBe('a lava world with 1 moon');
  });
});
