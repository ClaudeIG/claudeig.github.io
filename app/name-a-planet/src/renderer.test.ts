import { describe, expect, it } from 'vitest';
import { ARRIVAL, arrivalOf, frameOf, SHOCK_AT, SHOCK_FOR, shockOf, TIER_LIGHT, uniformsOf, warpOf } from './renderer';
import { planetOf } from './traits';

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

describe('the arrival', () => {
  it('streaks the stars only while the planet flies in', () => {
    expect(warpOf(0)).toBe(1);
    expect(warpOf(ARRIVAL / 2)).toBeGreaterThan(0);
    expect(warpOf(ARRIVAL / 2)).toBeLessThan(1);
    expect(warpOf(ARRIVAL)).toBe(0);
    expect(warpOf(30)).toBe(0);
  });

  it('runs a ring of light once, after it lands, and only for a planet that is not common', () => {
    expect(shockOf(0)).toBe(0);
    expect(shockOf(SHOCK_AT + SHOCK_FOR / 2)).toBeCloseTo(0.5);
    expect(shockOf(SHOCK_AT + SHOCK_FOR + 0.01)).toBe(0);
    const mid = { time: 2, yaw: 0, pitch: 0, shock: 0.5 };
    expect(uniformsOf(planetOf('Idan'), mid).uShock).toEqual([0, 0, 0, 0]);
    expect(TIER_LIGHT.Common).toBeNull();
    const epic = uniformsOf(planetOf('Mars'), mid).uShock;
    expect(epic.slice(0, 3)).toEqual(TIER_LIGHT.Epic);
    expect(epic[3]).toBe(0.5);
  });

  it('tells the shader about each wonder only when the planet has it', () => {
    const pose = { time: 1, yaw: 0, pitch: 0 };
    const tel = uniformsOf(planetOf('Tel Aviv'), pose);
    expect([tel.uComet[3], tel.uSun2[3], tel.uSeaGlow[3], tel.uAurora[3], tel.uLightning]).toEqual([1, 1, 1, 0, 0]);
    const plain = uniformsOf(planetOf('Idan'), pose);
    expect([plain.uComet[3], plain.uSun2[3], plain.uSeaGlow[3], plain.uAurora[3], plain.uLightning]).toEqual([0, 0, 0, 0, 0]);
    expect(Math.hypot(...tel.uSun2.slice(0, 3))).toBeCloseTo(1, 6);
  });
});
