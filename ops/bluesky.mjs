// Shared by process-outbox.mjs and bluesky-check.mjs. Never prints the
// password or the session tokens.

export const SERVICE = 'https://bsky.social';

// The handle as Bluesky wants it for login ("@name.bsky.social" works too).
export function cleanHandle(handle) {
  return String(handle || '').trim().replace(/^@/, '');
}

export async function login(handle, password) {
  const { AtpAgent } = await import('@atproto/api');
  const agent = new AtpAgent({ service: SERVICE });
  await agent.login({ identifier: cleanHandle(handle), password });
  return agent;
}

// Which kind of password made the session, from the access token's scope.
export function passwordKind(accessJwt) {
  let scope;
  try {
    const payload = JSON.parse(Buffer.from(String(accessJwt).split('.')[1], 'base64url').toString('utf8'));
    scope = payload.scope;
  } catch {
    // Not a token we can read.
  }
  switch (scope) {
    case 'com.atproto.appPass':
      return { kind: 'app', label: 'an app password without DM access' };
    case 'com.atproto.appPassPrivileged':
      return { kind: 'app-privileged', label: 'an app password WITH DM access' };
    case 'com.atproto.access':
      return { kind: 'main', label: 'the main account password, not an app password' };
    default:
      return { kind: 'unknown', label: `unknown (${scope || 'no scope in the token'})` };
  }
}

// MISSION.md rule 3: every account Claude posts from says clearly that it is
// run by Claude, an AI, with Idan as the human owner. Returns what the
// profile's name and bio are missing (empty when the profile is fine).
export function disclosureGaps(profile) {
  const text = `${profile?.displayName || ''}\n${profile?.description || ''}`;
  const gaps = [];
  if (!/claude/i.test(text)) gaps.push('the name Claude');
  if (!/\bAI\b|artificial intelligence/i.test(text)) gaps.push('that it is an AI');
  if (!/idan/i.test(text)) gaps.push('Idan as the human owner');
  return gaps;
}
