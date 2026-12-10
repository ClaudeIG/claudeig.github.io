import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLORS, COVERS, FONTS, OCCASIONS, burstOf, countChars, errorText, known, manageUrl, occasionOf, openUrl, parseHash, signUrl, signedCount } from './lib';
import { OCCASION_PAGES, ideasFor, occasionPage } from './occasions';
// The site and the Worker must agree on the allowed values.
// @ts-expect-error plain JavaScript module without types
import * as server from '../../../backend/src/api.js';

const ID = 'Ab3dEf6hIj9lMn2p';
const KEY = 'k'.repeat(24);

describe('card links', () => {
  it('reads the three kinds of link', () => {
    expect(parseHash(`#${ID}`)).toEqual({ id: ID, view: 'sign', manageKey: null });
    expect(parseHash(`#${ID}/open`)).toEqual({ id: ID, view: 'open', manageKey: null });
    expect(parseHash(`#${ID}/m/${KEY}`)).toEqual({ id: ID, view: 'sign', manageKey: KEY });
  });

  it('round-trips the links it builds', () => {
    const origin = 'https://idangibauto.github.io';
    expect(parseHash(new URL(signUrl(origin, ID)).hash)?.id).toBe(ID);
    expect(parseHash(new URL(openUrl(origin, ID)).hash)?.view).toBe('open');
    expect(parseHash(new URL(manageUrl(origin, ID, KEY)).hash)?.manageKey).toBe(KEY);
    expect(signUrl(origin, ID)).not.toContain(KEY);
    // The app lives at its own address in the store.
    expect(signUrl(origin, ID)).toBe(`${origin}/pass-the-card/card/#${ID}`);
  });

  it('forgives punctuation glued to the end, and rejects everything else', () => {
    expect(parseHash(`#${ID}.`)?.id).toBe(ID);
    expect(parseHash(`#${ID}/open)`)?.view).toBe('open');
    for (const bad of ['', '#', '#short', `#${ID}x`, `#${ID}/m/short`, `#${ID}/edit`, `#../${ID}`, '#<script>']) {
      expect(parseHash(bad), bad).toBeNull();
    }
  });
});

describe('shared values', () => {
  it('match the lists the server accepts', () => {
    expect(OCCASIONS.map((o) => o.id)).toEqual(server.OCCASIONS);
    expect(COVERS.map((c) => c.id)).toEqual(server.COVERS);
    expect(FONTS.map((f) => f.id)).toEqual(server.FONTS);
    expect(COLORS.map((c) => c.id)).toEqual(server.COLORS);
  });

  it('every occasion points at a real cover', () => {
    for (const o of OCCASIONS) expect(COVERS.some((c) => c.id === o.cover), o.id).toBe(true);
  });

  it('a holiday card opens into snow, every other card into confetti', () => {
    for (const o of OCCASIONS) expect(burstOf(o.id), o.id).toBe(o.id === 'holidays' ? 'snow' : 'confetti');
    expect(burstOf('future-occasion')).toBe('confetti');
  });

  it('falls back safely on values from a newer version', () => {
    expect(known(FONTS, 'caveat')).toBe('caveat');
    expect(known(FONTS, 'future-font')).toBe('caveat');
    expect(occasionOf('future-occasion').id).toBe('other');
  });
});

describe('text helpers', () => {
  it('counts characters like the server does', () => {
    expect(countChars('  hi  ')).toBe(2);
    expect(countChars('🎉🎉')).toBe(2);
  });

  it('words the message count', () => {
    expect(signedCount(0)).toBe('No messages yet');
    expect(signedCount(1)).toBe('1 message');
    expect(signedCount(12)).toBe('12 messages');
  });

  it('has a friendly sentence for every error, known or not', () => {
    expect(errorText('locked')).toMatch(/closed/);
    expect(errorText('something-new')).toBe(errorText('unavailable'));
  });
});

describe('the occasion pages', () => {
  it('each start a known occasion, at an address of their own', () => {
    const ids = OCCASIONS.map((o) => o.id) as string[];
    for (const page of OCCASION_PAGES) {
      expect(ids, page.slug).toContain(page.id);
      expect(page.slug).toMatch(/^[a-z]+(-[a-z]+)*-card$/);
      expect(occasionPage(page.slug)).toBe(page);
    }
    expect(new Set(OCCASION_PAGES.map((p) => p.slug)).size).toBe(OCCASION_PAGES.length);
    expect(new Set(OCCASION_PAGES.map((p) => p.id)).size).toBe(OCCASION_PAGES.length);
    expect(() => occasionPage('nope')).toThrow();
  });

  it('offer ideas that fit a message, with no repeats', () => {
    const all = OCCASION_PAGES.flatMap((p) => p.ideas);
    expect(new Set(all).size).toBe(all.length);
    for (const page of OCCASION_PAGES) {
      expect(page.ideas.length, page.slug).toBeGreaterThanOrEqual(6);
      for (const idea of page.ideas) {
        expect(idea).toBe(idea.trim());
        expect(countChars(idea)).toBeLessThanOrEqual(120);
      }
      expect(ideasFor(page.id)).toBe(page.ideas);
    }
    expect(ideasFor('other')).toEqual([]);
  });
});

// A message in Hebrew must come out as handwriting too: each handwriting style
// names a Hebrew font after its own, and that font is fetched only for Hebrew.
describe('Hebrew handwriting', () => {
  const css = readFileSync(new URL('./app.css', import.meta.url), 'utf8');
  const fonts = readFileSync(new URL('./fonts.css', import.meta.url), 'utf8');
  const faces = [...fonts.matchAll(/@font-face\s*{([^}]*)}/g)].map((m) => ({
    family: /font-family:\s*["']([^"']+)["']/.exec(m[1])?.[1] ?? '',
    file: /url\(["']([^"']+)["']\)/.exec(m[1])?.[1] ?? '',
    range: /unicode-range:\s*([^;]+);/.exec(m[1])?.[1] ?? '',
  }));

  it('gives every handwriting style a Hebrew font of its own', () => {
    const used = new Set<string>();
    for (const font of FONTS.filter((f) => f.id !== 'serif')) {
      const stack = new RegExp(`\\.hand-${font.id}\\s*{[^}]*font-family:([^;]+);`).exec(css)?.[1] ?? '';
      const families = stack.split(',').map((f) => f.trim().replace(/^['"]|['"]$/g, ''));
      const hebrew = families.slice(1).find((f) => faces.some((face) => face.family === f));
      expect(hebrew, `${font.id} has no Hebrew font`).toBeTruthy();
      used.add(hebrew!);
    }
    expect(used.size).toBe(FONTS.length - 1);
  });

  it('loads a Hebrew font only for Hebrew text, from a file that ships', () => {
    expect(faces).toHaveLength(4);
    for (const face of faces) {
      expect(face.range, face.family).toContain('U+0590-05FF');
      expect(face.file, face.family).toMatch(/^@fontsource\/.+-hebrew-\d+-normal\.woff2$/);
      expect(existsSync(new URL(`../../node_modules/${face.file}`, import.meta.url)), face.file).toBe(true);
    }
  });
});
