// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
      return reply({ id: 'm00000000002', editKey: 'e'.repeat(24), createdAt: 2, ...body }, 201);
    }
    return reply({ ok: true });
  });
}

async function open(hash: string): Promise<HTMLElement> {
  window.location.hash = hash;
  vi.resetModules();
  await import('./card');
  await vi.waitFor(() => {
    if (document.querySelector('.loading')) throw new Error('still loading');
  });
  return document.getElementById('app') as HTMLElement;
}

beforeEach(() => {
  calls = [];
  events = [];
  localStorage.clear();
  sessionStorage.clear();
  document.body.innerHTML = '<main id="app"><p class="loading">Opening…</p></main>';
  (window as unknown as { goatcounter: unknown }).goatcounter = {
    count: (v: { path: string }) => events.push(v.path),
  };
  vi.stubGlobal('confirm', () => true);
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

  it('signs the card, remembers the edit key and counts the core action once', async () => {
    mockApi();
    const app = await open(`#${ID}`);
    const box = app.querySelector('#body') as HTMLTextAreaElement;
    box.value = 'All the best!';
    box.dispatchEvent(new Event('input'));
    (app.querySelector('input[name="color"][value="green"]') as HTMLInputElement).dispatchEvent(new Event('change'));
    (app.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));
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
    (app.querySelector('.thanks .tools button:last-child') as HTMLButtonElement).click();
    const again = app.querySelector('#body') as HTMLTextAreaElement;
    again.value = 'PS: keep in touch';
    again.dispatchEvent(new Event('input'));
    (app.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(app.querySelectorAll('.msg')).toHaveLength(3));
    expect(events.filter((e) => e.startsWith('core-action'))).toHaveLength(2);
  });

  it('does not send an empty message', async () => {
    mockApi();
    const app = await open(`#${ID}`);
    (app.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));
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

  it("opens like a card on the recipient's link, with no signing box", async () => {
    mockApi();
    const app = await open(`#${ID}/open`);
    expect(app.querySelector('.msg')).toBeNull();
    expect(app.querySelector('#body')).toBeNull();
    (app.querySelector('.cover button') as HTMLButtonElement).click();
    expect(app.querySelectorAll('.msg')).toHaveLength(1);
    expect(app.querySelector('#body')).toBeNull();
    expect(events).toEqual(['card-open']);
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
    document.body.innerHTML = '<main id="app"><p class="loading">Opening…</p></main>';
    app = await open('#nonsense');
    expect(app.textContent).toMatch(/missing its card code/);
  });
});
