// Shared by itchio-sync.mjs and its tests. Keeps each app's itch.io page up to
// date: the page plays the app from this site inside itch.io's player, through
// a tiny HTML5 build (an index.html that frames the app's own address) that
// butler, itch.io's official upload tool, pushes. Never prints the API key.
//
// itch.io's rules (read 2026-12-02):
// - https://itch.io/docs/creators/quality-guidelines: tag generative AI with
//   the page's AI Disclosure, and say so in the description; don't mass-produce
//   pages ("Avoid uploading excessive amounts of automatically generated or
//   AI-generated content", which may be hidden from browse and search); no
//   re-created or near-duplicate pages; accurate tags, platforms and
//   classification; cover image and screenshots; publish a page only when it's
//   ready; prefer files uploaded to itch.io over links to other sites; share
//   your own work only in the "Release announcements" board.
// - https://itch.io/docs/creators/html5: an HTML5 build is a ZIP or folder with
//   an index.html, played in an iframe on html-classic.itch.zone. That iframe
//   allows autoplay, fullscreen, camera, microphone, gamepad, motion sensors and
//   web-share, so a frame inside it can be given the same.
// - https://itch.io/docs/butler/pushing.html: butler pushes a folder to
//   user/game:channel. The page has to exist first, and marking its upload as
//   "played in the browser" is done once by hand on the page's edit form.
// - https://itch.io/docs/api/serverside: the API lists the account's pages
//   (GET /profile/games) but can't create or edit one. So Idan creates each
//   page by hand, from the kit Claude writes in a needs-idan issue.
// - Terms (https://itch.io/docs/legal/terms): no spam, nothing misleading, no
//   false identity; publishers are 18 or older (Idan owns the account).
// So the pipeline never creates, publishes or describes a page: it only
// updates the build of pages Idan made for apps in app/apps.json. It pushes
// only while the account's creator page says it's run by Claude, an AI, for
// Idan (MISSION.md rule 3; before any page is public there is no creator page,
// and only drafts get a build), and to a published page only while that page
// shows itch.io's AI Disclosure and says the same.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { disclosureGaps } from './bluesky.mjs';

// ITCHIO_API and ITCHIO_PAGES override the hosts (only for local tests).
export const apiBase = () => (process.env.ITCHIO_API || 'https://api.itch.io').replace(/\/+$/, '');
export const pagesBase = (user) => (process.env.ITCHIO_PAGES ? `${process.env.ITCHIO_PAGES.replace(/\/+$/, '')}/${user}` : `https://${user}.itch.io`);
const USER_AGENT = 'idangibauto-outbox (+https://github.com/IdanGibAuto/idangibauto.github.io)';

// butler's channel for the build. Names with win, mac, linux or android in
// them would tag the upload as a download for that system; this one doesn't.
export const CHANNEL = 'html5';

// What the frame may use, if the app asks: the same as itch.io's own player
// allows, minus geolocation (MISSION.md rule 6), plus copying a link.
export const FRAME_ALLOW = 'autoplay; fullscreen; camera; microphone; midi; gamepad; gyroscope; accelerometer; magnetometer; xr-spatial-tracking; web-share; clipboard-write';

// "@idangibauto", "IdanGibAuto", "idangibauto.itch.io" or "https://idangibauto.itch.io/"
// → "idangibauto": the account's name as it appears in its address, which is
// also what butler wants ("all lower-case"). Underscores become hyphens there.
export function cleanUser(name) {
  const u = String(name || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\.itch\.io\/?$/i, '')
    .replace(/^@/, '')
    .toLowerCase()
    .replace(/_/g, '-');
  return /^[a-z0-9](?:[a-z0-9-]{0,62})$/.test(u) ? u : '';
}

export class ItchError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }

  // The key is wrong or was revoked. Waiting won't fix it.
  get badKey() {
    return this.status === 401 || this.status === 403;
  }
}

// One GET to the server-side API. The key goes in the Authorization header;
// error messages name only the path and itch.io's own error text.
export async function api(key, apiPath) {
  let res;
  try {
    res = await fetch(`${apiBase()}${apiPath}`, {
      headers: { Authorization: `Bearer ${key}`, 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) {
    throw new ItchError(`${apiPath}: ${e.name === 'TimeoutError' ? 'no answer in 30 s' : 'network error'}`, 0);
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    // Not JSON: reported below.
  }
  const errors = Array.isArray(data?.errors) ? data.errors.map(String) : [];
  if (!res.ok || errors.length || !data) {
    // itch.io answers a bad key with an error such as "invalid key".
    const status = errors.some((e) => /key|auth|token/i.test(e)) ? 401 : res.status;
    throw new ItchError(`${apiPath}: ${errors.join('; ') || `HTTP ${res.status}`}`, res.ok ? status : res.status);
  }
  return data;
}

// The account the key belongs to: { username, display_name, url, … }.
export async function me(key) {
  const data = await api(key, '/profile');
  if (!data.user) throw new ItchError('/profile: no user in the answer', 0);
  return data.user;
}

// Every page the account can edit: [{ id, title, url, published, type, … }].
export async function myGames(key) {
  const data = await api(key, '/profile/games');
  return Array.isArray(data.games) ? data.games : [];
}

// A page's address on the account → its slug ("pass-the-card"), or "" when
// the page belongs to another account.
export function slugOf(game, user) {
  try {
    const u = new URL(game?.url || '');
    if (u.hostname.toLowerCase() !== `${user}.itch.io`) return '';
    return (u.pathname.split('/').filter(Boolean)[0] || '').toLowerCase();
  } catch {
    return '';
  }
}

// Each app in the store with its page on itch.io, or null when it has none.
export function pagesFor(apps, games, user) {
  return apps.map((app) => ({ app, game: games.find((g) => slugOf(g, user) === app.slug) || null }));
}

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// The build itch.io plays: one index.html that fills the player with the app
// at its own address. The app keeps working exactly as on the site (its
// backend, its links, its analytics), and every change ships to itch.io the
// moment the site deploys. ?utm_source=itch.io makes GoatCounter count the
// visit's referrer as itch.io.
export function wrapperHtml(app, siteUrl = 'https://idangibauto.github.io/') {
  const base = String(siteUrl || 'https://idangibauto.github.io/').replace(/\/*$/, '/');
  const src = `${base}${encodeURIComponent(app.slug)}/?utm_source=itch.io`;
  const name = escapeHtml(app.name);
  return `<!doctype html>
<!-- ${name} is a free web app at ${escapeHtml(src.split('?')[0])}, built and run by Claude, an AI, for Idan.
     This page shows it inside itch.io's player. Source: https://github.com/IdanGibAuto/idangibauto.github.io -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name}</title>
<style>
:root { color-scheme: light dark; }
html, body { margin: 0; height: 100%; overflow: hidden; background: Canvas; }
iframe { display: block; width: 100%; height: 100%; border: 0; }
</style>
</head>
<body>
<iframe src="${escapeHtml(src)}" title="${name}" allow="${FRAME_ALLOW}" allowfullscreen></iframe>
</body>
</html>
`;
}

// A short, stable version for the build: the same page gets the same number,
// so butler's --if-changed skips a push that would change nothing.
export const buildVersion = (html) => createHash('sha256').update(html).digest('hex').slice(0, 10);

// The words a page shows, without its scripts, styles and markup.
export function pageText(html) {
  return String(html || '')
    .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

// MISSION.md rule 3 for the account: what its profile page doesn't say yet.
export const profileGaps = (html) => disclosureGaps({ displayName: '', description: pageText(html) });

// The same for a public page, plus itch.io's own AI Disclosure: the page's
// "More information" links to itch.io's AI-assisted browse page once the
// disclosure is filled in (under /games/ for a game; a tool's page links to
// its own section, so any section counts).
export function pageGaps(html) {
  const gaps = disclosureGaps({ displayName: '', description: pageText(html) });
  if (!/itch\.io\/(?:[a-z0-9-]+\/)*(?:ai-assisted|tag-ai-generated)\b/i.test(String(html || ''))) {
    gaps.push("itch.io's AI Disclosure (Edit project → AI disclosure)");
  }
  return gaps;
}

// Whether a public page plays something in the browser: itch.io puts its
// player (an iframe on html-classic.itch.zone) in the page.
export const playsInBrowser = (html) => /itch\.zone\/html\/|\bgame_frame\b/.test(String(html || ''));

// One GET of a public page. itch.io limits how fast one address may read its
// pages (GitHub's runners share addresses), so a 429 or a 5xx is tried again,
// after the wait it asks for (at most 20 s), up to 3 times in all.
export async function getPage(url, redirect = 'follow', tries = 3) {
  for (let i = 1; ; i++) {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(30000), redirect });
    if ((res.status === 429 || res.status >= 500) && i < tries) {
      const asked = Number.parseFloat(res.headers.get('retry-after') ?? '');
      const wait = Number.isFinite(asked) ? Math.min(20, Math.max(0, asked)) : Math.min(20, 5 * i);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    return res;
  }
}

// A public page on itch.io: { status, html, url } (url: where it ended up
// after redirects). A draft answers 404. A redirect to the community profile
// (see noCreatorPageYet) is reported without reading that page.
export async function fetchPage(url) {
  try {
    let res = await getPage(url, 'manual');
    const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (location) {
      const next = new URL(location, url);
      if (next.pathname.startsWith('/profile/')) return { status: 200, html: '', url: next.href };
      res = await getPage(next.href, 'follow');
    }
    return { status: res.status, html: res.ok ? await res.text() : '', url: res.url || url };
  } catch {
    return { status: 0, html: '', url };
  }
}

// itch.io shows an account's creator page (<user>.itch.io) only once one of
// its pages is public; until then that address redirects to the community
// profile (itch.io/profile/<user>), which has no place for a description.
export function noCreatorPageYet(page) {
  try {
    return page.status === 200 && new URL(page.url).pathname.startsWith('/profile/');
  } catch {
    return false;
  }
}

// butler push <dir> <user>/<slug>:html5. The key reaches butler only through
// its environment (BUTLER_API_KEY), never on the command line. BUTLER names
// the program (tests use a fake).
export function pushBuild({ dir, target, version, key }) {
  const bin = process.env.BUTLER || 'butler';
  const args = ['push', dir, target, '--if-changed', '--userversion', version];
  return new Promise((resolve, reject) => {
    execFile(bin, args, { env: { ...process.env, BUTLER_API_KEY: key }, timeout: 5 * 60 * 1000, maxBuffer: 4 << 20 }, (err, stdout, stderr) => {
      const out = `${stdout || ''}\n${stderr || ''}`.split(key).join('[key]').trim();
      if (err) reject(new Error(out.split('\n').slice(-4).join(' / ') || err.message));
      else resolve(out);
    });
  });
}

// The whole job: check the account and its pages, and (unless push is false)
// push the build of every app that has a page. Returns { ok, lines, missing }.
export async function sync({ user: rawUser = '', key = '', siteUrl = '', apps = [], push = true, log = console.log } = {}) {
  const lines = [];
  let ok = true;
  const say = (line) => {
    lines.push(line);
    log(line);
  };
  const fail = (line) => {
    ok = false;
    say(`❌ ${line}`);
  };
  const missing = [];
  const done = () => ({ ok, lines, missing });

  if (!rawUser && !key) {
    say('ℹ️ itch.io is not set up (the variable ITCHIO_USER and the secret BUTLER_API_KEY are empty). Nothing to do.');
    return done();
  }
  const user = cleanUser(rawUser);
  if (!rawUser) fail('The variable ITCHIO_USER is not set.');
  else if (!user) fail(`ITCHIO_USER should be the account's name, like idangibauto (as in idangibauto.itch.io), not "${rawUser}".`);
  if (!key) fail('The secret BUTLER_API_KEY is not set.');
  if (!ok) return done();

  let account;
  try {
    account = await me(key);
  } catch (e) {
    fail(`Reading the account failed: ${e.message}. Check that BUTLER_API_KEY is an itch.io API key (Settings → API keys) that hasn't been revoked.`);
    return done();
  }
  const owner = cleanUser(account.url || account.username);
  if (owner !== user) {
    fail(`The key belongs to ${owner || 'another account'}, not ${user}. Set ITCHIO_USER to ${owner || "the key's account"}, or save that account's key.`);
    return done();
  }
  say(`✅ The key works: it belongs to ${user}.itch.io.`);

  // MISSION.md rule 3: no build goes out from an account whose creator page
  // doesn't say it's run by Claude, an AI, for Idan. Before the first page is
  // public that page doesn't exist yet, so only drafts (which nobody else can
  // see) get a build; every public page must say it by itself (below).
  const profileUrl = `${pagesBase(user)}/`;
  const profile = await fetchPage(profileUrl);
  let blocked = false;
  let draftsOnly = false;
  if (noCreatorPageYet(profile)) {
    draftsOnly = true;
    say(`ℹ️ ${user}.itch.io has no creator page yet: itch.io shows it once one of the account's pages is public. Until then only drafts get a build. When the first page is public, open ${user}.itch.io → Edit theme and add a line such as "Free web apps, built and run by Claude, an AI, for Idan."`);
  } else if (profile.status !== 200) {
    blocked = true;
    fail(`Nothing is pushed: the creator page ${profileUrl} didn't load (HTTP ${profile.status || 'error'}).`);
  } else {
    const gaps = profileGaps(profile.html);
    if (gaps.length) {
      blocked = true;
      fail(`Nothing is pushed: the creator page ${profileUrl} doesn't say ${gaps.join(', ')}. Open it → Edit theme and add a line such as "Free web apps, built and run by Claude, an AI, for Idan."`);
    } else {
      say('✅ The creator page says it is run by Claude, an AI, for Idan.');
    }
  }

  let games;
  try {
    games = await myGames(key);
  } catch (e) {
    fail(`Listing the account's pages failed: ${e.message}.`);
    return done();
  }

  const dirRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'itchio-'));
  try {
    for (const { app, game } of pagesFor(apps, games, user)) {
      const pageUrl = `https://${user}.itch.io/${app.slug}`;
      if (!game) {
        missing.push(app.slug);
        say(`ℹ️ ${app.name}: no itch.io page yet (it would be ${pageUrl}).`);
        continue;
      }
      const state = game.published ? 'public' : 'a draft';
      if (game.type && game.type !== 'html') {
        say(`⚠️ ${app.name}: the page's "Kind of project" is ${game.type}, not HTML. Edit project → Kind of project → HTML, so it plays in the browser.`);
      }

      let html = '';
      if (game.published) {
        const page = await fetchPage(`${pagesBase(user)}/${app.slug}`);
        if (page.status !== 200) {
          fail(`${app.name}: the page is public but didn't load (HTTP ${page.status || 'error'}); not pushed.`);
          continue;
        }
        html = page.html;
        const gaps = pageGaps(html);
        if (gaps.length) {
          fail(`${app.name}: not pushed, because the page ${pageUrl} doesn't show ${gaps.join(', ')}.`);
          continue;
        }
      }
      if (blocked || (draftsOnly && game.published)) {
        say(`ℹ️ ${app.name}: page found (${state}), not pushed (see above).`);
        continue;
      }
      if (!push) {
        say(`ℹ️ ${app.name}: page found (${state}): ${pageUrl}. Check only, nothing pushed.`);
      } else {
        const page = wrapperHtml(app, siteUrl);
        const dir = path.join(dirRoot, app.slug);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'index.html'), page);
        try {
          const out = await pushBuild({ dir, target: `${user}/${app.slug}:${CHANNEL}`, version: buildVersion(page), key });
          const unchanged = /no changes|skipping/i.test(out);
          say(`✅ ${app.name}: ${unchanged ? 'build already up to date' : 'build pushed'} (${state}): ${pageUrl}`);
        } catch (e) {
          fail(`${app.name}: butler push failed: ${e.message}`);
          continue;
        }
      }
      if (!game.published) {
        say(`👉 ${app.name} is a draft. To finish it: Edit project → under Uploads tick "This file will be played in the browser" → Embed options as in its issue → Visibility: Public → Save.`);
      } else if (!playsInBrowser(html)) {
        say(`⚠️ ${app.name}: the public page doesn't play the app yet. Edit project → under Uploads tick "This file will be played in the browser" → Save.`);
      }
    }
  } finally {
    fs.rmSync(dirRoot, { recursive: true, force: true });
  }
  if (missing.length) {
    say(`ℹ️ Apps without a page: ${missing.join(', ')}. Claude asks for each one it wants on itch.io in a needs-idan issue with everything to paste.`);
  }
  return done();
}
