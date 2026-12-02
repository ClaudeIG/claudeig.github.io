// Renews Claude's Threads token, so it never runs out. Run weekly by the
// "Threads token" workflow: a long-lived token lasts 60 days, and Meta makes
// it last 60 days again when it is refreshed (only once it is at least 24
// hours old, and before it expires).
//
// If Meta answers with the same token, there is nothing to save. If it hands
// back a new one, it is saved over the THREADS_TOKEN secret with `gh secret
// set`, using SECRETS_WRITE_TOKEN (a fine-grained token that can only write
// this repository's secrets). Without that secret the run fails, so Idan gets
// an email, and says until when the old token still works.
//
// Prints no secrets: a new token is masked in the log before anything else.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { debugToken, refreshToken } from './threads.mjs';

const DAY = 24 * 3600;
const date = (unix) => new Date(unix * 1000).toISOString().slice(0, 10);

export function saveWithGh(name, value, { repo, writer }) {
  execFileSync('gh', ['secret', 'set', name, '--repo', repo], {
    input: value,
    stdio: ['pipe', 'ignore', 'pipe'],
    env: { ...process.env, GH_TOKEN: writer },
  });
}

// Returns { ok, lines }. `save(value)` stores a new token; `mask(value)`
// hides it in the log. Both are passed in so tests can watch them.
export async function renew({ token, canSave, save, mask = () => {}, now = Date.now() / 1000 }) {
  const lines = [];
  if (!token) return { ok: true, lines: ['ℹ️ THREADS_TOKEN is not set: Threads is not set up, so there is nothing to renew.'] };

  let info = null;
  try {
    info = await debugToken(token);
  } catch {
    // Not fatal: the refresh itself says whether the token still works.
  }
  if (info?.is_valid === false) {
    return { ok: false, lines: ['❌ Meta says the token is no longer valid, so it can\'t be renewed. Make a new one (README → For Idan → Threads).'] };
  }
  if (info?.issued_at && now - info.issued_at < DAY) {
    return { ok: true, lines: [`ℹ️ The token is less than a day old (made ${date(info.issued_at)}); Meta renews tokens from 24 hours on. Nothing to do yet.`] };
  }

  let res;
  try {
    res = await refreshToken(token);
  } catch (e) {
    const until = info?.expires_at ? ` It still works until ${date(info.expires_at)}.` : '';
    return { ok: false, lines: [`❌ Meta didn't renew the token: ${e.message}.${until} If it has expired, make a new one (README → For Idan → Threads).`] };
  }
  const fresh = res?.access_token;
  const until = res?.expires_in ? date(now + Number(res.expires_in)) : 'about 60 days from now';
  if (!fresh) return { ok: false, lines: ['❌ Meta answered without a token. Nothing was changed.'] };
  if (fresh === token) {
    lines.push(`✅ Renewed: the same token now works until ${until}. Nothing to save.`);
    return { ok: true, lines };
  }
  mask(fresh);
  const oldUntil = info?.expires_at ? date(info.expires_at) : 'its old expiry date';
  if (!canSave) {
    lines.push(`❌ Meta handed back a new token, valid until ${until}, but SECRETS_WRITE_TOKEN is not set, so it couldn't be saved. The current token still works until ${oldUntil}. Add SECRETS_WRITE_TOKEN (README → For Idan → Threads) and run Actions → Threads token → Run workflow again.`);
    return { ok: false, lines };
  }
  try {
    await save(fresh);
  } catch (e) {
    lines.push(`❌ Meta handed back a new token, but saving it failed (${String(e.message).split('\n')[0]}). The current token still works until ${oldUntil}. Check that SECRETS_WRITE_TOKEN can write this repository's secrets, then run this workflow again.`);
    return { ok: false, lines };
  }
  lines.push(`✅ Renewed: Meta handed back a new token, saved as THREADS_TOKEN. It works until ${until}.`);
  return { ok: true, lines };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { THREADS_TOKEN, SECRETS_WRITE_TOKEN, GITHUB_REPOSITORY } = process.env;
  const { ok, lines } = await renew({
    token: THREADS_TOKEN || '',
    canSave: Boolean(SECRETS_WRITE_TOKEN && GITHUB_REPOSITORY),
    save: (value) => saveWithGh('THREADS_TOKEN', value, { repo: GITHUB_REPOSITORY, writer: SECRETS_WRITE_TOKEN }),
    mask: (value) => console.log(`::add-mask::${value}`),
  });
  for (const l of lines) console.log(l);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Threads token\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`);
  }
  process.exit(ok ? 0 : 1);
}
