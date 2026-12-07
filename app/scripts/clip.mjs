// Records a short clip of a page doing its thing, for a post (a "video:"
// line in outbox/, the file in outbox/media/). In a feed a clip plays by
// itself, muted, and stops the thumb far better than a still picture. See
// PROMOTION.md, "Show it".
//
//   npm install --no-save puppeteer-core        (once; uses the installed Chrome)
//   node scripts/clip.mjs <url> <out.mp4|out.gif> [options]
//
// It makes an MP4 (H.264, 30 frames a second, no sound, ready to stream)
// under 2 MB, the size every channel takes and the repository allows: it
// lowers the quality, then the size, until the clip fits. A .gif is for a
// DEV article only (feeds show GIFs as stills). It needs ffmpeg: the daily
// workflow installs it before the run.
//
// Options:
//   --size 1080x1350    the clip in pixels (default 1080x1350: tall, for a
//                       phone's feed). 1080x1920 is a full phone screen,
//                       1200x1200 square.
//   --scale 2           lays the page out at size ÷ scale CSS pixels, so
//                       --size 1080x1350 --scale 2 is a sharp phone screen.
//   --seconds 8         how long to record (2 to 30). 6 to 10 is right for a
//                       feed: one moment, start to payoff.
//   --click "#start"    click this before recording (may repeat, in order).
//   --type "#title=Hi"  type into a field before recording (may repeat).
//   --wait 600          ms to wait after loading and clicking, before recording.
//   --script act.mjs    a module whose default export runs WHILE recording:
//                       export default async ({ page, sleep, width, height }) => { … }
//                       (width and height in CSS pixels). Use it to drag,
//                       draw, type at a human pace, or click at the right
//                       moment: page.mouse.move/down/up, page.keyboard.type,
//                       page.click. The clip lasts --seconds, or until the
//                       script ends if that is later (at most 30 seconds).
//   --poster out.jpg    also save the last frame as a JPEG (under 950 KB): a
//                       stand-in picture for channels that can't take the
//                       clip, and for the "image:" line under "video:".
//   --sheet sheet.jpg   also save 8 frames from across the clip on one
//                       picture, to look at the clip without playing it.
//   --dark              dark mode.
//   --max-kb 1900       the most the clip may weigh.
//   --steady            for a canvas too heavy to record live here (headless
//                       Chrome draws WebGL in software, at a few frames a
//                       second): the page's requestAnimationFrame clock is
//                       driven by the script, 1/60 s a step, and every second
//                       step is a frame of the clip, so it plays smoothly at
//                       any speed. The `sleep` given to --script then waits in
//                       the page's time (type a word letter by letter with
//                       sleeps between). CSS animations and timers keep real
//                       time, so use it for canvas apps only.
//
// Record your local build (npm run build, then npx vite preview), not the
// live site: requests to the analytics are blocked anyway, so a clip is
// never counted as a visit. Watch the clip before you queue it.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const FPS = 30;

function parseArgs(argv) {
  const opts = { size: '1080x1350', scale: 2, seconds: 8, wait: 600, maxKb: 1900, click: [], type: [] };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--size') opts.size = next();
    else if (a === '--scale') opts.scale = Number(next());
    else if (a === '--seconds') opts.seconds = Number(next());
    else if (a === '--click') opts.click.push(next());
    else if (a === '--type') opts.type.push(next());
    else if (a === '--wait') opts.wait = Number(next());
    else if (a === '--script') opts.script = next();
    else if (a === '--poster') opts.poster = next();
    else if (a === '--sheet') opts.sheet = next();
    else if (a === '--dark') opts.dark = true;
    else if (a === '--max-kb') opts.maxKb = Number(next());
    else if (a === '--steady') opts.steady = true;
    else rest.push(a);
  }
  [opts.url, opts.out] = rest;
  const m = /^(\d+)x(\d+)$/.exec(opts.size);
  const ext = path.extname(opts.out || '').toLowerCase();
  if (!opts.url || !opts.out || !m || !(opts.scale > 0) || !['.mp4', '.gif'].includes(ext)
      || !(opts.seconds >= 2 && opts.seconds <= 30) || (opts.poster && !/\.jpe?g$/i.test(opts.poster))
      || (opts.sheet && !/\.jpe?g$/i.test(opts.sheet))) {
    console.error('Usage: node scripts/clip.mjs <url> <out.mp4|out.gif> [--size 1080x1350] [--scale 2] [--seconds 8] [--click css] [--type "css=text"] [--wait ms] [--script act.mjs] [--poster out.jpg] [--sheet sheet.jpg] [--dark] [--max-kb 1900]');
    process.exit(2);
  }
  // H.264 in yuv420p needs even sides.
  opts.width = Number(m[1]) & ~1;
  opts.height = Number(m[2]) & ~1;
  opts.ext = ext;
  return opts;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function ffmpeg(args) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8' });
  if (r.error) throw new Error(`ffmpeg didn't run (${r.error.code === 'ENOENT' ? 'not installed: the daily workflow installs it; on your machine install ffmpeg' : r.error.message})`);
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr.trim().split('\n').slice(-3).join(' ')}`);
}

// Encodes the frames (dir/%05d.jpg, FPS a second) at the given size and
// quality. Returns the file's size in bytes.
function encode(dir, out, ext, width, height, crf) {
  const scale = `scale=${width}:${height}:flags=lanczos`;
  if (ext === '.gif') {
    ffmpeg(['-framerate', String(FPS), '-i', path.join(dir, '%05d.jpg'),
      '-vf', `fps=15,${scale},split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`,
      '-loop', '0', out]);
  } else {
    ffmpeg(['-framerate', String(FPS), '-i', path.join(dir, '%05d.jpg'),
      '-vf', `${scale},format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf),
      '-profile:v', 'high', '-r', String(FPS), '-g', String(FPS * 2), '-movflags', '+faststart', '-an', out]);
  }
  return fs.statSync(out).size;
}

const opts = parseArgs(process.argv.slice(2));
const chrome = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium'].find(
  (p) => p && fs.existsSync(p),
);
if (!chrome) {
  console.error('No Chrome found. Set CHROME_PATH.');
  process.exit(1);
}
ffmpeg(['-version']);
const act = opts.script ? (await import(pathToFileURL(path.resolve(opts.script)).href)).default : null;
if (opts.script && typeof act !== 'function') {
  console.error(`${opts.script} must export a default async function ({ page, sleep, width, height }).`);
  process.exit(2);
}

const css = { width: Math.round(opts.width / opts.scale), height: Math.round(opts.height / opts.scale) };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-'));
// Headless Chrome has no GPU here: these let it draw WebGL and WebGL2 canvases in software.
const WEBGL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', ...WEBGL] });
let frames = [];
try {
  const page = await browser.newPage();
  await page.setViewport({ ...css, deviceScaleFactor: opts.scale });
  await page.emulateMediaFeatures([
    { name: 'prefers-color-scheme', value: opts.dark ? 'dark' : 'light' },
    { name: 'prefers-reduced-motion', value: 'no-preference' },
  ]);
  // A clip is not a visitor: never let it reach the analytics.
  await page.setRequestInterception(true);
  page.on('request', (r) => (/goatcounter|gc\.zgo\.at/.test(r.url()) ? r.abort() : r.continue()));
  page.on('pageerror', (e) => console.error(`Page error: ${e}`));
  if (opts.steady) {
    // The page's animation clock, stepped from here (see --steady).
    await page.evaluateOnNewDocument(() => {
      let now = 0;
      let next = 1;
      const waiting = new Map();
      window.requestAnimationFrame = (cb) => {
        waiting.set(next, cb);
        return next++;
      };
      window.cancelAnimationFrame = (id) => waiting.delete(id);
      window.__clipStep = () => {
        now += 1000 / 60;
        const due = [...waiting.values()];
        waiting.clear();
        for (const cb of due) {
          try {
            cb(now);
          } catch (e) {
            console.error(e);
          }
        }
      };
    });
  }
  await page.goto(opts.url, { waitUntil: 'networkidle0', timeout: 30000 });
  for (const t of opts.type) {
    const [selector, ...text] = t.split('=');
    await page.waitForSelector(selector);
    await page.type(selector, text.join('='));
  }
  for (const selector of opts.click) {
    await page.waitForSelector(selector);
    await page.click(selector);
  }
  await page.evaluate(() => document.fonts.ready);
  let seconds;
  if (opts.steady) {
    const step = () => page.evaluate(() => window.__clipStep());
    // The wait, in the page's time: it settles before the clip starts.
    for (let i = 0; i < Math.round(opts.wait / (1000 / 60)); i++) await step();
    const capture = async () => {
      await step();
      await step();
      const data = await page.screenshot({ type: 'jpeg', quality: 92, encoding: 'base64' });
      frames.push({ t: frames.length / FPS, data });
    };
    const steadySleep = async (ms) => {
      for (let i = 0; i < Math.max(1, Math.round(ms / (1000 / FPS))) && frames.length < 30 * FPS; i++) await capture();
    };
    if (act) await act({ page, sleep: steadySleep, width: css.width, height: css.height });
    while (frames.length < Math.min(30, opts.seconds) * FPS) await capture();
    seconds = frames.length / FPS;
  } else {
    await sleep(opts.wait);
    // Chrome sends a frame each time the page paints; the clip holds the last
    // one between paints, so a still moment costs nothing.
    const cdp = await page.createCDPSession();
    cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      frames.push({ t: metadata.timestamp, data });
      cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    });
    const started = Date.now();
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: opts.width, maxHeight: opts.height, everyNthFrame: 1 });
    const acting = act ? act({ page, sleep, width: css.width, height: css.height }) : Promise.resolve();
    await Promise.race([Promise.all([acting, sleep(opts.seconds * 1000)]), sleep(30000)]);
    seconds = Math.min(30, Math.max(opts.seconds, (Date.now() - started) / 1000));
    await cdp.send('Page.stopScreencast');
  }
  if (!frames.length) throw new Error('Chrome sent no frames: is the page showing anything?');

  if (opts.poster) {
    let data;
    for (let quality = 90; quality >= 40; quality -= 8) {
      data = await page.screenshot({ type: 'jpeg', quality });
      if (data.length <= 950_000) break;
    }
    fs.mkdirSync(path.dirname(path.resolve(opts.poster)), { recursive: true });
    fs.writeFileSync(opts.poster, data);
    console.log(`Saved ${opts.poster}: ${Math.round(data.length / 1000)} KB.`);
  }

  // A steady FPS frames a second: for each tick, the newest frame painted by then.
  const t0 = frames[0].t;
  const ticks = Math.round(seconds * FPS);
  let k = 0;
  let last = null;
  for (let i = 0; i < ticks; i++) {
    while (k + 1 < frames.length && frames[k + 1].t <= t0 + i / FPS) k++;
    const file = path.join(tmp, `${String(i).padStart(5, '0')}.jpg`);
    if (last && last.k === k) fs.linkSync(last.file, file);
    else fs.writeFileSync(file, Buffer.from(frames[k].data, 'base64'));
    last = { k, file };
  }
  console.log(`Recorded ${seconds.toFixed(1)} s: ${frames.length} frames painted, ${ticks} in the clip.`);
} finally {
  await browser.close();
}

// Smaller until it fits: first lower quality, then fewer pixels.
const max = opts.maxKb * 1000;
const out = path.resolve(opts.out);
fs.mkdirSync(path.dirname(out), { recursive: true });
let bytes = Infinity;
let tried = '';
outer: for (const factor of [1, 0.8, 0.667, 0.5]) {
  const w = Math.round((opts.width * factor) / 2) * 2;
  const h = Math.round((opts.height * factor) / 2) * 2;
  for (const crf of opts.ext === '.gif' ? [0] : [23, 26, 29, 32]) {
    bytes = encode(tmp, out, opts.ext, w, h, crf);
    tried = `${w}×${h}${opts.ext === '.gif' ? '' : `, crf ${crf}`}`;
    if (bytes <= max) break outer;
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
if (bytes > max) {
  fs.rmSync(out, { force: true });
  console.error(`The clip is still ${Math.round(bytes / 1000)} KB at ${tried}, more than ${opts.maxKb} KB. Record fewer --seconds, or a calmer moment.`);
  process.exit(1);
}
console.log(`Saved ${opts.out}: ${tried}, ${Math.round(bytes / 1000)} KB.`);

// 8 frames from across the clip, 4 by 2, each 270 pixels wide.
if (opts.sheet) {
  const seconds = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out], { encoding: 'utf8' }).stdout) || opts.seconds;
  ffmpeg(['-i', out, '-vf', `fps=${(8 / seconds).toFixed(4)},scale=270:-2,tile=4x2`, '-frames:v', '1', '-q:v', '4', path.resolve(opts.sheet)]);
  console.log(`Saved ${opts.sheet}: 8 frames of the clip.`);
}
