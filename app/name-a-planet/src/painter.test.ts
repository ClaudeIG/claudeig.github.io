// The painter and the browser's WebGL context: a phone takes the context away when the
// page goes to the background, and the planet has to come back with it.
import { describe, expect, it, vi } from 'vitest';
import { makePainter } from './renderer';
import { planetOf } from './traits';

/** A stand-in for a canvas and its WebGL2 context: counts what matters, and can be lost and given back. */
function fakeCanvas() {
  const calls = { programs: 0, draws: 0, deleted: 0 };
  let lost = false;
  const listeners = new Map<string, Set<(e: Event) => void>>();
  const known: Record<string, unknown> = {
    isContextLost: () => lost,
    createProgram: () => {
      calls.programs++;
      return {};
    },
    createShader: () => ({}),
    createBuffer: () => ({}),
    getShaderParameter: () => !lost,
    getProgramParameter: () => !lost,
    getAttribLocation: () => 0,
    getUniformLocation: () => ({}),
    drawArrays: () => {
      calls.draws++;
    },
    deleteProgram: () => {
      calls.deleted++;
    },
  };
  // Every other method does nothing; every constant is a number.
  const gl = new Proxy(known, {
    get: (target, key) => (typeof key === 'string' && key in target ? target[key] : typeof key === 'string' && /^[A-Z_0-9]+$/.test(key) ? 1 : () => null),
  });
  const canvas = {
    width: 300,
    height: 300,
    getContext: () => gl,
    addEventListener: (type: string, fn: (e: Event) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: (e: Event) => void) => {
      listeners.get(type)?.delete(fn);
    },
  };
  const fire = (type: 'webglcontextlost' | 'webglcontextrestored') => {
    const event = { preventDefault: vi.fn() };
    lost = type === 'webglcontextlost';
    listeners.get(type)?.forEach((fn) => fn(event as unknown as Event));
    return event;
  };
  return { canvas: canvas as unknown as HTMLCanvasElement, calls, fire, listeners };
}

describe('a WebGL context the browser takes away', () => {
  const pose = { time: 1, yaw: 0, pitch: 0 };
  const fit = { zoom: 1, lift: 0 };

  it('draws nothing while it is gone, asks for it back, and draws again when it returns', () => {
    const { canvas, calls, fire } = fakeCanvas();
    const back = vi.fn();
    const painter = makePainter(canvas, false, back)!;
    painter.paint(planetOf('Berlin'), pose, fit);
    expect(calls).toMatchObject({ programs: 1, draws: 1 });

    // A phone puts the page in the background. Without preventDefault() the context never returns.
    expect(fire('webglcontextlost').preventDefault).toHaveBeenCalled();
    expect(painter.ready()).toBe(false);
    painter.paint(planetOf('Berlin'), pose, fit);
    expect(calls.draws).toBe(1);

    fire('webglcontextrestored');
    expect(painter.ready()).toBe(true);
    expect(back).toHaveBeenCalledTimes(1);
    painter.paint(planetOf('Berlin'), pose, fit);
    expect(calls).toMatchObject({ programs: 2, draws: 2 });
  });

  it('leaves the context alive when the view is taken down, so the same canvas can be drawn in again', () => {
    const { canvas, calls, listeners } = fakeCanvas();
    makePainter(canvas)!.dispose();
    expect(calls.deleted).toBe(1);
    expect([...listeners.values()].every((set) => set.size === 0)).toBe(true);
    // React mounts a view twice in development: the second one must get a working painter.
    const again = makePainter(canvas)!;
    again.paint(planetOf('Luna'), pose, fit);
    expect(calls.draws).toBe(1);
  });

  it('is no painter at all where there is no WebGL2', () => {
    expect(makePainter({ getContext: () => null } as unknown as HTMLCanvasElement)).toBeNull();
  });
});
