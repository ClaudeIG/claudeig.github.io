// A word in, a planet out. The same word always makes the same planet, on
// every device: everything here is worked out from a hash of the word, with
// no clock and no Math.random(). The word itself never leaves the page.

export type PlanetKind = 'garden' | 'ocean' | 'desert' | 'ice' | 'lava' | 'gas' | 'jungle';
export type Rgb = [number, number, number];

export interface Moon {
  /** Radius, in planet radii. */
  size: number;
  /** Distance of its orbit from the planet's centre, in planet radii. */
  orbit: number;
  /** Where on its orbit it starts, in radians. */
  phase: number;
  /** Radians per second. */
  speed: number;
}

export interface Rings {
  inner: number;
  outer: number;
  color: Rgb;
  /** Seeds the pattern of bands. */
  grain: number;
}

export interface Planet {
  /** The word as typed, tidied up: what the page shows. */
  word: string;
  /** The word as hashed: lower case, so "Dana" and "dana" share a planet. */
  key: string;
  kind: PlanetKind;
  kindName: string;
  /** Where in the noise this planet's surface is cut from. */
  offset: [number, number, number];
  /** Deep sea, shallow sea, low land, high land, peaks. For a gas giant: four bands and its storms. */
  palette: [Rgb, Rgb, Rgb, Rgb, Rgb];
  cloudColor: Rgb;
  atmosphere: Rgb;
  /** 0 to 1: the share of the surface under the sea (or lava, or ice sheet). */
  seaLevel: number;
  /** 0 to 1. */
  clouds: number;
  /** How fine the continents are. */
  detail: number;
  /** 0 to 1: how far the polar caps reach. */
  caps: number;
  /** 0 or more: how much the sea glows by itself (lava). */
  glow: number;
  /** 0 to 1: fine lines across the land (cracks in ice, canyons, glowing seams of lava). */
  cracks: number;
  /** Lights on the night side. */
  lights: boolean;
  /** Bands across a gas giant. */
  bands: number;
  /** Axial tilt, in radians. */
  tilt: number;
  /** Radians per second, as shown (far faster than the day below). */
  spin: number;
  rings: Rings | null;
  moons: Moon[];
  facts: {
    radiusKm: number;
    gravity: number;
    dayHours: number;
    yearDays: number;
    tempC: number;
  };
  /** What few planets have, in plain words. Empty for most. */
  rare: string[];
}

export const MAX_WORD = 24;

/** Tidies what someone typed: one line, single spaces, at most 24 characters. */
export function cleanWord(input: string): string {
  const flat = input.normalize('NFKC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(flat).slice(0, MAX_WORD).join('').trim();
}

/** The form that is hashed. */
export function wordKey(input: string): string {
  return cleanWord(input).toLowerCase();
}

// cyrb128 and sfc32: small, well-known public-domain hash and generator.
function hash128(text: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  return [h1 >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
}

function generator(seed: [number, number, number, number]): () => number {
  let [a, b, c, d] = seed;
  const next = () => {
    a |= 0;
    b |= 0;
    c |= 0;
    d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 12; i++) next();
  return next;
}

/** h in turns (0 to 1), s and l from 0 to 1. */
export function hsl(h: number, s: number, l: number): Rgb {
  const hue = ((h % 1) + 1) % 1;
  const f = (n: number) => {
    const k = (n + hue * 12) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

const KINDS: { kind: PlanetKind; name: string; weight: number }[] = [
  { kind: 'garden', name: 'Garden world', weight: 24 },
  { kind: 'gas', name: 'Gas giant', weight: 18 },
  { kind: 'ocean', name: 'Ocean world', weight: 14 },
  { kind: 'desert', name: 'Desert world', weight: 14 },
  { kind: 'ice', name: 'Ice world', weight: 12 },
  { kind: 'jungle', name: 'Jungle world', weight: 10 },
  { kind: 'lava', name: 'Lava world', weight: 8 },
];

/** The one planet a word makes. An empty word gives the planet of "?". */
export function planetOf(input: string): Planet {
  const word = cleanWord(input) || '?';
  const key = word.toLowerCase();
  const rnd = generator(hash128(key));
  const between = (lo: number, hi: number) => lo + (hi - lo) * rnd();
  const chance = (p: number) => rnd() < p;

  let pick = rnd() * KINDS.reduce((sum, k) => sum + k.weight, 0);
  let chosen = KINDS[0];
  for (const k of KINDS) {
    pick -= k.weight;
    if (pick < 0) {
      chosen = k;
      break;
    }
  }
  const kind = chosen.kind;
  const rare: string[] = [];

  // The look. Every kind keeps a family resemblance and still has room to differ.
  let palette: Planet['palette'];
  let cloudColor: Rgb = [1, 1, 1];
  let atmosphere: Rgb;
  let seaLevel: number;
  let clouds: number;
  let caps = 0;
  let glow = 0;
  let lights = false;
  let bands = 0;
  let tempC: number;
  const hueShift = between(-0.04, 0.04);

  if (kind === 'garden' || kind === 'ocean') {
    const sea = between(0.55, 0.64) + hueShift;
    // One garden world in eight grows something that isn't green.
    const strange = chance(0.125);
    const leaf = strange ? between(0.72, 0.95) : between(0.22, 0.36);
    if (strange) rare.push(leaf > 0.84 ? 'Crimson forests' : 'Violet forests');
    palette = [
      hsl(sea + 0.03, 0.75, 0.13),
      hsl(sea - 0.06, 0.7, 0.36),
      hsl(leaf, between(0.4, 0.6), between(0.24, 0.32)),
      hsl(between(0.07, 0.12), 0.35, between(0.34, 0.44)),
      hsl(0.6, 0.1, 0.92),
    ];
    atmosphere = hsl(sea - 0.03, 0.85, 0.62);
    seaLevel = kind === 'ocean' ? between(0.68, 0.8) : between(0.5, 0.62);
    clouds = between(0.25, 0.65);
    caps = between(0.05, 0.3);
    tempC = Math.round(between(4, 31));
    lights = chance(0.1);
    if (lights) rare.push('City lights on the night side');
  } else if (kind === 'jungle') {
    const leaf = between(0.26, 0.42);
    palette = [
      hsl(leaf + 0.12, 0.6, 0.12),
      hsl(leaf + 0.08, 0.6, 0.28),
      hsl(leaf, 0.65, 0.2),
      hsl(leaf - 0.08, 0.6, 0.34),
      hsl(leaf - 0.14, 0.5, 0.6),
    ];
    cloudColor = hsl(leaf - 0.12, 0.35, 0.86);
    atmosphere = hsl(leaf - 0.05, 0.7, 0.6);
    seaLevel = between(0.36, 0.5);
    clouds = between(0.5, 0.8);
    tempC = Math.round(between(29, 58));
  } else if (kind === 'desert') {
    const sand = between(0.02, 0.12) + hueShift;
    palette = [
      hsl(sand - 0.03, 0.45, 0.2),
      hsl(sand - 0.01, 0.5, 0.33),
      hsl(sand + 0.02, 0.58, 0.5),
      hsl(sand + 0.035, 0.5, 0.66),
      hsl(sand + 0.05, 0.35, 0.84),
    ];
    cloudColor = hsl(sand + 0.04, 0.4, 0.9);
    atmosphere = hsl(sand + 0.03, 0.7, 0.66);
    seaLevel = between(0.2, 0.36);
    clouds = between(0.05, 0.3);
    caps = chance(0.4) ? between(0.05, 0.16) : 0;
    tempC = Math.round(between(38, 140));
  } else if (kind === 'ice') {
    const frost = between(0.5, 0.62) + hueShift;
    palette = [
      hsl(frost + 0.04, 0.55, 0.2),
      hsl(frost, 0.5, 0.48),
      hsl(frost - 0.02, 0.35, 0.78),
      hsl(frost - 0.04, 0.2, 0.9),
      hsl(0, 0, 0.99),
    ];
    atmosphere = hsl(frost - 0.02, 0.7, 0.72);
    seaLevel = between(0.3, 0.5);
    clouds = between(0.15, 0.5);
    caps = between(0.3, 0.6);
    tempC = Math.round(between(-190, -35));
  } else if (kind === 'lava') {
    const fire = between(0.01, 0.075);
    palette = [
      hsl(fire + 0.045, 1, 0.56),
      hsl(fire, 0.95, 0.42),
      hsl(fire - 0.01, 0.25, 0.09),
      hsl(fire + 0.02, 0.12, 0.2),
      hsl(fire + 0.04, 0.1, 0.34),
    ];
    cloudColor = hsl(fire, 0.12, 0.26);
    atmosphere = hsl(fire, 0.95, 0.52);
    seaLevel = between(0.42, 0.56);
    clouds = between(0, 0.2);
    glow = between(0.8, 1.3);
    tempC = Math.round(between(520, 1900));
  } else {
    // A gas giant: two related hues and a contrast for its storms.
    const hue = rnd();
    const step = between(0.03, 0.09) * (chance(0.5) ? 1 : -1);
    const sat = between(0.3, 0.7);
    palette = [
      hsl(hue, sat, 0.72),
      hsl(hue + step, sat * 0.9, 0.52),
      hsl(hue + step * 2, sat * 0.8, 0.36),
      hsl(hue - step, sat * 0.6, 0.84),
      hsl(hue + 0.45, 0.7, 0.55),
    ];
    atmosphere = hsl(hue + step, 0.7, 0.68);
    seaLevel = 0;
    clouds = 0;
    bands = Math.round(between(5, 13));
    tempC = Math.round(between(-210, -90));
  }

  const giant = kind === 'gas';
  let rings: Rings | null = null;
  if (chance(giant ? 0.5 : 0.07)) {
    const inner = between(1.3, 1.6);
    rings = {
      inner,
      outer: inner + between(0.45, 1.0),
      color: hsl(giant ? rnd() : between(0.05, 0.14), between(0.12, 0.4), between(0.62, 0.8)),
      grain: between(0, 100),
    };
    if (!giant) rare.push('Rings around a rocky world');
  }

  const moonRoll = rnd();
  const moonCount = moonRoll < 0.3 ? 0 : moonRoll < 0.68 ? 1 : moonRoll < 0.92 ? 2 : 3;
  const moons: Moon[] = [];
  let orbit = (rings ? rings.outer : 1.4) + between(0.45, 0.8);
  for (let i = 0; i < moonCount; i++) {
    const size = between(0.06, 0.15);
    moons.push({ size, orbit, phase: between(0, Math.PI * 2), speed: between(0.1, 0.22) / Math.sqrt(orbit) });
    orbit += between(0.5, 0.9);
  }
  if (moonCount === 3) rare.push('Three moons');

  const radiusKm = Math.round(giant ? between(21000, 82000) : between(2300, 9800));
  const density = giant ? between(0.12, 0.3) : between(0.7, 1.25);
  const gravity = Math.round(((radiusKm / 6371) * density) * 100) / 100;
  const dayHours = Math.round(giant ? between(8, 19) : between(9, 70));
  const yearDays = Math.round(giant ? between(2800, 62000) : between(70, 1900));

  return {
    word,
    key,
    kind,
    kindName: chosen.name,
    offset: [between(-60, 60), between(-60, 60), between(-60, 60)],
    palette,
    cloudColor,
    atmosphere,
    seaLevel,
    clouds,
    detail: between(1.25, 2.3),
    caps,
    glow,
    cracks: kind === 'lava' ? 1 : kind === 'ice' ? 0.75 : kind === 'desert' ? 0.4 : 0,
    lights,
    bands,
    tilt: between(-0.5, 0.5),
    spin: between(0.045, 0.085) * (giant ? 1.5 : 1),
    rings,
    moons,
    facts: { radiusKm, gravity, dayHours, yearDays, tempC },
    rare,
  };
}

/** One line about a planet, for a label or a message: "an ice world with rings and 2 moons". */
export function summaryOf(planet: Planet): string {
  const kind = planet.kindName.toLowerCase();
  const article = /^[aeiou]/.test(kind) ? 'an' : 'a';
  const moons = planet.moons.length === 0 ? 'no moons' : planet.moons.length === 1 ? '1 moon' : `${planet.moons.length} moons`;
  return `${article} ${kind} with ${planet.rings ? 'rings and ' : ''}${moons}`;
}

// The link: the word sits after the "#", which browsers never send to a
// server, so no word reaches the site's host or its analytics.
export function wordToHash(word: string): string {
  const clean = cleanWord(word);
  return clean ? `#${encodeURIComponent(clean)}` : '';
}

export function wordFromHash(hash: string): string {
  const raw = hash.replace(/^#/, '');
  if (!raw) return '';
  try {
    return cleanWord(decodeURIComponent(raw));
  } catch {
    return cleanWord(raw);
  }
}
