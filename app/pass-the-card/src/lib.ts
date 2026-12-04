// Pure helpers shared by the pages. No DOM access here, so they are easy to test.

export const OCCASIONS = [
  { id: 'farewell', label: 'Farewell', emoji: '👋', example: 'Good luck, Dana!', cover: 'sky' },
  { id: 'birthday', label: 'Birthday', emoji: '🎂', example: 'Happy birthday, Sam!', cover: 'sun' },
  { id: 'retirement', label: 'Retirement', emoji: '🌴', example: 'Happy retirement, Ruth!', cover: 'mint' },
  { id: 'get-well', label: 'Get well', emoji: '🌻', example: 'Get well soon, Alex!', cover: 'sun' },
  { id: 'thank-you', label: 'Thank you', emoji: '💐', example: 'Thank you, Ms. Rivera!', cover: 'rose' },
  { id: 'new-baby', label: 'New baby', emoji: '🍼', example: 'Welcome, little one!', cover: 'mint' },
  { id: 'holidays', label: 'Holidays', emoji: '❄️', example: 'Happy holidays, team!', cover: 'night' },
  { id: 'congrats', label: 'Congrats', emoji: '🎉', example: 'Congratulations, Noa!', cover: 'plum' },
  { id: 'other', label: 'Something else', emoji: '💌', example: 'For you, from all of us', cover: 'rose' },
] as const;

export const COVERS = [
  { id: 'sun', label: 'Sunny yellow' },
  { id: 'sky', label: 'Sky blue' },
  { id: 'rose', label: 'Rose' },
  { id: 'mint', label: 'Mint green' },
  { id: 'plum', label: 'Lilac' },
  { id: 'night', label: 'Night blue' },
] as const;

export const FONTS = [
  { id: 'caveat', label: 'Quick' },
  { id: 'patrick', label: 'Neat' },
  { id: 'indie', label: 'Round' },
  { id: 'shadows', label: 'Tall' },
  { id: 'serif', label: 'Typed' },
] as const;

export const COLORS = [
  { id: 'ink', label: 'Black' },
  { id: 'blue', label: 'Blue' },
  { id: 'green', label: 'Green' },
  { id: 'red', label: 'Red' },
  { id: 'purple', label: 'Purple' },
] as const;

export const LIMITS = { title: 80, note: 300, body: 500 };

export function occasionOf(id: string) {
  return OCCASIONS.find((o) => o.id === id) ?? OCCASIONS[OCCASIONS.length - 1];
}

/** What flies out of the envelope with the card: snow for a holiday card, paper confetti for the rest. */
export function burstOf(occasion: string): 'snow' | 'confetti' {
  return occasion === 'holidays' ? 'snow' : 'confetti';
}

/** Falls back to a known value, so a card made by a newer version still renders on an old page. */
export function known<T extends { id: string }>(list: readonly T[], id: string): string {
  return list.some((x) => x.id === id) ? id : list[0].id;
}

export interface Route {
  id: string;
  /** 'sign' is the link passed around; 'open' is the recipient's link. */
  view: 'sign' | 'open';
  manageKey: string | null;
}

/**
 * Card links keep everything after the `#`, which browsers never send to a
 * server, so card IDs and keys stay out of logs and analytics.
 *   #<id>            sign the card
 *   #<id>/open       the recipient's view
 *   #<id>/m/<key>    the organiser's private link
 */
export function parseHash(hash: string): Route | null {
  // Chat apps sometimes glue punctuation to the end of a link.
  const cleaned = hash.trim().replace(/^#/, '').replace(/[^0-9A-Za-z]+$/, '');
  const m = /^([0-9A-Za-z]{16})(?:\/(open)|\/m\/([0-9A-Za-z]{24}))?$/.exec(cleaned);
  if (!m) return null;
  return { id: m[1], view: m[2] ? 'open' : 'sign', manageKey: m[3] ?? null };
}

/** The card page. Links from before the store (`/card/#…`) are sent here by `app/card/index.html`. */
export const CARD_PATH = '/pass-the-card/card/';

export function signUrl(origin: string, id: string): string {
  return `${origin}${CARD_PATH}#${id}`;
}

export function openUrl(origin: string, id: string): string {
  return `${origin}${CARD_PATH}#${id}/open`;
}

export function manageUrl(origin: string, id: string, key: string): string {
  return `${origin}${CARD_PATH}#${id}/m/${key}`;
}

/** Length the way the server counts it: in characters, not UTF-16 units. */
export function countChars(text: string): number {
  return [...text.trim()].length;
}

export function formatDate(unixSeconds: number, locale?: string): string {
  return new Date(unixSeconds * 1000).toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });
}

export function signedCount(n: number): string {
  if (n === 0) return 'No messages yet';
  return n === 1 ? '1 message' : `${n} messages`;
}

const ERRORS: Record<string, string> = {
  unavailable: "The card service isn't answering right now. Nothing is lost. Please try again in a few minutes.",
  rate_limited: 'That was a lot in a short time. Please wait a little and try again.',
  locked: 'The organiser has closed this card, so it no longer takes new messages.',
  full: 'This card is full: it has reached the limit of 300 messages.',
  not_found: "This card doesn't exist any more. It was deleted or has expired.",
  forbidden: "That didn't work: this device doesn't have permission to change it.",
  invalid: "That couldn't be saved. Check the text isn't empty or too long.",
  too_large: 'That is too long to save. Please shorten it.',
};

export function errorText(code: string): string {
  return ERRORS[code] ?? ERRORS.unavailable;
}
