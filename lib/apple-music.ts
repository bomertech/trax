import crypto from 'crypto';

const APPLE_API = 'https://api.music.apple.com/v1';
// Default storefront for ISRC catalog lookup. Override with APPLE_STOREFRONT env var.
const STOREFRONT = process.env.APPLE_STOREFRONT ?? 'us';

// Cache the developer token so we don't regenerate it on every request
let cachedDevToken: { token: string; expiresAt: number } | null = null;

function base64url(input: Buffer | string): string {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input as string);
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

function generateDeveloperToken(): string {
  const now = Math.floor(Date.now() / 1000);

  // Reuse if still valid (with 5-minute buffer)
  if (cachedDevToken && cachedDevToken.expiresAt > now + 300) {
    return cachedDevToken.token;
  }

  const teamId = process.env.APPLE_TEAM_ID ?? '';
  const keyId = process.env.APPLE_KEY_ID ?? '';
  // Support both escaped \n (from .env files) and literal newlines
  const privateKey = (process.env.APPLE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n');

  const header = base64url(JSON.stringify({ alg: 'ES256', kid: keyId }));
  const exp = now + 15_777_000; // ~6 months — Apple's maximum
  const payload = base64url(JSON.stringify({ iss: teamId, iat: now, exp }));

  const signingInput = `${header}.${payload}`;

  // crypto.sign with dsaEncoding: 'ieee-p1363' produces the 64-byte (r || s) format
  // that JWT requires for ES256, instead of the default DER format.
  const sigBuffer = crypto.sign('sha256', Buffer.from(signingInput), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });

  const token = `${signingInput}.${base64url(sigBuffer)}`;
  cachedDevToken = { token, expiresAt: exp };
  return token;
}

async function appleFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const developerToken = generateDeveloperToken();
  const userToken = process.env.APPLE_MUSIC_USER_TOKEN ?? '';

  return fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${developerToken}`,
      'Music-User-Token': userToken,
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    },
  });
}

/**
 * Find a user library playlist by exact name.
 * Returns the library playlist ID if found, or null.
 */
export async function getLibraryPlaylistByName(name: string): Promise<string | null> {
  let url: string | null = `${APPLE_API}/me/library/playlists?limit=100`;

  while (url) {
    const res = await appleFetch(url);
    if (!res.ok) throw new Error(`Failed to fetch Apple playlists: ${res.status}`);
    const data = await res.json();
    for (const p of data.data) {
      if (p.attributes?.name === name) {
        return p.id as string;
      }
    }
    url = data.next ?? null;
  }

  return null;
}

/**
 * Search the Apple Music catalog for a track by ISRC.
 * Returns the catalog song ID if found, or null if no match.
 */
export async function searchByISRC(isrc: string): Promise<string | null> {
  const url = `${APPLE_API}/catalog/${STOREFRONT}/songs?filter[isrc]=${encodeURIComponent(isrc)}`;
  const res = await appleFetch(url);

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Apple Music ISRC search failed: ${res.status} ${text}`);
  }

  const data = await res.json();
  if (!Array.isArray(data.data) || data.data.length === 0) {
    return null;
  }

  return data.data[0].id as string;
}

/**
 * Add a catalog song to a user library playlist.
 * playlistId: Apple Music library playlist ID (e.g. p.XKHkL1G...)
 * catalogSongId: numeric catalog ID returned by searchByISRC
 */
export async function addTrackToApplePlaylist(
  playlistId: string,
  catalogSongId: string
): Promise<void> {
  const url = `${APPLE_API}/me/library/playlists/${playlistId}/tracks`;

  const res = await appleFetch(url, {
    method: 'POST',
    body: JSON.stringify({
      data: [{ id: catalogSongId, type: 'songs' }],
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Apple Music add failed: ${res.status} ${text}`);
  }
}
