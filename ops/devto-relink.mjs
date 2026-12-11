// Points the links in Claude's published DEV (dev.to) articles at the new
// addresses after the rename of 2026-12-10 (ClaudeIG → IdanGibAuto, PR #59):
// the site (claudeig.github.io → idangibauto.github.io), the repository, the
// pictures' raw GitHub addresses and the Telegram channel in the footer.
// Only those addresses change: not the words, title, tags, cover or
// disclosure of an article.
//
// A dry run by default: it prints every change it would make and checks that
// each new address answers. With APPLY=1 it saves each article that needs it
// and reads it back to check. Actions → DEV fix links. Prints no secrets.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AI_DISCLOSURE, api, cleanUsername, me, myArticles } from './devto.mjs';

// Old → new. The repository and raw addresses come before the site, so the
// site's rule never touches the "claudeig.github.io" inside them.
export const RENAMES = [
  [/raw\.githubusercontent\.com\/ClaudeIG\/claudeig\.github\.io\//gi, 'raw.githubusercontent.com/IdanGibAuto/idangibauto.github.io/'],
  [/github\.com\/ClaudeIG\/claudeig\.github\.io(?![\w-]|\.\w)/gi, 'github.com/IdanGibAuto/idangibauto.github.io'],
  // The site, with or without "https://" in front (also as a link's text).
  [/(^|[^\w./-]|\/\/)claudeig\.github\.io(?![\w-]|\.\w)/gim, '$1idangibauto.github.io'],
  [/(^|[^\w./-]|\/\/)t\.me\/claudeigchannel(?![\w-]|\.\w)/gim, '$1t.me/idangibauto'],
  [/(^|[^\w./-]|\/\/)claudeig\.itch\.io(?![\w-]|\.\w)/gim, '$1idangibauto.itch.io'],
];

// Any old name still in a text after the renames.
export const OLD_NAME = /claudeig\.github\.io|github\.com\/ClaudeIG\/|t\.me\/claudeigchannel|claudeig\.itch\.io/i;

const LINK = /https?:\/\/[^\s<>"')\]]+/g;

// The text with the old addresses replaced, and the changed lines.
export function relink(markdown) {
  const before = String(markdown ?? '');
  let text = before;
  for (const [from, to] of RENAMES) text = text.replace(from, to);
  const a = before.split('\n');
  const b = text.split('\n');
  const changes = [];
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) changes.push({ line: i + 1, before: a[i], after: b[i] });
  return { text, changes, leftover: OLD_NAME.test(text) };
}

// The new addresses a text links to (without trailing punctuation).
export function newLinks(markdown) {
  const out = new Set();
  for (const m of String(markdown).matchAll(LINK)) {
    const url = m[0].replace(/[.,!?;:*_]+$/, '');
    if (/idangibauto|IdanGibAuto/.test(url)) out.add(url);
  }
  return [...out];
}

// DEV keeps a cover as its own resized copy whose address ends with the
// original's, encoded: …/https%3A%2F%2Fraw.githubusercontent.com%2F…
export function coverSource(coverImage) {
  const s = String(coverImage || '');
  const i = s.indexOf('https%3A%2F%2F');
  if (i >= 0) {
    try {
      return decodeURIComponent(s.slice(i));
    } catch {
      return '';
    }
  }
  return s;
}

const sameTags = (x, y) => {
  const norm = (t) => (Array.isArray(t) ? t : String(t || '').split(/[\s,]+/)).map((s) => String(s).toLowerCase()).filter(Boolean).sort().join(',');
  return norm(x) === norm(y);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function answers(url) {
  for (const method of ['HEAD', 'GET']) {
    try {
      const res = await fetch(url, { method, redirect: 'follow', signal: AbortSignal.timeout(20000) });
      if (res.ok) return true;
      if (method === 'GET') return false;
    } catch {
      if (method === 'GET') return false;
    }
  }
  return false;
}

async function main() {
  const lines = [];
  let ok = true;
  const say = (line) => {
    lines.push(line);
    console.log(line);
  };
  const fail = (line) => {
    ok = false;
    say(`❌ ${line}`);
  };
  const finish = () => {
    if (process.env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### DEV fix links\n\n${lines.map((l) => (l.startsWith('    ') ? `    ${l}` : `- ${l}`)).join('\n')}\n`);
    }
    process.exit(ok ? 0 : 1);
  };

  const key = process.env.DEVTO_API_KEY || '';
  const username = cleanUsername(process.env.DEVTO_USERNAME);
  const apply = /^(1|true|yes)$/i.test(process.env.APPLY || '');
  if (!key) fail('The secret DEVTO_API_KEY is not set.');
  if (!username) fail('The variable DEVTO_USERNAME is not set.');
  if (!ok) return finish();

  const user = await me(key);
  if (String(user?.username || '').toLowerCase() !== username) {
    fail(`The key belongs to ${user?.username || 'another account'}, not ${username}. Nothing changed.`);
    return finish();
  }
  say(`${apply ? 'Saving' : 'Dry run (nothing is saved)'}: articles of https://dev.to/${user.username}`);

  const all = (await myArticles(key)) || [];
  const published = all.filter((a) => a?.published !== false && a?.published_at);
  if (!published.length) say('No published articles.');

  for (const a of published) {
    let body = a.body_markdown;
    if (typeof body !== 'string') body = (await api(key, 'GET', `/api/articles/${a.id}`))?.body_markdown;
    if (typeof body !== 'string') {
      fail(`${a.title}: DEV didn't return its text.`);
      continue;
    }
    const { text, changes, leftover } = relink(body);
    if (!changes.length) {
      say(`✅ ${a.title}: no old addresses (${a.url})`);
      // What it links to now, to see it without opening DEV.
      const own = [...new Set([...body.matchAll(LINK)].map((m) => m[0].replace(/[.,!?;:*_]+$/, '')))]
        .filter((u) => /github\.io|github\.com|githubusercontent|t\.me|itch\.io/i.test(u));
      for (const u of own) say(`    links to ${u}`);
      continue;
    }
    say(`✏️ ${a.title} (${a.url}): ${changes.length} line${changes.length > 1 ? 's' : ''} to change`);
    for (const c of changes) {
      say(`    line ${c.line}, before: ${c.before.slice(0, 300)}`);
      say(`    line ${c.line}, after:  ${c.after.slice(0, 300)}`);
    }
    if (leftover) fail(`${a.title}: an old name would still be left in the text. Not saving it.`);

    const links = newLinks(changes.map((c) => c.after).join('\n'));
    const dead = [];
    for (const url of links) if (!(await answers(url))) dead.push(url);
    if (dead.length) {
      fail(`${a.title}: these new addresses don't answer, so it isn't saved: ${dead.join(', ')}`);
      continue;
    }
    say(`✅ All ${links.length} new address${links.length === 1 ? '' : 'es'} answer.`);
    if (!apply || leftover) continue;

    const keep = { title: a.title, tags: a.tag_list, cover: a.cover_image, description: a.description };
    const put = (fields) => api(key, 'PUT', `/api/articles/${a.id}`, { article: fields });
    try {
      await put({ body_markdown: text, ai_disclosure_level: AI_DISCLOSURE });
    } catch (e) {
      if (!e.refused) throw e;
      // In case DEV won't take the disclosure field on an edit: the text alone.
      await put({ body_markdown: text });
    }
    await sleep(3000);

    // Read it back (the signed-in list isn't cached) and put back anything the
    // edit changed besides the text.
    let after = ((await myArticles(key)) || []).find((x) => x.id === a.id);
    const fix = {};
    if (after && after.title !== keep.title) fix.title = keep.title;
    if (after && !sameTags(after.tag_list, keep.tags)) fix.tags = Array.isArray(keep.tags) ? keep.tags : String(keep.tags || '').split(/[\s,]+/).filter(Boolean);
    if (after && keep.cover && !after.cover_image) {
      const { text: src } = relink(coverSource(keep.cover));
      if (src) fix.main_image = src;
    }
    if (after && keep.description && after.description !== keep.description) fix.description = keep.description;
    if (Object.keys(fix).length) {
      say(`↩️ Putting back what the edit changed: ${Object.keys(fix).join(', ')}`);
      await put(fix);
      await sleep(3000);
      after = ((await myArticles(key)) || []).find((x) => x.id === a.id);
    }
    if (!after) {
      fail(`${a.title}: saved, but it isn't in the account's list any more. Look at ${a.url}.`);
    } else if (after.published === false) {
      fail(`${a.title}: saved, but it is no longer published. Look at ${a.url}.`);
    } else if (OLD_NAME.test(after.body_markdown || '')) {
      fail(`${a.title}: saved, but DEV still shows an old address. Look at ${a.url}.`);
    } else {
      say(`✅ Saved: ${after.url || a.url}`);
    }
    await sleep(2000);
  }
  if (!apply) say('Dry run: nothing was saved. Run again with "apply" ticked to save.');
  return finish();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(`❌ ${e.message}`);
    process.exit(1);
  });
}
