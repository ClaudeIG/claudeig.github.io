// Draws one planet in a canvas with WebGL2, and lets a finger, a mouse or the
// arrow keys turn it. No library. The numbers the shader needs are worked out
// in uniformsOf(), a plain function, so they can be tested without a browser.
import { FRAGMENT, VERTEX } from './shader';
import type { Planet, Rgb, Tier } from './traits';

export type Mat3 = [number, number, number, number, number, number, number, number, number];

/** Column-major, as WebGL wants it: rotation about x by a, then about y by b. */
export function viewMatrix(yaw: number, pitch: number, roll: number): Mat3 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  // R = Ry(yaw) * Rx(pitch) * Rz(roll)
  const m00 = cy * cr + sy * sp * sr;
  const m01 = -cy * sr + sy * sp * cr;
  const m02 = sy * cp;
  const m10 = cp * sr;
  const m11 = cp * cr;
  const m12 = -sp;
  const m20 = -sy * cr + cy * sp * sr;
  const m21 = sy * sr + cy * sp * cr;
  const m22 = cy * cp;
  return [m00, m10, m20, m01, m11, m21, m02, m12, m22];
}

export function apply(m: Mat3, v: [number, number, number]): [number, number, number] {
  return [
    m[0] * v[0] + m[3] * v[1] + m[6] * v[2],
    m[1] * v[0] + m[4] * v[1] + m[7] * v[2],
    m[2] * v[0] + m[5] * v[1] + m[8] * v[2],
  ];
}

export interface Pose {
  /** Seconds since the planet appeared. */
  time: number;
  /** How far the visitor has turned the view, in radians. */
  yaw: number;
  pitch: number;
  /** 0 to 1: stars streaking past as the planet arrives. */
  warp?: number;
  /** 0 to 1: how far the ring of light after a find has gone (0: none). */
  shock?: number;
}

/** The colour of each tier's ring of light; a common planet has none. */
export const TIER_LIGHT: Record<Tier, Rgb | null> = {
  Common: null,
  Uncommon: [0.35, 0.8, 0.55],
  Rare: [0.4, 0.68, 1.0],
  Epic: [0.78, 0.5, 1.0],
  Legendary: [1.0, 0.78, 0.35],
};

const unit = (v: [number, number, number]): [number, number, number] => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
// Where the sights of the sky sit on the screen when nobody has turned the view.
const SUN2_LIGHT = unit([0.75, 0.35, -0.55]);
const SUN2_SKY = unit([0.3, 0.33, -2.2]);
const COMET_SKY = unit([-0.25, 0.37, -2.2]);
const COMET_TAIL: [number, number, number] = [-0.8, -0.6, 0];

// The sun sits up and to the left of the camera, a little in front: a planet
// is always lit as a fat crescent with a night side to look at.
const SUN_IN_VIEW: [number, number, number] = [-0.8, 0.38, 0.3];

/** Everything the shader needs for one frame of one planet. */
export function uniformsOf(planet: Planet, pose: Pose) {
  const view = viewMatrix(pose.yaw, pose.pitch + 0.22, planet.tilt);
  const angle = pose.time * planet.spin;
  const spin: Mat3 = [Math.cos(angle), 0, Math.sin(angle), 0, 1, 0, -Math.sin(angle), 0, Math.cos(angle)];
  const sun = apply(view, unit(SUN_IN_VIEW));
  // The comet is far off in the sky, and stays in sight however the planet is turned.
  const rest = view;
  const comet = planet.comet;
  const cometAt = comet ? apply(rest, unit([COMET_SKY[0] + Math.sin(comet.phase) * 0.06, COMET_SKY[1] + comet.tilt * 0.05, COMET_SKY[2]])) : [0, 0, 0];
  const shockColor = TIER_LIGHT[planet.tier];
  const shock = pose.shock ?? 0;
  // Far enough to keep the planet, or its rings, inside the short side of the screen.
  const reach = planet.rings ? planet.rings.outer * 0.92 : 1.25;
  const dist = reach * 4.6;
  const moons: number[] = [];
  for (let i = 0; i < 3; i++) {
    const moon = planet.moons[i];
    if (!moon) {
      moons.push(0, 0, 0, 0);
      continue;
    }
    const a = moon.phase + pose.time * moon.speed;
    moons.push(Math.cos(a) * moon.orbit, Math.sin(a * 0.5 + i) * 0.06 * moon.orbit, Math.sin(a) * moon.orbit, moon.size);
  }
  return {
    uTime: pose.time,
    uView: view,
    uSpin: spin,
    uSun: sun,
    uDist: dist,
    uOffset: planet.offset,
    uPal: planet.palette.flat(),
    uCloudCol: planet.cloudColor,
    uAtmo: planet.atmosphere,
    uSea: planet.seaLevel,
    uClouds: planet.clouds,
    uDetail: planet.detail,
    uCaps: planet.caps,
    uGlow: planet.glow,
    uLights: planet.lights ? 1 : 0,
    uCracks: planet.cracks,
    uBands: planet.bands,
    uRing: planet.rings ? [planet.rings.inner, planet.rings.outer, planet.rings.grain, 1] : [0, 0, 0, 0],
    uRingCol: planet.rings ? planet.rings.color : [0, 0, 0],
    uMoons: moons,
    uAurora: planet.aurora ? [...planet.aurora, 1] : [0, 0, 0, 0],
    uSeaGlow: planet.seaGlow ? [...planet.seaGlow, 1] : [0, 0, 0, 0],
    uLightning: planet.lightning ? 1 : 0,
    uComet: comet ? [...cometAt, 1] : [0, 0, 0, 0],
    uCometTail: apply(rest, unit(COMET_TAIL)),
    uSun2: planet.sun2 ? [...apply(view, SUN2_LIGHT), 1] : [0, 0, 0, 0],
    uSun2Col: planet.sun2 ?? [0, 0, 0],
    uSun2Sky: apply(view, SUN2_SKY),
    uWarp: pose.warp ?? 0,
    uShock: shockColor && shock > 0 && shock < 1 ? [...shockColor.map((c) => c * (planet.tier === 'Uncommon' ? 0.6 : 1)), shock] : [0, 0, 0, 0],
  };
}

type Uniforms = ReturnType<typeof uniformsOf>;
const VEC4 = new Set(['uRing', 'uMoons', 'uAurora', 'uSeaGlow', 'uComet', 'uSun2', 'uShock']);
const MAT3 = new Set(['uView', 'uSpin']);

/**
 * Where the planet sits in a canvas of this size (CSS pixels). On a tall or
 * square stage it fills the short side; on a wide one it is a little smaller
 * and higher, so the name under it doesn't cover its lower edge.
 */
export function frameOf(width: number, height: number): { zoom: number; lift: number } {
  const aspect = Math.max(1, width) / Math.max(1, height);
  const wide = Math.max(0, Math.min(1, (aspect - 1) * 1.5));
  // A phone's tall stage has room above: the planet moves up into it, a little smaller.
  const tall = Math.max(0, Math.min(1, (1 / aspect - 1) * 2));
  return { zoom: 1 + 0.22 * wide + 0.1 * tall, lift: 0.055 + 0.11 * wide + 0.07 * tall };
}

/** How long a new planet takes to fly in, in seconds. */
export const ARRIVAL = 1.4;

/** How strongly the stars streak past, `t` seconds after a planet appears (0 once it is there). */
export function warpOf(t: number): number {
  const k = Math.max(0, Math.min(1, t / ARRIVAL));
  return Math.pow(1 - k, 1.5);
}

/** When the ring of light starts, after a planet appears, and how long it runs, in seconds. */
export const SHOCK_AT = ARRIVAL * 0.85;
export const SHOCK_FOR = 1.8;

/** How far the ring of light has gone, `t` seconds after a planet appears (0: not yet or over). */
export function shockOf(t: number): number {
  const s = (t - SHOCK_AT) / SHOCK_FOR;
  return s > 0 && s < 1 ? s : 0;
}

/**
 * How much farther away the camera is, `t` seconds after a planet appears:
 * it starts small and far off and slows as it arrives (1 once it is there).
 */
export function arrivalOf(t: number): number {
  const k = Math.max(0, Math.min(1, t / ARRIVAL));
  return 1 + 2.4 * Math.pow(1 - k, 3);
}

export interface PlanetView {
  setPlanet(planet: Planet): void;
  /** Turns the view by this much, in radians (for the keyboard and for buttons). */
  turn(yaw: number, pitch: number): void;
  destroy(): void;
}

export interface ViewOptions {
  /** No turning by itself and no streaks or rings of light; the visitor can still turn it. */
  calm?: boolean;
  /** Called once, the first time the visitor turns the planet. */
  onTurn?: () => void;
  /** Called when a planet given to setPlanet() has finished flying in (at once in the calm version). */
  onLanded?: () => void;
}

interface Painter {
  paint(planet: Planet, pose: Pose, fit: { zoom: number; lift: number }, distScale?: number): void;
  /** False while the browser has taken the WebGL context away: paint() draws nothing then. */
  ready(): boolean;
  /** Frees the shader and stops listening. The context stays, so the same canvas can be drawn in again. */
  dispose(): void;
}

/**
 * Compiles the shader into a canvas. Null where WebGL2 isn't available.
 *
 * A browser may take the context away at any time (a phone does when the page
 * goes to the background or memory runs short) and give it back later, empty.
 * So the shader is built again on "webglcontextrestored", and onRestored says
 * when there is something to draw with again. Exported for the tests.
 */
export function makePainter(canvas: HTMLCanvasElement, keep = false, onRestored?: () => void): Painter | null {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: keep });
  if (!gl) return null;

  let program: WebGLProgram | null = null;
  let buffer: WebGLBuffer | null = null;
  const where = new Map<string, WebGLUniformLocation | null>();

  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'shader');
    return shader;
  };
  /** Everything that lives in the context: lost with it, so made again each time it comes back. */
  const build = (): boolean => {
    program = null;
    where.clear();
    if (gl.isContextLost()) return false;
    let made: WebGLProgram;
    try {
      made = gl.createProgram()!;
      gl.attachShader(made, compile(gl.VERTEX_SHADER, VERTEX));
      gl.attachShader(made, compile(gl.FRAGMENT_SHADER, FRAGMENT));
      gl.linkProgram(made);
      if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made) || 'link');
    } catch (e) {
      console.error(e);
      return false;
    }
    gl.useProgram(made);
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(made, 'aPos');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    program = made;
    return true;
  };
  if (!build()) return null;

  const loc = (name: string) => {
    if (!where.has(name)) where.set(name, gl.getUniformLocation(program!, name));
    return where.get(name)!;
  };
  // preventDefault() is what lets the browser give the context back.
  const lost = (e: Event) => {
    e.preventDefault();
    program = null;
    where.clear();
  };
  const restored = () => {
    if (build()) onRestored?.();
  };
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);

  return {
    paint(planet, pose, fit, distScale = 1) {
      if (!program) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      const u: Uniforms = uniformsOf(planet, pose);
      gl.uniform2f(loc('uRes'), canvas.width, canvas.height);
      gl.uniform2f(loc('uFrame'), fit.zoom, fit.lift);
      for (const [name, value] of Object.entries(u)) {
        const place = loc(name);
        if (typeof value === 'number') gl.uniform1f(place, name === 'uDist' ? value * distScale : value);
        else if (MAT3.has(name)) gl.uniformMatrix3fv(place, false, value as number[]);
        else if (VEC4.has(name)) gl.uniform4fv(place, value as number[]);
        else gl.uniform3fv(place, value as number[]);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    ready: () => program !== null,
    dispose() {
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      // Not WEBGL_lose_context: a canvas keeps its one context for life, so a view made
      // again on the same canvas (React does that in development) would get a dead one.
      if (program) gl.deleteProgram(program);
      if (buffer) gl.deleteBuffer(buffer);
      program = null;
      buffer = null;
    },
  };
}

let still: { canvas: HTMLCanvasElement; painter: Painter } | null | undefined;

/**
 * Draws one still frame of a planet in a canvas of its own, kept for the next
 * still: use the canvas at once (drawImage, toDataURL). Null without WebGL2.
 */
export function paintStill(planet: Planet, width: number, height: number, options: { zoom?: number; lift?: number; time?: number } = {}): HTMLCanvasElement | null {
  if (still === undefined) {
    const canvas = document.createElement('canvas');
    const painter = makePainter(canvas, true);
    still = painter ? { canvas, painter } : null;
  }
  if (!still || !still.painter.ready()) return null;
  still.canvas.width = width;
  still.canvas.height = height;
  still.painter.paint(planet, { time: options.time ?? 4, yaw: 0, pitch: 0 }, { zoom: options.zoom ?? 1, lift: options.lift ?? 0 });
  return still.canvas;
}

/** Starts drawing. Returns null where WebGL2 isn't available: show a still picture instead. */
export function createPlanetView(canvas: HTMLCanvasElement, first: Planet, options: ViewOptions = {}): PlanetView | null {
  // Set below, once there is a loop to wake: the context came back, so draw again.
  let wakeUp = () => {};
  const painter = makePainter(canvas, false, () => wakeUp());
  if (!painter) return null;

  let planet = first;
  let yaw = 0;
  let pitch = 0;
  let velYaw = 0;
  let velPitch = 0;
  let time = 0;
  // Seconds since this planet appeared: it flies in (not in the calm version).
  let arrived = options.calm ? ARRIVAL + SHOCK_FOR + 1 : 0;
  let last = 0;
  let frame = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let turned = false;
  let dead = false;
  let landed = true;
  // Two fingers on the planet: how far apart they were.
  const touches = new Map<number, { x: number; y: number }>();
  // Fewer pixels when frames come slowly, so a modest phone stays smooth.
  let quality = 1;
  let slow = 0;

  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2) * quality;
    const width = Math.max(2, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(2, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  };

  const draw = () => {
    resize();
    const calm = options.calm === true;
    painter.paint(
      planet,
      { time, yaw, pitch, warp: calm ? 0 : warpOf(arrived), shock: calm ? 0 : shockOf(arrived) },
      frameOf(canvas.clientWidth, canvas.clientHeight),
      arrivalOf(arrived),
    );
  };

  const tick = (now: number) => {
    if (dead) return;
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    if (last && !dragging) {
      slow = dt > 0.03 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 20 && quality > 0.5) {
        quality = Math.max(0.5, quality - 0.17);
        slow = 0;
      }
    }
    last = now;
    if (!options.calm) time += dt;
    arrived += dt;
    if (!landed && arrived >= ARRIVAL) {
      landed = true;
      options.onLanded?.();
    }
    if (!dragging) {
      yaw += velYaw * dt;
      pitch += velPitch * dt;
      const fade = Math.exp(-dt * 2.4);
      velYaw *= fade;
      velPitch *= fade;
    }
    pitch = Math.max(-1.25, Math.min(1.25, pitch));
    draw();
    const still = options.calm && !dragging && Math.abs(velYaw) + Math.abs(velPitch) < 0.002;
    frame = still ? 0 : requestAnimationFrame(tick);
  };
  const wake = () => {
    if (!frame && !dead && !document.hidden) {
      last = 0;
      frame = requestAnimationFrame(tick);
    }
  };

  const noteTurn = () => {
    if (!turned) {
      turned = true;
      options.onTurn?.();
    }
  };
  const down = (e: PointerEvent) => {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    velYaw = 0;
    velPitch = 0;
    canvas.setPointerCapture?.(e.pointerId);
    wake();
  };
  const move = (e: PointerEvent) => {
    if (!dragging) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size > 1) return;
    const scale = 3.2 / Math.max(120, Math.min(canvas.clientWidth, canvas.clientHeight));
    const dx = (e.clientX - lastX) * scale;
    const dy = (e.clientY - lastY) * scale;
    lastX = e.clientX;
    lastY = e.clientY;
    yaw -= dx;
    pitch -= dy;
    velYaw = -dx * 60 * 0.5 + velYaw * 0.5;
    velPitch = -dy * 60 * 0.5 + velPitch * 0.5;
    if (Math.abs(dx) + Math.abs(dy) > 0.01) noteTurn();
  };
  const up = (e: PointerEvent) => {
    touches.delete(e.pointerId);
    if (touches.size === 0) dragging = false;
    else {
      const rest = [...touches.values()][0];
      lastX = rest.x;
      lastY = rest.y;
    }
  };
  const hidden = () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else wake();
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  document.addEventListener('visibilitychange', hidden);
  window.addEventListener('resize', wake);
  wakeUp = wake;
  wake();

  return {
    setPlanet(next) {
      planet = next;
      time = 0;
      if (!options.calm) {
        arrived = 0;
        landed = false;
        // It swings in as it arrives, then slows down as if let go.
        velYaw = 1.5;
      } else options.onLanded?.();
      wake();
    },
    turn(byYaw, byPitch) {
      velYaw += byYaw * 2.4;
      velPitch += byPitch * 2.4;
      noteTurn();
      wake();
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('resize', wake);
      painter.dispose();
    },
  };
}
