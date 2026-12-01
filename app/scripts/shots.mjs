// Local visual check: drives the dev site (npm run dev) against a local Worker
// and saves screenshots. Needs `npm install --no-save puppeteer-core` and Chrome
// (set CHROME_PATH if it isn't in one of the usual places).
//   node scripts/shots.mjs <output dir>
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const out = process.argv[2] || '/tmp/shots';
const site = 'http://localhost:5173';
fs.mkdirSync(out, { recursive: true });
const chrome = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium'].find(
  (p) => p && fs.existsSync(p),
);
if (!chrome) {
  console.error('No Chrome found.');
  process.exit(1);
}

const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox'] });
const errors = [];

async function newPage(context, width = 390, height = 844) {
  const page = await context.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  await page.setRequestInterception(true);
  page.on('request', (r) => (/^http:\/\/localhost[:/]/.test(r.url()) ? r.continue() : r.abort()));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text()) && errors.push(m.text()));
  return page;
}

const organiser = await browser.createBrowserContext();
let page = await newPage(organiser);
await page.goto(site, { waitUntil: 'networkidle0' });
await page.screenshot({ path: `${out}/0-store.png`, fullPage: true });
await page.goto(`${site}/pass-the-card/`, { waitUntil: 'networkidle0' });
await page.screenshot({ path: `${out}/1-home.png`, fullPage: true });
await page.click('input[name="occasion"][value="birthday"] + span');
await page.type('#title', 'Happy birthday, Sam!');
await page.type('#note', 'Cake is at 3 on Friday. Please sign by Thursday!');
await page.screenshot({ path: `${out}/2-home-filled.png`, fullPage: true });
await Promise.all([page.waitForSelector('.organiser'), page.click('#create-submit')]);
const link = await page.$eval('.linkbox', (el) => el.value);
await page.type('#body', 'Happy birthday Sam! Here is to another great year.\n- Priya');
await page.click('input[name="font"][value="indie"] + span');
await page.click('input[name="color"][value="blue"] + span');
await page.screenshot({ path: `${out}/3-organiser.png`, fullPage: true });
await Promise.all([page.waitForSelector('#thanks'), page.click('.sign button[type="submit"]')]);

const fonts = ['caveat', 'patrick', 'shadows', 'serif'];
const colors = ['green', 'red', 'purple', 'ink'];
const texts = [
  'Have the best day, Sam!! 🎉 Lunch is on me next week. Tom',
  'Happy birthday! Thanks for always having the answer when the build breaks.\n\nMarta',
  'יום הולדת שמח! מאחלים לך שנה נהדרת',
  'Many happy returns. From everyone in finance.',
];
for (let i = 0; i < texts.length; i++) {
  const signer = await browser.createBrowserContext();
  const p = await newPage(signer);
  await p.goto(link, { waitUntil: 'networkidle0' });
  await p.waitForSelector('#body');
  if (i === 0) await p.screenshot({ path: `${out}/4-signer-arrives.png`, fullPage: true });
  await p.type('#body', texts[i]);
  await p.click(`input[name="font"][value="${fonts[i]}"] + span`);
  await p.click(`input[name="color"][value="${colors[i]}"] + span`);
  await Promise.all([p.waitForSelector('#thanks'), p.click('.sign button[type="submit"]')]);
  if (i === texts.length - 1) await p.screenshot({ path: `${out}/5-signer-signed.png`, fullPage: true });
  await signer.close();
}

const recipient = await browser.createBrowserContext();
page = await newPage(recipient);
await page.goto(`${link}/open`, { waitUntil: 'networkidle0' });
await page.waitForSelector('.cover button');
await page.screenshot({ path: `${out}/6-recipient-closed.png` });
await page.click('.cover button');
await new Promise((r) => setTimeout(r, 1500));
await page.screenshot({ path: `${out}/7-recipient-open.png`, fullPage: true });

page = await newPage(recipient, 1200, 800);
await page.goto(link, { waitUntil: 'networkidle0' });
await page.waitForSelector('.msg');
await page.screenshot({ path: `${out}/8-desktop.png`, fullPage: true });
await page.goto(`${site}/about/`, { waitUntil: 'networkidle0' });
await page.screenshot({ path: `${out}/9-about.png` });

// Every page has to work on a desktop and in dark mode too (see src/ui/README.md).
await page.goto(site, { waitUntil: 'networkidle0' });
await page.screenshot({ path: `${out}/10-store-desktop.png`, fullPage: true });
await page.goto(`${site}/pass-the-card/`, { waitUntil: 'networkidle0' });
await page.screenshot({ path: `${out}/11-home-desktop.png`, fullPage: true });
await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
await page.goto(site, { waitUntil: 'networkidle0' });
await page.screenshot({ path: `${out}/12-store-dark.png`, fullPage: true });
await page.goto(link, { waitUntil: 'networkidle0' });
await page.waitForSelector('.msg');
await page.screenshot({ path: `${out}/13-card-dark.png`, fullPage: true });
page = await newPage(recipient);
await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
await page.goto(`${site}/pass-the-card/`, { waitUntil: 'networkidle0' });
await page.screenshot({ path: `${out}/14-home-phone-dark.png`, fullPage: true });

// An occasion page (pass-the-card/src/OccasionPage.tsx) on a phone, in dark mode and on a desktop.
page = await newPage(recipient);
await page.goto(`${site}/pass-the-card/retirement-card/`, { waitUntil: 'networkidle0' });
await page.screenshot({ path: `${out}/15-occasion-phone.png`, fullPage: true });
await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
await page.goto(`${site}/pass-the-card/holiday-card/`, { waitUntil: 'networkidle0' });
await page.screenshot({ path: `${out}/16-occasion-phone-dark.png`, fullPage: true });
page = await newPage(recipient, 1200, 800);
await page.goto(`${site}/pass-the-card/farewell-card/`, { waitUntil: 'networkidle0' });
await page.screenshot({ path: `${out}/17-occasion-desktop.png`, fullPage: true });

// A signer who asks for an idea: the writing box fills with a message for the card's occasion.
const stuck = await browser.createBrowserContext();
page = await newPage(stuck);
await page.goto(link, { waitUntil: 'networkidle0' });
await page.waitForSelector('#idea');
await page.click('#idea');
await page.waitForFunction(() => document.querySelector('#body').value !== '');
await (await page.$('.sign')).screenshot({ path: `${out}/18-signer-idea.png` });

await browser.close();
console.log(errors.length ? `Page errors:\n${errors.join('\n')}` : 'No page errors.');
console.log(`Card link: ${link}`);
