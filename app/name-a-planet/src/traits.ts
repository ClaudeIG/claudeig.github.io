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

export type WonderId = 'aurora' | 'glowSeas' | 'lightning' | 'comet' | 'twinSuns';
export type Tier = 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary';

/** The rare sights a planet can have, in plain words. */
export const WONDERS: Record<WonderId, { name: string; hint: string }> = {
  aurora: { name: 'Northern lights', hint: 'Curtains of light over the poles, best seen on the night side.' },
  glowSeas: { name: 'Glowing seas', hint: 'Seas that shine on the night side. Only worlds with water.' },
  lightning: { name: 'Lightning storms', hint: 'Flashes in the clouds of a gas giant.' },
  comet: { name: 'A comet', hint: 'A comet with a long tail, passing by.' },
  twinSuns: { name: 'Two suns', hint: 'A second sun, lighting the night side in its own colour.' },
};

/** From "1 in N words": where each tier starts. */
export const TIER_FROM: Record<Exclude<Tier, 'Common'>, number> = {
  Uncommon: 30,
  Rare: 200,
  Epic: 1000,
  Legendary: 10000,
};

export interface Comet {
  /** Where on its path it is, in radians. */
  phase: number;
  /** How far its path leans, in radians. */
  tilt: number;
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
  /** The rare sights it has, if any. */
  wonders: WonderId[];
  /** The colour of its northern lights. */
  aurora: Rgb | null;
  /** The colour its seas glow at night. */
  seaGlow: Rgb | null;
  lightning: boolean;
  comet: Comet | null;
  /** The colour of a second sun. */
  sun2: Rgb | null;
  /** About one word in this many makes a planet like this one. */
  oneIn: number;
  tier: Tier;
  /** One line about its character. */
  mood: string;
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
  let strangeForests = false;

  if (kind === 'garden' || kind === 'ocean') {
    const sea = between(0.55, 0.64) + hueShift;
    // One garden world in eight grows something that isn't green.
    const strange = chance(0.125);
    strangeForests = strange;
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
  // Drawn in this order since the first planet: keep it.
  const offset: [number, number, number] = [between(-60, 60), between(-60, 60), between(-60, 60)];
  const detail = between(1.25, 2.3);
  const tilt = between(-0.5, 0.5);
  const spin = between(0.045, 0.085) * (giant ? 1.5 : 1);

  // Wonders (added 2026-12-07): drawn after everything above, so no word's
  // planet changed; a few planets only gained something rare. Every roll is
  // drawn whether it is used or not, so a later addition can go after them.
  const rolls = { aurora: rnd(), auroraHue: rnd(), seas: rnd(), seaHue: rnd(), storms: rnd(), comet: rnd(), cometPhase: rnd(), cometTilt: rnd(), twin: rnd(), twinHue: rnd(), mood: rnd() };
  const odds = wonderOdds(kind);
  const wonders: WonderId[] = [];
  let aurora: Rgb | null = null;
  if (rolls.aurora < odds.aurora) {
    const h = rolls.auroraHue;
    aurora = h < 0.55 ? hsl(0.37, 0.95, 0.58) : h < 0.85 ? hsl(0.8, 0.85, 0.66) : hsl(0.98, 0.9, 0.6);
    wonders.push('aurora');
  }
  let seaGlow: Rgb | null = null;
  if (rolls.seas < odds.glowSeas) {
    seaGlow = hsl(0.45 + rolls.seaHue * 0.12, 0.95, 0.55);
    wonders.push('glowSeas');
  }
  const lightning = rolls.storms < odds.lightning;
  if (lightning) wonders.push('lightning');
  let comet: Comet | null = null;
  if (rolls.comet < odds.comet) {
    comet = { phase: rolls.cometPhase * Math.PI * 2, tilt: (rolls.cometTilt - 0.5) * 1.1 };
    wonders.push('comet');
  }
  let sun2: Rgb | null = null;
  if (rolls.twin < odds.twinSuns) {
    sun2 = rolls.twinHue < 0.5 ? hsl(0.03, 0.95, 0.6) : hsl(0.58, 0.9, 0.68);
    wonders.push('twinSuns');
  }
  for (const id of wonders) rare.push(WONDERS[id].name);

  // How many words, on average, make a planet like this one: the same kind,
  // rings or none, the same number of moons, and the same rare things. The
  // rolls are independent, so the chances multiply. Honest, not a guess.
  let chance1 = chosen.weight / KINDS.reduce((sum, k) => sum + k.weight, 0);
  if (rings) chance1 *= giant ? 0.5 : 0.07;
  chance1 *= [0.3, 0.38, 0.24, 0.08][moonCount];
  if (strangeForests) chance1 *= 0.125;
  if (lights) chance1 *= 0.1;
  for (const id of wonders) chance1 *= odds[id];
  const oneIn = Math.max(2, Math.round(1 / chance1));
  const moodLines = MOODS[kind];

  return {
    word,
    key,
    kind,
    kindName: chosen.name,
    offset,
    palette,
    cloudColor,
    atmosphere,
    seaLevel,
    clouds,
    detail,
    caps,
    glow,
    cracks: kind === 'lava' ? 1 : kind === 'ice' ? 0.75 : kind === 'desert' ? 0.4 : 0,
    lights,
    bands,
    tilt,
    spin,
    rings,
    moons,
    facts: { radiusKm, gravity, dayHours, yearDays, tempC },
    rare,
    wonders,
    aurora,
    seaGlow,
    lightning,
    comet,
    sun2,
    oneIn,
    tier: tierOf(oneIn),
    mood: moodLines[Math.floor(rolls.mood * moodLines.length)],
  };
}

/** The chance of each wonder, for a planet of this kind. */
export function wonderOdds(kind: PlanetKind): Record<WonderId, number> {
  const wet = kind === 'garden' || kind === 'ocean' || kind === 'jungle';
  return {
    aurora: 0.1,
    glowSeas: wet ? 0.15 : 0,
    lightning: kind === 'gas' ? 0.25 : 0,
    comet: 0.06,
    twinSuns: 0.04,
  };
}

export const TIERS: { tier: Tier; from: number }[] = [
  { tier: 'Legendary', from: TIER_FROM.Legendary },
  { tier: 'Epic', from: TIER_FROM.Epic },
  { tier: 'Rare', from: TIER_FROM.Rare },
  { tier: 'Uncommon', from: TIER_FROM.Uncommon },
  { tier: 'Common', from: 0 },
];

/** Common, Uncommon, Rare, Epic or Legendary, from "1 in N words". */
export function tierOf(oneIn: number): Tier {
  return (TIERS.find((t) => oneIn >= t.from) ?? TIERS[TIERS.length - 1]).tier;
}

const MOODS: Record<PlanetKind, string[]> = {
  garden: [
    'Easygoing, green and good company.',
    'Mild weather, long walks, no drama.',
    'The kind of world you’d move to.',
    'Soft hills, blue seas, a bit of everything.',
  ],
  ocean: [
    'Calm on top, full of secrets underneath.',
    'Mostly sea, and happy that way.',
    'Deep, blue and hard to read.',
    'Every shore is a beach.',
  ],
  desert: [
    'Patient, sun-baked and quietly tough.',
    'Golden, dry and in no hurry.',
    'Hot days, cold nights, endless dunes.',
    'Says little, sees everything.',
  ],
  ice: [
    'Cool on the outside, deep inside.',
    'Bright, crisp and a little distant.',
    'Frozen seas and perfect silence.',
    'Hard to warm up to, impossible to forget.',
  ],
  lava: [
    'Hot-headed, bright and impossible to ignore.',
    'Glows in the dark, burns through everything.',
    'Never boring, rarely calm.',
    'All fire, no chill.',
  ],
  jungle: [
    'Wild, warm and always growing.',
    'Loud, green and full of life.',
    'Rains every afternoon, blooms every morning.',
    'Untamed and proud of it.',
  ],
  gas: [
    'Big presence, soft centre.',
    'Huge, stormy and secretly gentle.',
    'No ground to stand on, all atmosphere.',
    'Takes up space and fills the sky.',
  ],
};

/** The planet's numbers, said the way you'd tell a friend. */
export function funFactsOf(planet: Planet): string[] {
  const f = planet.facts;
  const n = (x: number) => x.toLocaleString('en-US');
  const year =
    f.yearDays < 365
      ? `A year is ${n(f.yearDays)} days: ${(365.25 / f.yearDays).toFixed(1)} birthdays every Earth year.`
      : `A year is ${n(f.yearDays)} days: a birthday every ${(f.yearDays / 365.25).toFixed(1)} Earth years.`;
  const g = f.gravity;
  const weight =
    g >= 0.95 && g <= 1.05
      ? `Gravity ${g.toFixed(2)} g: it feels just like home.`
      : g < 1
        ? `Gravity ${g.toFixed(2)} g: you’d jump ${(1 / g).toFixed(1)} times as high.`
        : `Gravity ${g.toFixed(2)} g: you’d weigh ${g.toFixed(1)} times as much.`;
  const t = f.tempC;
  const feel =
    t < -89
      ? 'colder than anywhere on Earth'
      : t < 0
        ? 'below freezing'
        : t < 18
          ? 'jacket weather'
          : t < 36
            ? 'T-shirt weather'
            : t < 57
              ? 'a heatwave every day'
              : t < 100
                ? 'hotter than anywhere on Earth'
                : t < 327
                  ? 'hot enough to boil water'
                  : t < 1085
                    ? 'hot enough to melt lead'
                    : 'hot enough to melt copper';
  return [`A day lasts ${f.dayHours} hours.`, year, weight, `${n(t)} °C: ${feel}.`, `${n(f.radiusKm)} km from its centre to its ${planet.kind === 'gas' ? 'cloud tops' : 'surface'}.`];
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
