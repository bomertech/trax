import { NextRequest, NextResponse } from 'next/server';
import { searchTracks } from '@/lib/spotify';

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q')?.trim();

  if (!q) {
    return NextResponse.json({ error: 'Search query is required.' }, { status: 400 });
  }

  try {
    const tracks = await searchTracks(q);
    return NextResponse.json(tracks);
  } catch (err) {
    console.error('[search]', err);
    return NextResponse.json({ error: 'Search failed.' }, { status: 500 });
  }
}
