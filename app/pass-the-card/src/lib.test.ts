import { describe, expect, it } from 'vitest';
import { COLORS, COVERS, FONTS, OCCASIONS, countChars, errorText, known, manageUrl, occasionOf, openUrl, parseHash, signUrl, signedCount } from './lib';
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
    const origin = 'https://claudeig.github.io';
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
