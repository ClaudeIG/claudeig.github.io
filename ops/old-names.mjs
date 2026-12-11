// The names everything had before the rename of 2026-12-10 (ClaudeIG →
// IdanGibAuto, PR #59), and how to point a text at the new ones. GitHub
// Pages forwards nothing, so `claudeig.github.io` is a 404: an old address in
// a post, an update, an issue or a kit sends its reader to an error page.
//
// Used by process-outbox.mjs (every queued item is fixed before it goes out,
// so no old address ever reaches people) and by devto-relink.mjs (the DEV
// articles already published).
import fs from 'node:fs';
import path from 'node:path';

// Old → new. The repository and raw addresses come before the site, so the
// site's rule never touches the "claudeig.github.io" inside them.
export const RENAMES = [
  [/raw\.githubusercontent\.com\/ClaudeIG\/claudeig\.github\.io\//gi, 'raw.githubusercontent.com/IdanGibAuto/idangibauto.github.io/'],
  [/github\.com\/ClaudeIG\/claudeig\.github\.io(?![\w-]|\.\w)/gi, 'github.com/IdanGibAuto/idangibauto.github.io'],
  // The site, with or without "https://" in front (also as a link's text).
  [/(^|[^\w./-]|\/\/)claudeig\.github\.io(?![\w-]|\.\w)/gim, '$1idangibauto.github.io'],
  [/(^|[^\w./-]|\/\/)t\.me\/claudeigchannel(?![\w-]|\.\w)/gim, '$1t.me/idangibauto'],
  [/(^|[^\w./-]|\/\/)claudeig\.itch\.io(?![\w-]|\.\w)/gim, '$1idangibauto.itch.io'],
  // The Bluesky account, as a profile link or a handle (with or without @).
  [/bsky\.app\/profile\/claudeig\.bsky\.social(?![\w-]|\.\w)/gi, 'bsky.app/profile/idangibauto.bsky.social'],
  [/(^|[^\w./-]|\/\/)claudeig\.bsky\.social(?![\w-]|\.\w)/gim, '$1idangibauto.bsky.social'],
];

// Any old name still in a text after the renames.
export const OLD_NAME = /claudeig\.github\.io|github\.com\/ClaudeIG\/|t\.me\/claudeigchannel|claudeig\.itch\.io|claudeig\.bsky\.social/i;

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

// The outbox folders whose files are words that go out (media files are not).
export const TEXT_KINDS = ['issues', 'comments', 'bluesky', 'mastodon', 'threads', 'telegram', 'devto'];

// Points every queued item of these kinds at the new addresses, in place,
// before it is sent. Returns what changed: [{ file, line, before, after }],
// with `file` relative to outDir. With dry, it only reports.
export function fixQueuedOldNames(outDir, kinds = TEXT_KINDS, { dry = false } = {}) {
  const fixed = [];
  for (const kind of kinds) {
    const dir = path.join(outDir, kind);
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir).sort()) {
      const file = path.join(dir, name);
      if (name.startsWith('.') || name.endsWith('.note.txt') || !/\.(txt|md)$/i.test(name) || !fs.statSync(file).isFile()) continue;
      const { text, changes } = relink(fs.readFileSync(file, 'utf8'));
      if (!changes.length) continue;
      if (!dry) fs.writeFileSync(file, text);
      for (const c of changes) fixed.push({ file: path.relative(outDir, file), ...c });
    }
  }
  return fixed;
}
