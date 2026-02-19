import { NextRequest, NextResponse } from 'next/server';
import { getPlaylistTracks } from '@/lib/spotify';

export async function GET(req: NextRequest) {
  const spotifyId = req.nextUrl.searchParams.get('spotifyId')?.trim();

  if (!spotifyId) {
    return NextResponse.json({ error: 'spotifyId is required.' }, { status: 400 });
  }

  try {
    const tracks = await getPlaylistTracks(spotifyId);
    return NextResponse.json(tracks);
  } catch (err) {
    console.error('[tracks]', err);
    return NextResponse.json({ error: 'Failed to load playlist.' }, { status: 500 });
  }
}
