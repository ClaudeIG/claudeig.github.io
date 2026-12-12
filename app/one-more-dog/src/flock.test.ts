import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FIELD,
  TICKS_PER_SECOND,
  createFlock,
  decodePath,
  drover,
  encodePath,
  homeCount,
  pathAt,
  recorder,
  step,
  type Flock,
  type Vec,
} from './flock';

const START: Vec = { x: 500, y: 960 };

/** One run of `seconds`: the dogs of earlier runs replay, and a stand-in player drives a new one. */
function run(seed: number, sheep: number, seconds: number, earlier: Uint8Array[], lane: [number, number] = [0, 1]) {
  const flock = createFlock(seed, sheep);
  const rec = recorder();
  let dog = { ...START };
  for (let t = 0; t < seconds * TICKS_PER_SECOND; t++) {
    dog = drover(flock, dog, lane);
    rec.add(dog);
    const ghosts = earlier.map((p) => pathAt(p, t)!);
    step(flock, [...ghosts, dog]);
  }
  return { flock, path: rec.path() };
}

const settled = (flock: Flock) => Array.from(flock.pos).every((v) => Number.isFinite(v));

describe('the flock', () => {
  it('is the same flock for the same seed, and another for another', () => {
    const a = createFlock(7, 120);
    const b = createFlock(7, 120);
    const c = createFlock(8, 120);
    expect(Array.from(a.pos)).toEqual(Array.from(b.pos));
    expect(Array.from(a.pos)).not.toEqual(Array.from(c.pos));
  });

  it('plays out the same when the dog does the same', () => {
    const one = run(3, 100, 10, []);
    const two = run(3, 100, 10, []);
    expect(Array.from(one.flock.pos)).toEqual(Array.from(two.flock.pos));
    expect(homeCount(one.flock)).toBe(homeCount(two.flock));
  });

  it('runs from a dog', () => {
    const flock = createFlock(5, 1);
    flock.pos[0] = 500;
    flock.pos[1] = 600;
    const dog = { x: 500, y: 660 };
    for (let t = 0; t < 60; t++) step(flock, [dog]);
    expect(flock.pos[1]).toBeLessThan(560); // away from the dog, which is below it
    expect(flock.fear[0]).toBeGreaterThan(0);
  });

  it('grazes where it is when no dog is near: nobody leaves the field, nobody walks home alone', () => {
    const flock = createFlock(11, 150);
    for (let t = 0; t < 20 * TICKS_PER_SECOND; t++) step(flock, []);
    expect(settled(flock)).toBe(true);
    expect(homeCount(flock)).toBe(0);
    for (let i = 0; i < flock.count; i++) {
      expect(flock.pos[i * 2]).toBeGreaterThanOrEqual(0);
      expect(flock.pos[i * 2]).toBeLessThanOrEqual(DEFAULT_FIELD.w);
      expect(flock.pos[i * 2 + 1]).toBeGreaterThanOrEqual(0);
      expect(flock.pos[i * 2 + 1]).toBeLessThanOrEqual(DEFAULT_FIELD.h);
    }
  });

  it('keeps sheep from standing on each other', () => {
    const flock = createFlock(2, 200);
    for (let t = 0; t < 5 * TICKS_PER_SECOND; t++) step(flock, []);
    let stacked = 0;
    for (let i = 0; i < flock.count; i++) {
      for (let j = i + 1; j < flock.count; j++) {
        if (Math.hypot(flock.pos[i * 2] - flock.pos[j * 2], flock.pos[i * 2 + 1] - flock.pos[j * 2 + 1]) < 6) stacked++;
      }
    }
    expect(stacked).toBeLessThan(5);
  });

  it('can be driven home by one dog, a few at a time', () => {
    const { flock } = run(3, 100, 30, []);
    expect(settled(flock)).toBe(true);
    expect(homeCount(flock)).toBeGreaterThan(5);
    expect(homeCount(flock)).toBeLessThan(100); // one dog in 30 seconds is not enough: that is the game
  });
});

describe('one more dog', () => {
  it('gets more sheep home when the dog of an earlier run replays beside a new one', () => {
    const first = run(3, 100, 30, [], [0, 0.5]);
    const second = run(3, 100, 30, [first.path], [0.5, 1]);
    const third = run(3, 100, 30, [first.path, second.path]);
    expect(homeCount(second.flock)).toBeGreaterThan(homeCount(first.flock));
    expect(homeCount(third.flock)).toBeGreaterThanOrEqual(homeCount(second.flock));
  });
});

describe('a run kept for a link', () => {
  it('keeps ten places a second, a byte for each axis', () => {
    const { path } = run(3, 20, 30, []);
    expect(path.length).toBe(30 * 10 * 2);
    expect(encodePath(path).length).toBeLessThanOrEqual(800);
  });

  it('comes back from its text as it went in', () => {
    const { path } = run(4, 20, 5, []);
    const back = decodePath(encodePath(path));
    expect(back && Array.from(back)).toEqual(Array.from(path));
    expect(decodePath('not a path!')).toBeNull();
  });

  it('puts a replayed dog within a few units of where it really was', () => {
    const rec = recorder();
    const real: Vec[] = [];
    for (let t = 0; t < 120; t++) {
      const at = { x: 100 + t * 4, y: 900 - t * 3 };
      real.push(at);
      rec.add(at);
    }
    const path = rec.path();
    for (const t of [0, 7, 60, 113]) {
      const at = pathAt(path, t)!;
      expect(Math.hypot(at.x - real[t].x, at.y - real[t].y)).toBeLessThan(6);
    }
    expect(pathAt(new Uint8Array(0), 3)).toBeNull();
    expect(pathAt(path, 100000)).toEqual(pathAt(path, 119 - (119 % 6)));
  });
});
