// The planet's sound: a rush of air as it flies in, then a chord of its own
// when it arrives. Made by the browser (Web Audio), from the planet's traits:
// no sound files, nothing downloaded. Quiet, and off with one switch.
import type { Planet, PlanetKind, Tier } from './traits';

/** Steps above the root, in semitones: each kind of world has its own colour of chord. */
export const CHORDS: Record<PlanetKind, number[]> = {
  garden: [0, 4, 7, 11, 14], // major seventh: warm
  ocean: [0, 2, 7, 9, 14], // open, suspended: calm
  desert: [0, 1, 7, 8, 12], // Phrygian: dry heat
  ice: [0, 7, 11, 14, 19], // high and glassy
  lava: [0, 3, 6, 10, 12], // half-diminished: unsettled
  jungle: [0, 3, 7, 9, 14], // Dorian: lively
  gas: [0, 7, 12, 15, 19], // wide and deep
};

/** How many notes of its chord a planet plays: the rarer, the fuller. */
export const NOTES_BY_TIER: Record<Tier, number> = { Common: 3, Uncommon: 3, Rare: 4, Epic: 5, Legendary: 5 };

/** The notes a planet plays, in Hz. The same planet always plays the same notes. */
export function notesOf(planet: Planet): number[] {
  const low = planet.kind === 'gas' || planet.kind === 'lava';
  const high = planet.kind === 'ice';
  // The root, from where the planet sits in the noise: one of twelve steps.
  const step = Math.floor(((planet.offset[0] + 60) / 120) * 12) % 12;
  const root = 110 * Math.pow(2, (step + (high ? 24 : low ? 0 : 12)) / 12);
  return CHORDS[planet.kind].slice(0, NOTES_BY_TIER[planet.tier]).map((s) => root * Math.pow(2, s / 12));
}

const KEY = 'nap.sound';

export function soundWanted(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundWanted(on: boolean): void {
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, 'off');
  } catch {
    // No storage: the switch still works for this visit.
  }
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let echo: GainNode | null = null;

/** The audio graph, made on the first sound (browsers allow sound only after a tap or a key). */
function audio(): { ctx: AudioContext; master: GainNode; echo: GainNode } | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!ctx) {
    try {
      ctx = new Ctx();
    } catch {
      return null;
    }
    master = ctx.createGain();
    master.gain.value = 0.22;
    const tame = ctx.createDynamicsCompressor();
    master.connect(tame).connect(ctx.destination);
    // A soft echo, for space.
    echo = ctx.createGain();
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.31;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.38;
    const dull = ctx.createBiquadFilter();
    dull.type = 'lowpass';
    dull.frequency.value = 2200;
    echo.connect(delay).connect(dull).connect(feedback).connect(delay);
    dull.connect(master);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return { ctx, master: master!, echo: echo! };
}

/** Runs a sound, and never lets a browser's audio trouble break the app. */
function safely(play: () => void): void {
  try {
    play();
  } catch {
    // No sound, then.
  }
}

/** The rush of air as a planet flies in: noise through a filter that sweeps up, then away. */
export function whoosh(seconds: number): void {
  safely(() => rush(seconds));
}

function rush(seconds: number): void {
  const a = audio();
  if (!a) return;
  const { ctx } = a;
  const now = ctx.currentTime;
  const length = Math.ceil(ctx.sampleRate * (seconds + 0.3));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 1.4;
  band.frequency.setValueAtTime(240, now);
  band.frequency.exponentialRampToValueAtTime(2600, now + seconds * 0.7);
  band.frequency.exponentialRampToValueAtTime(500, now + seconds + 0.25);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.55, now + seconds * 0.6);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds + 0.25);
  noise.connect(band).connect(gain).connect(a.master);
  noise.start(now);
  noise.stop(now + seconds + 0.3);
}

function note(a: { ctx: AudioContext; master: GainNode; echo: GainNode }, hz: number, at: number, hold: number, type: OscillatorType, level: number): void {
  const { ctx } = a;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = hz;
  // A second voice a hair out of tune, for warmth.
  const twin = ctx.createOscillator();
  twin.type = 'sine';
  twin.frequency.value = hz * 1.004;
  const soft = ctx.createBiquadFilter();
  soft.type = 'lowpass';
  soft.frequency.value = Math.min(5000, hz * 6);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + 0.06);
  gain.gain.exponentialRampToValueAtTime(level * 0.45, at + 0.6);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + hold);
  osc.connect(soft);
  twin.connect(soft);
  soft.connect(gain);
  gain.connect(a.master);
  gain.connect(a.echo);
  osc.start(at);
  twin.start(at);
  osc.stop(at + hold + 0.05);
  twin.stop(at + hold + 0.05);
}

/** The planet's own chord as it arrives: rolled up from the root, fuller and brighter the rarer it is. */
export function chord(planet: Planet): void {
  safely(() => play(planet));
}

function play(planet: Planet): void {
  const a = audio();
  if (!a) return;
  const now = a.ctx.currentTime + 0.02;
  const notes = notesOf(planet);
  const type: OscillatorType = planet.kind === 'lava' || planet.kind === 'desert' ? 'sawtooth' : planet.kind === 'gas' ? 'triangle' : 'sine';
  const level = type === 'sawtooth' ? 0.09 : 0.16;
  notes.forEach((hz, i) => note(a, hz, now + i * 0.07, 2.8, type, level));
  // Rare and better: a sparkle of high notes on top.
  if (planet.tier === 'Rare' || planet.tier === 'Epic' || planet.tier === 'Legendary') {
    const top = notes[notes.length - 1] * 2;
    const count = planet.tier === 'Legendary' ? 8 : planet.tier === 'Epic' ? 6 : 4;
    for (let i = 0; i < count; i++) note(a, top * Math.pow(2, [0, 4, 7, 12, 16, 19, 24, 28][i] / 12) * 0.5, now + 0.35 + i * 0.085, 0.9, 'sine', 0.05);
  }
}

/** A short bright figure for a first find: a new kind of world or a wonder. */
export function discovery(): void {
  safely(chime);
}

function chime(): void {
  const a = audio();
  if (!a) return;
  const now = a.ctx.currentTime + 0.02;
  [1046.5, 1318.5, 1568, 2093].forEach((hz, i) => note(a, hz, now + i * 0.06, 0.7, 'triangle', 0.06));
}
