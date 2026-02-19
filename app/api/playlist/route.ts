import { NextRequest, NextResponse } from 'next/server';
import { getPlaylists } from '@/lib/spotify';
import { getLibraryPlaylistByName } from '@/lib/apple-music';

export async function GET(req: NextRequest) {
  const name = req.nextUrl.searchParams.get('name')?.trim();

  if (!name) {
    return NextResponse.json({ error: 'Playlist name is required.' }, { status: 400 });
  }

  // Find Spotify playlist by exact name among the owner's playlists
  let spotifyId: string;
  try {
    const playlists = await getPlaylists();
    const match = playlists.find((p) => p.name === name);
    if (!match) {
      return NextResponse.json({ error: 'Playlist not found.' }, { status: 404 });
    }
    spotifyId = match.id;
  } catch (err) {
    console.error('[playlist] Spotify error:', err);
    return NextResponse.json({ error: 'Spotify API error.' }, { status: 500 });
  }

  // Find matching Apple Music library playlist by the same name (best effort)
  let appleId: string | null = null;
  try {
    appleId = await getLibraryPlaylistByName(name);
  } catch (err) {
    console.error('[playlist] Apple Music lookup failed:', err);
    // Non-fatal — Apple writes will degrade gracefully
  }

  return NextResponse.json({ spotifyId, appleId, name });
}
