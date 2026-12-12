// A prototype, not in the store yet (see JOURNAL.md, 2026-12-12): the flock for a herding game
// where every run adds one more dog, and the dogs of earlier runs replay beside the new one.
//
// Pure and deterministic: no DOM, no Math.random, a fixed step. The same seed and the same dog
// positions give the same flock, tick for tick. All sizes are in field units (the field is
// 1000 wide by default); the page scales them to the screen.

export interface Vec {
  x: number;
  y: number;
}

export interface Field {
  w: number;
  h: number;
  /** The fold: a sheep that walks into this circle is home and stays. */
  pen: { x: number; y: number; r: number };
}

export interface Flock {
  field: Field;
  count: number;
  /** Positions and speeds, two numbers per sheep. */
  pos: Float32Array;
  vel: Float32Array;
  /** 1 for a sheep that is in the fold. */
  home: Uint8Array;
  /** How frightened each sheep is, 0 to 1; the page can draw it. */
  fear: Float32Array;
  tick: number;
  seed: number;
}

export const TICKS_PER_SECOND = 60;

/** How far a dog is felt, how close neighbours are noticed, and how near is too near. */
const FEAR_RADIUS = 150;
const NEIGHBOUR_RADIUS = 70;
const ELBOW_ROOM = 20;
const RUN_SPEED = 2.6;
const GRAZE_SPEED = 0.35;
const CELL = NEIGHBOUR_RADIUS;

export const DEFAULT_FIELD: Field = { w: 1000, h: 1000, pen: { x: 500, y: 130, r: 95 } };

/** A small seeded generator (mulberry32): the same seed, the same field of sheep. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A flock scattered over the lower two thirds of the field, in a few loose groups. */
export function createFlock(seed: number, count: number, field: Field = DEFAULT_FIELD): Flock {
  const next = rng(seed);
  const pos = new Float32Array(count * 2);
  const groups = 3 + Math.floor(next() * 3);
  const centres: Vec[] = [];
  for (let g = 0; g < groups; g++) {
    centres.push({ x: field.w * (0.18 + next() * 0.64), y: field.h * (0.45 + next() * 0.42) });
  }
  for (let i = 0; i < count; i++) {
    const c = centres[Math.floor(next() * groups)];
    // Two draws averaged: denser in the middle of a group, thin at its edge.
    const spread = 60 + count * 0.5;
    pos[i * 2] = clamp(c.x + (next() + next() - 1) * spread, 30, field.w - 30);
    pos[i * 2 + 1] = clamp(c.y + (next() + next() - 1) * spread, field.h * 0.34, field.h - 30);
  }
  return { field, count, pos, vel: new Float32Array(count * 2), home: new Uint8Array(count), fear: new Float32Array(count), tick: 0, seed };
}

/** How many sheep are in the fold. */
export function homeCount(flock: Flock): number {
  let n = 0;
  for (let i = 0; i < flock.count; i++) n += flock.home[i];
  return n;
}

/**
 * One tick. Each sheep runs from every dog it can feel; a frightened sheep also closes up with
 * the sheep around it and runs the way they run (that is what makes a flock move as one); a calm
 * one grazes. Nobody stands on anybody, and the field has soft edges.
 */
export function step(flock: Flock, dogs: readonly Vec[]): void {
  const { field, count, pos, vel, home, fear } = flock;
  const cols = Math.ceil(field.w / CELL);
  const rows = Math.ceil(field.h / CELL);
  // A grid of who stands where, so each sheep looks only at the cells around it.
  const head = new Int32Array(cols * rows).fill(-1);
  const nextIn = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    const cx = Math.min(cols - 1, Math.max(0, Math.floor(pos[i * 2] / CELL)));
    const cy = Math.min(rows - 1, Math.max(0, Math.floor(pos[i * 2 + 1] / CELL)));
    const cell = cy * cols + cx;
    nextIn[i] = head[cell];
    head[cell] = i;
  }
  const acc = new Float32Array(count * 2);
  const { pen } = field;

  for (let i = 0; i < count; i++) {
    const x = pos[i * 2];
    const y = pos[i * 2 + 1];
    let ax = 0;
    let ay = 0;

    // Dogs. A sheep at home has stopped minding them.
    let scare = 0;
    if (!home[i]) {
      for (const d of dogs) {
        const dx = x - d.x;
        const dy = y - d.y;
        const dist = Math.hypot(dx, dy);
        if (dist < FEAR_RADIUS) {
          const push = (1 - dist / FEAR_RADIUS) ** 2;
          const inv = 1 / (dist + 0.001);
          ax += dx * inv * push * 1.4;
          ay += dy * inv * push * 1.4;
          scare = Math.max(scare, Math.min(1, push * 3));
        }
      }
    }
    // Fear rises at once and fades over about a second.
    fear[i] = Math.max(scare, fear[i] * 0.975);
    const afraid = fear[i];

    // Neighbours.
    let cxSum = 0;
    let cySum = 0;
    let vxSum = 0;
    let vySum = 0;
    let seen = 0;
    const cx = Math.min(cols - 1, Math.max(0, Math.floor(x / CELL)));
    const cy = Math.min(rows - 1, Math.max(0, Math.floor(y / CELL)));
    for (let gy = Math.max(0, cy - 1); gy <= Math.min(rows - 1, cy + 1); gy++) {
      for (let gx = Math.max(0, cx - 1); gx <= Math.min(cols - 1, cx + 1); gx++) {
        for (let j = head[gy * cols + gx]; j !== -1; j = nextIn[j]) {
          if (j === i) continue;
          const dx = pos[j * 2] - x;
          const dy = pos[j * 2 + 1] - y;
          const d2 = dx * dx + dy * dy;
          if (d2 > NEIGHBOUR_RADIUS * NEIGHBOUR_RADIUS) continue;
          const dist = Math.sqrt(d2);
          if (dist < ELBOW_ROOM) {
            const push = (1 - dist / ELBOW_ROOM) * 0.9;
            const inv = 1 / (dist + 0.001);
            ax -= dx * inv * push;
            ay -= dy * inv * push;
          }
          if (home[j] === home[i]) {
            cxSum += dx;
            cySum += dy;
            vxSum += vel[j * 2];
            vySum += vel[j * 2 + 1];
            seen++;
          }
        }
      }
    }
    if (seen > 0 && !home[i]) {
      // Close up and run together, more the more frightened; a calm flock only drifts together.
      const pull = 0.0012 + afraid * 0.006;
      ax += (cxSum / seen) * pull;
      ay += (cySum / seen) * pull;
      const follow = 0.02 + afraid * 0.1;
      ax += (vxSum / seen - vel[i * 2]) * follow;
      ay += (vySum / seen - vel[i * 2 + 1]) * follow;
    }

    if (home[i]) {
      // At home: stay inside the fold.
      const dx = pen.x - x;
      const dy = pen.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist > pen.r * 0.7) {
        ax += (dx / dist) * 0.25;
        ay += (dy / dist) * 0.25;
      }
    } else {
      // Grazing: a slow wander that needs no random numbers after the start, so a replay matches.
      const phase = (flock.tick + i * 97) * 0.011 + flock.seed * 0.001 + i * 2.399;
      const calm = 1 - afraid;
      ax += Math.cos(phase) * 0.012 * calm;
      ay += Math.sin(phase * 1.31) * 0.012 * calm;
      // Soft edges.
      const edge = 28;
      if (x < edge) ax += (edge - x) * 0.03;
      if (x > field.w - edge) ax -= (x - (field.w - edge)) * 0.03;
      if (y < edge) ay += (edge - y) * 0.03;
      if (y > field.h - edge) ay -= (y - (field.h - edge)) * 0.03;
    }
    acc[i * 2] = ax;
    acc[i * 2 + 1] = ay;
  }

  for (let i = 0; i < count; i++) {
    let vx = (vel[i * 2] + acc[i * 2]) * 0.92;
    let vy = (vel[i * 2 + 1] + acc[i * 2 + 1]) * 0.92;
    const top = home[i] ? GRAZE_SPEED : GRAZE_SPEED + (RUN_SPEED - GRAZE_SPEED) * fear[i];
    const speed = Math.hypot(vx, vy);
    if (speed > top) {
      vx = (vx / speed) * top;
      vy = (vy / speed) * top;
    }
    vel[i * 2] = vx;
    vel[i * 2 + 1] = vy;
    pos[i * 2] = clamp(pos[i * 2] + vx, 4, field.w - 4);
    pos[i * 2 + 1] = clamp(pos[i * 2 + 1] + vy, 4, field.h - 4);
    if (!home[i] && Math.hypot(pos[i * 2] - pen.x, pos[i * 2 + 1] - pen.y) < pen.r * 0.82) home[i] = 1;
  }
  flock.tick++;
}

// A dog's run, kept small enough to travel: its place ten times a second, one byte for each axis.

export const PATH_EVERY = 6; // ticks between two kept places

/** Keeps a run: call `add` every tick with where the dog is. */
export function recorder(field: Field = DEFAULT_FIELD) {
  const bytes: number[] = [];
  let tick = 0;
  return {
    add(at: Vec) {
      if (tick % PATH_EVERY === 0) {
        bytes.push(Math.round(clamp(at.x / field.w, 0, 1) * 255), Math.round(clamp(at.y / field.h, 0, 1) * 255));
      }
      tick++;
    },
    path: () => Uint8Array.from(bytes),
  };
}

/** Where a recorded dog is at a tick, moving smoothly between its kept places; it waits at its last place. */
export function pathAt(path: Uint8Array, tick: number, field: Field = DEFAULT_FIELD): Vec | null {
  const places = path.length >> 1;
  if (places === 0) return null;
  const f = Math.min(places - 1, Math.max(0, tick / PATH_EVERY));
  const a = Math.floor(f);
  const b = Math.min(places - 1, a + 1);
  const t = f - a;
  return {
    x: ((path[a * 2] + (path[b * 2] - path[a * 2]) * t) / 255) * field.w,
    y: ((path[a * 2 + 1] + (path[b * 2 + 1] - path[a * 2 + 1]) * t) / 255) * field.h,
  };
}

/** A run as text for a link (base64url). */
export function encodePath(path: Uint8Array): string {
  let s = '';
  for (const b of path) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodePath(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  try {
    const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(s.length - (s.length % 2));
    for (let i = 0; i < out.length; i++) out[i] = s.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/**
 * A stand-in player for tests and for sizing the game: it runs to the far side of the stray
 * sheep that is farthest from the fold and pushes it home, as a person learns to do in a minute.
 * `lane` gives each stand-in its own share of the field's width, as people who see a dog
 * already working one side take the other. Not used in the game.
 */
export function drover(flock: Flock, dog: Vec, lane: [number, number] = [0, 1], speed = 5): Vec {
  const { pen } = flock.field;
  let far = -1;
  let farDist = -1;
  for (let i = 0; i < flock.count; i++) {
    if (flock.home[i]) continue;
    const fx = flock.pos[i * 2] / flock.field.w;
    if (fx < lane[0] || fx > lane[1]) continue;
    const d = Math.hypot(flock.pos[i * 2] - pen.x, flock.pos[i * 2 + 1] - pen.y);
    if (d > farDist) {
      farDist = d;
      far = i;
    }
  }
  if (far === -1) return dog;
  const sx = flock.pos[far * 2];
  const sy = flock.pos[far * 2 + 1];
  // Stand behind the sheep, on the line from the fold through it.
  const tx = sx + ((sx - pen.x) / (farDist + 0.001)) * 45;
  const ty = sy + ((sy - pen.y) / (farDist + 0.001)) * 45;
  const dx = tx - dog.x;
  const dy = ty - dog.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= speed) return { x: tx, y: ty };
  return { x: dog.x + (dx / dist) * speed, y: dog.y + (dy / dist) * speed };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
