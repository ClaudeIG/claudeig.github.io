// @vitest-environment happy-dom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO, Demo } from './Demo';

let root: Root | undefined;
let events: string[] = [];

async function mount(): Promise<HTMLElement> {
  document.body.innerHTML = '<main id="app"></main>';
  const app = document.getElementById('app') as HTMLElement;
  root = createRoot(app);
  root.render(createElement(Demo));
  await vi.waitFor(() => expect(app.firstChild).not.toBeNull());
  return app;
}

beforeEach(() => {
  events = [];
  (window as unknown as { goatcounter: unknown }).goatcounter = {
    count: (v: { path: string }) => events.push(v.path),
  };
});

afterEach(() => {
  root?.unmount();
  root = undefined;
  vi.unstubAllGlobals();
});

describe("the example card on Pass the Card's home page", () => {
  it('starts sealed in an envelope, with the title on the card inside', async () => {
    const app = await mount();
    expect(app.querySelector('.envelope')).not.toBeNull();
    expect(app.querySelector('.env-card .cover-title')?.textContent).toBe(DEMO.title);
    expect(app.querySelector('.msg')).toBeNull();
    // The page has its own h1; the example's heading sits under it.
    expect(app.querySelector('h1')).toBeNull();
    expect(app.querySelector('h2')).not.toBeNull();
  });

  it('opens with one tap, shows every message, counts the opening and seals again', async () => {
    const app = await mount();
    (app.querySelector('.stage-action button') as HTMLButtonElement).click();
    expect(events).toEqual(['pass-the-card/demo-open']);
    await vi.waitFor(() => expect(app.querySelectorAll('.msg')).toHaveLength(DEMO.messages.length), { timeout: 4000 });
    expect(app.querySelector('.envelope')).toBeNull();
    // Opening the example is not using the app: no core action.
    expect(events).toEqual(['pass-the-card/demo-open']);
    const again = [...app.querySelectorAll('button')].find((b) => b.textContent === 'Seal it again') as HTMLButtonElement;
    again.click();
    await vi.waitFor(() => expect(app.querySelector('.envelope')).not.toBeNull());
  });

  it('opens at once when the device asks for less motion', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q }));
    const app = await mount();
    (app.querySelector('.env-press') as HTMLElement).click();
    await vi.waitFor(() => expect(app.querySelectorAll('.msg')).toHaveLength(DEMO.messages.length));
  });

  it('takes the visitor to the "Start a card" form', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q }));
    const app = await mount();
    document.body.insertAdjacentHTML('beforeend', '<h2 id="create-title">Start a card</h2><input id="title" />');
    (app.querySelector('.env-press') as HTMLElement).click();
    await vi.waitFor(() => expect(app.querySelector('.msg')).not.toBeNull());
    const start = [...app.querySelectorAll('button')].find((b) => b.textContent === 'Start one like this') as HTMLButtonElement;
    start.click();
    expect(document.activeElement?.id).toBe('title');
  });
});
