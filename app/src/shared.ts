// Browser helpers shared by the pages: the API client, analytics events,
// local storage and small DOM utilities.

declare const __API_URL__: string;

export class ApiError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

export async function api<T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  opts: { body?: unknown; key?: string | null } = {},
): Promise<T> {
  if (!__API_URL__) throw new ApiError('unavailable', 0);
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.key) headers.Authorization = `Bearer ${opts.key}`;
  let res: Response;
  try {
    res = await fetch(__API_URL__ + path, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
  } catch {
    throw new ApiError('unavailable', 0);
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // Not JSON: treated as unavailable below.
  }
  if (!res.ok) {
    const code = (data as { error?: string } | null)?.error;
    throw new ApiError(typeof code === 'string' && res.status < 500 ? code : 'unavailable', res.status);
  }
  return data as T;
}

// ---- Analytics (GoatCounter, cookieless). Events only carry a fixed name. ----

interface GoatCounter {
  count?: (vars: { path: string; title: string; event: boolean }) => void;
}

function send(path: string, title: string, triesLeft: number): void {
  const gc = (window as unknown as { goatcounter?: GoatCounter }).goatcounter;
  if (gc?.count) {
    try {
      gc.count({ path, title, event: true });
    } catch {
      // Analytics must never break the app.
    }
  } else if (triesLeft > 0) {
    // count.js loads async; wait for it a little.
    setTimeout(() => send(path, title, triesLeft - 1), 700);
  }
}

export type EventName = 'card-create' | 'card-share' | 'card-sign' | 'card-open' | 'card-give';

export function track(name: EventName): void {
  send(name, name, 8);
}

/** The core action: counted once per visit (per tab session). */
export function coreAction(): void {
  try {
    if (sessionStorage.getItem('ptc.core')) return;
    sessionStorage.setItem('ptc.core', '1');
  } catch {
    // No session storage: count anyway.
  }
  send('core-action', 'Core action', 8);
}

// ---- Local storage: keys that prove "this device made this card / message". ----

export interface CardKeys {
  manage?: string;
  edits: Record<string, string>;
}

export interface MyCard {
  id: string;
  title: string;
  at: number;
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or full storage: the app still works for this page view.
  }
}

export const store = {
  keys(cardId: string): CardKeys {
    const k = read<Partial<CardKeys>>(`ptc.keys.${cardId}`, {});
    return { manage: typeof k.manage === 'string' ? k.manage : undefined, edits: k.edits ?? {} };
  },
  setManage(cardId: string, key: string): void {
    write(`ptc.keys.${cardId}`, { ...store.keys(cardId), manage: key });
  },
  setEdit(cardId: string, messageId: string, key: string): void {
    const k = store.keys(cardId);
    k.edits[messageId] = key;
    write(`ptc.keys.${cardId}`, k);
  },
  dropEdit(cardId: string, messageId: string): void {
    const k = store.keys(cardId);
    delete k.edits[messageId];
    write(`ptc.keys.${cardId}`, k);
  },
  forget(cardId: string): void {
    try {
      localStorage.removeItem(`ptc.keys.${cardId}`);
    } catch {
      // Ignore.
    }
    write(
      'ptc.cards',
      store.myCards().filter((c) => c.id !== cardId),
    );
  },
  myCards(): MyCard[] {
    const list = read<MyCard[]>('ptc.cards', []);
    return Array.isArray(list) ? list.filter((c) => c && typeof c.id === 'string') : [];
  },
  addMyCard(card: MyCard): void {
    write('ptc.cards', [card, ...store.myCards().filter((c) => c.id !== card.id)].slice(0, 30));
  },
};

// ---- DOM ----

type Child = Node | string | null | false | undefined;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === false || value === null || value === undefined) continue;
    if (name === 'class') el.className = String(value);
    else if (name.startsWith('on') && typeof value === 'function') {
      el.addEventListener(name.slice(2), value as EventListener);
    } else if (name in el && !name.startsWith('aria')) {
      (el as unknown as Record<string, unknown>)[name] = value;
    } else el.setAttribute(name, value === true ? '' : String(value));
  }
  for (const child of children) {
    if (child) el.append(child);
  }
  return el;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, or no clipboard permission: fall back to a hidden field.
    try {
      const field = h('textarea', { value: text, readOnly: true, class: 'offscreen' });
      document.body.append(field);
      field.select();
      const ok = document.execCommand('copy');
      field.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

/** A short confirmation at the bottom of the screen, announced to screen readers. */
export function toast(text: string): void {
  let el = document.getElementById('toast');
  if (!el) {
    el = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite', class: 'toast no-print' });
    document.body.append(el);
  }
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el?.classList.remove('show'), 4000);
}
