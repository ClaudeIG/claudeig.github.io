// What flies when a card comes out of its envelope, drawn in a canvas laid over
// the page for a few seconds and then removed: a burst of paper confetti, or,
// for a holiday card, snow. The canvas never blocks a tap (pointer-events: none
// in app.css), and both are only called when the device hasn't asked for less
// motion.

// Paper colours: the canvas is the app's own art, so they are the same in light and dark.
const PAPER = ['#ff6b6b', '#ffc53d', '#4dabf7', '#3ecf9a', '#b197fc', '#ff8fab', '#fff4d6'];

// Snow: white and icy blues, with a thin blue edge so a flake also shows on a light page.
const FLAKES = ['#ffffff', '#d9ebff', '#bcdcff', '#9ccbfb'];
const FLAKE_EDGE = 'rgba(64, 118, 190, 0.45)';
const GOLD = '#ffcf5c';

interface Overlay {
  canvas: HTMLCanvasElement;
  pen: CanvasRenderingContext2D;
  width: number;
  height: number;
}

/** A canvas over the whole window, or null where there is no canvas to draw on. */
function overlay(): Overlay | null {
  if (typeof document === 'undefined' || typeof requestAnimationFrame !== 'function') return null;
  const canvas = document.createElement('canvas');
  let pen: CanvasRenderingContext2D | null = null;
  try {
    pen = canvas.getContext('2d');
  } catch {
    // No canvas here: the card opens without it.
  }
  if (!pen) return null;
  const width = window.innerWidth;
  const height = window.innerHeight;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  canvas.className = 'confetti';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  pen.scale(ratio, ratio);
  return { canvas, pen, width, height };
}

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  spin: number;
  turn: number;
  flutter: number;
  round: boolean;
  color: string;
}

/** Throws confetti up and out from a point given in viewport pixels. */
export function confetti(originX: number, originY: number): void {
  const over = overlay();
  if (!over) return;
  const { canvas, pen, width, height } = over;

  // A narrow phone gets fewer, slower pieces, so the burst stays on the screen.
  const reach = Math.min(1, 0.55 + width / 1600);
  const pieces: Piece[] = [];
  const count = width < 640 ? 90 : 150;
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.3;
    const speed = (5 + Math.random() * 13) * reach;
    pieces.push({
      x: originX + (Math.random() - 0.5) * 40,
      y: originY + (Math.random() - 0.5) * 20,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2,
      size: 6 + Math.random() * 7,
      spin: Math.random() * Math.PI * 2,
      turn: (Math.random() - 0.5) * 0.35,
      flutter: Math.random() * Math.PI * 2,
      round: Math.random() < 0.25,
      color: PAPER[i % PAPER.length],
    });
  }

  const start = performance.now();
  let last = start;
  function frame(now: number): void {
    const step = Math.min(34, now - last) / 16.67;
    last = now;
    const age = now - start;
    const fade = Math.max(0, Math.min(1, 1 - (age - 2300) / 900));
    pen.clearRect(0, 0, width, height);
    let alive = false;
    for (const p of pieces) {
      const drag = Math.pow(0.985, step);
      p.vx *= drag;
      p.vy = p.vy * drag + 0.3 * step;
      p.flutter += 0.12 * step;
      p.x += (p.vx + Math.sin(p.flutter) * 0.7) * step;
      p.y += p.vy * step;
      p.spin += p.turn * step;
      if (p.y > height + 20) continue;
      alive = true;
      pen.save();
      pen.globalAlpha = fade;
      pen.translate(p.x, p.y);
      pen.rotate(p.spin);
      // Paper turns as it falls: squash it on one axis.
      pen.scale(1, Math.cos(p.flutter * 1.6) * 0.8 + 0.2);
      pen.fillStyle = p.color;
      if (p.round) {
        pen.beginPath();
        pen.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        pen.fill();
      } else {
        pen.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      }
      pen.restore();
    }
    if (alive && fade > 0 && !document.hidden) requestAnimationFrame(frame);
    else canvas.remove();
  }
  requestAnimationFrame(frame);
}

interface Flake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** The speed it settles to once the puff is spent. */
  fall: number;
  size: number;
  sway: number;
  swing: number;
  spin: number;
  turn: number;
  /** 0 a soft dot, 1 a six-armed crystal, 2 a gold sparkle. */
  kind: 0 | 1 | 2;
  color: string;
  /** Milliseconds before it appears. */
  delay: number;
}

/** How long the snow falls before it has faded out, in milliseconds. */
export const SNOW_MS = 7500;

/**
 * Snow for a holiday card: a puff of flakes and a few gold sparkles from a
 * point given in viewport pixels, then snow falling over the whole page.
 */
export function snow(originX: number, originY: number): void {
  const over = overlay();
  if (!over) return;
  const { canvas, pen, width, height } = over;
  const narrow = width < 640;
  const flakes: Flake[] = [];

  function flake(extra: Partial<Flake>): void {
    const size = 2.5 + Math.random() * Math.random() * 13;
    flakes.push({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      fall: 0.7 + size * 0.11 + Math.random() * 0.5,
      size,
      sway: Math.random() * Math.PI * 2,
      swing: 0.25 + Math.random() * 0.6,
      spin: Math.random() * Math.PI,
      turn: (Math.random() - 0.5) * 0.03,
      kind: size > 8 ? 1 : 0,
      // A small dot is never pure white: on a light page it would be a ring with nothing in it.
      color: FLAKES[size > 8 ? Math.floor(Math.random() * FLAKES.length) : 1 + Math.floor(Math.random() * (FLAKES.length - 1))],
      delay: 0,
      ...extra,
    });
  }

  // The puff out of the envelope.
  const reach = Math.min(1, 0.55 + width / 1600);
  for (let i = 0; i < (narrow ? 36 : 56); i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.5;
    const speed = (3 + Math.random() * 9) * reach;
    const sparkle = i % 6 === 0;
    flake({
      x: originX + (Math.random() - 0.5) * 40,
      y: originY + (Math.random() - 0.5) * 20,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.5,
      ...(sparkle ? { kind: 2, color: GOLD, size: 7 + Math.random() * 7 } : {}),
    });
  }
  // The snowfall: flakes start above the top edge, a few at a time.
  for (let i = 0; i < (narrow ? 70 : 130); i++) {
    flake({ x: Math.random() * width, y: -20 - Math.random() * 60, delay: 250 + Math.random() * 3600 });
  }

  const start = performance.now();
  let last = start;
  function frame(now: number): void {
    const step = Math.min(34, now - last) / 16.67;
    last = now;
    const age = now - start;
    const fade = Math.max(0, Math.min(1, (SNOW_MS - age) / 1400));
    pen.clearRect(0, 0, width, height);
    pen.lineCap = 'round';
    for (const f of flakes) {
      if (age < f.delay || f.y > height + 20) continue;
      // The puff slows in the air; after that every flake drifts down at its own pace.
      const drag = Math.pow(0.95, step);
      f.vx *= drag;
      f.vy += (f.fall - f.vy) * (1 - drag);
      f.sway += 0.03 * step;
      f.x += (f.vx + Math.sin(f.sway) * f.swing) * step;
      f.y += f.vy * step;
      f.spin += f.turn * step;
      pen.save();
      pen.globalAlpha = fade * (f.kind === 0 ? 0.92 : 1);
      pen.translate(f.x, f.y);
      pen.rotate(f.spin);
      if (f.kind === 0) {
        pen.fillStyle = f.color;
        pen.strokeStyle = FLAKE_EDGE;
        pen.lineWidth = 0.75;
        pen.beginPath();
        pen.arc(0, 0, f.size / 2, 0, Math.PI * 2);
        pen.fill();
        pen.stroke();
      } else if (f.kind === 1) {
        // A crystal: six arms, each with two small branches; a blue line under a white one.
        const arm = f.size * 0.85;
        for (const [color, line] of [
          [FLAKE_EDGE, 2.6],
          [f.color, 1.4],
        ] as const) {
          pen.strokeStyle = color;
          pen.lineWidth = line;
          pen.beginPath();
          for (let a = 0; a < 6; a++) {
            const cos = Math.cos((a * Math.PI) / 3);
            const sin = Math.sin((a * Math.PI) / 3);
            pen.moveTo(0, 0);
            pen.lineTo(cos * arm, sin * arm);
            for (const side of [-1, 1]) {
              const tilt = (a * Math.PI) / 3 + side * 0.9;
              pen.moveTo(cos * arm * 0.55, sin * arm * 0.55);
              pen.lineTo(cos * arm * 0.55 + Math.cos(tilt) * arm * 0.32, sin * arm * 0.55 + Math.sin(tilt) * arm * 0.32);
            }
          }
          pen.stroke();
        }
      } else {
        // A sparkle: a four-pointed star that twinkles.
        const r = (f.size / 2) * (0.75 + 0.25 * Math.sin(f.sway * 5));
        pen.fillStyle = f.color;
        pen.beginPath();
        for (let a = 0; a < 8; a++) {
          const radius = a % 2 === 0 ? r : r * 0.32;
          pen.lineTo(Math.cos((a * Math.PI) / 4) * radius, Math.sin((a * Math.PI) / 4) * radius);
        }
        pen.closePath();
        pen.fill();
      }
      pen.restore();
    }
    if (fade > 0 && !document.hidden) requestAnimationFrame(frame);
    else canvas.remove();
  }
  requestAnimationFrame(frame);
}
