// Takes a picture of a page, for a post (outbox/media/) or a link preview
// (an app's og:image in public/og/): a JPEG or PNG small enough for every
// channel (under 1 MB). See PROMOTION.md, "Show it".
//
//   npm install --no-save puppeteer-core        (once; uses the installed Chrome)
//   node scripts/snap.mjs <url> <out.jpg|out.png> [options]
//
// Options:
//   --size 1080x1350    the picture in pixels (default 1080x1350: tall, for a
//                       phone's feed). 1200x1200 is square; 1200x630 is the
//                       shape of a link preview.
//   --scale 2           lays the page out at size ÷ scale CSS pixels, so
//                       --size 1080x1350 --scale 2 is a sharp phone screen.
//   --selector ".card"  only this element (plus --pad pixels around it).
//   --pad 24
//   --clip 0,80,1200,630  only this part of the page: x,y,width,height in CSS
//                       pixels from the top of the page.
//   --click "#start"    click this before the picture (may repeat, in order).
//   --type "#title=Happy birthday"  type into a field (may repeat).
//   --wait 1200         wait this many ms after loading and clicking.
//   --dark              dark mode.
//   --reduced-motion    the calm version.
//   --max-kb 950        the most the file may weigh.
//
// Snap your local build (npm run build, then npx vite preview), not the live
// site: requests to the analytics are blocked anyway, so a picture is never
// counted as a visit.
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

function parseArgs(argv) {
  const opts = { size: '1080x1350', scale: 1, pad: 24, wait: 800, maxKb: 950, click: [], type: [] };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--size') opts.size = next();
    else if (a === '--scale') opts.scale = Number(next());
    else if (a === '--selector') opts.selector = next();
    else if (a === '--pad') opts.pad = Number(next());
    else if (a === '--clip') opts.clip = next().split(',').map(Number);
    else if (a === '--click') opts.click.push(next());
    else if (a === '--type') opts.type.push(next());
    else if (a === '--wait') opts.wait = Number(next());
    else if (a === '--dark') opts.dark = true;
    else if (a === '--reduced-motion') opts.reducedMotion = true;
    else if (a === '--max-kb') opts.maxKb = Number(next());
    else rest.push(a);
  }
  [opts.url, opts.out] = rest;
  const m = /^(\d+)x(\d+)$/.exec(opts.size);
  if (!opts.url || !opts.out || !m || !(opts.scale > 0)) {
    console.error('Usage: node scripts/snap.mjs <url> <out.jpg|out.png> [--size 1080x1350] [--scale 2] [--selector css | --clip x,y,w,h] [--click css] [--type "css=text"] [--wait ms] [--dark] [--reduced-motion] [--max-kb 950]');
    process.exit(2);
  }
  opts.width = Number(m[1]);
  opts.height = Number(m[2]);
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
const ext = path.extname(opts.out).toLowerCase();
if (!['.jpg', '.jpeg', '.png'].includes(ext)) {
  console.error('The picture must be a .jpg or a .png.');
  process.exit(2);
}
const chrome = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium'].find(
  (p) => p && fs.existsSync(p),
);
if (!chrome) {
  console.error('No Chrome found. Set CHROME_PATH.');
  process.exit(1);
}

// Headless Chrome has no GPU here: these let it draw WebGL and WebGL2 canvases in software.
const WEBGL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox', '--hide-scrollbars', ...WEBGL] });
try {
  const page = await browser.newPage();
  await page.setViewport({
    width: Math.round(opts.width / opts.scale),
    height: Math.round(opts.height / opts.scale),
    deviceScaleFactor: opts.scale,
  });
  await page.emulateMediaFeatures([
    { name: 'prefers-color-scheme', value: opts.dark ? 'dark' : 'light' },
    { name: 'prefers-reduced-motion', value: opts.reducedMotion ? 'reduce' : 'no-preference' },
  ]);
  // A picture is not a visitor: never let it reach the analytics.
  await page.setRequestInterception(true);
  page.on('request', (r) => (/goatcounter|gc\.zgo\.at/.test(r.url()) ? r.abort() : r.continue()));
  page.on('pageerror', (e) => console.error(`Page error: ${e}`));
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
  await new Promise((r) => setTimeout(r, opts.wait));

  let clip;
  if (opts.clip) {
    const [x, y, width, height] = opts.clip;
    if (![x, y, width, height].every((n) => Number.isFinite(n) && n >= 0) || !width || !height) {
      throw new Error('--clip needs x,y,width,height');
    }
    clip = { x, y, width, height };
  } else if (opts.selector) {
    const el = await page.waitForSelector(opts.selector);
    await el.scrollIntoView();
    const box = await el.boundingBox();
    const x = Math.max(0, box.x - opts.pad);
    const y = Math.max(0, box.y - opts.pad);
    clip = { x, y, width: box.width + 2 * opts.pad, height: box.height + 2 * opts.pad };
  }

  fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
  const max = opts.maxKb * 1000;
  let data;
  if (ext === '.png') {
    data = await page.screenshot({ type: 'png', clip });
  } else {
    for (let quality = 90; quality >= 40; quality -= 8) {
      data = await page.screenshot({ type: 'jpeg', quality, clip });
      if (data.length <= max) break;
    }
  }
  if (data.length > max) {
    console.error(`The picture is ${Math.round(data.length / 1000)} KB, more than ${opts.maxKb} KB. Use .jpg, a smaller --size or a lower --scale.`);
    process.exit(1);
  }
  fs.writeFileSync(opts.out, data);
  console.log(`Saved ${opts.out}: ${Math.round(data.length / 1000)} KB.`);
} finally {
  await browser.close();
}
