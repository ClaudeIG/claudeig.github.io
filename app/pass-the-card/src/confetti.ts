// A burst of paper confetti, drawn in a canvas laid over the page for about
// three seconds and then removed. It never blocks a tap (pointer-events: none
// in app.css) and is only called when the device hasn't asked for less motion.

// Paper colours: the canvas is the app's own art, so they are the same in light and dark.
const PAPER = ['#ff6b6b', '#ffc53d', '#4dabf7', '#3ecf9a', '#b197fc', '#ff8fab', '#fff4d6'];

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
  if (typeof document === 'undefined' || typeof requestAnimationFrame !== 'function') return;
  const canvas = document.createElement('canvas');
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    // No canvas here: the card opens without confetti.
  }
  if (!ctx) return;
  const pen = ctx;
  const width = window.innerWidth;
  const height = window.innerHeight;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  canvas.className = 'confetti';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  pen.scale(ratio, ratio);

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
