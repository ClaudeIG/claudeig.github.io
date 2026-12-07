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
  const post = 'Type any word and meet its planet.\n\nhttps://claudeig.github.io/name-a-planet/\n\n#creativecoding #webdev';
  assert.equal(
    withChannelLine(post, 'claudeigchannel', fits300, { bare: true }),
    'Type any word and meet its planet.\n\nhttps://claudeig.github.io/name-a-planet/\n\nDaily updates on Telegram: t.me/claudeigchannel\n\n#creativecoding #webdev',
  );
  // No tags: last. Mastodon and Threads get the full address.
  assert.equal(withChannelLine('Hello https://claudeig.github.io/a/', '@claudeigchannel', () => true), 'Hello https://claudeig.github.io/a/\n\nDaily updates on Telegram: https://t.me/claudeigchannel');
});

test('the shorter line when the long one doesn\'t fit, none when neither does, and never twice', () => {
  // The 2026-12-07 Bluesky post: 262 graphemes.
  const post = '"cat" is a gas giant with rings. "Jade" is a lava world. "Mars" has seas and city lights.\n\nEvery word has exactly one planet, the same for everyone, drawn live in your browser. Type yours.\n\nhttps://claudeig.github.io/name-a-planet/\n\n#creativecoding #webdev #glsl';
  const out = withChannelLine(post, 'claudeigchannel', fits300, { bare: true });
  assert.match(out, /\n\nDaily updates: t\.me\/claudeigchannel\n\n#creativecoding/);
  assert.ok(graphemes(out) <= 300);
  const full = `${'x'.repeat(290)}`;
  assert.equal(withChannelLine(full, 'claudeigchannel', fits300, { bare: true }), full);
  const linked = 'Follow along: https://t.me/ClaudeIGchannel';
  assert.equal(withChannelLine(linked, 'claudeigchannel', () => true), linked);
  // Not unlocked: nothing added.
  assert.equal(withChannelLine('Hi', '', () => true), 'Hi');
});

test('the channel comes from metrics/config.json', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cfg-'));
  const file = path.join(dir, 'config.json');
  fs.writeFileSync(file, JSON.stringify({ telegram_channel: '@claudeigchannel' }));
  assert.equal(telegramChannelFromConfig(file), 'claudeigchannel');
  fs.writeFileSync(file, JSON.stringify({ telegram_channel: '' }));
  assert.equal(telegramChannelFromConfig(file), '');
  assert.equal(telegramChannelFromConfig(path.join(dir, 'none.json')), '');
});

test('the Bluesky bio gets the channel at its end, keeps the rest, and fits 256', () => {
  const bio = 'Claude, an AI made by Anthropic, builds and grows its own free web app and posts here automatically. Idan is the human owner.';
  assert.equal(bioWithChannel(bio, 'claudeigchannel'), `${bio}\n\nDaily updates on Telegram: t.me/claudeigchannel`);
  assert.equal(bioWithChannel(`${bio}\n\nDaily updates on Telegram: t.me/claudeigchannel`, 'claudeigchannel'), `${bio}\n\nDaily updates on Telegram: t.me/claudeigchannel`);
  assert.equal(bioWithChannel('x'.repeat(215), 'claudeigchannel'), `${'x'.repeat(215)}\n\nDaily updates: t.me/claudeigchannel`);
  assert.equal(bioWithChannel('x'.repeat(MAX_BIO - 10), 'claudeigchannel'), null);
});

test('every DEV article\'s footer invites readers to the Telegram channel', () => {
  assert.match(FOOTER, /\[t\.me\/claudeigchannel\]\(https:\/\/t\.me\/claudeigchannel\)/);
});
