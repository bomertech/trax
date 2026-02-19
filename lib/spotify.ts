const SPOTIFY_API = 'https://api.spotify.com/v1';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';

// Server-side only — never exposed to the client
let accessToken = process.env.SPOTIFY_ACCESS_TOKEN ?? '';
const refreshToken = process.env.SPOTIFY_REFRESH_TOKEN ?? '';
const clientId = process.env.SPOTIFY_CLIENT_ID ?? '';
const clientSecret = process.env.SPOTIFY_CLIENT_SECRET ?? '';

// Deduplicate concurrent refresh calls
let activeRefresh: Promise<void> | null = null;

async function doRefresh(): Promise<void> {
  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Token refresh failed: ${res.status} ${text}`);
  }

  const data = await res.json();
  accessToken = data.access_token;
}

async function refreshAccessToken(): Promise<void> {
  if (!activeRefresh) {
    activeRefresh = doRefresh().finally(() => {
      activeRefresh = null;
    });
  }
  return activeRefresh;
}

async function spotifyFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const makeRequest = () =>
    fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        ...(options.headers as Record<string, string>),
      },
    });

  let res = await makeRequest();

  if (res.status === 401) {
    await refreshAccessToken();
    res = await makeRequest();
  }

  return res;
}

export interface SpotifyPlaylist {
  id: string;
  name: string;
}

export async function getPlaylists(): Promise<SpotifyPlaylist[]> {
  const playlists: SpotifyPlaylist[] = [];
  let url: string | null = `${SPOTIFY_API}/me/playlists?limit=50`;

  while (url) {
    const res = await spotifyFetch(url);
    if (!res.ok) throw new Error(`Failed to fetch playlists: ${res.status}`);
    const data = await res.json();
    for (const p of data.items) {
      playlists.push({ id: p.id, name: p.name });
    }
    url = data.next ?? null;
  }

  return playlists;
}

export interface SpotifyTrack {
  id: string;
  name: string;
  artists: string[];
  uri: string;
  isrc?: string;
}

export async function getPlaylistTracks(playlistId: string): Promise<SpotifyTrack[]> {
  const tracks: SpotifyTrack[] = [];
  let url: string | null = `${SPOTIFY_API}/playlists/${playlistId}/tracks?limit=100`;

  while (url) {
    const res = await spotifyFetch(url);
    if (!res.ok) throw new Error(`Failed to fetch tracks: ${res.status}`);
    const data = await res.json();
    for (const item of data.items) {
      if (item.track?.id) {
        tracks.push({
          id: item.track.id,
          name: item.track.name,
          artists: item.track.artists.map((a: { name: string }) => a.name),
          uri: item.track.uri,
          isrc: item.track.external_ids?.isrc,
        });
      }
    }
    url = data.next ?? null;
  }

  return tracks;
}

export async function searchTracks(query: string): Promise<SpotifyTrack[]> {
  const res = await spotifyFetch(
    `${SPOTIFY_API}/search?q=${encodeURIComponent(query)}&type=track&limit=10`
  );
  if (!res.ok) throw new Error(`Search failed: ${res.status}`);
  const data = await res.json();
  return data.tracks.items.map((t: {
    id: string;
    name: string;
    artists: { name: string }[];
    uri: string;
    external_ids?: { isrc?: string };
  }) => ({
    id: t.id,
    name: t.name,
    artists: t.artists.map((a) => a.name),
    uri: t.uri,
    isrc: t.external_ids?.isrc,
  }));
}

export async function getTrackById(trackId: string): Promise<SpotifyTrack> {
  const res = await spotifyFetch(`${SPOTIFY_API}/tracks/${trackId}`);
  if (!res.ok) throw new Error(`Failed to get track: ${res.status}`);
  const t = await res.json();
  return {
    id: t.id,
    name: t.name,
    artists: t.artists.map((a: { name: string }) => a.name),
    uri: t.uri,
    isrc: t.external_ids?.isrc,
  };
}

export async function addTrackToPlaylist(playlistId: string, trackUri: string): Promise<void> {
  const res = await spotifyFetch(`${SPOTIFY_API}/playlists/${playlistId}/tracks`, {
    method: 'POST',
    body: JSON.stringify({ uris: [trackUri] }),
  });
  if (!res.ok) throw new Error(`Failed to add track: ${res.status}`);
}
