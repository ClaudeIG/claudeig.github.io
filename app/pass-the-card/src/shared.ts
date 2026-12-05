// Pass the Card's helpers: its analytics events and the keys it keeps in local
// storage. The API client and DOM helpers are shared by every app on the site.
import { coreAction as siteCoreAction, track as siteTrack } from '../../src/shared/analytics';

export { ApiError, api } from '../../src/shared/api';
export { copyText, h, toast } from '../../src/shared/dom';
export { withMarker } from '../../src/shared/no-analytics';

/** This app's name in the store: its folder, its address and its analytics name. */
export const APP = 'pass-the-card';

/** Where the app lives on the site. */
export const BASE = `/${APP}/`;

// ---- Analytics (GoatCounter, cookieless). Events only carry a fixed name. ----

// The card-… names predate the store and stay as they are. Events added since are
// prefixed with the app's name: idea-copy (copied an idea on an occasion page)
// and idea-use (a signer asked for an idea on a card), and demo-open (opened
// the example card on the app's home page).
export type EventName =
  | 'card-create'
  | 'card-share'
  | 'card-sign'
  | 'card-open'
  | 'card-give'
  | 'pass-the-card/idea-copy'
  | 'pass-the-card/idea-use'
  | 'pass-the-card/demo-open';

export function track(name: EventName): void {
  siteTrack(name);
}

/** The core action: counted once per visit, for the site and for this app. */
export function coreAction(): void {
  siteCoreAction(APP);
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
