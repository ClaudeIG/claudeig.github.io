import { describe, expect, it } from 'vitest';
import { ARRIVAL, arrivalOf, frameOf } from './renderer';

describe('where the planet sits', () => {
  it('fills a square stage, a little above the middle', () => {
    expect(frameOf(500, 500)).toEqual({ zoom: 1, lift: 0.055 });
  });

  it("moves up into a phone's tall stage, a little smaller, so the name under it stays clear", () => {
    const phone = frameOf(358, 456);
    expect(phone.zoom).toBeGreaterThan(1);
    expect(phone.zoom).toBeLessThan(1.1);
    expect(phone.lift).toBeGreaterThan(0.08);
  });

  it('is smaller and higher on a wide stage, so the name under it stays clear', () => {
    const wide = frameOf(976, 558);
    expect(wide.zoom).toBeCloseTo(1.22);
    expect(wide.lift).toBeCloseTo(0.165);
    const middle = frameOf(700, 558);
    expect(middle.zoom).toBeGreaterThan(1);
    expect(middle.zoom).toBeLessThan(wide.zoom);
  });

  it('survives a stage with no size yet', () => {
    const f = frameOf(0, 0);
    expect(Number.isFinite(f.zoom) && Number.isFinite(f.lift)).toBe(true);
  });
});

describe('a new planet flying in', () => {
  it('starts far off, comes steadily closer and stops where it belongs', () => {
    expect(arrivalOf(0)).toBeCloseTo(3.4);
    let before = arrivalOf(0);
    for (let t = 0.1; t <= ARRIVAL; t += 0.1) {
      const now = arrivalOf(t);
      expect(now).toBeLessThan(before);
      before = now;
    }
    expect(arrivalOf(ARRIVAL)).toBe(1);
    expect(arrivalOf(60)).toBe(1);
  });
});
