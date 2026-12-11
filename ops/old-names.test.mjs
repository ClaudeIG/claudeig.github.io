// Tests for fixing addresses from before the rename in what goes out.
//   node --test ops/*.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { OLD_NAME, TEXT_KINDS, fixQueuedOldNames, relink } from './old-names.mjs';

test('the Bluesky account is renamed as a profile link and as a handle', () => {
  const { text, leftover } = relink('Follow https://bsky.app/profile/claudeig.bsky.social or @claudeig.bsky.social for more.');
  assert.equal(text, 'Follow https://bsky.app/profile/idangibauto.bsky.social or @idangibauto.bsky.social for more.');
  assert.equal(leftover, false);
  assert.equal(relink('notclaudeig.bsky.social').text, 'notclaudeig.bsky.social');
});

test('a launch kit written before the move comes out with only new addresses', () => {
  const kit = [
    'Download: https://github.com/ClaudeIG/claudeig.github.io/raw/4875b07/outbox/media/2026-12-08-tel-aviv.mp4',
    '> https://claudeig.github.io/name-a-planet/#Berlin',
    '> Code: https://github.com/ClaudeIG/claudeig.github.io',
    'Updates: t.me/claudeigchannel · itch.io: https://claudeig.itch.io/name-a-planet',
  ].join('\n');
  const { text, changes } = relink(kit);
  assert.doesNotMatch(text, OLD_NAME);
  assert.doesNotMatch(text, /claudeig/i);
  assert.match(text, /https:\/\/idangibauto\.github\.io\/name-a-planet\/#Berlin/);
  assert.match(text, /github\.com\/IdanGibAuto\/idangibauto\.github\.io\/raw\/4875b07\//);
  assert.equal(changes.length, 4);
});

function outbox(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'outbox-'));
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  }
  return dir;
}

test('queued posts, updates, issues and comments are fixed in place before they go out', () => {
  const dir = outbox({
    'telegram/2026-12-12.txt': 'New today.\n\nhttps://claudeig.github.io/name-a-planet/\n',
    'bluesky/2026-12-12.txt': 'image: a.jpg\nalt: A planet\n\nhttps://idangibauto.github.io/name-a-planet/\n',
    'comments/54-fix.md': 'Code: https://github.com/ClaudeIG/claudeig.github.io\n',
    'issues/launch.md': 'title: Launch\n\nhttps://claudeig.github.io/\n',
    'telegram/.gitkeep': '',
    'telegram/2026-12-11.txt.note.txt': 'https://claudeig.github.io/ (a note is not sent)\n',
    'media/clip.mp4': 'claudeig.github.io',
  });
  const fixed = fixQueuedOldNames(dir);
  assert.deepEqual(fixed.map((c) => `${c.file}:${c.line}`).sort(), ['comments/54-fix.md:1', 'issues/launch.md:3', 'telegram/2026-12-12.txt:3']);
  assert.equal(fs.readFileSync(path.join(dir, 'telegram/2026-12-12.txt'), 'utf8'), 'New today.\n\nhttps://idangibauto.github.io/name-a-planet/\n');
  assert.equal(fs.readFileSync(path.join(dir, 'comments/54-fix.md'), 'utf8'), 'Code: https://github.com/IdanGibAuto/idangibauto.github.io\n');
  // Untouched: a post that was already right, notes and media.
  assert.equal(fs.readFileSync(path.join(dir, 'bluesky/2026-12-12.txt'), 'utf8'), 'image: a.jpg\nalt: A planet\n\nhttps://idangibauto.github.io/name-a-planet/\n');
  assert.match(fs.readFileSync(path.join(dir, 'telegram/2026-12-11.txt.note.txt'), 'utf8'), /claudeig/);
  assert.equal(fs.readFileSync(path.join(dir, 'media/clip.mp4'), 'utf8'), 'claudeig.github.io');
  // A second pass finds nothing left.
  assert.deepEqual(fixQueuedOldNames(dir), []);
});

test('only the kinds asked for are fixed, and a dry run changes nothing', () => {
  const dir = outbox({
    'telegram/2026-12-12.txt': 'https://claudeig.github.io/\n',
    'devto/2026-12-12.md': 'title: A\n\nhttps://claudeig.github.io/\n',
  });
  assert.deepEqual(fixQueuedOldNames(dir, ['telegram'], { dry: true }).map((c) => c.file), ['telegram/2026-12-12.txt']);
  assert.match(fs.readFileSync(path.join(dir, 'telegram/2026-12-12.txt'), 'utf8'), /claudeig/);
  assert.deepEqual(fixQueuedOldNames(dir, ['telegram']).map((c) => c.file), ['telegram/2026-12-12.txt']);
  assert.match(fs.readFileSync(path.join(dir, 'devto/2026-12-12.md'), 'utf8'), /claudeig/);
  assert.ok(TEXT_KINDS.includes('devto') && !TEXT_KINDS.includes('media'));
});
