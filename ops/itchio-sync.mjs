// Updates the itch.io page of every app that has one: checks the account
// (ITCHIO_USER, BUTLER_API_KEY) and its pages, then pushes each app's small
// HTML5 build with butler. With --check it reads everything and pushes nothing.
// Never creates, publishes or edits a page: Idan does that once per app.
// Exits 1 if anything would stop a page from being updated.
//   node ops/itchio-sync.mjs [--check]
import fs from 'node:fs';
import path from 'node:path';
import { sync } from './itchio.mjs';
import { siteUrlFromConfig } from './social.mjs';

const check = process.argv.includes('--check');
let apps = [];
try {
  apps = JSON.parse(fs.readFileSync(path.resolve('app/apps.json'), 'utf8')).apps || [];
} catch (e) {
  console.log(`❌ Could not read app/apps.json: ${e.message}`);
  process.exit(1);
}

const { ok, lines } = await sync({
  user: process.env.ITCHIO_USER || '',
  key: process.env.BUTLER_API_KEY || '',
  siteUrl: siteUrlFromConfig() || 'https://idangibauto.github.io/',
  apps,
  push: !check,
});
if (check) console.log('Nothing was pushed.');
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### itch.io${check ? ' check' : ''}\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`);
}
process.exit(ok ? 0 : 1);
