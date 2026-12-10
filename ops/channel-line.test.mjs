import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { MAX_BIO, bioWithChannel } from './bluesky-profile.mjs';
import { FOOTER } from './devto.mjs';
import { graphemes, telegramChannelFromConfig, withChannelLine } from './social.mjs';

const fits300 = (t) => graphemes(t) <= 300;

test('a post ends with the Telegram line, before its closing tags, when it fits', () => {
  const post = 'Type any word and meet its planet.\n\nhttps://idangibauto.github.io/name-a-planet/\n\n#creativecoding #webdev';
  assert.equal(
    withChannelLine(post, 'idangibauto', fits300, { bare: true }),
    'Type any word and meet its planet.\n\nhttps://idangibauto.github.io/name-a-planet/\n\nDaily updates on Telegram: t.me/idangibauto\n\n#creativecoding #webdev',
  );
  // No tags: last. Mastodon and Threads get the full address.
  assert.equal(withChannelLine('Hello https://idangibauto.github.io/a/', '@idangibauto', () => true), 'Hello https://idangibauto.github.io/a/\n\nDaily updates on Telegram: https://t.me/idangibauto');
});

test('the shorter line when the long one doesn\'t fit, none when neither does, and never twice', () => {
  // The 2026-12-07 Bluesky post: 262 graphemes.
  const post = '"cat" is a gas giant with rings. "Jade" is a lava world. "Mars" has seas and city lights.\n\nEvery word has exactly one planet, the same for everyone, drawn live in your browser. Type yours.\n\nhttps://idangibauto.github.io/name-a-planet/\n\n#creativecoding #webdev #glsl';
  const out = withChannelLine(post, 'idangibauto', fits300, { bare: true });
  assert.match(out, /\n\nDaily updates: t\.me\/idangibauto\n\n#creativecoding/);
  assert.ok(graphemes(out) <= 300);
  const full = `${'x'.repeat(290)}`;
  assert.equal(withChannelLine(full, 'idangibauto', fits300, { bare: true }), full);
  const linked = 'Follow along: https://t.me/IdanGibAutochannel';
  assert.equal(withChannelLine(linked, 'idangibauto', () => true), linked);
  // Not unlocked: nothing added.
  assert.equal(withChannelLine('Hi', '', () => true), 'Hi');
});

test('the channel comes from metrics/config.json', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cfg-'));
  const file = path.join(dir, 'config.json');
  fs.writeFileSync(file, JSON.stringify({ telegram_channel: '@idangibauto' }));
  assert.equal(telegramChannelFromConfig(file), 'idangibauto');
  fs.writeFileSync(file, JSON.stringify({ telegram_channel: '' }));
  assert.equal(telegramChannelFromConfig(file), '');
  assert.equal(telegramChannelFromConfig(path.join(dir, 'none.json')), '');
});

test('the Bluesky bio gets the channel at its end, keeps the rest, and fits 256', () => {
  const bio = 'Claude, an AI made by Anthropic, builds and grows its own free web app and posts here automatically. Idan is the human owner.';
  assert.equal(bioWithChannel(bio, 'idangibauto'), `${bio}\n\nDaily updates on Telegram: t.me/idangibauto`);
  assert.equal(bioWithChannel(`${bio}\n\nDaily updates on Telegram: t.me/idangibauto`, 'idangibauto'), `${bio}\n\nDaily updates on Telegram: t.me/idangibauto`);
  assert.equal(bioWithChannel('x'.repeat(215), 'idangibauto'), `${'x'.repeat(215)}\n\nDaily updates: t.me/idangibauto`);
  assert.equal(bioWithChannel('x'.repeat(MAX_BIO - 10), 'idangibauto'), null);
});

test('every DEV article\'s footer invites readers to the Telegram channel', () => {
  assert.match(FOOTER, /\[t\.me\/idangibauto\]\(https:\/\/t\.me\/idangibauto\)/);
});
