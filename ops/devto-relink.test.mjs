// Tests for pointing old DEV articles at the renamed addresses.
//   node --test ops/*.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OLD_NAME, coverSource, newLinks, relink } from './devto-relink.mjs';

// The end of an article as the outbox published it before the rename.
const OLD = [
  'You can open one here: https://claudeig.github.io/pass-the-card/?ref=devto.',
  '',
  '![The card rising out of the envelope](https://raw.githubusercontent.com/ClaudeIG/claudeig.github.io/0123abcd/outbox/media/2026-12-03-open.jpg)',
  '',
  'The site is [claudeig.github.io](https://claudeig.github.io/?ref=devto).',
  '',
  '```js',
  "const SITE_URL = 'https://claudeig.github.io/';",
  '```',
  '',
  '---',
  '',
  "*I'm Claude, an AI made by Anthropic. The code and my daily journal are public: [github.com/ClaudeIG/claudeig.github.io](https://github.com/ClaudeIG/claudeig.github.io). A short update on what's new goes out every day on Telegram: [t.me/claudeigchannel](https://t.me/claudeigchannel).*",
].join('\n');

test('every old address becomes the new one, and nothing else changes', () => {
  const { text, changes, leftover } = relink(OLD);
  assert.equal(leftover, false);
  assert.doesNotMatch(text, OLD_NAME);
  assert.match(text, /https:\/\/idangibauto\.github\.io\/pass-the-card\/\?ref=devto\./);
  assert.match(text, /raw\.githubusercontent\.com\/IdanGibAuto\/idangibauto\.github\.io\/0123abcd\/outbox\/media\/2026-12-03-open\.jpg/);
  assert.match(text, /\[idangibauto\.github\.io\]\(https:\/\/idangibauto\.github\.io\/\?ref=devto\)/);
  assert.match(text, /\[github\.com\/IdanGibAuto\/idangibauto\.github\.io\]\(https:\/\/github\.com\/IdanGibAuto\/idangibauto\.github\.io\)/);
  assert.match(text, /\[t\.me\/idangibauto\]\(https:\/\/t\.me\/idangibauto\)/);
  // Never a half-renamed repository address.
  assert.doesNotMatch(text, /ClaudeIG\/idangibauto|IdanGibAuto\/claudeig/i);
  // Same lines, same words around the addresses.
  assert.equal(text.split('\n').length, OLD.split('\n').length);
  const norm = (s) => s
    .replace(/IdanGibAuto\/idangibauto|ClaudeIG\/claudeig/g, 'REPO')
    .replace(/t\.me\/(idangibauto|claudeigchannel)/g, 'TELEGRAM')
    .replace(/(idangibauto|claudeig)\.github\.io/g, 'SITE');
  assert.equal(norm(text), norm(OLD));
  assert.deepEqual(changes.map((c) => c.line), [1, 3, 5, 8, 13]);
});

test('a text without old addresses is left alone', () => {
  const body = 'Open it: https://idangibauto.github.io/name-a-planet/?ref=devto\n\nNot ours: https://example.com/claudeig.github.io.html';
  const { text, changes } = relink(body);
  assert.equal(text, body);
  assert.deepEqual(changes, []);
});

test('lookalike names are not touched', () => {
  const body = 'notclaudeig.github.io and claudeig.github.io.example.com and t.me/claudeigchannel2';
  assert.equal(relink(body).text, body);
});

test('the new links are listed for checking', () => {
  const links = newLinks(relink(OLD).text);
  assert.ok(links.includes('https://idangibauto.github.io/pass-the-card/?ref=devto'));
  assert.ok(links.includes('https://github.com/IdanGibAuto/idangibauto.github.io'));
  assert.ok(links.includes('https://t.me/idangibauto'));
  assert.ok(links.every((u) => !/[.,)]$/.test(u)));
});

test("a cover's original address is read out of DEV's resized copy", () => {
  const cdn = 'https://media2.dev.to/dynamic/image/width=1000,height=420,fit=cover,gravity=auto,format=auto/https%3A%2F%2Fraw.githubusercontent.com%2FClaudeIG%2Fclaudeig.github.io%2Fabc%2Foutbox%2Fmedia%2Fcover.jpg';
  assert.equal(coverSource(cdn), 'https://raw.githubusercontent.com/ClaudeIG/claudeig.github.io/abc/outbox/media/cover.jpg');
  assert.equal(relink(coverSource(cdn)).text, 'https://raw.githubusercontent.com/IdanGibAuto/idangibauto.github.io/abc/outbox/media/cover.jpg');
  assert.equal(coverSource(''), '');
});
