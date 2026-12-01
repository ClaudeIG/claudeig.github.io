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

// What a post shows under its text: its images (uploaded here, with their alt
// text and shape), or else a link preview of the page it links to, with the
// page's picture. Bluesky doesn't make link previews by itself for posts sent
// through the API: without this, a link is only blue text.
export async function postEmbed(agent, images = [], preview = null) {
  if (images.length) {
    const out = [];
    for (const img of images) {
      const { data } = await agent.uploadBlob(img.data, { encoding: img.mime });
      out.push({ image: data.blob, alt: img.alt, aspectRatio: { width: img.width, height: img.height } });
    }
    return { $type: 'app.bsky.embed.images', images: out };
  }
  if (preview) {
    let thumb;
    if (preview.image) {
      const { data } = await agent.uploadBlob(preview.image.data, { encoding: preview.image.mime });
      thumb = data.blob;
    }
    return {
      $type: 'app.bsky.embed.external',
      external: { uri: preview.url, title: preview.title, description: preview.description, ...(thumb ? { thumb } : {}) },
    };
  }
  return undefined;
}
