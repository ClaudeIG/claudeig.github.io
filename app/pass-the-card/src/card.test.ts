// @vitest-environment happy-dom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CardApp } from './CardPage';
import { ideasFor } from './occasions';

const ID = 'Ab3dEf6hIj9lMn2p';
const KEY = 'k'.repeat(24);

const card = {
  id: ID,
  occasion: 'farewell',
  cover: 'sky',
  title: 'Good luck, <b>Dana</b>!',
  note: 'Sign by Thursday',
  locked: false,
  createdAt: 1_800_000_000,
  expiresAt: 1_831_536_000,
};
const first = { id: 'm00000000001', body: 'Bye! <img src=x onerror=alert(1)>', font: 'caveat', color: 'blue', createdAt: 1 };

interface Call {
  method: string;
  path: string;
  body: unknown;
  auth: string | null;
}

let calls: Call[] = [];
let events: string[] = [];
let posted = 0;

function reply(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

function mockApi(overrides: { canManage?: boolean; locked?: boolean; getStatus?: number } = {}): void {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const path = new URL(url).pathname;
    const headers = (init.headers ?? {}) as Record<string, string>;
    calls.push({ method, path, body: init.body ? JSON.parse(String(init.body)) : null, auth: headers.Authorization ?? null });
    if (method === 'GET') {
      if (overrides.getStatus) return reply({ error: 'not_found' }, overrides.getStatus);
      return reply({
        card: { ...card, locked: overrides.locked ?? false },
        messages: [first],
        canManage: overrides.canManage ?? false,
      });
    }
    if (method === 'POST') {
      const body = JSON.parse(String(init.body));
      posted += 1;
      return reply({ id: `m0000000000${posted + 1}`, editKey: 'e'.repeat(24), createdAt: 2, ...body }, 201);
    }
    return reply({ ok: true });
  });
}

let root: Root | undefined;

/** Opens the card page at a link's # part and waits until the card (or a notice) shows. */
async function open(hash: string): Promise<HTMLElement> {
  root?.unmount();
  window.location.hash = hash;
  document.body.innerHTML = '<main id="app"></main>';
  const app = document.getElementById('app') as HTMLElement;
  root = createRoot(app);
  root.render(createElement(CardApp));
  await vi.waitFor(() => {
    if (!app.firstChild || app.querySelector('[data-loading]')) throw new Error('still loading');
  });
  return app;
}

// React listens for events at the root, so these act the way a person's typing and clicking does.
function type(box: HTMLTextAreaElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(box, value);
  box.dispatchEvent(new Event('input', { bubbles: true }));
}

function submit(app: HTMLElement): void {
  (app.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

beforeEach(() => {
  calls = [];
  events = [];
  posted = 0;
  localStorage.clear();
  sessionStorage.clear();
  (window as unknown as { goatcounter: unknown }).goatcounter = {
    count: (v: { path: string }) => events.push(v.path),
  };
  vi.stubGlobal('confirm', () => true);
});

afterEach(() => {
  root?.unmount();
  root = undefined;
  vi.unstubAllGlobals();
});

describe('the card page', () => {
  it('shows the card and its messages as plain text, never as HTML', async () => {
    mockApi();
    const app = await open(`#${ID}`);
    expect(app.querySelector('.cover-title')?.textContent).toBe(card.title);
    expect(app.querySelector('.msg-body')?.textContent).toBe(first.body);
    expect(app.querySelector('img')).toBeNull();
    expect(app.querySelector('.cover-title b')).toBeNull();
    expect(app.querySelector('.organiser')).toBeNull();
    expect(app.querySelector('#body')).not.toBeNull();
    expect(calls[0]).toMatchObject({ method: 'GET', path: `/cards/${ID}`, auth: null });
  });

  it('offers a signer ideas for the occasion, and never replaces what they typed', async () => {
    mockApi();
    const app = await open(`#${ID}`);
    const box = app.querySelector('#body') as HTMLTextAreaElement;
    const idea = () => app.querySelector('#idea') as HTMLButtonElement | null;
    expect(idea()?.textContent).toBe('Need an idea?');
    idea()?.click();
    await vi.waitFor(() => expect(box.value).not.toBe(''));
    const firstIdea = box.value;
    expect(ideasFor('farewell')).toContain(firstIdea);
    expect(idea()?.textContent).toBe('Another idea');
    idea()?.click();
    await vi.waitFor(() => expect(box.value).not.toBe(firstIdea));
    expect(ideasFor('farewell')).toContain(box.value);
    // Counted once per card view, however many ideas were tried.
    expect(events.filter((e) => e === 'pass-the-card/idea-use')).toHaveLength(1);
    // Once the signer writes their own words, the button goes away.
    type(box, 'My own words');
    await vi.waitFor(() => expect(idea()).toBeNull());
    type(box, '');
    await vi.waitFor(() => expect(idea()).not.toBeNull());
  });

  it('signs the card, remembers the edit key and counts the core action once', async () => {
    mockApi();
    const app = await open(`#${ID}`);
    type(app.querySelector('#body') as HTMLTextAreaElement, 'All the best!');
    (app.querySelector('input[name="color"][value="green"]') as HTMLInputElement).click();
    await vi.waitFor(() => expect(app.querySelector('#body')?.className).toContain('ink-green'));
    submit(app);
    await vi.waitFor(() => expect(app.querySelector('#thanks')).not.toBeNull());

    const post = calls.find((c) => c.method === 'POST');
    expect(post).toMatchObject({
      path: `/cards/${ID}/messages`,
      body: { body: 'All the best!', font: 'caveat', color: 'green' },
    });
    expect(app.querySelectorAll('.msg')).toHaveLength(2);
    expect(JSON.parse(localStorage.getItem(`ptc.keys.${ID}`) ?? '{}').edits.m00000000002).toBe('e'.repeat(24));
    // One core action for the whole site, one for this app.
    expect(events).toEqual(['card-sign', 'core-action', 'core-action/pass-the-card']);
    // The signer can now edit or delete their own message, but not the other one.
    expect(app.querySelectorAll('.msg-actions')).toHaveLength(1);

    // A second message in the same visit is not a second core action.
    (app.querySelector('.thanks .write-another') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(app.querySelector('#body')).not.toBeNull());
    type(app.querySelector('#body') as HTMLTextAreaElement, 'PS: keep in touch');
    await vi.waitFor(() => expect((app.querySelector('#body') as HTMLTextAreaElement).value).toBe('PS: keep in touch'));
    submit(app);
    await vi.waitFor(() => expect(app.querySelectorAll('.msg')).toHaveLength(3));
    expect(events.filter((e) => e.startsWith('core-action'))).toHaveLength(2);
  });

  it('does not send an empty message', async () => {
    mockApi();
    const app = await open(`#${ID}`);
    submit(app);
    await vi.waitFor(() => expect(app.querySelector('.form-error')?.textContent).toMatch(/few words/));
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });

  it('keeps the organiser key out of the address bar and shows the organiser tools', async () => {
    mockApi({ canManage: true });
    const app = await open(`#${ID}/m/${KEY}`);
    expect(window.location.hash).toBe(`#${ID}`);
    expect(calls[0].auth).toBe(`Bearer ${KEY}`);
    expect(app.querySelector('.organiser')).not.toBeNull();
    const link = (app.querySelector('.linkbox') as HTMLInputElement).value;
    expect(link.endsWith(`/pass-the-card/card/#${ID}`)).toBe(true);
    expect(link).not.toContain(KEY);
    // The organiser can remove someone else's message.
    (app.querySelector('.msg-actions button') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(app.querySelectorAll('.msg')).toHaveLength(0));
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE', path: `/cards/${ID}/messages/${first.id}`, auth: `Bearer ${KEY}` });
  });

  // ?no-analytics carries on to Idan's own next pages, never to the people he sends a link to.
  it('gives out links without ?no-analytics, also from a page that has it', async () => {
    const win = window as unknown as { happyDOM: { setURL(url: string): void } };
    const before = location.href;
    const copied: string[] = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void copied.push(text) },
    });
    win.happyDOM.setURL(`${location.origin}/pass-the-card/card/?no-analytics`);
    try {
      mockApi({ canManage: true });
      const app = await open(`#${ID}/m/${KEY}`);
      const clean = `${location.origin}/pass-the-card/card/#${ID}`;
      expect((app.querySelector('.linkbox') as HTMLInputElement).value).toBe(clean);
      for (const label of ['Copy link', "Copy the recipient's link"]) {
        [...app.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)?.click();
      }
      [...app.querySelectorAll('button')].find((b) => /private/i.test(b.textContent ?? ''))?.click();
      await vi.waitFor(() => expect(copied).toHaveLength(3));
      expect(copied).toEqual([clean, `${clean}/open`, `${clean}/m/${KEY}`]);
    } finally {
      win.happyDOM.setURL(before);
    }
  });

  it("arrives in an envelope on the recipient's link, and opens with no signing box", async () => {
    mockApi();
    const app = await open(`#${ID}/open`);
    expect(app.querySelector('.envelope')).not.toBeNull();
    expect(app.textContent).toContain('1 message inside');
    // The title is on the card inside the envelope, as text.
    expect(app.querySelector('.env-card .cover-title')?.textContent).toBe(card.title);
    expect(app.querySelector('.msg')).toBeNull();
    expect(app.querySelector('#body')).toBeNull();
    (app.querySelector('.stage-action button') as HTMLButtonElement).click();
    expect(events).toEqual(['card-open']);
    await vi.waitFor(() => expect(app.querySelectorAll('.msg')).toHaveLength(1), { timeout: 4000 });
    expect(app.querySelector('.envelope')).toBeNull();
    expect(app.querySelector('h1')?.textContent).toBe(card.title);
    expect(app.querySelector('#body')).toBeNull();
    expect(events).toEqual(['card-open']);
  });

  it('opens at once when the device asks for less motion', async () => {
    mockApi();
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q }));
    const app = await open(`#${ID}/open`);
    (app.querySelector('.env-press') as HTMLElement).click();
    await vi.waitFor(() => expect(app.querySelectorAll('.msg')).toHaveLength(1));
    expect(events).toEqual(['card-open']);
  });

  it("doesn't count an organiser's preview of the recipient's link as an opening", async () => {
    mockApi({ canManage: true });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q }));
    const app = await open(`#${ID}/open`);
    (app.querySelector('.stage-action button') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(app.querySelectorAll('.msg')).toHaveLength(1));
    expect(events).toEqual([]);
  });

  it('hides the signing box on a closed card', async () => {
    mockApi({ locked: true });
    const app = await open(`#${ID}`);
    expect(app.querySelector('#body')).toBeNull();
    expect(app.textContent).toMatch(/closed this card/);
  });

  it('explains a missing card and a broken link', async () => {
    mockApi({ getStatus: 404 });
    let app = await open(`#${ID}`);
    expect(app.textContent).toMatch(/deleted or has expired/);
    app = await open('#nonsense');
    expect(app.textContent).toMatch(/missing its card code/);
  });
});
