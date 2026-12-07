// The planets someone has found, and the discoveries they add up to. Kept in
// this browser only (localStorage), never sent anywhere; one button forgets them.
import { planetOf, WONDERS, type Planet, type PlanetKind, type Tier, type WonderId } from './traits';

const KEY = 'nap.found';
/** The most planets kept: the oldest go first. */
export const MAX_FOUND = 120;

export function loadFound(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((w): w is string => typeof w === 'string').slice(0, MAX_FOUND) : [];
  } catch {
    return [];
  }
}

function save(words: string[]): void {
  try {
    if (words.length) localStorage.setItem(KEY, JSON.stringify(words));
    else localStorage.removeItem(KEY);
  } catch {
    // No storage (a private window, or full): the list lasts for this visit.
  }
}

/** Puts a word first, once, whatever its capitals. Returns the new list. */
export function addFound(words: string[], word: string): string[] {
  const key = word.toLowerCase();
  const next = [word, ...words.filter((w) => w.toLowerCase() !== key)].slice(0, MAX_FOUND);
  save(next);
  return next;
}

export function forgetFound(): string[] {
  save([]);
  return [];
}

export interface Discovery {
  id: string;
  name: string;
  hint: string;
}

const KIND_HINTS: Record<PlanetKind, [string, string]> = {
  garden: ['Garden world', 'Green land and blue seas. The most common world.'],
  gas: ['Gas giant', 'No ground at all: bands of cloud, and often rings.'],
  ocean: ['Ocean world', 'Almost all sea, with a few islands.'],
  desert: ['Desert world', 'Sand, canyons and dry seas.'],
  ice: ['Ice world', 'Frozen seas and cracked white plains.'],
  jungle: ['Jungle world', 'Thick green, warm rain, few seas.'],
  lava: ['Lava world', 'Seas of fire that glow in the dark. About 1 in 12.'],
};

/** Everything there is to find, in the order it is shown. */
export const DISCOVERIES: Discovery[] = [
  ...(Object.keys(KIND_HINTS) as PlanetKind[]).map((kind) => ({ id: `kind:${kind}`, name: KIND_HINTS[kind][0], hint: KIND_HINTS[kind][1] })),
  { id: 'rocky-rings', name: 'Rings on a rocky world', hint: 'Rings around a world you could stand on. Rare.' },
  { id: 'three-moons', name: 'Three moons', hint: 'About 1 world in 12 has three.' },
  { id: 'forests', name: 'Strange forests', hint: 'Crimson or violet forests on a world with seas.' },
  { id: 'lights', name: 'City lights', hint: 'Lights on the night side of a world with seas.' },
  ...(Object.keys(WONDERS) as WonderId[]).map((id) => ({ id: `wonder:${id}`, name: WONDERS[id].name, hint: WONDERS[id].hint })),
];

/** What this planet counts towards. */
export function discoveriesOf(planet: Planet): string[] {
  const ids = [`kind:${planet.kind}`];
  if (planet.rings && planet.kind !== 'gas') ids.push('rocky-rings');
  if (planet.moons.length === 3) ids.push('three-moons');
  if (planet.rare.some((r) => r.endsWith('forests'))) ids.push('forests');
  if (planet.lights) ids.push('lights');
  for (const id of planet.wonders) ids.push(`wonder:${id}`);
  return ids;
}

/** Which discoveries the found words add up to, each with the first word that made it. */
export function discoveredBy(words: string[]): Map<string, string> {
  const by = new Map<string, string>();
  // Oldest first, so each discovery keeps the word that found it first.
  for (const word of [...words].reverse()) {
    for (const id of discoveriesOf(planetOf(word))) if (!by.has(id)) by.set(id, word);
  }
  return by;
}

/** The rarest of the found planets. */
export function rarestOf(words: string[]): Planet | null {
  let best: Planet | null = null;
  for (const word of words) {
    const p = planetOf(word);
    if (!best || p.oneIn > best.oneIn) best = p;
  }
  return best;
}

export const TIER_ORDER: Tier[] = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
