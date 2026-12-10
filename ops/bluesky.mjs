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
// run by an AI, with Idan as the human owner. Naming Claude is welcome but not
// required (Idan, 2026-12-10), so a renamed account isn't blocked for it.
// Returns what the profile's name and bio are missing (empty when it's fine).
export function disclosureGaps(profile) {
  const text = `${profile?.displayName || ''}\n${profile?.description || ''}`;
  const gaps = [];
  if (!/\bAI\b|artificial intelligence/i.test(text)) gaps.push('that it is an AI');
  if (!/idan/i.test(text)) gaps.push('Idan as the human owner');
  return gaps;
}

// Bluesky's video service (https://docs.bsky.app/docs/tutorials/video):
// a clip uploaded there is processed before the post goes out, so the post
// never shows a missing video. Bluesky-hosted accounts must have confirmed
// their email to upload video, and may post a limited number a day.
// BSKY_VIDEO_SERVICE overrides the host (only for local tests).
export const videoService = () => (process.env.BSKY_VIDEO_SERVICE || 'https://video.bsky.app').replace(/\/+$/, '');
const VIDEO_SERVICE_DID = 'did:web:video.bsky.app';

const sleep = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

async function serviceToken(agent, aud, lxm, minutes = 30) {
  const { data } = await agent.com.atproto.server.getServiceAuth({ aud, lxm, exp: Math.floor(Date.now() / 1000) + minutes * 60 });
  return data.token;
}

// Whether this account may upload a video now: { canUpload, message, ... }.
export async function videoLimits(agent) {
  if (agent.session && agent.session.emailConfirmed === false) {
    return { canUpload: false, message: "the account's email isn't confirmed (Bluesky asks for that before videos)" };
  }
  const token = await serviceToken(agent, VIDEO_SERVICE_DID, 'app.bsky.video.getUploadLimits', 5);
  const res = await fetch(`${videoService()}/xrpc/app.bsky.video.getUploadLimits`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { canUpload: false, message: `the video service said HTTP ${res.status}${data?.message ? ` (${data.message})` : ''}` };
  return { canUpload: data.canUpload !== false, message: data.message || data.error || '', ...data };
}

// Uploads a clip to the video service and waits until it is processed.
// Returns the blob to embed. Throws if it can't.
export async function uploadVideo(agent, video, { pollMs = 2000, maxMs = 300000 } = {}) {
  const pds = agent.pdsUrl || new URL(agent.serviceUrl || SERVICE);
  const token = await serviceToken(agent, `did:web:${pds.host}`, 'com.atproto.repo.uploadBlob');
  const url = new URL(`${videoService()}/xrpc/app.bsky.video.uploadVideo`);
  url.searchParams.set('did', agent.session.did);
  url.searchParams.set('name', video.file || 'clip.mp4');
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': video.mime || 'video/mp4' },
    body: video.data,
    signal: AbortSignal.timeout(120000),
  });
  let job = await res.json().catch(() => ({}));
  job = job?.jobStatus || job;
  // A clip the service has seen before answers with its job, or its blob.
  if (!res.ok && !job?.jobId && !job?.blob) {
    throw new Error(`the video service refused the upload: HTTP ${res.status}${job?.message ? ` (${job.message})` : job?.error ? ` (${job.error})` : ''}`);
  }
  let waited = 0;
  while (!job?.blob) {
    if (job?.state === 'JOB_STATE_FAILED') throw new Error(`the video service could not process the clip${job.error ? ` (${job.error})` : ''}`);
    if (waited >= maxMs) throw new Error(`the video service was still processing the clip after ${Math.round(waited / 1000)} seconds`);
    await sleep(pollMs);
    waited += pollMs;
    const r = await fetch(`${videoService()}/xrpc/app.bsky.video.getJobStatus?jobId=${encodeURIComponent(job.jobId)}`, { signal: AbortSignal.timeout(30000) });
    const d = await r.json().catch(() => ({}));
    if (d?.jobStatus) job = d.jobStatus;
    else if (!r.ok) throw new Error(`the video service's job status said HTTP ${r.status}`);
  }
  return job.blob;
}

// The post's link facets, pointing at the address marked with the channel
// (social.mjs, trackedUrl): the text still shows the plain address.
export function trackFacets(facets, mark) {
  return (facets || []).map((f) => ({
    ...f,
    features: f.features.map((x) => (x.$type === 'app.bsky.richtext.facet#link' ? { ...x, uri: mark(x.uri) } : x)),
  }));
}

// What a post shows under its text: its video (processed by the video
// service), or its images (uploaded here, with their alt text and shape), or
// else a link preview of the page it links to, with the page's picture.
// Bluesky doesn't make link previews by itself for posts sent through the
// API: without this, a link is only blue text. A blob from uploadVideo is
// passed as `video.blob`.
export async function postEmbed(agent, images = [], preview = null, video = null) {
  if (video?.blob) {
    return {
      $type: 'app.bsky.embed.video',
      video: video.blob,
      alt: video.alt,
      aspectRatio: { width: video.width, height: video.height },
    };
  }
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
