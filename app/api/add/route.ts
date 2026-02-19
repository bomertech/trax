import { NextRequest, NextResponse } from 'next/server';
import { addTrackToPlaylist, getTrackById } from '@/lib/spotify';
import { searchByISRC, addTrackToApplePlaylist } from '@/lib/apple-music';

export async function POST(req: NextRequest) {
  let body: {
    spotifyId?: string;
    appleId?: string | null;
    trackUri?: string;
    trackId?: string;
    isrc?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const { spotifyId, appleId, trackUri, trackId, isrc: clientIsrc } = body;

  if (!spotifyId || typeof spotifyId !== 'string') {
    return NextResponse.json({ error: 'spotifyId is required.' }, { status: 400 });
  }
  if (!trackUri || typeof trackUri !== 'string') {
    return NextResponse.json({ error: 'trackUri is required.' }, { status: 400 });
  }
  if (!trackId || typeof trackId !== 'string') {
    return NextResponse.json({ error: 'trackId is required.' }, { status: 400 });
  }

  // Step 1: Add to Spotify
  try {
    await addTrackToPlaylist(spotifyId, trackUri);
  } catch (err) {
    console.error('[add] Spotify failed:', err);
    return NextResponse.json(
      { spotify: 'error', apple: 'skipped', error: 'Failed to add track to Spotify.' },
      { status: 500 }
    );
  }

  // Step 2: Resolve ISRC — prefer client-provided value, fall back to Spotify API
  let isrc = clientIsrc;
  if (!isrc) {
    try {
      const track = await getTrackById(trackId);
      isrc = track.isrc;
    } catch (err) {
      console.error('[add] Failed to fetch track ISRC:', err);
    }
  }

  if (!isrc || !appleId) {
    // No ISRC or no Apple playlist — Spotify-only success
    return NextResponse.json({ spotify: 'ok', apple: 'not_found' });
  }

  // Step 3: Look up on Apple Music by ISRC and add to the resolved playlist
  try {
    const appleSongId = await searchByISRC(isrc);
    if (!appleSongId) {
      return NextResponse.json({ spotify: 'ok', apple: 'not_found' });
    }
    await addTrackToApplePlaylist(appleId, appleSongId);
    return NextResponse.json({ spotify: 'ok', apple: 'ok' });
  } catch (err) {
    console.error('[add] Apple Music failed:', err);
    return NextResponse.json({ spotify: 'ok', apple: 'error' });
  }
}
