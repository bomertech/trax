import { getPlaylists } from '@/lib/spotify';
import { getLibraryPlaylistByName } from '@/lib/apple-music';

export interface PlaylistSession {
  shareId: string;
  name: string;
  spotifyId: string;
  appleId: string | null;
}

const SHARE_ID_RE = /^[A-Z]+-\d{4}$/;
const WORDS = ['MIX', 'BEAT', 'WAVE', 'GROOVE', 'LOOP', 'TUNE', 'JAM', 'RHYTHM', 'VIBE', 'TRACK'];
const sessionById = new Map<string, PlaylistSession>();
const sessionBySpotifyId = new Map<string, PlaylistSession>();

function generateShareId(): string {
  for (let attempt = 0; attempt < 150; attempt += 1) {
    const word = WORDS[Math.floor(Math.random() * WORDS.length)];
    const digits = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
    const shareId = `${word}-${digits}`;
    if (!sessionById.has(shareId)) return shareId;
  }
  return `TRAX-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
}

export function getSessionByShareId(shareId: string): PlaylistSession | null {
  const normalized = shareId.trim().toUpperCase();
  if (!SHARE_ID_RE.test(normalized)) return null;
  return sessionById.get(normalized) ?? null;
}

export async function createSessionByPlaylistName(name: string): Promise<PlaylistSession> {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error('Playlist name is required.');
  }

  let spotifyId: string;
  try {
    const playlists = await getPlaylists();
    const match = playlists.find((p) => p.name === trimmed);
    if (!match) {
      throw new Error('Playlist not found.');
    }
    spotifyId = match.id;
  } catch (error) {
    if (error instanceof Error && error.message === 'Playlist not found.') {
      throw error;
    }
    throw new Error('Spotify API error.');
  }

  const existing = sessionBySpotifyId.get(spotifyId);
  if (existing) return existing;

  let appleId: string | null = null;
  try {
    appleId = await getLibraryPlaylistByName(trimmed);
  } catch {
    appleId = null;
  }

  const session: PlaylistSession = {
    shareId: generateShareId(),
    name: trimmed,
    spotifyId,
    appleId,
  };

  sessionById.set(session.shareId, session);
  sessionBySpotifyId.set(spotifyId, session);

  return session;
}
