// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { addFound, DISCOVERIES, discoveredBy, discoveriesOf, forgetFound, loadFound, MAX_FOUND, rarestOf } from './found';
import { pictureName } from './picture';
import { NOTES_BY_TIER, notesOf } from './sound';
import { planetOf } from './traits';

beforeEach(() => localStorage.clear());

describe('the planets someone found', () => {
  it('keeps each word once, newest first, in this browser only', () => {
    let words = addFound([], 'Luna');
    words = addFound(words, 'Mars');
    words = addFound(words, 'luna');
    expect(words).toEqual(['luna', 'Mars']);
    expect(loadFound()).toEqual(['luna', 'Mars']);
    expect(forgetFound()).toEqual([]);
    expect(localStorage.getItem('nap.found')).toBeNull();
  });

  it('keeps at most a shelf full, and survives a broken store', () => {
    let words: string[] = [];
    for (let i = 0; i < MAX_FOUND + 10; i++) words = addFound(words, `w${i}`);
    expect(words.length).toBe(MAX_FOUND);
    expect(words[0]).toBe(`w${MAX_FOUND + 9}`);
    localStorage.setItem('nap.found', '{not json');
    expect(loadFound()).toEqual([]);
    localStorage.setItem('nap.found', JSON.stringify(['a', 3, null, 'b']));
    expect(loadFound()).toEqual(['a', 'b']);
  });

  it('adds up discoveries, each credited to the first word that made it', () => {
    expect(DISCOVERIES.length).toBe(16);
    expect(new Set(DISCOVERIES.map((d) => d.id)).size).toBe(16);
    expect(discoveriesOf(planetOf('Tel Aviv'))).toEqual(['kind:jungle', 'wonder:glowSeas', 'wonder:comet', 'wonder:twinSuns']);
    const by = discoveredBy(['Tel Aviv', 'pizza', 'Mars']);
    expect(by.get('kind:garden')).toBe('Mars');
    expect(by.get('kind:jungle')).toBe('pizza');
    expect(by.get('wonder:comet')).toBe('Tel Aviv');
    for (const id of by.keys()) expect(DISCOVERIES.some((d) => d.id === id)).toBe(true);
    expect(rarestOf(['Idan', 'Tel Aviv', 'Mars'])?.word).toBe('Tel Aviv');
    expect(rarestOf([])).toBeNull();
  });
});

describe('a planet’s chord and picture', () => {
  it('plays the same notes every time, more of them the rarer it is, all easy on the ear', () => {
    for (const word of ['Idan', 'Luna', 'Mars', 'Tel Aviv', 'cat', 'Dana']) {
      const p = planetOf(word);
      const notes = notesOf(p);
      expect(notes).toEqual(notesOf(planetOf(word)));
      expect(notes.length).toBe(NOTES_BY_TIER[p.tier]);
      for (const hz of notes) {
        expect(hz).toBeGreaterThan(100);
        expect(hz).toBeLessThan(3000);
      }
    }
  });

  it('names the picture after the word, safely', () => {
    expect(pictureName(planetOf('Tel Aviv'))).toBe('Tel-Aviv-planet.png');
    expect(pictureName(planetOf('שלום'))).toBe('שלום-planet.png');
    expect(pictureName(planetOf('../<x>'))).toBe('x-planet.png');
    expect(pictureName(planetOf('🙂'))).toBe('planet-planet.png');
  });
});
