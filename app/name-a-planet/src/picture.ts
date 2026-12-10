// A picture of a planet to keep or send: the planet, its word, how rare it is
// and its character, on a tall card that fits a phone's screen and a story.
// Drawn in the browser; nothing is uploaded.
import { paintStill, TIER_LIGHT } from './renderer';
import type { Planet } from './traits';

export const PICTURE = { width: 1080, height: 1350 };

const css = (rgb: [number, number, number], alpha = 1) => `rgba(${rgb.map((c) => Math.round(c * 255)).join(',')},${alpha})`;

/** "Dana-planet.png": a file name made of the word, safe on every system. */
export function pictureName(planet: Planet): string {
  const safe = planet.word.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return `${safe || 'planet'}-planet.png`;
}

/** Draws the card. Null where the planet can't be drawn (no WebGL2). */
export async function makePicture(planet: Planet): Promise<Blob | null> {
  const { width: W, height: H } = PICTURE;
  const shot = paintStill(planet, W, 1100, { zoom: 1.12, lift: 0.075, time: 6 });
  if (!shot) return null;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  if (!g) return null;
  try {
    await document.fonts?.load('700 120px "Bricolage Grotesque"');
  } catch {
    // The system font will do.
  }
  const display = '"Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif';
  const body = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';

  g.fillStyle = '#05070d';
  g.fillRect(0, 0, W, H);
  g.drawImage(shot, 0, 0);
  // Fade the planet's sky into the card's dark foot, where the words go.
  const foot = g.createLinearGradient(0, 800, 0, 1100);
  foot.addColorStop(0, 'rgba(5,7,13,0)');
  foot.addColorStop(1, 'rgba(5,7,13,1)');
  g.fillStyle = foot;
  g.fillRect(0, 800, W, 300);
  g.fillStyle = '#05070d';
  g.fillRect(0, 1100, W, H - 1100);

  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillStyle = 'rgba(244,246,251,0.72)';
  g.font = `600 34px ${body}`;
  g.fillText('Name a Planet', W / 2, 62);

  g.fillStyle = '#c9d2e3';
  g.font = `500 40px ${body}`;
  g.fillText(planet.kindName, W / 2, 930);

  g.fillStyle = '#f4f6fb';
  let size = 132;
  g.font = `700 ${size}px ${display}`;
  while (g.measureText(planet.word).width > W - 120 && size > 56) {
    size -= 6;
    g.font = `700 ${size}px ${display}`;
  }
  g.fillText(planet.word, W / 2, 1048);

  // The tier, in its own colour, as a pill.
  const light = TIER_LIGHT[planet.tier] ?? [0.85, 0.88, 0.94];
  const label = `${planet.tier} · 1 in ${planet.oneIn.toLocaleString('en-US')} words`;
  g.font = `700 38px ${body}`;
  const pillW = g.measureText(label).width + 64;
  const pillX = (W - pillW) / 2;
  g.fillStyle = css(light, 0.14);
  g.strokeStyle = css(light, 0.75);
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(pillX, 1088, pillW, 66, 33);
  g.fill();
  g.stroke();
  g.fillStyle = css(light);
  g.fillText(label, W / 2, 1134);

  g.fillStyle = 'rgba(244,246,251,0.88)';
  g.font = `italic 500 40px ${body}`;
  g.fillText(`“${planet.mood.replace(/\.$/, '')}”`, W / 2, 1222, W - 100);

  g.fillStyle = 'rgba(244,246,251,0.6)';
  g.font = `500 32px ${body}`;
  g.fillText('Type any word: idangibauto.github.io/name-a-planet', W / 2, 1302, W - 80);

  return new Promise((done) => canvas.toBlob((blob) => done(blob), 'image/png'));
}
