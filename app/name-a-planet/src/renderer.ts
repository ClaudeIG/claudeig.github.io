// Draws one planet in a canvas with WebGL2, and lets a finger, a mouse or the
// arrow keys turn it. No library. The numbers the shader needs are worked out
// in uniformsOf(), a plain function, so they can be tested without a browser.
import { FRAGMENT, VERTEX } from './shader';
import type { Planet } from './traits';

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
}

// The sun sits up and to the left of the camera, a little in front: a planet
// is always lit as a fat crescent with a night side to look at.
const SUN_IN_VIEW: [number, number, number] = [-0.8, 0.38, 0.3];

/** Everything the shader needs for one frame of one planet. */
export function uniformsOf(planet: Planet, pose: Pose) {
  const view = viewMatrix(pose.yaw, pose.pitch + 0.22, planet.tilt);
  const angle = pose.time * planet.spin;
  const spin: Mat3 = [Math.cos(angle), 0, Math.sin(angle), 0, 1, 0, -Math.sin(angle), 0, Math.cos(angle)];
  const length = Math.hypot(...SUN_IN_VIEW);
  const sun = apply(view, [SUN_IN_VIEW[0] / length, SUN_IN_VIEW[1] / length, SUN_IN_VIEW[2] / length]);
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
  };
}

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
export const ARRIVAL = 1.1;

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
  /** No turning by itself; the visitor can still turn it. */
  calm?: boolean;
  /** Called once, the first time the visitor turns the planet. */
  onTurn?: () => void;
}

/** Starts drawing. Returns null where WebGL2 isn't available: show a still picture instead. */
export function createPlanetView(canvas: HTMLCanvasElement, first: Planet, options: ViewOptions = {}): PlanetView | null {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'shader');
    return shader;
  };
  let program: WebGLProgram;
  try {
    program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'link');
  } catch (e) {
    console.error(e);
    return null;
  }
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);

  const where = new Map<string, WebGLUniformLocation | null>();
  const loc = (name: string) => {
    if (!where.has(name)) where.set(name, gl.getUniformLocation(program, name));
    return where.get(name)!;
  };

  let planet = first;
  let yaw = 0;
  let pitch = 0;
  let velYaw = 0;
  let velPitch = 0;
  let time = 0;
  // Seconds since this planet appeared: it flies in (not in the calm version).
  let arrived = options.calm ? ARRIVAL : 0;
  let last = 0;
  let frame = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let turned = false;
  let dead = false;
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
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  const draw = () => {
    resize();
    const u = uniformsOf(planet, { time, yaw, pitch });
    gl.uniform2f(loc('uRes'), canvas.width, canvas.height);
    gl.uniform1f(loc('uTime'), u.uTime);
    gl.uniformMatrix3fv(loc('uView'), false, u.uView);
    gl.uniformMatrix3fv(loc('uSpin'), false, u.uSpin);
    gl.uniform3fv(loc('uSun'), u.uSun);
    gl.uniform1f(loc('uDist'), u.uDist * arrivalOf(arrived));
    const fit = frameOf(canvas.clientWidth, canvas.clientHeight);
    gl.uniform2f(loc('uFrame'), fit.zoom, fit.lift);
    gl.uniform3fv(loc('uOffset'), u.uOffset);
    gl.uniform3fv(loc('uPal'), u.uPal);
    gl.uniform3fv(loc('uCloudCol'), u.uCloudCol);
    gl.uniform3fv(loc('uAtmo'), u.uAtmo);
    gl.uniform1f(loc('uSea'), u.uSea);
    gl.uniform1f(loc('uClouds'), u.uClouds);
    gl.uniform1f(loc('uDetail'), u.uDetail);
    gl.uniform1f(loc('uCaps'), u.uCaps);
    gl.uniform1f(loc('uGlow'), u.uGlow);
    gl.uniform1f(loc('uLights'), u.uLights);
    gl.uniform1f(loc('uCracks'), u.uCracks);
    gl.uniform1f(loc('uBands'), u.uBands);
    gl.uniform4fv(loc('uRing'), u.uRing);
    gl.uniform3fv(loc('uRingCol'), u.uRingCol);
    gl.uniform4fv(loc('uMoons'), u.uMoons);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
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
  const up = () => {
    dragging = false;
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
  wake();

  return {
    setPlanet(next) {
      planet = next;
      time = 0;
      if (!options.calm) {
        arrived = 0;
        // It swings in as it arrives, then slows down as if let go.
        velYaw = 1.5;
      }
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
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
